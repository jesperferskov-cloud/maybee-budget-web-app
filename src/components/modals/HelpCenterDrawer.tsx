import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import { LanguageCode } from '../../types/budget';
import { t } from '../../utils/i18n';

export type HelpTopicCategory = 'all' | 'data' | 'security' | 'workflow';

export type HelpSettingsSectionTarget =
  | 'security'
  | 'business'
  | 'archive'
  | 'language';

export interface HelpCenterDrawerProps {
  isOpen: boolean;
  language: LanguageCode;
  hasAnyBudget: boolean;
  hasActiveUnlockedBudget: boolean;
  isOverviewView: boolean;
  onClose: () => void;
  onOpenSecuritySettings: () => void;
  onOpenSettingsSection: (section: HelpSettingsSectionTarget) => void;
  onOpenDataVault: () => void;
  onOpenExport: () => void;
  onOpenLocalAiSetup: () => void;
  onOpenImportCsv: () => void;
  onOpenAddModule: () => void;
  onGoToOverview: () => void;
}

interface HelpCardAction {
  id: string;
  labelDa: string;
  labelEn: string;
  primary?: boolean;
  onTrigger: () => void;
}

interface HelpCardItem {
  id: string;
  indexLabel: string;
  category: Exclude<HelpTopicCategory, 'all'>;
  categoryLabelDa: string;
  categoryLabelEn: string;
  titleDa: string;
  titleEn: string;
  bodyDa: string;
  bodyEn: string;
  actions: HelpCardAction[];
}

