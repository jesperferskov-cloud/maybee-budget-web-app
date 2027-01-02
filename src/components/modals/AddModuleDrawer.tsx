import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Blocks, Check, Plus, RotateCcw, Search, X } from 'lucide-react';
import {
  getLocalizedModuleDescription,
  getLocalizedModuleTitle,
  MODULE_REGISTRY,
  MODULE_TIER_META,
} from '../../data/moduleRegistry';
import {
  BuiltInModuleId,
  CurrencyCode,
  GridSpan,
  LanguageCode,
  WorkspaceDataset,
} from '../../types/budget';
import { isVatAndTaxEnabled } from '../../utils/calculations';
import { convertToDkk } from '../../utils/format';

interface AddModuleDrawerProps {
  isOpen: boolean;
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  onClose: () => void;
  onToggleBuiltInModule: (moduleId: BuiltInModuleId) => void;
  onApplyBlockPreset?: (moduleIds: BuiltInModuleId[], presetId?: string) => void;
  onResetToDefaultView?: () => void;
  onCreateCustomBucket: (
    title: string,
    subtitle: string,
    monthlyTargetDkk: number,
    colSpan: GridSpan
  ) => void;
}

function spanLabel(span: GridSpan, lang: LanguageCode): string {
  if (span === 4) return lang === 'da' ? '1/3 bredde' : '1/3 width';
  if (span === 6) return lang === 'da' ? 'Halv bredde (1/2)' : 'Half width (1/2)';
  return lang === 'da' ? 'Fuld bredde' : 'Full width';
}

function getModuleAccentColor(moduleId: BuiltInModuleId): string {
  switch (moduleId) {
    case 'annual-matrix':
      return 'bg-[#157A5B]';
    case 'transfer-advisor':
      return 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120]';
    case 'savings-goals':
      return 'bg-[#1A6B62]';
    case 'cashflow-chart':
    case 'budget-allocation':
      return 'bg-[#B42840]';
    case 'vat-reserve':
    case 'pnl-statement':
    case 'payroll':
    case 'department-costs':
    case 'ap-ar-summary':
    case 'runway-simulator':
      return 'bg-[#3A4C86]';
    default:
      return 'bg-[#64748B]';
  }
}

