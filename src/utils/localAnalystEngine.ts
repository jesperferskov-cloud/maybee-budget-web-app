import {
  AnnualBudgetLineItem,
  CurrencyCode,
  LanguageCode,
  WorkspaceDataset,
} from '../types/budget';
import {
  computeWorkspaceAnnualSummary,
  getDefaultAnnualBasis,
  getLineItemMonthlyValues,
} from './annualCalculations';
import {
  computeWorkspaceMetrics,
  isVatAndTaxEnabled,
  round2,
} from './calculations';
import { convertToDkk, formatMoney, formatPercent } from './format';
import { getModeLabel, getMonthFullNames } from './i18n';

export type AnalystIntent =
  | 'savings_goal'
  | 'liquidity_check'
  | 'top_drains'
  | 'vat_tax_audit'
  | 'general_health'
  | 'off_topic';

export type AnalystProposalKind =
  | 'annual_item_cut'
  | 'subscription_pause'
  | 'transfer_update'
  | 'vat_reserve_topup';

export interface AnalystProposal {
  id: string;
  kind: AnalystProposalKind;
  targetId?: string;
  /** Clean item or subscription name without action prefix */
  itemName?: string;
  title: string;
  category: string;
  rationale: string;
  /** Structured deterministic explanation of why this item was selected ("Grundlag") */
  basis: string;
  /** Exact formula line ("Beregning"), e.g. "Nu: 1.631 kr./md. → -25% (-408 kr./md.) → Ny: 1.223 kr./md." */
  calculation: string;
  /** One short, practical next step ("Konkret næste skridt") */
  nextStep: string;
  /** Share of total monthly budgeted expenses in percent, when applicable */
  expenseSharePct?: number;
  currentMonthlyDkk: number;
  proposedMonthlyDkk: number;
  /** Positive number = monthly cashflow improvement / savings in DKK (0 for reserve top-ups) */
  monthlyImpactDkk: number;
  /** Positive number = annual cashflow improvement / savings in DKK */
  annualImpactDkk: number;
  /** For annual_item_cut: e.g. 0.25 = 25% reduction */
  cutRatio?: number;
  /** For transfer_update or vat_reserve_topup: target DKK value */
  targetValueDkk?: number;
  priority: 'high' | 'medium' | 'low';
}

export interface AnalystMetricPill {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'warning' | 'negative';
}

export interface LocalAnalysisResult {
  intent: AnalystIntent;
  headline: string;
  summary: string;
  keyMetrics: AnalystMetricPill[];
  proposals: AnalystProposal[];
  savingsTargetDkk?: number;
  achievedMonthlySavingsDkk?: number;
  /** True when the prompt is outside budget/finance scope and politely declined */
  isOffTopic?: boolean;
  /** 1-2 clickable budget questions suggested when declining an off-topic prompt */
  suggestedPrompts?: QuickPromptItem[];
}

export interface SimulationSnapshot {
  avgMonthlyBalanceDkk: number;
  yearEndBalanceDkk: number;
  minBalanceDkk: number;
  intraMonthMinBalanceDkk: number;
  lowestMonthIndex: number;
  deficitMonthsCount: number;
  suggestedMonthlyTransferDkk: number;
  totalAnnualExpensesDkk: number;
  vatReserveAllocatedDkk: number;
  vatCoveragePct: number;
  netVatPayableDkk: number;
}

export interface SimulationPreview {
  before: SimulationSnapshot;
  after: SimulationSnapshot;
  monthlySavingsDkk: number;
  annualSavingsDkk: number;
  avgMonthlyBalanceDeltaDkk: number;
  yearEndDeltaDkk: number;
  minBalanceDeltaDkk: number;
  transferDeltaDkk: number;
  selectedCount: number;
}

export interface QuickPromptItem {
  id: string;
  label: string;
  prompt: string;
}

/**
 * Generates 3 concise, high-signal starter questions dynamically tailored to the
 * active budget's real situation (deficit months, seasonal spikes, savings goals,
 * subscriptions, or empty-budget onboarding).
 */
export function getAmbientStarterPrompts(
  workspace: WorkspaceDataset,
  lang: LanguageCode,
  currency: CurrencyCode,
  eurRate: number
): QuickPromptItem[] {
  const da = lang === 'da';
  const basis = getDefaultAnnualBasis(workspace);
  const annual = computeWorkspaceAnnualSummary(workspace, basis);
  const vatEnabled = isVatAndTaxEnabled(workspace);
  const monthNames = getMonthFullNames(lang);

  const fmt = (valDkk: number) =>
    formatMoney(valDkk, currency, { eurRate, decimals: 0 });

  const hasAnyBudgetData =
    annual.totalIncomeDkk > 0 ||
    annual.totalBudgetExpenseDkk > 0 ||
    workspace.subscriptions.some((s) => s.active) ||
    Math.abs(workspace.annualPlan.openingBalanceDkk) >= 1;

  // Empty budget: calm, beginner-friendly prompts
  if (!hasAnyBudgetData) {
    if (da) {
      return [
        {
          id: 'ambient-start-balance',
          label: 'Tjek startsaldo & buffer',
          prompt: 'Hvor meget bør jeg have i startsaldo eller buffer i mit budget?',
        },
        {
          id: 'ambient-start-save',
          label: 'Planlæg opsparingsmål',
          prompt: 'Jeg vil spare 1.500 kr. om måneden — hvordan planlægger jeg det bedst?',
        },
        {
          id: 'ambient-start-health',
          label: 'Budgetstatus',
          prompt: 'Hvordan ser mit budget ud lige nu?',
        },
      ];
    }
    return [
      {
        id: 'ambient-start-balance',
        label: 'Starting balance & buffer',
        prompt: 'How much starting balance or buffer should I plan for my budget?',
      },
      {
        id: 'ambient-start-save',
        label: 'Plan a savings goal',
        prompt: 'I want to save 1,500 per month — how should I plan for it?',
      },
      {
        id: 'ambient-start-health',
        label: 'Budget overview',
        prompt: 'How does my budget look right now?',
      },
    ];
  }

  // Pick a realistic monthly savings target scaled to the active budget
  const avgMonthlyExp = annual.totalBudgetExpenseDkk / 12;
  const rawSave =
    workspace.domain === 'business'
      ? Math.max(5000, Math.round((avgMonthlyExp * 0.08) / 1000) * 1000)
      : Math.max(1000, Math.min(3000, Math.round((avgMonthlyExp * 0.08) / 500) * 500 || 1500));
  const saveLabelAmt = fmt(rawSave);

  // Detect peak seasonal expense month
  let peakMonthIdx = 0;
  let peakMonthExp = 0;
  for (const m of annual.months) {
    if (m.budgetExpenseDkk > peakMonthExp) {
      peakMonthExp = m.budgetExpenseDkk;
      peakMonthIdx = m.monthIndex;
    }
  }
  const hasSeasonalSpike = avgMonthlyExp > 0 && peakMonthExp > avgMonthlyExp * 1.15;
  const peakMonthName = monthNames[peakMonthIdx] ?? monthNames[0];
  const peakMonthShort = peakMonthName.slice(0, 3);

  const hasDeficit =
    annual.deficitMonthsCount > 0 || annual.intraMonthMinBalanceDkk < 0;
  const lowestMonthName =
    monthNames[annual.intraMonthLowestMonthIndex] ?? monthNames[0];
  const lowestMonthShort = lowestMonthName.slice(0, 3);

  const hasSavingsGoals = workspace.savingsGoals.length > 0;
  const activeSubs = workspace.subscriptions.filter((s) => s.active);
  const activeSubsMonthly = activeSubs.reduce((s, sub) => s + sub.monthlyCostDkk, 0);

  const prompts: QuickPromptItem[] = [];

  // 1) Deficit priority (when any month dips below zero) OR Savings potential
  if (hasDeficit) {
    prompts.push(
      da
        ? {
            id: 'ambient-deficit',
            label: `Dæk minus i ${lowestMonthShort}`,
            prompt: `Hvordan dækker jeg underskuddet i ${lowestMonthName} (${fmt(
              annual.intraMonthMinBalanceDkk
            )}), så kontoen ikke går i minus?`,
          }
        : {
            id: 'ambient-deficit',
            label: `Cover ${lowestMonthShort} deficit`,
            prompt: `How can I cover the deficit in ${lowestMonthName} (${fmt(
              annual.intraMonthMinBalanceDkk
            )}) so my account stays positive?`,
          }
    );
  } else if (hasSavingsGoals) {
    prompts.push(
      da
        ? {
            id: 'ambient-save-goals',
            label: `Frigør ${saveLabelAmt}/md. til opsparing`,
            prompt: `Jeg vil spare ${saveLabelAmt} ekstra om måneden til mine opsparingsmål — hvor kan jeg finde pengene?`,
          }
        : {
            id: 'ambient-save-goals',
            label: `Free up ${saveLabelAmt}/mo for goals`,
            prompt: `I want to save ${saveLabelAmt} more per month for my savings goals — where can I find the money?`,
          }
    );
  } else {
    prompts.push(
      da
        ? {
            id: 'ambient-save',
            label: `Spar ${saveLabelAmt}/md.`,
            prompt: `Jeg vil spare ${saveLabelAmt} om måneden — hvor kan jeg finde pengene?`,
          }
        : {
            id: 'ambient-save',
            label: `Save ${saveLabelAmt}/mo`,
            prompt: `I want to save ${saveLabelAmt} per month — where can I find the money?`,
          }
    );
  }

  // 2) Seasonal peak expenses OR VAT check (in Business mode) OR liquidity check
  if (hasSeasonalSpike) {
    prompts.push(
      da
        ? {
            id: 'ambient-seasonal',
            label: `Sæsonudgifter i ${peakMonthShort}`,
            prompt: `Hvordan klarer min buffer de højere sæsonudgifter i ${peakMonthName} (${fmt(
              peakMonthExp
            )})?`,
          }
        : {
            id: 'ambient-seasonal',
            label: `${peakMonthShort} seasonal spike`,
            prompt: `How does my buffer handle the higher seasonal expenses in ${peakMonthName} (${fmt(
              peakMonthExp
            )})?`,
          }
    );
  } else if (vatEnabled) {
    prompts.push(
      da
        ? {
            id: 'ambient-vat',
            label: 'Tjek moms & skattereserve',
            prompt:
              'Er min moms- og skattereserve realistisk ud fra mine indtægter og udgifter?',
          }
        : {
            id: 'ambient-vat',
            label: 'Audit VAT & tax reserve',
            prompt:
              'Is my Danish VAT and tax reserve realistic based on my income and expenses?',
          }
    );
  } else {
    prompts.push(
      da
        ? {
            id: 'ambient-liquidity',
            label: `Tjek buffer (${lowestMonthShort})`,
            prompt: `Hvordan ser min saldo og buffer ud hen over året, særligt omkring ${lowestMonthName}?`,
          }
        : {
            id: 'ambient-liquidity',
            label: `Check buffer (${lowestMonthShort})`,
            prompt: `How does my balance and buffer look across the year, especially around ${lowestMonthName}?`,
          }
    );
  }

  // 3) Third contextual prompt: Savings (if #1 was deficit), else VAT/Subscriptions/Top drains
  if (hasDeficit) {
    prompts.push(
      da
        ? {
            id: 'ambient-save',
            label: `Spar ${saveLabelAmt}/md.`,
            prompt: `Jeg vil spare ${saveLabelAmt} om måneden — hvor kan jeg finde pengene?`,
          }
        : {
            id: 'ambient-save',
            label: `Save ${saveLabelAmt}/mo`,
            prompt: `I want to save ${saveLabelAmt} per month — where can I find the money?`,
          }
    );
  } else if (vatEnabled && !prompts.some((p) => p.id === 'ambient-vat')) {
    prompts.push(
      da
        ? {
            id: 'ambient-vat',
            label: 'Tjek moms & skat',
            prompt:
              'Er min moms- og skattereserve realistisk ud fra mine indtægter og udgifter?',
          }
        : {
            id: 'ambient-vat',
            label: 'Check VAT & tax',
            prompt:
              'Is my Danish VAT and tax reserve realistic based on my income and expenses?',
          }
    );
  } else if (activeSubs.length > 0 && activeSubsMonthly >= 100) {
    prompts.push(
      da
        ? {
            id: 'ambient-drains-subs',
            label: `Største poster & abonnementer`,
            prompt: `Hvilke udgiftsposter og abonnementer (${fmt(
              activeSubsMonthly
            )}/md.) trækker mest på min månedlige saldo?`,
          }
        : {
            id: 'ambient-drains-subs',
            label: `Top costs & subscriptions`,
            prompt: `Which expense items and subscriptions (${fmt(
              activeSubsMonthly
            )}/mo) drain my monthly balance the most?`,
          }
    );
  } else {
    prompts.push(
      da
        ? {
            id: 'ambient-drains',
            label: 'Største udgiftsposter',
            prompt: 'Hvilke udgiftsposter trækker mest på min månedlige saldo?',
          }
        : {
            id: 'ambient-drains',
            label: 'Largest expense drivers',
            prompt: 'Which expense items drain my monthly balance the most?',
          }
    );
  }

  return prompts.slice(0, 3);
}