export const HelpCenterDrawer: React.FC<HelpCenterDrawerProps> = ({
  isOpen,
  language,
  hasAnyBudget,
  hasActiveUnlockedBudget,
  isOverviewView,
  onClose,
  onOpenSecuritySettings,
  onOpenSettingsSection,
  onOpenDataVault,
  onOpenExport,
  onOpenLocalAiSetup,
  onOpenImportCsv,
  onOpenAddModule,
  onGoToOverview,
}) => {
  const da = language === 'da';
  const [activeCategory, setActiveCategory] = useState<HelpTopicCategory>('all');
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const runDeepLink = (action: () => void) => {
    onClose();
    action();
  };

  const cards: HelpCardItem[] = useMemo(
    () => [
      {
        id: 'export-backup',
        indexLabel: '01',
        category: 'data',
        categoryLabelDa: 'Backup & data',
        categoryLabelEn: 'Backup & data',
        titleDa: 'Eksport & backup (.json)',
        titleEn: 'Export & backup (.json)',
        bodyDa:
          'En komplet .json-backup i Data & Backup gemmer alle budgetter, moduler og indstillinger lokalt. CSV, Excel og PDF er til rapportering og deling, og eksempel-CSV-filer findes direkte inde i appen.',
        bodyEn:
          'A complete .json backup in Data & Backup saves all budgets, modules, and preferences locally. CSV, Excel, and PDF exports are for reporting and sharing, and sample CSV files live inside the app.',
        actions: [
          {
            id: 'open-data-vault',
            labelDa: 'Åbn Data & Backup',
            labelEn: 'Open Data & Backup',
            primary: true,
            onTrigger: () => runDeepLink(onOpenDataVault),
          },
          ...(hasAnyBudget
            ? [
                {
                  id: 'open-export',
                  labelDa: 'Eksportér CSV / Excel / PDF',
                  labelEn: 'Export CSV / Excel / PDF',
                  onTrigger: () => runDeepLink(onOpenExport),
                },
              ]
            : []),
        ],
      },
      {
        id: 'totp-2fa',
        indexLabel: '02',
        category: 'security',
        categoryLabelDa: 'Sikkerhed',
        categoryLabelEn: 'Security',
        titleDa: 'Tofaktor-godkendelse (2FA / TOTP)',
        titleEn: 'Two-factor authentication (2FA / TOTP)',
        bodyDa:
          'Aktivér app-adgangskode og TOTP i Indstillinger → Sikkerhed med din egen authenticator-app, og gem engangs-gendannelseskoder et sikkert sted. Beskyttede budgetter låses automatisk igen, når du forlader budgettet.',
        bodyEn:
          'Enable an app passcode and TOTP in Settings → Security with your own authenticator app, and save your one-time recovery codes safely. Protected budgets automatically re-lock when you leave the budget.',
        actions: [
          {
            id: 'open-security',
            labelDa: 'Åbn Sikkerhedsindstillinger',
            labelEn: 'Open Security settings',
            primary: true,
            onTrigger: () => runDeepLink(onOpenSecuritySettings),
          },
        ],
      },
      {
        id: 'local-ai-ollama',
        indexLabel: '03',
        category: 'workflow',
        categoryLabelDa: 'Budget & AI',
        categoryLabelEn: 'Budget & AI',
        titleDa: 'Lokal AI & Ollama',
        titleEn: 'Local AI & Ollama',
        bodyDa:
          'Budgetassistenten bruger som standard øjeblikkelig lokal beregning uden download eller ekstern server. Valgfri lokal sprogmodel (WebGPU eller Ollama på localhost) opsættes separat i AI-indstillingerne — adskilt fra selve chatten.',
        bodyEn:
          'By default, the Budget Assistant uses instant local math with zero downloads or external servers. Optional on-device models (WebGPU or local Ollama on localhost) are configured in AI Settings — separate from the main chat.',
        actions: hasActiveUnlockedBudget
          ? [
              {
                id: 'open-ai-settings',
                labelDa: 'Åbn AI-indstillinger',
                labelEn: 'Open AI settings',
                primary: true,
                onTrigger: () => runDeepLink(onOpenLocalAiSetup),
              },
            ]
          : [
              {
                id: 'open-overview-for-ai',
                labelDa: isOverviewView
                  ? 'Åbn et budget for AI-opsætning'
                  : 'Gå til Overblik for AI-opsætning',
                labelEn: isOverviewView
                  ? 'Open a budget for AI setup'
                  : 'Go to Overview for AI setup',
                onTrigger: () => runDeepLink(onGoToOverview),
              },
            ],
      },
      {
        id: 'local-first-origin',
        indexLabel: '04',
        category: 'data',
        categoryLabelDa: 'Backup & data',
        categoryLabelEn: 'Backup & data',
        titleDa: 'Lokal-first & domæne-origin',
        titleEn: 'Local-first & domain origin',
        bodyDa:
          'IndexedDB og localStorage bliver på din enhed uden konto eller skysynkronisering. Da browserlagring er bundet til domæne-origin, bør du altid eksportere en .json-backup, før du skifter domæne, browser eller enhed.',
        bodyEn:
          'IndexedDB and localStorage stay on your device with no account or cloud sync. Because browser storage is isolated by domain origin, always export a .json backup before switching domains, browsers, or devices.',
        actions: [
          {
            id: 'backup-before-switch',
            labelDa: 'Hent .json-backup',
            labelEn: 'Export .json backup',
            onTrigger: () => runDeepLink(onOpenDataVault),
          },
        ],
      },
      {
        id: 'business-budget-notes',
        indexLabel: '05',
        category: 'workflow',
        categoryLabelDa: 'Budget & AI',
        categoryLabelEn: 'Budget & AI',
        titleDa: 'Virksomhedsbudget i Budgetnoter',
        titleEn: 'Business budgets in Budget notes',
        bodyDa:
          'Virksomheds-, 25% moms- og driftskontekst holdes adskilt fra Privat-budgetter og aktiveres via tilvalg. Brug Budgetnoter og tilvalgsflowet for Virksomhedsspor, så erhvervskontekst aldrig blandes med privatøkonomien.',
        bodyEn:
          'Business, 25% VAT, and operating context are kept strictly separate from Personal budgets and enabled via opt-in flows. Use Budget notes and the Business track opt-in to keep company details distinct from household finances.',
        actions: [
          {
            id: 'open-business-settings',
            labelDa: 'Åbn Virksomhedsspor i Indstillinger',
            labelEn: 'Open Business track in Settings',
            onTrigger: () =>
              runDeepLink(() => onOpenSettingsSection('business')),
          },
        ],
      },
      {
        id: 'csv-import-demo',
        indexLabel: '06',
        category: 'data',
        categoryLabelDa: 'Backup & data',
        categoryLabelEn: 'Backup & data',
        titleDa: 'Importér CSV & eksempeldata',
        titleEn: 'Import CSV & sample files',
        bodyDa:
          'Indlæs bank-CSV direkte ind i dit budget uden manuel indtastning. Test- og eksempel-CSV-filer samt et separat demobudget ligger indbygget i appen, så du kan afprøve funktioner uden at røre dine egne tal.',
        bodyEn:
          'Import bank CSV files straight into your budget without manual typing. Built-in sample CSV files and a separate demo budget live inside the app so you can test workflows without touching your own figures.',
        actions: hasActiveUnlockedBudget
          ? [
              {
                id: 'open-import-csv',
                labelDa: 'Åbn Importér CSV',
                labelEn: 'Open Import CSV',
                onTrigger: () => runDeepLink(onOpenImportCsv),
              },
            ]
          : [
              {
                id: 'open-overview-demo',
                labelDa: 'Gå til Overblik (Eksempel-CSV)',
                labelEn: 'Go to Overview (Sample CSV)',
                onTrigger: () => runDeepLink(onGoToOverview),
              },
            ],
      },
      {
        id: 'matrix-modules',
        indexLabel: '07',
        category: 'workflow',
        categoryLabelDa: 'Budget & AI',
        categoryLabelEn: 'Budget & AI',
        titleDa: '12-måneders matrix & budgetmoduler',
        titleEn: '12-month matrix & budget modules',
        bodyDa:
          'Klik direkte på månedsceller for at rette beløb, og brug Saldooverførsel til at opdage måneder med termins- eller sæsondyk. Ekstra moduler som opsparingsmål og abonnementer synkroniseres løbende med matricen.',
        bodyEn:
          'Click any monthly cell to edit amounts inline, and use the Balance Advisor to spot seasonal or quarterly dips. Additional modules like savings goals and subscriptions stay synced live with the matrix.',
        actions: hasActiveUnlockedBudget
          ? [
              {
                id: 'open-modules',
                labelDa: 'Åbn Budgetmoduler',
                labelEn: 'Open Budget Modules',
                onTrigger: () => runDeepLink(onOpenAddModule),
              },
            ]
          : [],
      },
      {
        id: 'archive-budget-locks',
        indexLabel: '08',
        category: 'security',
        categoryLabelDa: 'Sikkerhed',
        categoryLabelEn: 'Security',
        titleDa: 'Budgetarkiv & adgangskode pr. budget',
        titleEn: 'Budget archive & per-budget locks',
        bodyDa:
          'Udvalgte budgetter kan krypteres lokalt med egen adgangskode (AES-256-GCM) og låses automatisk ved skift, inaktivitet eller lukning. Arkivér afsluttede år i Indstillinger for at holde overblikket roligt.',
        bodyEn:
          'Selected budgets can be locally encrypted with their own password (AES-256-GCM) and auto-lock on switch, inactivity, or exit. Archive completed years in Settings to keep your overview uncluttered.',
        actions: [
          {
            id: 'open-archive-settings',
            labelDa: 'Åbn Arkiv & beskyttelse',
            labelEn: 'Open Archive & locks',
            onTrigger: () =>
              runDeepLink(() => onOpenSettingsSection('archive')),
          },
        ],
      },
      {
        id: 'language-currency',
        indexLabel: '09',
        category: 'workflow',
        categoryLabelDa: 'Budget & AI',
        categoryLabelEn: 'Budget & AI',
        titleDa: 'Sprog (DA/EN) & standardvaluta',
        titleEn: 'Language (DA/EN) & default currency',
        bodyDa:
          'Skift når som helst mellem Dansk og English samt DKK (kr.) og EUR (€) — alle gemte budgetter omregnes automatisk med ECB-referencekurs uden at ændre dine indtastede grundtal.',
        bodyEn:
          'Switch anytime between Dansk and English as well as DKK (kr.) and EUR (€) — saved budgets convert automatically using the ECB reference rate without altering your underlying entries.',
        actions: [
          {
            id: 'open-language-settings',
            labelDa: 'Åbn Sprog & valuta',
            labelEn: 'Open Language & currency',
            onTrigger: () =>
              runDeepLink(() => onOpenSettingsSection('language')),
          },
        ],
      },
    ],
    [
      hasAnyBudget,
      hasActiveUnlockedBudget,
      isOverviewView,
      onClose,
      onOpenDataVault,
      onOpenExport,
      onOpenSecuritySettings,
      onOpenLocalAiSetup,
      onOpenSettingsSection,
      onOpenImportCsv,
      onOpenAddModule,
      onGoToOverview,
    ]
  );

  const categoryCounts = useMemo(() => {
    const counts = { all: cards.length, data: 0, security: 0, workflow: 0 };
    for (const card of cards) {
      counts[card.category] += 1;
    }
    return counts;
  }, [cards]);

  const visibleCards = useMemo(
    () =>
      activeCategory === 'all'
        ? cards
        : cards.filter((card) => card.category === activeCategory),
    [cards, activeCategory]
  );

  const handleSelectCategory = (category: HelpTopicCategory) => {
    setActiveCategory(category);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0F172A]/30 dark:bg-black/55"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[460px] bg-[#FFFFFF] dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1E293B] h-full flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <HelpCircle
                      aria-hidden="true"
                      className="w-4 h-4 text-[#0F172A] dark:text-[#F1F5F9] shrink-0"
                    />
                    <h2
                      id="help-drawer-title"
                      className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]"
                    >
                      {da ? 'Hjælp' : 'Help'}
                    </h2>
                  </div>
                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                    {da
                      ? 'Korte svar om backup, sikkerhed, lokal AI og adskilte budgetter.'
                      : 'Short answers on backup, security, local AI, and separated budgets.'}
                  </p>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label={da ? 'Luk hjælp' : 'Close help'}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Topic Filter (Interactive segmented control, zero search bloat) */}
              <div
                role="tablist"
                aria-label={da ? 'Filtrér emner' : 'Filter topics'}
                className="grid grid-cols-4 gap-1 p-0.5 bg-[#EDF1F5] dark:bg-[#0F172A] border border-[#DFE5EC] dark:border-[#1E293B] rounded-md text-[11px]"
              >
                {(
                  [
                    {
                      id: 'all' as const,
                      label: da ? 'Alle' : 'All',
                      count: categoryCounts.all,
                    },
                    {
                      id: 'data' as const,
                      label: da ? 'Backup' : 'Backup',
                      count: categoryCounts.data,
                    },
                    {
                      id: 'security' as const,
                      label: da ? 'Sikkerhed' : 'Security',
                      count: categoryCounts.security,
                    },
                    {
                      id: 'workflow' as const,
                      label: da ? 'Budget & AI' : 'Budget & AI',
                      count: categoryCounts.workflow,
                    },
                  ] as const
                ).map((tab) => {
                  const active = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectCategory(tab.id)}
                      className={`h-7 px-1.5 rounded font-medium transition-colors whitespace-nowrap truncate tabular ${
                        active
                          ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                      }`}
                    >
                      <span>{tab.label}</span>{' '}
                      <span className="text-[#94A3B8] dark:text-[#64748B] font-normal">
                        ({tab.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Curated Task-Oriented Cards */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-[#F8FAFC] dark:bg-[#0B1120]"
            >
              {visibleCards.map((card) => (
                <article
                  key={card.id}
                  className="p-4 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                      <span className="font-mono font-medium text-[#475569] dark:text-[#94A3B8]">
                        {card.indexLabel}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                        ·
                      </span>
                      <span>
                        {da ? card.categoryLabelDa : card.categoryLabelEn}
                      </span>
                    </div>
                    <h3 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                      {da ? card.titleDa : card.titleEn}
                    </h3>
                  </div>

                  <p className="text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                    {da ? card.bodyDa : card.bodyEn}
                  </p>

                  {card.actions.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {card.actions.map((action) => (
                        <button
                          key={action.id}
                          type="button"
                          onClick={action.onTrigger}
                          className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                            action.primary
                              ? 'border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#94A3B8] dark:hover:border-[#475569]'
                              : 'border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                          }`}
                        >
                          <span>{da ? action.labelDa : action.labelEn}</span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8] shrink-0"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {/* Guardrail Non-Advisory Disclaimer & Close Footer */}
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] space-y-3">
              <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                <Info
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0 mt-0.5"
                />
                <p className="m-0">{t(language, 'footerDisclaimer')}</p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#F1F5F9] dark:border-[#1E293B]">
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                  {da
                    ? `${cards.length} korte vejledninger · 100% lokalt`
                    : `${cards.length} quick guides · 100% local`}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                  <span>{da ? 'Tilbage' : 'Back'}</span>
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