export const AddModuleDrawer: React.FC<AddModuleDrawerProps> = ({
  isOpen,
  workspace,
  language,
  currency,
  eurRate,
  onClose,
  onToggleBuiltInModule,
  onApplyBlockPreset,
  onResetToDefaultView,
  onCreateCustomBucket,
}) => {
  const da = language === 'da';
  const [tab, setTab] = useState<'catalog' | 'custom'>('catalog');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [colSpan, setColSpan] = useState<GridSpan>(6);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const inModulesCanvas = workspace.workspaceCanvasView === 'modules';
  const visibleContextModules = inModulesCanvas
    ? workspace.activeModules.filter(
        (m) =>
          m.moduleId !== 'annual-matrix' &&
          !(
            m.moduleId === 'transfer-advisor' &&
            m.instanceId.endsWith('-mod-advisor')
          )
      )
    : workspace.activeModules;
  const activeIds = new Set(visibleContextModules.map((m) => m.moduleId));
  const isPersonalMode = workspace.domain === 'private';
  const vatEnabled = isVatAndTaxEnabled(workspace);

  const availableRegistry = MODULE_REGISTRY.filter((m) =>
    isPersonalMode ? m.id !== 'vat-reserve' && m.tier !== 'smb' : true
  );
  const unlockedRegistryCount = availableRegistry.length;
  const query = search.trim().toLowerCase();

  const quickPresets: {
    id: string;
    labelDa: string;
    labelEn: string;
    descDa: string;
    descEn: string;
    modules: BuiltInModuleId[];
  }[] = [
    ...(vatEnabled
      ? [
          {
            id: 'business-vat',
            labelDa: 'Standard · Virksomhed & moms (4 moduler)',
            labelEn: 'Default · Business & VAT (4 modules)',
            descDa: 'Momsreserve, diagram, P&L og løn (skjuler saldooverførsel & posteringer)',
            descEn: 'VAT reserve, chart, P&L, and payroll (hides transfer advisor & ledger)',
            modules: [
              'vat-reserve',
              'cashflow-chart',
              'pnl-statement',
              'payroll',
            ] as BuiltInModuleId[],
          },
          {
            id: 'business-full',
            labelDa: 'Udvidet virksomhed (6 moduler)',
            labelEn: 'Extended business (6 modules)',
            descDa: 'Tilføjer nøgletal og saldooverførsel i Budgetmoduler',
            descEn: 'Adds KPIs and transfer advisor in Budget Modules',
            modules: [
              'kpi-strip',
              'transfer-advisor',
              'vat-reserve',
              'cashflow-chart',
              'pnl-statement',
              'payroll',
            ] as BuiltInModuleId[],
          },
        ]
      : [
          {
            id: 'standard',
            labelDa: 'Standardvisning (4 moduler)',
            labelEn: 'Default view (4 modules)',
            descDa: 'Diagram, opsparingsmål, abonnementer og rammer (skjuler saldooverførsel & posteringer)',
            descEn: 'Chart, savings goals, subscriptions, and caps (hides transfer advisor & ledger)',
            modules: [
              'cashflow-chart',
              'savings-goals',
              'subscription-audit',
              'budget-allocation',
            ] as BuiltInModuleId[],
          },
          {
            id: 'savings-buffer',
            labelDa: 'Opsparing & buffer (4 moduler)',
            labelEn: 'Savings & buffer (4 modules)',
            descDa: 'Opsparingsmål, diagram, saldooverførsel og nøgletal',
            descEn: 'Savings goals, chart, balance advisor, and KPIs',
            modules: [
              'savings-goals',
              'cashflow-chart',
              'transfer-advisor',
              'kpi-strip',
            ] as BuiltInModuleId[],
          },
          {
            id: 'detailed',
            labelDa: 'Fuld kontrol (6 moduler)',
            labelEn: 'Full control (6 modules)',
            descDa: 'Inkl. nøgletal, saldooverførsel, posteringer & abonnementer',
            descEn: 'Incl. KPIs, balance advisor, transactions & subscriptions',
            modules: [
              'kpi-strip',
              'transfer-advisor',
              'cashflow-chart',
              'savings-goals',
              'subscription-audit',
              'transactions',
            ] as BuiltInModuleId[],
          },
        ]),
  ];

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTarget = parseFloat(targetInput.replace(',', '.'));
    if (!title.trim() || Number.isNaN(parsedTarget) || parsedTarget <= 0) return;
    onCreateCustomBucket(
      title.trim(),
      subtitle.trim() || (da ? 'Eget budgetmodul' : 'Custom budget module'),
      Math.round(convertToDkk(parsedTarget, currency, eurRate)),
      colSpan
    );
    setTitle('');
    setSubtitle('');
    setTargetInput('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-module-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0F172A]/35 dark:bg-black/55"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[480px] bg-[#FFFFFF] dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1E293B] h-full flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Blocks className="w-4 h-4 text-[#172A3A] dark:text-[#F1F5F9] shrink-0" />
                  <h2
                    id="add-module-drawer-title"
                    className="text-[15px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em]"
                  >
                    {da ? 'Budgetmoduler' : 'Budget Modules'}
                  </h2>
                </div>
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  {da
                    ? 'Start enkelt og tilføj flere budgetmoduler, efterhånden som dit budget vokser.'
                    : 'Start simple and add extra budget modules as your budget grows.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={da ? 'Luk panel' : 'Close drawer'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-6 text-[13px]">
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className={`pb-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === 'catalog'
                    ? 'border-[#172A3A] dark:border-[#94A3B8] text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'border-transparent text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {da
                  ? `Budgetmoduler (${unlockedRegistryCount})`
                  : `Budget Modules (${unlockedRegistryCount})`}
              </button>
              <button
                type="button"
                onClick={() => setTab('custom')}
                className={`pb-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === 'custom'
                    ? 'border-[#172A3A] dark:border-[#94A3B8] text-[#0F172A] dark:text-[#F1F5F9]'
                    : 'border-transparent text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                {da ? 'Opret eget modul' : 'Custom Module'}
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {tab === 'catalog' ? (
                <div className="flex flex-col gap-5">
                  {/* Scale from Simple to Complex Quick Packs */}
                  {onApplyBlockPreset && !query && (
                    <div className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {da
                              ? 'Skalér fra enkel til udvidet opsætning'
                              : 'Scale from simple to advanced layout'}
                          </div>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                            {da
                              ? 'Skift hurtigt sammensætning af budgetmoduler — dine tal bevares altid.'
                              : 'Switch module layouts anytime — all your numbers stay intact.'}
                          </p>
                        </div>
                        {onResetToDefaultView && (
                          <button
                            type="button"
                            onClick={onResetToDefaultView}
                            className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[11px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="w-3 h-3 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
                            <span>
                              {da
                                ? 'Nulstil til standardvisning'
                                : 'Reset to default view'}
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                        {quickPresets.map((preset) => {
                          const moduleWorkspaceIds = workspace.activeModules
                            .filter(
                              (m) =>
                                m.moduleId !== 'annual-matrix' &&
                                !(
                                  m.moduleId === 'transfer-advisor' &&
                                  m.instanceId.endsWith('-mod-advisor')
                                )
                            )
                            .map((m) => m.moduleId);
                          const isExactMatch =
                            preset.modules.length === moduleWorkspaceIds.length &&
                            preset.modules.every((id) =>
                              moduleWorkspaceIds.includes(id)
                            );
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                onApplyBlockPreset(preset.modules, preset.id)
                              }
                              className={`px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 transition-colors ${
                                isExactMatch
                                  ? 'border-[#157A5B] dark:border-[#34D399] bg-[#ECFDF5]/60 dark:bg-[#052E23]/50'
                                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] hover:border-[#CBD5E1] dark:hover:border-[#475569] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                  {da ? preset.labelDa : preset.labelEn}
                                </div>
                                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                  {da ? preset.descDa : preset.descEn}
                                </div>
                              </div>
                              {isExactMatch ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#157A5B] dark:text-[#34D399] whitespace-nowrap shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                  {da ? 'Aktiv' : 'Active'}
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap shrink-0">
                                  {da ? 'Brug' : 'Apply'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Search */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        da
                          ? vatEnabled
                            ? 'Søg i budgetmoduler (f.eks. Matrix, Saldo, Opsparing, Moms)...'
                            : 'Søg i budgetmoduler (f.eks. Matrix, Saldo, Opsparing)...'
                          : vatEnabled
                          ? 'Search budget modules (e.g. Matrix, Balance, Savings, VAT)...'
                          : 'Search budget modules (e.g. Matrix, Balance, Savings)...'
                      }
                      className="w-full h-9 pl-8 pr-3 text-[12px] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-md text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:border-[#94A3B8] dark:focus:border-[#64748B]"
                    />
                  </div>

                  {/* Tiered Modular Catalog */}
                  {MODULE_TIER_META.filter(
                    (tier) => !isPersonalMode || tier.id !== 'smb'
                  ).map((tier) => {
                    const modules = availableRegistry.filter((m) => {
                      if (m.tier !== tier.id) return false;
                      if (!query) return true;
                      return (
                        m.title.toLowerCase().includes(query) ||
                        m.titleDa.toLowerCase().includes(query) ||
                        m.description.toLowerCase().includes(query) ||
                        m.descriptionDa.toLowerCase().includes(query)
                      );
                    });

                    if (modules.length === 0) return null;

                    return (
                      <section key={tier.id} className="flex flex-col gap-2.5">
                        <div className="pb-1.5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                          <h3 className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {da ? tier.labelDa : tier.labelEn}
                          </h3>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                            {da ? tier.descriptionDa : tier.descriptionEn}
                          </p>
                        </div>

                        <div className="flex flex-col gap-2">
                          {modules.map((mod) => {
                            const isActive = activeIds.has(mod.id);
                            const accentColor = getModuleAccentColor(mod.id);
                            return (
                              <div
                                key={mod.id}
                                className={`rounded-lg border overflow-hidden transition-colors ${
                                  isActive
                                    ? 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC]/80 dark:bg-[#0F172A]/80'
                                    : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827]'
                                }`}
                              >
                                <div className={`h-[2.5px] w-full ${accentColor}`} />
                                <div className="p-3 flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-snug">
                                      {getLocalizedModuleTitle(mod, language)}
                                    </div>
                                    <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
                                      {getLocalizedModuleDescription(mod, language)}
                                    </p>
                                    <div className="mt-1.5 text-[11px] text-[#94A3B8] dark:text-[#64748B] tabular">
                                      {da ? 'Standardbredde:' : 'Default width:'}{' '}
                                      {spanLabel(mod.defaultSpan, language)}
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onToggleBuiltInModule(mod.id)}
                                    className={`h-8 px-3 rounded-md text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap ${
                                      isActive
                                        ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                                        : 'bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]'
                                    }`}
                                  >
                                    {isActive ? (
                                      <>
                                        <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399]" />
                                        <span>{da ? 'Aktiv' : 'Added'}</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>{da ? 'Tilføj' : 'Add'}</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <form onSubmit={handleCreateCustom} className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('catalog')}
                      className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827] text-[11.5px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{da ? 'Tilbage til budgetmoduler' : 'Back to budget modules'}</span>
                    </button>
                  </div>

                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                    {da
                      ? 'Opret dit eget budgetmodul med valgfrie poster og et månedligt mål.'
                      : 'Create your own budget module with custom line items and a monthly target.'}
                  </p>

                  <div>
                    <label
                      htmlFor="custom-title"
                      className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                    >
                      {da ? 'Navn på budgetmodul' : 'Module Title'}
                    </label>
                    <input
                      id="custom-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={
                        da
                          ? 'f.eks. Sommerhusbudget, Feriekonto, Udstyr'
                          : 'e.g. Summer House Budget, Travel Fund, Hardware'
                      }
                      className="w-full h-9 px-3 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="custom-sub"
                      className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                    >
                      {da ? 'Kort beskrivelse' : 'Short Description'}
                    </label>
                    <input
                      id="custom-sub"
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder={da ? 'Valgfrit formål eller konto' : 'Optional purpose or account'}
                      className="w-full h-9 px-3 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="custom-target"
                        className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? `Månedligt mål (${currency})` : `Monthly Target (${currency})`}
                      </label>
                      <input
                        id="custom-target"
                        type="number"
                        min="1"
                        step="any"
                        value={targetInput}
                        onChange={(e) => setTargetInput(e.target.value)}
                        placeholder="15000"
                        className="w-full h-9 px-3 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md tabular"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="custom-span"
                        className="block text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] mb-1"
                      >
                        {da ? 'Bredde' : 'Initial Width'}
                      </label>
                      <select
                        id="custom-span"
                        value={colSpan}
                        onChange={(e) => setColSpan(Number(e.target.value) as GridSpan)}
                        className="w-full h-9 px-2.5 text-[13px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md"
                      >
                        <option value={6}>{da ? 'Halv bredde (1/2)' : 'Half Width (1/2)'}</option>
                        <option value={12}>{da ? 'Fuld bredde' : 'Full Width'}</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="mt-2 h-9 px-4 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0]"
                  >
                    {da ? 'Tilføj modul til budgettet' : 'Add Module to Budget'}
                  </button>
                </form>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center justify-between gap-3 text-[12px]">
              <div className="min-w-0">
                <div className="text-[#0F172A] dark:text-[#F1F5F9] font-medium tabular">
                  {visibleContextModules.length}{' '}
                  {da ? 'aktive budgetmoduler' : 'active budget modules'}
                </div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  {da
                    ? 'Træk i modulernes håndtag for at flytte · skift bredde direkte'
                    : 'Drag module handles to reorder · resize half or full width on each module'}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <span>{da ? 'Tilbage' : 'Back'}</span>
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