export function getQuickPrompts(
  lang: LanguageCode,
  vatEnabled = true
): QuickPromptItem[] {
  if (lang === 'da') {
    const prompts: QuickPromptItem[] = [
      {
        id: 'save-2000',
        label: 'Spar 2.000 kr./md.',
        prompt: 'Jeg vil spare 2.000 kr. om måneden — hvor kan jeg finde pengene?',
      },
      {
        id: 'top-drains',
        label: 'Største udgiftsposter',
        prompt: 'Hvilke udgiftsposter trækker mest på min månedlige saldo?',
      },
    ];
    if (vatEnabled) {
      prompts.push({
        id: 'vat-tax-audit',
        label: 'Tjek moms & skattereserve',
        prompt:
          'Er min moms- og skattereserve realistisk ud fra mine indtægter og udgifter?',
      });
    } else {
      prompts.push({
        id: 'buffer-check',
        label: 'Sæsonudsving & buffer',
        prompt:
          'Hvor meget skal jeg sætte til side hver måned for at undgå minus ved kommende spidsudgifter?',
      });
    }
    return prompts;
  }

  const promptsEn: QuickPromptItem[] = [
    {
      id: 'save-2000',
      label: 'Save 2,000 kr./mo',
      prompt: 'I want to save 2,000 kr. per month — where can I find the money?',
    },
    {
      id: 'top-drains',
      label: 'Largest expense drains',
      prompt: 'Which expense items drain my monthly balance the most?',
    },
  ];
  if (vatEnabled) {
    promptsEn.push({
      id: 'vat-tax-audit',
      label: 'Audit VAT & tax reserve',
      prompt:
        'Is my Danish VAT and tax reserve realistic based on my income and expenses?',
    });
  } else {
    promptsEn.push({
      id: 'buffer-check',
      label: 'Upcoming spikes & buffer',
      prompt:
        'How much should I set aside monthly to stay balanced through upcoming seasonal expenses?',
    });
  }
  return promptsEn;
}

// Keywords for classifying how flexible/discretionary an expense item is
const ESSENTIAL_KEYWORDS = [
  'husleje',
  'rent',
  'bolig',
  'realkredit',
  'mortgage',
  'løn',
  'payroll',
  'salary',
  'skat',
  'moms',
  'vat',
  'tax',
  'forsikring',
  'insurance',
  'kontorleje',
  'office rent',
  'el ',
  'varme',
  'vand',
  'utilities',
  'daginstitution',
  'a-kasse',
  'fagforening',
];

const HIGH_FLEX_KEYWORDS = [
  'restaurant',
  'café',
  'cafe',
  'spise',
  'dining',
  'ferie',
  'rejse',
  'travel',
  'vacation',
  'fritid',
  'underholdning',
  'leisure',
  'streaming',
  'abonnement',
  'subscription',
  'tøj',
  'shopping',
  'diverse',
  'misc',
  'marketing',
  'annonc',
  'ads',
  'event',
  'forplejning',
  'repræsentation',
  'software',
  'saas',
  'konsulent',
  'contractor',
  'udstyr',
  'hardware',
];

const MEDIUM_FLEX_KEYWORDS = [
  'dagligvarer',
  'mad',
  'groceries',
  'transport',
  'bil',
  'brændstof',
  'mobil',
  'internet',
  'tele',
  'cloud',
  'hosting',
  'vedligehold',
  'kontor',
  'drift',
  'opex',
];

function classifyFlexibility(title: string, category: string): 'high' | 'medium' | 'low' {
  const hay = `${title} ${category}`.toLowerCase();
  if (HIGH_FLEX_KEYWORDS.some((kw) => hay.includes(kw))) return 'high';
  if (ESSENTIAL_KEYWORDS.some((kw) => hay.includes(kw))) return 'low';
  if (MEDIUM_FLEX_KEYWORDS.some((kw) => hay.includes(kw))) return 'medium';
  return 'medium';
}

function formatCutCalculationFormula(
  currentMonthlyDkk: number,
  cutRatio: number,
  lang: LanguageCode,
  currency: CurrencyCode,
  eurRate: number
): {
  formula: string;
  monthlyCutDkk: number;
  proposedMonthlyDkk: number;
  pctLabel: number;
} {
  const da = lang === 'da';
  const unit = da ? '/md.' : '/mo';
  const pctLabel = Math.round(cutRatio * 100);
  // Compute rounded display-consistent DKK figures so Nu - besparelse === Ny cleanly
  const roundedCurrent = Math.round(currentMonthlyDkk);
  const roundedCut = Math.round(roundedCurrent * cutRatio);
  const roundedProposed = Math.max(0, roundedCurrent - roundedCut);

  const fmt = (valDkk: number) =>
    formatMoney(valDkk, currency, { eurRate, decimals: 0 });

  const formula = da
    ? `Nu: ${fmt(roundedCurrent)}${unit} → -${pctLabel}% (-${fmt(roundedCut)}${unit}) → Ny: ${fmt(roundedProposed)}${unit}`
    : `Now: ${fmt(roundedCurrent)}${unit} → -${pctLabel}% (-${fmt(roundedCut)}${unit}) → New: ${fmt(roundedProposed)}${unit}`;

  return {
    formula,
    monthlyCutDkk: round2(currentMonthlyDkk * cutRatio),
    proposedMonthlyDkk: round2(currentMonthlyDkk - currentMonthlyDkk * cutRatio),
    pctLabel,
  };
}

function buildExpenseProposalBasis(params: {
  flexibility: 'high' | 'medium' | 'low';
  category: string;
  sharePct: number;
  monthlyAvgDkk: number;
  activeMonths: number;
  peakMonthName: string;
  peakMonthDkk: number;
  lang: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
}): string {
  const {
    flexibility,
    category,
    sharePct,
    monthlyAvgDkk,
    activeMonths,
    peakMonthName,
    peakMonthDkk,
    lang,
    currency,
    eurRate,
  } = params;
  const da = lang === 'da';
  const shareLabel = formatPercent(sharePct, 1, lang);
  const fmt = (valDkk: number) => formatMoney(valDkk, currency, { eurRate, decimals: 0 });

  const tag = da
    ? flexibility === 'high'
      ? `Variabel/skønsmæssig post (${category}) · ikke-fast forpligtelse`
      : flexibility === 'medium'
      ? `Mellem-fleksibel udgift (${category}) · kan optimeres`
      : `Fast udgiftspost (${category}) · kontraktbaseret`
    : flexibility === 'high'
    ? `Discretionary/variable item (${category}) · non-fixed commitment`
    : flexibility === 'medium'
    ? `Semi-flexible expense (${category}) · adjustable commitment`
    : `Fixed commitment (${category}) · contract-based`;

  const thresholdNote =
    flexibility === 'high' && (sharePct >= 5 || monthlyAvgDkk >= 800)
      ? da
        ? ' · ligger over typisk sparegrænse for variable poster'
        : ' · above typical discretionary threshold'
      : activeMonths < 12
      ? da
        ? ` · sæsonpost (${activeMonths} mdr., top i ${peakMonthName}: ${fmt(peakMonthDkk)})`
        : ` · seasonal item (${activeMonths} mo, peak in ${peakMonthName}: ${fmt(peakMonthDkk)})`
      : '';

  if (sharePct > 0) {
    return da
      ? `${tag} · udgør ${shareLabel} af dine månedlige udgifter${thresholdNote}.`
      : `${tag} · accounts for ${shareLabel} of monthly expenses${thresholdNote}.`;
  }

  return `${tag}${thresholdNote}.`;
}

