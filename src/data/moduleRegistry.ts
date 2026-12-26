import { LanguageCode, ModuleDefinition, ModuleTier } from '../types/budget';

export interface LocalizedTierMeta {
  id: ModuleTier;
  labelDa: string;
  labelEn: string;
  descriptionDa: string;
  descriptionEn: string;
}

export interface LocalizedModuleDefinition extends ModuleDefinition {
  titleDa: string;
  descriptionDa: string;
  usageGuideDa: string;
  usageGuideEn: string;
}

export const MODULE_TIER_META: LocalizedTierMeta[] = [
  {
    id: 'core',
    labelDa: 'Basismoduler (Start enkelt)',
    labelEn: 'Core Modules (Start Simple)',
    descriptionDa: 'De vigtigste budgetmoduler til indtægter, udgifter, saldooverførsel og opsparing.',
    descriptionEn: 'Essential budget modules for income, expenses, balance transfers, and savings.',
  },
  {
    id: 'growth',
    labelDa: 'Udvidelsesmoduler (Mere overblik)',
    labelEn: 'Extension Modules (Deeper Insight)',
    descriptionDa: 'Tilføj flere moduler, når du vil følge nøgletal, faste vs. variable udgifter, posteringer og abonnementer.',
    descriptionEn: 'Add extra modules when you want KPIs, fixed vs. variable splits, ledger entries, and subscriptions.',
  },
  {
    id: 'smb',
    labelDa: 'Virksomheds- & Momsmoduler (Avanceret)',
    labelEn: 'Business & VAT Modules (Advanced)',
    descriptionDa: 'Skalér til virksomhed med runway, afdelinger, debitorer/kreditorer, P&L og løn.',
    descriptionEn: 'Scale up for business with runway, departments, AP/AR, P&L, and payroll.',
  },
];