function getPracticalNextStep(params: {
  title: string;
  category: string;
  kind: AnalystProposalKind;
  flexibility?: 'high' | 'medium' | 'low';
  lang: LanguageCode;
}): string {
  const { title, category, kind, flexibility = 'medium', lang } = params;
  const da = lang === 'da';
  const hay = `${title} ${category}`.toLowerCase();

  if (kind === 'subscription_pause') {
    return da
      ? 'Tjek hvornår du sidst brugte tjenesten, og sæt abonnementet på pause eller opsig før næste fornyelse.'
      : 'Check when you last used the service and pause or cancel before the next renewal date.';
  }

  if (kind === 'transfer_update') {
    return da
      ? 'Opdatér den faste månedlige overførsel i netbanken, så spidsudgifter og termin dækkes automatisk.'
      : 'Update your recurring monthly transfer in online banking so seasonal spikes stay covered automatically.';
  }

  if (kind === 'vat_reserve_topup') {
    return da
      ? 'Overfør differencen til din særskilte momskonto, så skyldig moms ikke blandes med daglig drift.'
      : 'Transfer the shortfall to a dedicated VAT account so payable VAT stays separated from operating cash.';
  }

  if (
    hay.includes('streaming') ||
    hay.includes('medie') ||
    hay.includes('tv') ||
    hay.includes('musik') ||
    hay.includes('underholdning') ||
    hay.includes('abonnement') ||
    hay.includes('subscription')
  ) {
    return da
      ? 'Tjek om du har overlappende abonnementer, kan dele en familiepakke eller nedgradere pakken.'
      : 'Check for overlapping subscriptions, family-plan sharing, or downgrade to a lower tier.';
  }

  if (
    hay.includes('mobil') ||
    hay.includes('internet') ||
    hay.includes('tele') ||
    hay.includes('fiber') ||
    hay.includes('bredbånd')
  ) {
    return da
      ? 'Sammenlign din pris med lavprisudbydere og fjern ubrugt data eller unødige tilkøbspakker.'
      : 'Compare your plan against budget carriers and remove unused data or add-on bundles.';
  }

  if (
    hay.includes('restaurant') ||
    hay.includes('café') ||
    hay.includes('cafe') ||
    hay.includes('spise') ||
    hay.includes('takeaway') ||
    hay.includes('dining') ||
    hay.includes('forplejning')
  ) {
    return da
      ? 'Sæt et fast månedsloft for udespisning og planlæg 1–2 færre café- eller takeaway-køb om måneden.'
      : 'Set a fixed monthly dining cap and plan 1–2 fewer restaurant or takeaway orders each month.';
  }

  if (
    hay.includes('dagligvar') ||
    hay.includes('mad') ||
    hay.includes('supermarked') ||
    hay.includes('grocer')
  ) {
    return da
      ? 'Lav en ugentlig madplan med fast indkøbsliste og skift basisvarer til billigere mærker.'
      : 'Use a weekly meal plan with a shopping list and swap staples to lower-cost store brands.';
  }

  if (
    hay.includes('ferie') ||
    hay.includes('rejse') ||
    hay.includes('fritid') ||
    hay.includes('travel') ||
    hay.includes('vacation') ||
    hay.includes('leisure')
  ) {
    return da
      ? 'Fastlæg et samlet loft på forhånd og book transport eller ophold uden for højsæsonen.'
      : 'Set an upfront total cap and book travel or activities outside peak pricing windows.';
  }

  if (
    hay.includes('tøj') ||
    hay.includes('shopping') ||
    hay.includes('diverse') ||
    hay.includes('misc')
  ) {
    return da
      ? 'Indfør 48-timers tænkepause på ikke-nødvendige køb og sæt et fast månedligt beløbsloft.'
      : 'Use a 48-hour pause before discretionary purchases and enforce a firm monthly cap.';
  }

  if (
    hay.includes('transport') ||
    hay.includes('bil') ||
    hay.includes('brændstof') ||
    hay.includes('parkering')
  ) {
    return da
      ? 'Gennemgå serviceaftale, brændstofkort eller pendlermuligheder og saml ærinder på færre ture.'
      : 'Review your service plan, fuel/commute options, and bundle errands into fewer trips.';
  }

  if (
    hay.includes('forsikring') ||
    hay.includes('insurance') ||
    hay.includes('a-kasse') ||
    hay.includes('fagforening')
  ) {
    return da
      ? 'Indhent 2–3 kontroltilbud på dine forsikringer og tjek for dobbeltdækning eller højere selvrisiko.'
      : 'Request 2–3 competing quotes and check for duplicate coverage or deductible adjustments.';
  }

  if (
    hay.includes('el ') ||
    hay === 'el' ||
    hay.includes('strøm') ||
    hay.includes('varme') ||
    hay.includes('vand') ||
    hay.includes('energi') ||
    hay.includes('utilities')
  ) {
    return da
      ? 'Tjek elaftalens faste tillæg, flyt tungt forbrug til billige timer og gennemgå standbystrøm.'
      : 'Check fixed utility markups, shift heavy usage to off-peak hours, and cut standby load.';
  }

  if (
    hay.includes('software') ||
    hay.includes('saas') ||
    hay.includes('cloud') ||
    hay.includes('hosting') ||
    hay.includes('licens') ||
    hay.includes('it')
  ) {
    return da
      ? 'Gennemgå aktive licenser, opsig ubrugte værktøjer og tjek om årsbetaling giver rabat.'
      : 'Audit active seats/licenses, cancel unused tools, and check for annual billing discounts.';
  }

  if (
    hay.includes('marketing') ||
    hay.includes('annonc') ||
    hay.includes('ads') ||
    hay.includes('event') ||
    hay.includes('repræsentation')
  ) {
    return da
      ? 'Sæt kampagner med lavest effekt på pause og flyt budgettet til de mest rentable kanaler.'
      : 'Pause the lowest-performing campaigns and concentrate spend on top-converting channels.';
  }

  if (flexibility === 'high') {
    return da
      ? 'Gennemgå de seneste 3 måneders posteringer i kategorien og sæt et fast månedsloft.'
      : 'Review the last 3 months of spending in this category and set a fixed monthly ceiling.';
  }
  if (flexibility === 'medium') {
    return da
      ? 'Sammenlign priser og aftalevilkår én gang årligt og fjern unødige tilkøb.'
      : 'Compare provider pricing annually and trim optional add-ons you rarely use.';
  }
  return da
    ? 'Indhent et uforpligtende kontroltilbud eller genforhandl aftalen ved næste fornyelse.'
    : 'Request a benchmark quote or renegotiate terms ahead of the next contract renewal.';
}

function parseSavingsTargetDkk(
  prompt: string,
  currency: CurrencyCode,
  eurRate: number
): number | null {
  // Match numbers like "2.000", "2,000", "2000", "1.500,50", "€300", "300 eur"
  const lower = prompt.toLowerCase();
  const eurMentioned = lower.includes('eur') || lower.includes('€');
  const dkkMentioned = lower.includes('kr') || lower.includes('dkk');

  const regex = /(?:€\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s*(?:kr\.?|dkk|eur|€)?/i;
  const match = prompt.match(regex);
  if (!match) return null;

  const rawWhole = match[1];
  const rawFrac = match[2];
  // Remove thousand separators (. or ,) from whole part
  const normalizedWhole = rawWhole.replace(/[.,]/g, '');
  const numericVal = parseFloat(
    rawFrac ? `${normalizedWhole}.${rawFrac}` : normalizedWhole
  );
  if (!Number.isFinite(numericVal) || numericVal <= 0) return null;

  // Determine currency of the parsed number
  if (eurMentioned && !dkkMentioned) {
    return round2(convertToDkk(numericVal, 'EUR', eurRate));
  }
  if (dkkMentioned && !eurMentioned) {
    return round2(numericVal);
  }
  return round2(convertToDkk(numericVal, currency, eurRate));
}

const BUDGET_TOPIC_KEYWORDS = [
  // Danish budget & finance terms
  'budget',
  'saldo',
  'startsaldo',
  'overførsel',
  'overfør',
  'opspar',
  'spar',
  'udgift',
  'indtægt',
  'indkomst',
  'løn',
  'husleje',
  'bolig',
  'regning',
  'kvartal',
  'termin',
  'moms',
  'skat',
  'b-skat',
  'buffer',
  'reserve',
  'minus',
  'overskud',
  'underskud',
  'overtræk',
  'abonnement',
  'likviditet',
  'runway',
  'burn',
  'resultat',
  'omsætning',
  'omkostning',
  'cashflow',
  'penge',
  'beløb',
  'økonomi',
  'forbrug',
  'postering',
  'konto',
  'gæld',
  'lån',
  'rente',
  'afdrag',
  'forsikring',
  'dagligvar',
  'transport',
  'ferie',
  'sæson',
  'spidsudgift',
  'hvad hvis',
  'hvad nu hvis',
  'simul',
  'scenarie',
  'skære',
  'reduc',
  'billig',
  'dyrest',
  'største post',
  'trækker mest',
  'rådighed',
  'tilbage',
  '30-12',
  'kr.',
  'dkk',
  'eur',
  '€',
  'måned',
  'md.',
  'status',
  'overblik',
  // English budget & finance terms
  'save',
  'saving',
  'spend',
  'spending',
  'expense',
  'income',
  'salary',
  'wage',
  'payroll',
  'rent',
  'housing',
  'bill',
  'transfer',
  'balance',
  'opening',
  'deficit',
  'surplus',
  'overdraft',
  'quarter',
  'vat',
  'tax',
  'subscription',
  'cost',
  'money',
  'cash',
  'liquidity',
  'what if',
  'what-if',
  'scenario',
  'simulate',
  'cut',
  'trim',
  'drain',
  'goal',
  'fund',
  'category',
  'profit',
  'revenue',
  'margin',
  'p&l',
  'ebitda',
  'invoice',
  'debt',
  'loan',
  'month',
  'seasonal',
  'spike',
  'dec 30',
  'overview',
  'audit',
];

const CLEAR_OFF_TOPIC_KEYWORDS = [
  'bage',
  'kage',
  'opskrift',
  'madopskrift',
  'pandekag',
  'boller',
  'pizza',
  'vejret',
  'vejrudsigt',
  'joke',
  'vittighed',
  'digt',
  'historie',
  'eventyr',
  'fodbold',
  'hovedstad',
  'python',
  'javascript',
  'kode for mig',
  'oversæt',
  'sangtekst',
  'film',
  'bake',
  'cake',
  'recipe',
  'weather',
  'poem',
  'story',
  'capital of',
  'football',
  'soccer',
  'movie',
  'lyrics',
  'translate',
];

export function isBudgetRelatedPrompt(
  prompt: string,
  workspace?: WorkspaceDataset
): boolean {
  const q = prompt.toLowerCase().trim();
  if (!q) return false;

  if (BUDGET_TOPIC_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }

  // Match currency / numeric savings patterns like "2.000 kr" or "1500/md"
  if (/\d[\d.,]*\s*(kr|dkk|eur|€|%|\/md|\/mo)/i.test(q)) {
    return true;
  }

  // Match any active budget line item, category, subscription, or savings goal name
  if (workspace) {
    const workspaceTerms = [
      ...workspace.annualPlan.items.flatMap((it) => [it.title, it.category]),
      ...workspace.subscriptions.map((s) => s.name),
      ...workspace.savingsGoals.map((g) => g.name),
      ...workspace.budgets.map((b) => b.name),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 3);

    if (workspaceTerms.some((term) => q.includes(term))) {
      return true;
    }
  }

  if (CLEAR_OFF_TOPIC_KEYWORDS.some((kw) => q.includes(kw))) {
    return false;
  }

  return false;
}

function detectIntent(prompt: string, workspace?: WorkspaceDataset): AnalystIntent {
  if (!isBudgetRelatedPrompt(prompt, workspace)) {
    return 'off_topic';
  }
  const q = prompt.toLowerCase();
  if (
    q.includes('moms') ||
    q.includes('skat') ||
    q.includes('vat') ||
    q.includes('tax') ||
    q.includes('reverse charge') ||
    q.includes('b-skat') ||
    q.includes('selskabsskat')
  ) {
    return 'vat_tax_audit';
  }
  if (
    q.includes('spar') ||
    q.includes('save') ||
    q.includes('finde pengene') ||
    q.includes('find the money') ||
    q.includes('skære') ||
    q.includes('reduc') ||
    q.includes('cut') ||
    q.includes('trim') ||
    q.includes('frigør') ||
    q.includes('free up')
  ) {
    return 'savings_goal';
  }
  if (
    q.includes('trækker mest') ||
    q.includes('største') ||
    q.includes('dyrest') ||
    q.includes('udgiftsposter') ||
    q.includes('drain') ||
    q.includes('largest') ||
    q.includes('biggest') ||
    q.includes('top expense')
  ) {
    return 'top_drains';
  }
  if (
    q.includes('likviditet') ||
    q.includes('liquidity') ||
    q.includes('termin') ||
    q.includes('kvartal') ||
    q.includes('quarter') ||
    q.includes('30-12') ||
    q.includes('dec 30') ||
    q.includes('buffer') ||
    q.includes('spidsudgift') ||
    q.includes('sæson') ||
    q.includes('seasonal') ||
    q.includes('overførsel') ||
    q.includes('transfer') ||
    q.includes('minus') ||
    q.includes('underskud') ||
    q.includes('deficit') ||
    q.includes('startsaldo') ||
    q.includes('starting balance')
  ) {
    return 'liquidity_check';
  }
  return 'general_health';
}

interface RankedExpenseItem {
  item: AnnualBudgetLineItem;
  annualTotalDkk: number;
  monthlyAvgDkk: number;
  activeMonths: number;
  peakMonthIndex: number;
  peakMonthDkk: number;
  flexibility: 'high' | 'medium' | 'low';
}

function rankAnnualExpenses(workspace: WorkspaceDataset): RankedExpenseItem[] {
  const basis = getDefaultAnnualBasis(workspace);
  const ranked: RankedExpenseItem[] = [];

  for (const item of workspace.annualPlan.items) {
    if (item.type !== 'expense') continue;
    const { values, annualTotal } = getLineItemMonthlyValues(item, basis);
    if (annualTotal <= 0) continue;

    let activeMonths = 0;
    let peakMonthIndex = 0;
    let peakMonthDkk = 0;
    for (let m = 0; m < 12; m++) {
      if (values[m] > 0) activeMonths += 1;
      if (values[m] > peakMonthDkk) {
        peakMonthDkk = values[m];
        peakMonthIndex = m;
      }
    }

    ranked.push({
      item,
      annualTotalDkk: annualTotal,
      monthlyAvgDkk: round2(annualTotal / 12),
      activeMonths,
      peakMonthIndex,
      peakMonthDkk,
      flexibility: classifyFlexibility(item.title, item.category),
    });
  }

  return ranked.sort((a, b) => b.annualTotalDkk - a.annualTotalDkk);
}

function buildSavingsProposals(
  workspace: WorkspaceDataset,
  targetMonthlyDkk: number,
  lang: LanguageCode,
  currency: CurrencyCode,
  eurRate: number
): { proposals: AnalystProposal[]; achievedMonthlyDkk: number } {
  const da = lang === 'da';
  const basis = getDefaultAnnualBasis(workspace);
  const annual = computeWorkspaceAnnualSummary(workspace, basis);
  const monthNames = getMonthFullNames(lang);
  const totalMonthlyBudgetExp = annual.totalBudgetExpenseDkk / 12;
  const rankedExpenses = rankAnnualExpenses(workspace);
  const proposals: AnalystProposal[] = [];
  let accumulatedMonthly = 0;

  // Sort candidate annual expenses by flexibility first (high -> medium -> low), then by monthly size
  const flexScore: Record<'high' | 'medium' | 'low', number> = {
    high: 3,
    medium: 2,
    low: 1,
  };

  const candidates = [...rankedExpenses].sort((a, b) => {
    if (flexScore[b.flexibility] !== flexScore[a.flexibility]) {
      return flexScore[b.flexibility] - flexScore[a.flexibility];
    }
    return b.monthlyAvgDkk - a.monthlyAvgDkk;
  });

  // 1) Propose realistic trims on flexible & variable annual expense line items
  for (const cand of candidates) {
    if (proposals.length >= 6) break;
    if (accumulatedMonthly >= targetMonthlyDkk * 1.15 && proposals.length >= 2) break;
    if (cand.monthlyAvgDkk < 120) continue;

    // Skip hard essentials unless we still haven't met the savings target
    if (cand.flexibility === 'low' && accumulatedMonthly >= targetMonthlyDkk * 0.85) {
      continue;
    }

    const remainingGap = Math.max(0, targetMonthlyDkk - accumulatedMonthly);
    const maxCutRatio =
      cand.flexibility === 'high'
        ? 0.35
        : cand.flexibility === 'medium'
        ? 0.2
        : 0.1;
    const minCutRatio = cand.flexibility === 'high' ? 0.15 : 0.1;

    // Choose a clean percentage step (10%, 15%, 20%, 25%, 30%, 35%)
    let chosenRatio = maxCutRatio;
    if (remainingGap > 0 && cand.monthlyAvgDkk * maxCutRatio > remainingGap * 1.25) {
      const exactRatio = remainingGap / cand.monthlyAvgDkk;
      const stepped = Math.ceil(exactRatio * 20) / 20; // nearest 5%
      chosenRatio = Math.max(minCutRatio, Math.min(maxCutRatio, stepped));
    }

    const monthlyCut = round2(cand.monthlyAvgDkk * chosenRatio);
    if (monthlyCut < 50) continue;
    const annualCut = round2(cand.annualTotalDkk * chosenRatio);
    const { formula, proposedMonthlyDkk, pctLabel } = formatCutCalculationFormula(
      cand.monthlyAvgDkk,
      chosenRatio,
      lang,
      currency,
      eurRate
    );
    const sharePct =
      totalMonthlyBudgetExp > 0
        ? round2((cand.monthlyAvgDkk / totalMonthlyBudgetExp) * 100)
        : 0;

    const priority: 'high' | 'medium' | 'low' =
      cand.flexibility === 'high'
        ? 'high'
        : cand.flexibility === 'medium'
        ? 'medium'
        : 'low';

    const basisText = buildExpenseProposalBasis({
      flexibility: cand.flexibility,
      category: cand.item.category,
      sharePct,
      monthlyAvgDkk: cand.monthlyAvgDkk,
      activeMonths: cand.activeMonths,
      peakMonthName: monthNames[cand.peakMonthIndex] ?? monthNames[0],
      peakMonthDkk: cand.peakMonthDkk,
      lang,
      currency,
      eurRate,
    });

    const nextStepText = getPracticalNextStep({
      title: cand.item.title,
      category: cand.item.category,
      kind: 'annual_item_cut',
      flexibility: cand.flexibility,
      lang,
    });

    proposals.push({
      id: `cut-${cand.item.id}`,
      kind: 'annual_item_cut',
      targetId: cand.item.id,
      itemName: cand.item.title,
      title: da
        ? `Reducér "${cand.item.title}" med ${pctLabel}%`
        : `Reduce "${cand.item.title}" by ${pctLabel}%`,
      category: cand.item.category,
      rationale: basisText,
      basis: basisText,
      calculation: formula,
      nextStep: nextStepText,
      expenseSharePct: sharePct,
      currentMonthlyDkk: cand.monthlyAvgDkk,
      proposedMonthlyDkk,
      monthlyImpactDkk: monthlyCut,
      annualImpactDkk: annualCut,
      cutRatio: chosenRatio,
      priority,
    });

    accumulatedMonthly = round2(accumulatedMonthly + monthlyCut);
  }

  // 2) Also check active subscriptions in workspace.subscriptions that aren't already matched
  const activeSubs = [...workspace.subscriptions]
    .filter((s) => s.active && s.monthlyCostDkk >= 80)
    .sort((a, b) => b.monthlyCostDkk - a.monthlyCostDkk);

  const usedTitlesLower = new Set(
    proposals.map((p) => p.title.toLowerCase())
  );

  for (const sub of activeSubs) {
    if (proposals.length >= 7) break;
    if (accumulatedMonthly >= targetMonthlyDkk * 1.15) break;
    const subLower = sub.name.toLowerCase();
    if ([...usedTitlesLower].some((t) => t.includes(subLower))) continue;

    const monthlySave = round2(sub.monthlyCostDkk);
    const annualSave = round2(monthlySave * 12);
    const sharePct =
      totalMonthlyBudgetExp > 0
        ? round2((monthlySave / totalMonthlyBudgetExp) * 100)
        : 0;
    const sharePart =
      sharePct > 0
        ? da
          ? ` · udgør ${formatPercent(sharePct, 1, lang)} af dine månedlige udgifter`
          : ` · accounts for ${formatPercent(sharePct, 1, lang)} of monthly expenses`
        : '';
    const basisText = da
      ? `Aktivt abonnement (${sub.billingCycle === 'Annual' ? 'årsafregning' : 'månedlig'}) · ikke-fast forpligtelse${sharePart}.`
      : `Active subscription (${sub.billingCycle.toLowerCase()}) · non-fixed commitment${sharePart}.`;
    const { formula } = formatCutCalculationFormula(
      monthlySave,
      1,
      lang,
      currency,
      eurRate
    );
    const nextStepText = getPracticalNextStep({
      title: sub.name,
      category: sub.category,
      kind: 'subscription_pause',
      flexibility: 'high',
      lang,
    });

    proposals.push({
      id: `sub-${sub.id}`,
      kind: 'subscription_pause',
      targetId: sub.id,
      itemName: sub.name,
      title: da
        ? `Sæt abonnement "${sub.name}" på pause`
        : `Pause subscription "${sub.name}"`,
      category: sub.category,
      rationale: basisText,
      basis: basisText,
      calculation: formula,
      nextStep: nextStepText,
      expenseSharePct: sharePct,
      currentMonthlyDkk: monthlySave,
      proposedMonthlyDkk: 0,
      monthlyImpactDkk: monthlySave,
      annualImpactDkk: annualSave,
      cutRatio: 1,
      priority: 'high',
    });
    accumulatedMonthly = round2(accumulatedMonthly + monthlySave);
  }

  // Rank proposals by largest monthly impact first
  proposals.sort((a, b) => b.monthlyImpactDkk - a.monthlyImpactDkk);

  return {
    proposals,
    achievedMonthlyDkk: accumulatedMonthly,
  };
}

export function analyzeBudgetLocally(
  workspace: WorkspaceDataset,
  prompt: string,
  lang: LanguageCode,
  currency: CurrencyCode,
  eurRate: number
): LocalAnalysisResult {
  const da = lang === 'da';
  const basis = getDefaultAnnualBasis(workspace);
  const annual = computeWorkspaceAnnualSummary(workspace, basis);
  const metrics = computeWorkspaceMetrics(workspace);
  const vatEnabled = isVatAndTaxEnabled(workspace);
  const monthNames = getMonthFullNames(lang);
  const rankedExpenses = rankAnnualExpenses(workspace);
  const intent = detectIntent(prompt, workspace);

  const fmt = (valDkk: number, decimals = 0) =>
    formatMoney(valDkk, currency, { eurRate, decimals });

  // ------------------------------------------------------------------
  // GUARDRAIL: OFF-TOPIC PROMPT (Polite, calm decline + 2 budget suggestions)
  // ------------------------------------------------------------------
  if (intent === 'off_topic') {
    const suggestions = getAmbientStarterPrompts(
      workspace,
      lang,
      currency,
      eurRate
    ).slice(0, 2);

    return {
      intent: 'off_topic',
      isOffTopic: true,
      headline: da
        ? 'Jeg kan kun hjælpe med dit budget'
        : 'I can only help with your budget',
      summary: da
        ? 'Budgetassistenten arbejder udelukkende med dine budgettal, overførsler, opsparingsmål og "hvad nu hvis"-scenarier, så jeg kan desværre ikke hjælpe med spørgsmål uden for budget og økonomi. Prøv gerne et af budgetspørgsmålene herunder i stedet.'
        : 'The Budget Assistant only works with your budget numbers, transfers, savings goals, and what-if scenarios, so I cannot help with unrelated topics. Try one of the budget questions below instead.',
      keyMetrics: [],
      proposals: [],
      suggestedPrompts: suggestions,
    };
  }

  // ------------------------------------------------------------------
  // INTENT 1: SAVINGS GOAL ("Jeg vil spare 2.000 kr. om måneden...")
  // ------------------------------------------------------------------
  if (intent === 'savings_goal') {
    const parsedTarget = parseSavingsTargetDkk(prompt, currency, eurRate);
    const targetMonthlyDkk = parsedTarget ?? 2000;
    const { proposals, achievedMonthlyDkk } = buildSavingsProposals(
      workspace,
      targetMonthlyDkk,
      lang,
      currency,
      eurRate
    );

    const meetsTarget = achievedMonthlyDkk >= targetMonthlyDkk;
    const annualSavings = round2(achievedMonthlyDkk * 12);

    const headline = da
      ? meetsTarget
        ? `Fundet ${fmt(achievedMonthlyDkk)}/md. i konkrete besparelser (mål: ${fmt(targetMonthlyDkk)}/md.)`
        : `Fundet ${fmt(achievedMonthlyDkk)}/md. mod målet på ${fmt(targetMonthlyDkk)}/md.`
      : meetsTarget
      ? `Identified ${fmt(achievedMonthlyDkk)}/mo in concrete cuts (target: ${fmt(targetMonthlyDkk)}/mo)`
      : `Identified ${fmt(achievedMonthlyDkk)}/mo toward your ${fmt(targetMonthlyDkk)}/mo target`;

    const summary = da
      ? proposals.length > 0
        ? `Gennemgangen af "${workspace.workspaceName}" (${annual.months.length} mdr., samlede budgetudgifter ${fmt(annual.totalBudgetExpenseDkk)}/år) viser ${proposals.length} rangerede justeringer prioriteret fra variable poster til faste aftaler. ${
            meetsTarget
              ? `Ved at kombinere forslagene når du dit sparemål og forbedrer årsbalancen med ${fmt(annualSavings)}.`
              : `De fleksible poster dækker ${formatPercent((achievedMonthlyDkk / targetMonthlyDkk) * 100, 0, lang)} af målet; resten kræver enten højere indtægt eller genforhandling af faste udgifter.`
          } Klik "Simulér effekt" for at se før/efter-saldo uden at ændre budgettet.`
        : `Der er endnu ingen variable udgiftsposter i årsbudgettet for "${workspace.workspaceName}" at reducere. Tilføj udgifter i 12-måneders budgettet for en konkret spareplan.`
      : proposals.length > 0
      ? `Analysis of "${workspace.workspaceName}" (annual budgeted expenses ${fmt(annual.totalBudgetExpenseDkk)}/yr) surfaces ${proposals.length} ranked adjustments prioritized from discretionary items to recurring commitments. ${
          meetsTarget
            ? `Combining these actions meets your target and improves year-end liquidity by ${fmt(annualSavings)}.`
            : `Flexible items cover ${formatPercent((achievedMonthlyDkk / targetMonthlyDkk) * 100, 0, lang)} of your target; closing the remainder requires income growth or renegotiating fixed costs.`
        } Click "Simulate impact" to preview before/after balances safely.`
      : `No adjustable expense items were found in "${workspace.workspaceName}". Add expense lines to the 12-month grid to generate a concrete savings plan.`;

    return {
      intent,
      headline,
      summary,
      savingsTargetDkk: targetMonthlyDkk,
      achievedMonthlySavingsDkk: achievedMonthlyDkk,
      keyMetrics: [
        {
          label: da ? 'Sparemål / md.' : 'Target / mo',
          value: fmt(targetMonthlyDkk),
          tone: 'default',
        },
        {
          label: da ? 'Fundet potentiale / md.' : 'Found savings / mo',
          value: fmt(achievedMonthlyDkk),
          tone: meetsTarget ? 'positive' : 'warning',
        },
        {
          label: da ? 'Årlig effekt' : 'Annual impact',
          value: fmt(annualSavings),
          tone: 'positive',
        },
        {
          label: da ? 'Nuv. slutsaldo (Dec)' : 'Current Dec balance',
          value: fmt(annual.yearEndBalanceDkk),
          tone: annual.yearEndBalanceDkk < 0 ? 'negative' : 'default',
        },
      ],
      proposals,
    };
  }

  // ------------------------------------------------------------------
  // INTENT 1B: LIQUIDITY, QUARTER-END & 30-12 BUFFER CHECK
  // ------------------------------------------------------------------
  if (intent === 'liquidity_check') {
    const proposals: AnalystProposal[] = [];
    const decMonth = annual.months[11];
    const decEndingDkk = decMonth ? decMonth.saldoIAltDkk : annual.yearEndBalanceDkk;
    const decIntraLowDkk = decMonth
      ? decMonth.intraMonthMinBalanceDkk
      : annual.intraMonthMinBalanceDkk;
    const lowestMonthName = monthNames[annual.intraMonthLowestMonthIndex] ?? monthNames[11];
    const warningCount = annual.ultimoTerminWarningMonths.length;
    const warningMonthNames = annual.ultimoTerminWarningMonths
      .map((idx) => monthNames[idx]?.slice(0, 3))
      .filter(Boolean)
      .join(', ');

    if (annual.suggestionDiffersFromCurrent && annual.suggestedMonthlyTransferDkk > 0) {
      const diff = round2(
        annual.suggestedMonthlyTransferDkk - annual.currentAvgMonthlyTransferDkk
      );
      const unit = da ? '/md.' : '/mo';
      const diffText =
        diff >= 0
          ? `+${fmt(diff)}${unit}`
          : `-${fmt(Math.abs(diff))}${unit}`;
      const basisText = da
        ? `Dækker lavpunktet i ${lowestMonthName} (${fmt(annual.intraMonthMinBalanceDkk)}) og fastholder målbufferen på ${fmt(workspace.annualPlan.targetReserveDkk)} hen over kvartalstermin og 30-12.`
        : `Covers your trough in ${lowestMonthName} (${fmt(annual.intraMonthMinBalanceDkk)}) and maintains your ${fmt(workspace.annualPlan.targetReserveDkk)} reserve across quarter-end and Dec 30.`;
      const calculationText = da
        ? `Nu: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → Ny: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`
        : `Now: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → New: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`;
      proposals.push({
        id: 'liquidity-transfer',
        kind: 'transfer_update',
        itemName: da ? 'Månedlig overførsel' : 'Monthly transfer',
        title: da
          ? `Opdatér månedlig overførsel til ${fmt(annual.suggestedMonthlyTransferDkk)}/md.`
          : `Update monthly transfer to ${fmt(annual.suggestedMonthlyTransferDkk)}/mo`,
        category: da ? 'Saldooverførsel' : 'Balance transfer',
        rationale: basisText,
        basis: basisText,
        calculation: calculationText,
        nextStep: getPracticalNextStep({
          title: 'Overførsel',
          category: 'Saldooverførsel',
          kind: 'transfer_update',
          lang,
        }),
        currentMonthlyDkk: annual.currentAvgMonthlyTransferDkk,
        proposedMonthlyDkk: annual.suggestedMonthlyTransferDkk,
        monthlyImpactDkk: diff > 0 ? diff : 0,
        annualImpactDkk: diff > 0 ? round2(diff * 12) : 0,
        targetValueDkk: annual.suggestedMonthlyTransferDkk,
        priority: 'high',
      });
    }

    const trimTarget = Math.max(
      1200,
      annual.intraMonthMinBalanceDkk < workspace.annualPlan.targetReserveDkk
        ? Math.round(
            (workspace.annualPlan.targetReserveDkk - annual.intraMonthMinBalanceDkk) / 6
          )
        : 1500
    );
    const { proposals: cutIdeas } = buildSavingsProposals(
      workspace,
      trimTarget,
      lang,
      currency,
      eurRate
    );
    proposals.push(...cutIdeas.slice(0, 2));

    const hasRisk =
      annual.intraMonthMinBalanceDkk < workspace.annualPlan.targetReserveDkk ||
      decIntraLowDkk < workspace.annualPlan.targetReserveDkk;

    const headline = da
      ? hasRisk
        ? `Likviditetspres i ${lowestMonthName} (${fmt(annual.intraMonthMinBalanceDkk)}) — slutsaldo 30-12 er ${fmt(decEndingDkk)}`
        : `Robust likviditet gennem året — lavpunkt ${fmt(annual.intraMonthMinBalanceDkk)} og slutsaldo 30-12 på ${fmt(decEndingDkk)}`
      : hasRisk
      ? `Liquidity pressure in ${lowestMonthName} (${fmt(annual.intraMonthMinBalanceDkk)}) — Dec 30 balance is ${fmt(decEndingDkk)}`
      : `Resilient liquidity year-round — trough ${fmt(annual.intraMonthMinBalanceDkk)} and Dec 30 balance ${fmt(decEndingDkk)}`;

    const summary = da
      ? `På tværs af alle 12 måneder i "${workspace.workspaceName}" rammer det laveste punkt inde i måneden ${fmt(annual.intraMonthMinBalanceDkk)} i ${lowestMonthName}${
          warningCount > 0
            ? `, med særligt terminspres i ${warningMonthNames}`
            : ''
        }. Pr. 30-12 (ultimo december) ender budgettet på ${fmt(decEndingDkk)} (laveste punkt i december: ${fmt(decIntraLowDkk)}). Med en foreslået månedlig overførsel på ${fmt(annual.suggestedMonthlyTransferDkk)}/md. holder du målbufferen på ${fmt(workspace.annualPlan.targetReserveDkk)} hele året.`
      : `Across all 12 months in "${workspace.workspaceName}", your lowest intra-month balance reaches ${fmt(annual.intraMonthMinBalanceDkk)} in ${lowestMonthName}${
          warningCount > 0
            ? `, with quarter-end pressure in ${warningMonthNames}`
            : ''
        }. On Dec 30 (year-end), the balance finishes at ${fmt(decEndingDkk)} (December intra-month low: ${fmt(decIntraLowDkk)}). A suggested monthly transfer of ${fmt(annual.suggestedMonthlyTransferDkk)}/mo keeps your ${fmt(workspace.annualPlan.targetReserveDkk)} reserve intact.`;

    return {
      intent,
      headline,
      summary,
      keyMetrics: [
        {
          label: da ? 'Slutsaldo (30-12)' : 'Year-end (Dec 30)',
          value: fmt(decEndingDkk),
          tone:
            decEndingDkk < 0
              ? 'negative'
              : decEndingDkk < workspace.annualPlan.targetReserveDkk
              ? 'warning'
              : 'positive',
        },
        {
          label: da ? 'Laveste saldo (i md.)' : 'Lowest intra-month',
          value: `${lowestMonthName.slice(0, 3)} · ${fmt(annual.intraMonthMinBalanceDkk)}`,
          tone:
            annual.intraMonthMinBalanceDkk < 0
              ? 'negative'
              : annual.intraMonthMinBalanceDkk < workspace.annualPlan.targetReserveDkk
              ? 'warning'
              : 'positive',
        },
        {
          label: da ? 'Foreslået månedlig overførsel' : 'Suggested monthly transfer',
          value: fmt(annual.suggestedMonthlyTransferDkk),
          tone: 'default',
        },
        {
          label: da ? 'Termin / Kvartal' : 'Quarter-end risk',
          value:
            warningCount > 0
              ? warningMonthNames
              : da
              ? 'Ingen advarsler'
              : 'No warnings',
          tone: warningCount > 0 ? 'warning' : 'positive',
        },
      ],
      proposals,
    };
  }

  // ------------------------------------------------------------------
  // INTENT 2: TOP EXPENSE DRAINS ("Hvilke udgiftsposter trækker mest...")
  // ------------------------------------------------------------------
  if (intent === 'top_drains') {
    const topFive = rankedExpenses.slice(0, 5);
    const totalExp = annual.totalBudgetExpenseDkk;
    const topThreeSum = topFive
      .slice(0, 3)
      .reduce((acc, item) => acc + item.annualTotalDkk, 0);
    const topThreeShare = totalExp > 0 ? (topThreeSum / totalExp) * 100 : 0;

    // Identify peak expense month
    let peakMonthIdx = 0;
    let peakMonthExp = 0;
    for (const m of annual.months) {
      if (m.budgetExpenseDkk > peakMonthExp) {
        peakMonthExp = m.budgetExpenseDkk;
        peakMonthIdx = m.monthIndex;
      }
    }

    const proposals: AnalystProposal[] = topFive.map((entry, idx) => {
      const sharePct = totalExp > 0 ? round2((entry.annualTotalDkk / totalExp) * 100) : 0;
      const cutRatio =
        entry.flexibility === 'high'
          ? 0.25
          : entry.flexibility === 'medium'
          ? 0.15
          : 0.08;
      const monthlyCut = round2(entry.monthlyAvgDkk * cutRatio);
      const annualCut = round2(entry.annualTotalDkk * cutRatio);
      const { formula, proposedMonthlyDkk, pctLabel } = formatCutCalculationFormula(
        entry.monthlyAvgDkk,
        cutRatio,
        lang,
        currency,
        eurRate
      );
      const basisText = buildExpenseProposalBasis({
        flexibility: entry.flexibility,
        category: entry.item.category,
        sharePct,
        monthlyAvgDkk: entry.monthlyAvgDkk,
        activeMonths: entry.activeMonths,
        peakMonthName: monthNames[entry.peakMonthIndex] ?? monthNames[0],
        peakMonthDkk: entry.peakMonthDkk,
        lang,
        currency,
        eurRate,
      });
      const nextStepText = getPracticalNextStep({
        title: entry.item.title,
        category: entry.item.category,
        kind: 'annual_item_cut',
        flexibility: entry.flexibility,
        lang,
      });

      return {
        id: `drain-${entry.item.id}`,
        kind: 'annual_item_cut',
        targetId: entry.item.id,
        itemName: entry.item.title,
        title: da
          ? `#${idx + 1} ${entry.item.title} (${formatPercent(sharePct, 1, lang)} af udgifter) — test −${pctLabel}%`
          : `#${idx + 1} ${entry.item.title} (${formatPercent(sharePct, 1, lang)} of spend) — test −${pctLabel}%`,
        category: entry.item.category,
        rationale: basisText,
        basis: basisText,
        calculation: formula,
        nextStep: nextStepText,
        expenseSharePct: sharePct,
        currentMonthlyDkk: entry.monthlyAvgDkk,
        proposedMonthlyDkk,
        monthlyImpactDkk: monthlyCut,
        annualImpactDkk: annualCut,
        cutRatio,
        priority: idx === 0 ? 'high' : idx <= 2 ? 'medium' : 'low',
      };
    });

    const topItem = topFive[0];
    const headline = topItem
      ? da
        ? `Top 3 udgiftsposter udgør ${formatPercent(topThreeShare, 1, lang)} af årsudgifterne — størst er "${topItem.item.title}"`
        : `Top 3 expense lines drive ${formatPercent(topThreeShare, 1, lang)} of annual spend — led by "${topItem.item.title}"`
      : da
      ? 'Ingen registrerede udgiftsposter i årsbudgettet'
      : 'No expense items recorded in the annual plan';

    const summary = topItem
      ? da
        ? `I "${workspace.workspaceName}" udgør samlede budgetudgifter ${fmt(totalExp)}/år (gns. ${fmt(totalExp / 12)}/md.). Den tungeste måned er ${monthNames[peakMonthIdx]} med ${fmt(peakMonthExp)} i udgifter, mens laveste akkumulerede saldo rammer ${monthNames[annual.lowestMonthIndex]} (${fmt(annual.minBalanceDkk)}). Nedenfor er dine ${proposals.length} største træk rangeret med realistiske besparelsesscenarier.`
        : `In "${workspace.workspaceName}", total annual expenses are ${fmt(totalExp)}/yr (avg ${fmt(totalExp / 12)}/mo). The heaviest expense month is ${monthNames[peakMonthIdx]} (${fmt(peakMonthExp)}), and your lowest cumulative balance occurs in ${monthNames[annual.lowestMonthIndex]} (${fmt(annual.minBalanceDkk)}). Below are your top ${proposals.length} cost drivers ranked with concrete trim scenarios.`
      : da
      ? 'Tilføj udgiftsposter i 12-måneders budgettet for at analysere de største saldo-træk.'
      : 'Add expense items in the 12-month grid to identify top balance drains.';

    return {
      intent,
      headline,
      summary,
      keyMetrics: [
        {
          label: da ? 'Gns. udgift / md.' : 'Avg expense / mo',
          value: fmt(totalExp / 12),
          tone: 'default',
        },
        {
          label: da ? 'Top 3 andel' : 'Top 3 share',
          value: formatPercent(topThreeShare, 1, lang),
          tone: topThreeShare > 65 ? 'warning' : 'default',
        },
        {
          label: da ? 'Dyreste måned' : 'Peak spend month',
          value: `${monthNames[peakMonthIdx].slice(0, 3)} · ${fmt(peakMonthExp)}`,
          tone: 'warning',
        },
        {
          label: da ? 'Laveste saldo' : 'Lowest balance',
          value: `${monthNames[annual.lowestMonthIndex].slice(0, 3)} · ${fmt(annual.minBalanceDkk)}`,
          tone: annual.minBalanceDkk < 0 ? 'negative' : 'default',
        },
      ],
      proposals,
    };
  }

  // ------------------------------------------------------------------
  // INTENT 3: DANISH VAT & TAX RESERVE AUDIT ("Er min moms- og skattereserve realistisk...")
  // ------------------------------------------------------------------
  if (intent === 'vat_tax_audit') {
    const proposals: AnalystProposal[] = [];

    if (!vatEnabled) {
      const headline = da
        ? `Moms & skat indgår ikke i Privat-budgettet "${workspace.workspaceName}"`
        : `VAT & tax tracking does not apply to Personal budget "${workspace.workspaceName}"`;
      const summary = da
        ? `Dette budget er et rent Privat-budget uden momsregistrering eller regnskabsstøj. Hvis du ønsker 25% dansk moms og skattereserve til erhverv, kan du oprette eller åbne et særskilt Virksomhed-budget fra Overblik.`
        : `This is a dedicated Personal budget with zero VAT or accounting clutter. If you need 25% Danish VAT and tax reserve tracking for business, create or open a separate Business budget from Overview.`;

      if (annual.suggestionDiffersFromCurrent && annual.suggestedMonthlyTransferDkk > 0) {
        const diff = round2(
          annual.suggestedMonthlyTransferDkk - annual.currentAvgMonthlyTransferDkk
        );
        const unit = da ? '/md.' : '/mo';
        const diffText =
          diff >= 0
            ? `+${fmt(diff)}${unit}`
            : `-${fmt(Math.abs(diff))}${unit}`;
        const basisText = da
          ? `Sikrer at alle 12 måneder holder målbufferen på ${fmt(workspace.annualPlan.targetReserveDkk)} uden overtræk.`
          : `Ensures all 12 months stay at or above your ${fmt(workspace.annualPlan.targetReserveDkk)} target reserve.`;
        const calculationText = da
          ? `Nu: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → Ny: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`
          : `Now: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → New: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`;
        proposals.push({
          id: 'transfer-balance-fix',
          kind: 'transfer_update',
          itemName: da ? 'Månedlig overførsel' : 'Monthly transfer',
          title: da
            ? `Sæt månedlig overførsel til ${fmt(annual.suggestedMonthlyTransferDkk)}/md.`
            : `Set monthly transfer to ${fmt(annual.suggestedMonthlyTransferDkk)}/mo`,
          category: da ? 'Saldooverførsel' : 'Balance transfer',
          rationale: basisText,
          basis: basisText,
          calculation: calculationText,
          nextStep: getPracticalNextStep({
            title: 'Overførsel',
            category: 'Saldooverførsel',
            kind: 'transfer_update',
            lang,
          }),
          currentMonthlyDkk: annual.currentAvgMonthlyTransferDkk,
          proposedMonthlyDkk: annual.suggestedMonthlyTransferDkk,
          monthlyImpactDkk: diff,
          annualImpactDkk: round2(diff * 12),
          targetValueDkk: annual.suggestedMonthlyTransferDkk,
          priority: 'medium',
        });
      }

      return {
        intent,
        headline,
        summary,
        keyMetrics: [
          {
            label: da ? 'Tilstand' : 'Mode',
            value: getModeLabel(workspace.mode, lang),
            tone: 'default',
          },
          {
            label: da ? 'Momsregistreret' : 'VAT active',
            value: da ? 'Nej (Privat)' : 'No (Personal)',
            tone: 'default',
          },
          {
            label: da ? 'Årlig indtægt' : 'Annual income',
            value: fmt(annual.totalIncomeDkk),
            tone: 'positive',
          },
          {
            label: da ? 'Slutsaldo (Dec)' : 'Year-end balance',
            value: fmt(annual.yearEndBalanceDkk),
            tone: annual.yearEndBalanceDkk < 0 ? 'negative' : 'positive',
          },
        ],
        proposals,
      };
    }

    // Active VAT & Tax budget (Business domain)
    const periodNetVatPayable = metrics.netVatPayableDkk;
    const annualNetVat = annual.totalNetVatDkk;
    const quarterlyEstVat = round2(Math.max(0, annualNetVat) / 4);
    const recommendedVatReserve = Math.max(
      periodNetVatPayable,
      Math.round(quarterlyEstVat)
    );
    const allocatedVat = workspace.vatReserveAllocatedDkk;
    const vatGap = round2(Math.max(0, recommendedVatReserve - allocatedVat));
    const vatCoverageVsRecommended =
      recommendedVatReserve > 0
        ? Math.min(100, (allocatedVat / recommendedVatReserve) * 100)
        : 100;

    const estTaxProvision = metrics.estimatedTaxProvisionDkk;
    const taxTagged = metrics.taxReserveTaggedDkk;
    const taxGap = round2(Math.max(0, estTaxProvision - taxTagged));
    const taxRatePct = Math.round(
      (workspace.taxRate > 0 ? workspace.taxRate : 0.22) * 100
    );

    const vatHealthy = vatGap <= 50;
    const taxHealthy = taxGap <= 500;

    if (vatGap > 50) {
      const basisText = da
        ? `Aktuel momskonto (${fmt(allocatedVat)}) ligger ${fmt(vatGap)} under anbefalet afdækning (salgsmoms ${fmt(metrics.outputVatDkk)} minus købsmoms ${fmt(metrics.inputVatDkk)}; kvartalsniveau ${fmt(quarterlyEstVat)}).`
        : `Current VAT account (${fmt(allocatedVat)}) is ${fmt(vatGap)} below recommended cover (output VAT ${fmt(metrics.outputVatDkk)} minus input VAT ${fmt(metrics.inputVatDkk)}; quarterly pace ${fmt(quarterlyEstVat)}).`;
      const calculationText = da
        ? `Nu: ${fmt(allocatedVat)} → +${fmt(vatGap)} → Ny: ${fmt(recommendedVatReserve)}`
        : `Now: ${fmt(allocatedVat)} → +${fmt(vatGap)} → New: ${fmt(recommendedVatReserve)}`;
      proposals.push({
        id: 'vat-reserve-topup',
        kind: 'vat_reserve_topup',
        itemName: da ? 'Øremærket momskonto' : 'Earmarked VAT reserve',
        title: da
          ? `Forhøj øremærket momskonto til ${fmt(recommendedVatReserve)}`
          : `Increase earmarked VAT reserve to ${fmt(recommendedVatReserve)}`,
        category: da ? 'Momsafregning (25%)' : 'Danish VAT (25%)',
        rationale: basisText,
        basis: basisText,
        calculation: calculationText,
        nextStep: getPracticalNextStep({
          title: 'Momskonto',
          category: 'Moms',
          kind: 'vat_reserve_topup',
          lang,
        }),
        currentMonthlyDkk: allocatedVat,
        proposedMonthlyDkk: recommendedVatReserve,
        monthlyImpactDkk: 0,
        annualImpactDkk: 0,
        targetValueDkk: recommendedVatReserve,
        priority: 'high',
      });
    }

    // If there's also a monthly deficit or tax reserve funding needed, suggest trims to fund reserves
    if (taxGap > 500 || annual.deficitMonthsCount > 0) {
      const targetFundMonthly = Math.max(1000, Math.round(taxGap / 3));
      const { proposals: cutIdeas } = buildSavingsProposals(
        workspace,
        targetFundMonthly,
        lang,
        currency,
        eurRate
      );
      proposals.push(...cutIdeas.slice(0, 2));
    }

    const headline =
      vatHealthy && taxHealthy
        ? da
          ? `Moms- og skattereserven ser realistisk og fuldt afdækket ud`
          : `Your Danish VAT and tax reserve looks realistic and well-funded`
        : da
        ? `Underdækning opdaget: ${
            !vatHealthy ? `momskonto mangler ${fmt(vatGap)}` : 'momskonto dækket'
          }${!taxHealthy ? ` · skattereserve mangler ca. ${fmt(taxGap)}` : ''}`
        : `Reserve gap detected: ${
            !vatHealthy ? `VAT account short by ${fmt(vatGap)}` : 'VAT covered'
          }${!taxHealthy ? ` · tax provision gap ~${fmt(taxGap)}` : ''}`;

    const summary = da
      ? `For "${workspace.workspaceName}" (${getModeLabel(workspace.mode, lang)}) er salgsmoms 25% opgjort til ${fmt(metrics.outputVatDkk)} og købsmoms til ${fmt(metrics.inputVatDkk)}, hvilket giver netto skyldig moms på ${fmt(periodNetVatPayable)} (og ${fmt(annualNetVat)} på helårsbasis i 12-mdr. budgettet${metrics.reverseChargeTotalDkk > 0 ? `, plus ${fmt(metrics.reverseChargeTotalDkk)} i EU Reverse Charge` : ''}). Din øremærkede momskonto dækker ${formatPercent(vatCoverageVsRecommended, 0, lang)} af behovet. Estimeret skattereserve (${taxRatePct}% af skattepligtigt resultat) er ${fmt(estTaxProvision)} mod ${fmt(taxTagged)} bogført som skattereserve.`
      : `For "${workspace.workspaceName}" (${getModeLabel(workspace.mode, lang)}), 25% output VAT is ${fmt(metrics.outputVatDkk)} against ${fmt(metrics.inputVatDkk)} input VAT, leaving ${fmt(periodNetVatPayable)} net VAT payable (${fmt(annualNetVat)} full-year in the 12-month plan${metrics.reverseChargeTotalDkk > 0 ? `, plus ${fmt(metrics.reverseChargeTotalDkk)} EU Reverse Charge volume` : ''}). Your earmarked VAT account covers ${formatPercent(vatCoverageVsRecommended, 0, lang)}. Estimated tax reserve (${taxRatePct}%) is ${fmt(estTaxProvision)} vs. ${fmt(taxTagged)} tagged to tax reserves.`;

    return {
      intent,
      headline,
      summary,
      keyMetrics: [
        {
          label: da ? 'Netto moms skyldig' : 'Net VAT payable',
          value: fmt(periodNetVatPayable),
          tone: periodNetVatPayable > allocatedVat ? 'warning' : 'default',
        },
        {
          label: da ? 'Momskonto dækning' : 'VAT reserve coverage',
          value: formatPercent(vatCoverageVsRecommended, 0, lang),
          tone: vatHealthy ? 'positive' : 'negative',
        },
        {
          label: da ? `Est. skat (${taxRatePct}%)` : `Est. tax (${taxRatePct}%)`,
          value: fmt(estTaxProvision),
          tone: taxHealthy ? 'default' : 'warning',
        },
        {
          label: da ? 'Årlig netto moms' : 'Annual net VAT',
          value: fmt(annualNetVat),
          tone: 'default',
        },
      ],
      proposals,
    };
  }

  // ------------------------------------------------------------------
  // INTENT 4: GENERAL BUDGET HEALTH DIAGNOSTIC
  // ------------------------------------------------------------------
  const proposals: AnalystProposal[] = [];

  if (annual.suggestionDiffersFromCurrent && annual.suggestedMonthlyTransferDkk > 0) {
    const diff = round2(
      annual.suggestedMonthlyTransferDkk - annual.currentAvgMonthlyTransferDkk
    );
    const unit = da ? '/md.' : '/mo';
    const diffText =
      diff >= 0
        ? `+${fmt(diff)}${unit}`
        : `-${fmt(Math.abs(diff))}${unit}`;
    const basisText = da
      ? `Udglatter spidsbelastningen i ${monthNames[annual.lowestMonthIndex]} (nuv. lavpunkt ${fmt(annual.minBalanceDkk)}) og fastholder målbufferen på ${fmt(workspace.annualPlan.targetReserveDkk)}.`
      : `Smooths the seasonal dip in ${monthNames[annual.lowestMonthIndex]} (current low ${fmt(annual.minBalanceDkk)}) and maintains your ${fmt(workspace.annualPlan.targetReserveDkk)} reserve.`;
    const calculationText = da
      ? `Nu: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → Ny: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`
      : `Now: ${fmt(annual.currentAvgMonthlyTransferDkk)}${unit} → ${diffText} → New: ${fmt(annual.suggestedMonthlyTransferDkk)}${unit}`;
    proposals.push({
      id: 'health-transfer',
      kind: 'transfer_update',
      itemName: da ? 'Månedlig overførsel' : 'Monthly transfer',
      title: da
        ? `Anvend foreslået overførsel på ${fmt(annual.suggestedMonthlyTransferDkk)}/md.`
        : `Apply suggested transfer of ${fmt(annual.suggestedMonthlyTransferDkk)}/mo`,
      category: da ? 'Saldooverførsel' : 'Balance transfer',
      rationale: basisText,
      basis: basisText,
      calculation: calculationText,
      nextStep: getPracticalNextStep({
        title: 'Overførsel',
        category: 'Saldooverførsel',
        kind: 'transfer_update',
        lang,
      }),
      currentMonthlyDkk: annual.currentAvgMonthlyTransferDkk,
      proposedMonthlyDkk: annual.suggestedMonthlyTransferDkk,
      monthlyImpactDkk: diff > 0 ? diff : 0,
      annualImpactDkk: diff > 0 ? round2(diff * 12) : 0,
      targetValueDkk: annual.suggestedMonthlyTransferDkk,
      priority: annual.deficitMonthsCount > 0 ? 'high' : 'medium',
    });
  }

  // Add top 3 concrete savings optimizations
  const { proposals: cutIdeas } = buildSavingsProposals(
    workspace,
    Math.max(1500, Math.round(annual.totalBudgetExpenseDkk * 0.008)),
    lang,
    currency,
    eurRate
  );
  proposals.push(...cutIdeas.slice(0, 3));

  const isHealthy = annual.deficitMonthsCount === 0 && annual.belowTargetMonthsCount === 0;
  const headline = da
    ? isHealthy
      ? `"${workspace.workspaceName}" balancerer gennem alle 12 måneder`
      : `"${workspace.workspaceName}" har ${annual.deficitMonthsCount > 0 ? `${annual.deficitMonthsCount} mdr. i underskud` : `${annual.belowTargetMonthsCount} mdr. under målbuffer`}`
    : isHealthy
    ? `"${workspace.workspaceName}" stays balanced across all 12 months`
    : `"${workspace.workspaceName}" has ${annual.deficitMonthsCount > 0 ? `${annual.deficitMonthsCount} deficit months` : `${annual.belowTargetMonthsCount} months below target reserve`}`;

  const summary = da
    ? `Årsindtægter er ${fmt(annual.totalIncomeDkk)} mod budgetudgifter på ${fmt(annual.totalBudgetExpenseDkk)} (slutsaldo i december: ${fmt(annual.yearEndBalanceDkk)}). Laveste saldo i året er ${fmt(annual.minBalanceDkk)} i ${monthNames[annual.lowestMonthIndex]}. Nedenfor er de vigtigste lokale optimeringsforslag, som du kan simulere før ændringer gemmes.`
    : `Annual income is ${fmt(annual.totalIncomeDkk)} against budgeted expenses of ${fmt(annual.totalBudgetExpenseDkk)} (December balance: ${fmt(annual.yearEndBalanceDkk)}). Your lowest monthly balance is ${fmt(annual.minBalanceDkk)} in ${monthNames[annual.lowestMonthIndex]}. Review and simulate the ranked adjustments below before applying any changes.`;

  return {
    intent,
    headline,
    summary,
    keyMetrics: [
      {
        label: da ? 'Slutsaldo (Dec)' : 'Year-end (Dec)',
        value: fmt(annual.yearEndBalanceDkk),
        tone: annual.yearEndBalanceDkk < 0 ? 'negative' : 'positive',
      },
      {
        label: da ? 'Laveste måned' : 'Lowest month',
        value: `${monthNames[annual.lowestMonthIndex].slice(0, 3)} · ${fmt(annual.minBalanceDkk)}`,
        tone:
          annual.minBalanceDkk < 0
            ? 'negative'
            : annual.minBalanceDkk < workspace.annualPlan.targetReserveDkk
            ? 'warning'
            : 'positive',
      },
      {
        label: da ? 'Foreslået overførsel' : 'Suggested transfer',
        value: fmt(annual.suggestedMonthlyTransferDkk),
        tone: 'default',
      },
      {
        label: da ? 'Årlige udgifter' : 'Annual expenses',
        value: fmt(annual.totalBudgetExpenseDkk),
        tone: 'default',
      },
    ],
    proposals,
  };
}

/**
 * Pure, non-destructive transformer: returns a cloned WorkspaceDataset with the selected
 * proposals applied. Used both for live Simulation Preview and for committing changes.
 */
export function applyAnalystProposalsToWorkspace(
  workspace: WorkspaceDataset,
  selectedProposals: AnalystProposal[]
): WorkspaceDataset {
  if (selectedProposals.length === 0) return workspace;

  let nextItems = workspace.annualPlan.items.map((item) => ({
    ...item,
    monthlyAmountsDkk: [...item.monthlyAmountsDkk],
  }));
  let nextTransfers = [...workspace.annualPlan.monthlyTransfersDkk];
  let nextSubscriptions = workspace.subscriptions.map((s) => ({ ...s }));
  let nextVatReserve = workspace.vatReserveAllocatedDkk;

  for (const proposal of selectedProposals) {
    if (proposal.kind === 'annual_item_cut' && proposal.targetId && proposal.cutRatio) {
      const factor = Math.max(0, 1 - proposal.cutRatio);
      nextItems = nextItems.map((it) => {
        if (it.id !== proposal.targetId) return it;
        return {
          ...it,
          monthlyAmountsDkk: it.monthlyAmountsDkk.map((amt) =>
            amt > 0 ? Math.max(0, Math.round(amt * factor)) : 0
          ),
        };
      });
    } else if (proposal.kind === 'subscription_pause' && proposal.targetId) {
      nextSubscriptions = nextSubscriptions.map((sub) =>
        sub.id === proposal.targetId ? { ...sub, active: false } : sub
      );
    } else if (
      proposal.kind === 'transfer_update' &&
      typeof proposal.targetValueDkk === 'number'
    ) {
      const val = Math.max(0, Math.round(proposal.targetValueDkk));
      nextTransfers = new Array<number>(12).fill(val);
    } else if (
      proposal.kind === 'vat_reserve_topup' &&
      typeof proposal.targetValueDkk === 'number'
    ) {
      nextVatReserve = Math.max(0, Math.round(proposal.targetValueDkk));
    }
  }

  return {
    ...workspace,
    vatReserveAllocatedDkk: nextVatReserve,
    subscriptions: nextSubscriptions,
    annualPlan: {
      ...workspace.annualPlan,
      monthlyTransfersDkk: nextTransfers,
      items: nextItems,
    },
  };
}

function captureSnapshot(workspace: WorkspaceDataset): SimulationSnapshot {
  const basis = getDefaultAnnualBasis(workspace);
  const annual = computeWorkspaceAnnualSummary(workspace, basis);
  const metrics = computeWorkspaceMetrics(workspace);

  return {
    avgMonthlyBalanceDkk: round2(annual.totalSaldoMaanedDkk / 12),
    yearEndBalanceDkk: annual.yearEndBalanceDkk,
    minBalanceDkk: annual.minBalanceDkk,
    intraMonthMinBalanceDkk: annual.intraMonthMinBalanceDkk,
    lowestMonthIndex: annual.lowestMonthIndex,
    deficitMonthsCount: annual.deficitMonthsCount,
    suggestedMonthlyTransferDkk: annual.suggestedMonthlyTransferDkk,
    totalAnnualExpensesDkk: annual.totalBudgetExpenseDkk,
    vatReserveAllocatedDkk: workspace.vatReserveAllocatedDkk,
    vatCoveragePct: metrics.vatCoveragePct,
    netVatPayableDkk: metrics.netVatPayableDkk,
  };
}

export function simulateAnalystProposals(
  workspace: WorkspaceDataset,
  selectedProposals: AnalystProposal[]
): SimulationPreview {
  const before = captureSnapshot(workspace);
  const simulatedWs = applyAnalystProposalsToWorkspace(workspace, selectedProposals);
  const after = captureSnapshot(simulatedWs);

  // Active subscriptions are already included in totalAnnualExpensesDkk
  const annualSavingsDkk = round2(
    Math.max(0, before.totalAnnualExpensesDkk - after.totalAnnualExpensesDkk)
  );
  const monthlySavingsDkk = round2(annualSavingsDkk / 12);

  return {
    before,
    after,
    monthlySavingsDkk,
    annualSavingsDkk,
    avgMonthlyBalanceDeltaDkk: round2(
      after.avgMonthlyBalanceDkk - before.avgMonthlyBalanceDkk
    ),
    yearEndDeltaDkk: round2(after.yearEndBalanceDkk - before.yearEndBalanceDkk),
    minBalanceDeltaDkk: round2(after.minBalanceDkk - before.minBalanceDkk),
    transferDeltaDkk: round2(
      after.suggestedMonthlyTransferDkk - before.suggestedMonthlyTransferDkk
    ),
    selectedCount: selectedProposals.length,
  };
}

/**
 * Builds a concise, fact-locked summary of the active budget AND the exact pre-calculated
 * proposals for optional local-only WebLLM (WebGPU) or local Ollama inference.
 * Never sent to any external server.
 */
export function buildCompactBudgetContextForLlm(
  workspace: WorkspaceDataset,
  lang: LanguageCode,
  currency: CurrencyCode,
  eurRate: number,
  analysis?: LocalAnalysisResult
): string {
  const da = lang === 'da';
  const basis = getDefaultAnnualBasis(workspace);
  const annual = computeWorkspaceAnnualSummary(workspace, basis);
  const vatEnabled = isVatAndTaxEnabled(workspace);
  const monthNames = getMonthFullNames(lang);

  const fmt = (valDkk: number) =>
    formatMoney(valDkk, currency, { eurRate, decimals: 0 });
  const unit = da ? '/md.' : '/mo';
  const yrUnit = da ? '/år' : '/yr';

  const lines: string[] = [
    da
      ? `BUDGET: ${workspace.workspaceName} (${getModeLabel(workspace.mode, lang)}, ${workspace.annualPlan.year})`
      : `BUDGET: ${workspace.workspaceName} (${getModeLabel(workspace.mode, lang)}, ${workspace.annualPlan.year})`,
    da
      ? `NØGLETAL: Årsindtægt ${fmt(annual.totalIncomeDkk)}, årsudgifter ${fmt(annual.totalBudgetExpenseDkk)}, slutsaldo dec. ${fmt(annual.yearEndBalanceDkk)}, laveste saldo ${fmt(annual.minBalanceDkk)} (${monthNames[annual.lowestMonthIndex]}).`
      : `KEY TOTALS: Annual income ${fmt(annual.totalIncomeDkk)}, annual expenses ${fmt(annual.totalBudgetExpenseDkk)}, Dec balance ${fmt(annual.yearEndBalanceDkk)}, lowest balance ${fmt(annual.minBalanceDkk)} (${monthNames[annual.lowestMonthIndex]}).`,
  ];

  if (analysis) {
    lines.push(
      da
        ? `BEREGNET KONKLUSION: ${analysis.headline}`
        : `VERIFIED HEADLINE: ${analysis.headline}`
    );

    if (typeof analysis.savingsTargetDkk === 'number' && typeof analysis.achievedMonthlySavingsDkk === 'number') {
      lines.push(
        da
          ? `SPAREMÅL: ${fmt(analysis.savingsTargetDkk)}${unit} | FUNDET BESPARELSE: ${fmt(analysis.achievedMonthlySavingsDkk)}${unit} (${fmt(analysis.achievedMonthlySavingsDkk * 12)}${yrUnit})`
          : `SAVINGS TARGET: ${fmt(analysis.savingsTargetDkk)}${unit} | IDENTIFIED SAVINGS: ${fmt(analysis.achievedMonthlySavingsDkk)}${unit} (${fmt(analysis.achievedMonthlySavingsDkk * 12)}${yrUnit})`
      );
    }

    if (analysis.proposals.length > 0) {
      lines.push(
        da
          ? 'VERIFICEREDE FORSLAG (BRUG KUN DISSE TAL):'
          : 'VERIFIED PROPOSALS (USE ONLY THESE NUMBERS):'
      );
      for (const [idx, prop] of analysis.proposals.slice(0, 6).entries()) {
        const name = prop.itemName ?? prop.title;
        const pctStr =
          typeof prop.cutRatio === 'number'
            ? `-${Math.round(prop.cutRatio * 100)}%`
            : prop.kind === 'transfer_update'
            ? da
              ? 'justering'
              : 'adjustment'
            : da
            ? 'afdækning'
            : 'reserve';
        const savingsStr =
          prop.monthlyImpactDkk > 0
            ? da
              ? `sparer ${fmt(prop.monthlyImpactDkk)}${unit} (${fmt(prop.annualImpactDkk)}${yrUnit})`
              : `saves ${fmt(prop.monthlyImpactDkk)}${unit} (${fmt(prop.annualImpactDkk)}${yrUnit})`
            : da
            ? `nyt niveau ${fmt(prop.proposedMonthlyDkk)}`
            : `new level ${fmt(prop.proposedMonthlyDkk)}`;
        lines.push(
          `${idx + 1}. ${name} (${prop.category}): ${da ? 'nu' : 'now'} ${fmt(prop.currentMonthlyDkk)}${unit}, ${pctStr}, ${savingsStr}.`
        );
      }
    }
  } else if (vatEnabled) {
    const metrics = computeWorkspaceMetrics(workspace);
    lines.push(
      da
        ? `MOMS (25%): Netto skyldig moms ${fmt(metrics.netVatPayableDkk)}, øremærket momskonto ${fmt(workspace.vatReserveAllocatedDkk)}.`
        : `VAT (25%): Net VAT payable ${fmt(metrics.netVatPayableDkk)}, earmarked VAT account ${fmt(workspace.vatReserveAllocatedDkk)}.`
    );
  }

  return lines.join('\n');
}