export const MODULE_REGISTRY: LocalizedModuleDefinition[] = [
  // Core Modules
  {
    id: 'annual-matrix',
    title: '12-Month Budget Matrix',
    titleDa: '12-Måneders Budgetmatrix',
    description: 'Interactive Jan–Dec + Full Year table with inline editing, simplified or full view, and running balance rows.',
    descriptionDa: 'Samlet 12-måneders tabel for dine indtægter og udgifter med klik-redigering og løbende saldo.',
    usageGuideDa:
      'Brug matricen som budgettets samlede motor. Skift mellem "Simplificeret" for et klart overblik og "Fuld 12 mdr." for at klikke og rette enkelte måneder direkte. Aktive abonnementer og daterede posteringer regnes automatisk med i de relevante måneder.',
    usageGuideEn:
      'Use the matrix as the central engine of your budget. Switch between "Simplified" for a clear overview and "Full 12 mo" to click and edit individual months directly. Active subscriptions and dated ledger entries automatically roll up into the matching months.',
    defaultSpan: 12,
    allowedSpans: [6, 12],
    tier: 'core',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'transfer-advisor',
    title: 'Balance & Transfer Advisor',
    titleDa: 'Saldooverførsel & Forslag',
    description: 'Year-round balance check, dip alerts, and plain-language starting balance vs. monthly transfer options.',
    descriptionDa: 'Tjekker om kontoen holder plus hele året — med forslag til startsaldo eller fast månedlig overførsel.',
    usageGuideDa:
      'Overvåger kontoens saldo gennem alle 12 måneder ud fra dine budgetposter, aktive abonnementer og posteringer. Hvis en dyr regning eller kvartalsbetaling giver minus, viser modulet konkrete forslag til startsaldo eller fast månedlig overførsel, som kan anvendes med ét klik.',
    usageGuideEn:
      'Monitors your running balance across all 12 months using your budget lines, active subscriptions, and ledger entries. If a large or quarterly bill causes a dip below zero, it suggests a one-time starting balance or fixed monthly transfer you can apply in one click.',
    defaultSpan: 12,
    allowedSpans: [6, 12],
    tier: 'core',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'vat-reserve',
    title: 'Danish VAT & Tax Reserve',
    titleDa: 'Moms- & Skattereserve (DK)',
    description: '25% Danish VAT reconciliation (output vs. input), EU reverse charge, and estimated tax reserve.',
    descriptionDa: '25% dansk momsafregning (salgs- og købsmoms), EU reverse charge og estimeret skattereserve.',
    usageGuideDa:
      'Sammenholder din udgående salgsmoms og indgående købsmoms (25% dansk moms samt EU reverse charge) på tværs af posteringer og faste udgifter. Brug modulet til at se, om du skal betale moms eller har moms til gode ved næste frist.',
    usageGuideEn:
      'Reconciles output sales VAT and input purchase VAT (25% Danish VAT plus EU reverse charge) across ledger entries and recurring expenses. Use it to check whether you owe VAT or have a receivable before your next filing due date.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'core',
    recommendedModes: ['smb'],
  },
  {
    id: 'cashflow-chart',
    title: 'Income vs. Expense Chart',
    titleDa: 'Indtægt vs. Udgift Diagram',
    description: '12-month visual breakdown comparing monthly income, transfers, and budgeted expenses.',
    descriptionDa: 'Visuelt 12-måneders overblik der sammenligner månedlige indtægter, overførsler og udgifter.',
    usageGuideDa:
      'Giver et hurtigt visuelt billede af, hvilke måneder der har højere udgifter eller overskud gennem året. Grafen afspejler automatisk ændringer fra 12-måneders matricen, aktive abonnementer og daterede posteringer.',
    usageGuideEn:
      'Provides a quick visual comparison of peak expense months and surpluses across the year. The chart automatically stays synced with the 12-month matrix, active subscriptions, and dated ledger entries.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'core',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'savings-goals',
    title: 'Savings Goals & Buffer',
    titleDa: 'Opsparingsmål & Buffer',
    description: 'Emergency buffers, investment accounts, and sinking funds with inline balance and target edits.',
    descriptionDa: 'Nødopsparing, ferie og målrettede reserver — justér saldo, mål og månedligt beløb direkte.',
    usageGuideDa:
      'Opret separate mål til f.eks. nødopsparing, ferie eller indskud. Månedlige indskud regnes automatisk med under Opsparing i 12-Måneders Budgetmatricen og Saldooverførsel & Forslag.',
    usageGuideEn:
      'Create dedicated goals for emergency buffers, travel, or major purchases. Monthly contributions automatically sync into the Savings section of the 12-Month Budget Matrix and Balance Advisor.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'core',
    recommendedModes: ['personal'],
  },

  // Extension Modules
  {
    id: 'kpi-strip',
    title: 'Net Cashflow KPI',
    titleDa: 'Nøgletal & Cashflow',
    description: 'Headline cashflow, income, outflow, and savings or runway metrics.',
    descriptionDa: 'Overordnede nøgletal for indtægt, udgifter, netto cashflow og buffer.',
    usageGuideDa:
      'Samler budgettets vigtigste nøgletal i ét samlet overblik, så du hurtigt kan aflæse samlet indtægt, samlede udgifter (inkl. aktive abonnementer), netto cashflow og buffer.',
    usageGuideEn:
      'Summarizes your core financial metrics in one glance so you can quickly track total income, total expenses (including active subscriptions), net cashflow, and cash buffer.',
    defaultSpan: 12,
    allowedSpans: [6, 12],
    tier: 'growth',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'budget-allocation',
    title: 'Fixed vs. Variable Expenses',
    titleDa: 'Faste vs. Variable Udgifter',
    description: 'Grouped fixed and variable cost limits with inline cap editing.',
    descriptionDa: 'Opdeling af faste og variable udgiftsrammer med inline-redigering.',
    usageGuideDa:
      'Sammenligner dine månedlige udgiftsrammer mod faktisk forbrug fordelt på faste og variable kategorier. Klik på en budgetramme for at stramme eller udvide loftet.',
    usageGuideEn:
      'Compares monthly category limits against actual spend across fixed and variable groups. Click any budget limit inline to tighten or raise your cap.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'growth',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'transactions',
    title: 'Budget Entries & Transactions',
    titleDa: 'Posteringer & Budgetlinjer',
    description: 'Dated one-off transactions and imported CSV bank lines — automatically rolled into the 12-month matrix.',
    descriptionDa: 'Enkeltstående daterede posteringer og importerede CSV-banklinjer — indgår automatisk i 12-mdr. matricen.',
    usageGuideDa:
      'Bruges til enkeltstående daterede posteringer, engangsudgifter/-indtægter og importerede CSV-banklinjer. Hver indtægt eller udgift du tilføjer her, regnes automatisk med i den tilhørende måned i 12-Måneders Budgetmatricen og i Saldooverførsel & Forslag.',
    usageGuideEn:
      'Use this module for individual dated transactions, one-off income or expenses, and imported CSV bank lines. Every income or expense entry added here automatically rolls up into its matching month in the 12-Month Budget Matrix and Balance Advisor.',
    defaultSpan: 12,
    allowedSpans: [6, 12],
    tier: 'growth',
    recommendedModes: ['personal', 'smb'],
  },
  {
    id: 'quarterly-projection',
    title: 'Quarterly Projection',
    titleDa: 'Kvartalsprognose',
    description: 'Q1–Q4 revenue, expense, and net profit forecast with click-to-edit targets.',
    descriptionDa: 'Q1–Q4 prognose for omsætning, udgifter og resultat med klik-redigering.',
    usageGuideDa:
      'Planlæg forventet omsætning og omkostninger pr. kvartal (Q1–Q4). Klik på et tal for at justere målsætningen og se den forventede årsudvikling med det samme.',
    usageGuideEn:
      'Plan expected revenue and expenses per quarter (Q1–Q4). Click any figure to adjust targets and immediately see the projected annual profit.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
  {
    id: 'subscription-audit',
    title: 'Subscriptions & Recurring Agreements',
    titleDa: 'Abonnementer & Faste Aftaler',
    description: 'Active subscriptions automatically accumulate into the 12-month matrix — toggle off for instant what-if savings.',
    descriptionDa: 'Aktive abonnementer indgår automatisk i 12-mdr. matricen — slå til/fra for øjeblikkelig besparelsestest.',
    usageGuideDa:
      'Hold styr på faste abonnementer som f.eks. mobil, streaming, brilleabonnement eller software. Alle aktive poster regnes automatisk med i 12-Måneders Budgetmatricen og Saldooverførsel & Forslag — slå et abonnement fra for straks at teste, hvad en opsigelse sparer over året.',
    usageGuideEn:
      'Track recurring agreements like mobile plans, streaming, eyewear plans, or SaaS tools. Every active subscription automatically accumulates into the 12-Month Budget Matrix and Balance Advisor — toggle any item off to test immediate annual what-if savings.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'growth',
    recommendedModes: ['personal', 'smb'],
  },

  // SMB / Company Modules
  {
    id: 'runway-simulator',
    title: 'Cash Runway & Burn Rate',
    titleDa: 'Likviditet & Runway',
    description: 'Liquid cash balance, monthly net burn, and local scenario stress-testing.',
    descriptionDa: 'Likvid beholdning, månedligt burn og lokal scenariesimulering.',
    usageGuideDa:
      'Viser hvor mange måneder virksomhedens likvide beholdning rækker ved nuværende månedlige omkostninger. Justér omsætnings- eller omkostningsændringer for at stressteste scenarier lokalt.',
    usageGuideEn:
      'Shows how many months your liquid cash covers at the current monthly net burn. Adjust revenue or cost sliders to stress-test scenarios locally.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
  {
    id: 'department-costs',
    title: 'Department Cost Breakdown',
    titleDa: 'Afdelingsbudgetter',
    description: 'Monthly spend and budget variance across Engineering, Design, Sales, and Ops.',
    descriptionDa: 'Månedligt forbrug og afvigelse på tværs af virksomhedens afdelinger.',
    usageGuideDa:
      'Følg månedligt budget og faktisk forbrug for hver afdeling i virksomheden. Hjælper med hurtigt at spotte afvigelser på tværs af teams.',
    usageGuideEn:
      'Track monthly budget and actual spend per department. Quickly spot budget variances across teams and cost centers.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
  {
    id: 'ap-ar-summary',
    title: 'Accounts Payable / Receivable',
    titleDa: 'Debitorer & Kreditorer (AR/AP)',
    description: 'Track open customer invoices (AR) and vendor bills (AP) with due dates.',
    descriptionDa: 'Følg åbne kundefakturaer og leverandørregninger med forfaldsdatoer.',
    usageGuideDa:
      'Samler åbne kundefakturaer (tilgodehavender) og leverandørregninger (skyldige beløb) med forfaldsdatoer, så du kan planlægge kortfristet likviditet.',
    usageGuideEn:
      'Tracks open customer invoices (receivables) and vendor bills (payables) with due dates so you can plan short-term liquidity accurately.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
  {
    id: 'pnl-statement',
    title: 'Profit & Loss (P&L) Statement',
    titleDa: 'Resultatopgørelse (P&L)',
    description: 'Structured monthly income statement from revenue and COGS to EBITDA and net profit.',
    descriptionDa: 'Struktureret resultatopgørelse fra omsætning og vareforbrug til EBITDA og resultat.',
    usageGuideDa:
      'Beregner en samlet månedlig resultatopgørelse fra omsætning og direkte omkostninger til dækningsbidrag, EBITDA og estimeret resultat efter skat.',
    usageGuideEn:
      'Computes a structured monthly income statement from revenue and COGS through gross margin, EBITDA, and estimated net profit after tax.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
  {
    id: 'payroll',
    title: 'Payroll & Team Costs',
    titleDa: 'Løn & Medarbejderomkostninger',
    description: 'Itemized FTE salaries, employer pension, and statutory pension/holiday pay.',
    descriptionDa: 'Specificerede lønninger, arbejdsgiverpension samt ATP og feriepenge.',
    usageGuideDa:
      'Specificerer lønninger, arbejdsgiverbetalt pension og lovpligtige bidrag pr. medarbejder. Samlet lønomkostning indgår automatisk i nøgletal, runway og resultatopgørelse.',
    usageGuideEn:
      'Itemizes gross salaries, employer pension, and statutory payroll costs per team member. Total payroll automatically feeds into KPIs, runway, and P&L.',
    defaultSpan: 6,
    allowedSpans: [6, 12],
    tier: 'smb',
    recommendedModes: ['smb'],
  },
];

export function getModuleDefinition(id: string): LocalizedModuleDefinition | undefined {
  return MODULE_REGISTRY.find((m) => m.id === id);
}

export function getLocalizedModuleTitle(
  def: LocalizedModuleDefinition,
  lang: LanguageCode
): string {
  return lang === 'da' ? def.titleDa : def.title;
}

export function getLocalizedModuleDescription(
  def: LocalizedModuleDefinition,
  lang: LanguageCode
): string {
  return lang === 'da' ? def.descriptionDa : def.description;
}

export function getLocalizedModuleGuide(
  def: LocalizedModuleDefinition,
  lang: LanguageCode
): string {
  return lang === 'da' ? def.usageGuideDa : def.usageGuideEn;
}
