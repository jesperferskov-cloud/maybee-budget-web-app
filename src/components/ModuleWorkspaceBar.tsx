import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  LayoutGrid,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  BuiltInModuleId,
  GridSpan,
  LanguageCode,
  SavedModulePreset,
} from '../types/budget';

export interface BuiltInModuleWorkspacePreset {
  id: string;
  labelDa: string;
  labelEn: string;
  descDa: string;
  descEn: string;
  businessOnly?: boolean;
  modules: { moduleId: BuiltInModuleId; colSpan: GridSpan }[];
}

export const BUILT_IN_MODULE_PRESETS: BuiltInModuleWorkspacePreset[] = [
  {
    id: 'standard',
    labelDa: 'Standard',
    labelEn: 'Standard',
    descDa: 'Diagram, opsparingsmål, abonnementer og rammer',
    descEn: 'Chart, savings goals, subscriptions, and caps',
    modules: [
      { moduleId: 'cashflow-chart', colSpan: 6 },
      { moduleId: 'savings-goals', colSpan: 6 },
      { moduleId: 'subscription-audit', colSpan: 6 },
      { moduleId: 'budget-allocation', colSpan: 6 },
    ],
  },
  {
    id: 'fixed-terms',
    labelDa: 'Faste udgifter & termin',
    labelEn: 'Fixed bills & terms',
    descDa: 'Abonnementer, faste rammer og saldooverførsel',
    descEn: 'Subscriptions, fixed limits, and transfer advisor',
    modules: [
      { moduleId: 'subscription-audit', colSpan: 6 },
      { moduleId: 'budget-allocation', colSpan: 6 },
      { moduleId: 'transfer-advisor', colSpan: 12 },
    ],
  },
  {
    id: 'savings-buffer',
    labelDa: 'Opsparing & buffer',
    labelEn: 'Savings & buffer',
    descDa: 'Opsparingsmål, cashflow-diagram, saldooverførsel og nøgletal',
    descEn: 'Savings goals, cashflow chart, balance advisor, and KPIs',
    modules: [
      { moduleId: 'savings-goals', colSpan: 6 },
      { moduleId: 'cashflow-chart', colSpan: 6 },
      { moduleId: 'transfer-advisor', colSpan: 12 },
      { moduleId: 'kpi-strip', colSpan: 12 },
    ],
  },
  {
    id: 'business-vat',
    labelDa: 'Virksomhed & moms',
    labelEn: 'Business & VAT',
    descDa: '25% momsreserve, diagram, P&L og løn',
    descEn: '25% VAT reserve, chart, P&L, and payroll',
    businessOnly: true,
    modules: [
      { moduleId: 'vat-reserve', colSpan: 6 },
      { moduleId: 'cashflow-chart', colSpan: 6 },
      { moduleId: 'pnl-statement', colSpan: 6 },
      { moduleId: 'payroll', colSpan: 6 },
    ],
  },
];

interface ModuleWorkspaceBarProps {
  language: LanguageCode;
  activeModuleCount: number;
  vatEnabled: boolean;
  activePresetId?: string;
  savedPresets: SavedModulePreset[];
  compact?: boolean;
  onApplyBuiltInPreset: (preset: BuiltInModuleWorkspacePreset) => void;
  onApplySavedPreset: (preset: SavedModulePreset) => void;
  onSaveCurrentPreset: (name: string) => void;
  onDeleteSavedPreset: (presetId: string) => void;
  onResetToDefaultView: () => void;
  onOpenAddModule: () => void;
  onBackToMatrix?: () => void;
}

export const ModuleWorkspaceBar: React.FC<ModuleWorkspaceBarProps> = ({
  language,
  activeModuleCount,
  vatEnabled,
  activePresetId,
  savedPresets,
  compact = false,
  onApplyBuiltInPreset,
  onApplySavedPreset,
  onSaveCurrentPreset,
  onDeleteSavedPreset,
  onResetToDefaultView,
  onOpenAddModule,
  onBackToMatrix,
}) => {
  const da = language === 'da';
  const [menuOpen, setMenuOpen] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [presetName, setPresetName] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setSavingNew(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSavingNew(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const availableBuiltIns = BUILT_IN_MODULE_PRESETS.filter(
    (p) => !p.businessOnly || vatEnabled
  );

  const activePresetLabel = (() => {
    const builtIn = availableBuiltIns.find((p) => p.id === activePresetId);
    if (builtIn) return da ? builtIn.labelDa : builtIn.labelEn;
    const saved = savedPresets.find((p) => p.id === activePresetId);
    if (saved) return saved.name;
    return da ? 'Tilpasset visning' : 'Custom layout';
  })();

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveCurrentPreset(trimmed);
    setPresetName('');
    setSavingNew(false);
    setMenuOpen(false);
  };

  return (
    <div
      className={`no-print scroll-mt-[68px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg ${
        compact ? 'px-4 py-3 mb-4' : 'px-4 sm:px-5 py-3.5 mb-5'
      } flex flex-wrap items-center justify-between gap-3`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <LayoutGrid
            aria-hidden="true"
            className="w-4 h-4 text-[#0F172A] dark:text-[#F1F5F9] shrink-0"
          />
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#0F172A] dark:text-[#F1F5F9] truncate">
            {da ? 'Budgetmoduler' : 'Budget Modules'}
          </h2>
          <span
            aria-hidden="true"
            className="text-[#CBD5E1] dark:text-[#334155] text-[12px] shrink-0"
          >
            ·
          </span>
          <span className="text-[12px] text-[#64748B] dark:text-[#94A3B8] tabular whitespace-nowrap">
            {activeModuleCount}{' '}
            {da
              ? activeModuleCount === 1
                ? 'aktivt modul'
                : 'aktive moduler'
              : activeModuleCount === 1
              ? 'active module'
              : 'active modules'}
          </span>
        </div>
        {!compact && (
          <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
            <Link2
              aria-hidden="true"
              className="w-3 h-3 text-[#157A5B] dark:text-[#34D399] shrink-0"
            />
            <span>
              {da
                ? 'Træk moduler for at omrokere eller skift bredde (1/2 | Fuld) · Alle ændringer synkroniseres direkte med 12-mdr. matricen'
                : 'Drag modules to reorder or toggle width (1/2 | Full) · Every edit syncs live with the 12-month matrix'}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onBackToMatrix && (
          <button
            type="button"
            onClick={onBackToMatrix}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] dark:border-[#26355C] bg-[#EFF6FF] dark:bg-[#141D33] text-[12px] font-medium text-[#1E3A8A] dark:text-[#93A8E8] hover:bg-[#DBEAFE] dark:hover:bg-[#1E2C4D] hover:border-[#93C5FD] dark:hover:border-[#93A8E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-[#93A8E8] shrink-0" />
            <span>{da ? 'Tilbage til 12-mdr. Matrix' : 'Back to 12-Month Matrix'}</span>
          </button>
        )}

        {/* Saved View / Preset Selector ("Gemt visning") — distinct form-select control */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={`h-8 inline-flex items-stretch rounded-md border bg-[#FFFFFF] dark:bg-[#111827] text-[12px] whitespace-nowrap overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 ${
              menuOpen
                ? 'border-[#0F172A] dark:border-[#94A3B8] ring-1 ring-[#0F172A]/15 dark:ring-[#F1F5F9]/20'
                : 'border-[#94A3B8] dark:border-[#475569] hover:border-[#64748B] dark:hover:border-[#64748B]'
            }`}
          >
            <span className="px-2.5 inline-flex items-center gap-1.5 bg-[#F8FAFC] dark:bg-[#0F172A] border-r border-[#CBD5E1] dark:border-[#334155] text-[#475569] dark:text-[#94A3B8] font-medium">
              <Bookmark
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0"
              />
              <span className="hidden sm:inline">
                {da ? 'Gemt visning' : 'Saved view'}
              </span>
            </span>
            <span className="px-2.5 inline-flex items-center gap-2 text-[#0F172A] dark:text-[#F1F5F9] font-semibold">
              <span className="max-w-[150px] truncate">{activePresetLabel}</span>
              <ChevronDown
                aria-hidden="true"
                className={`w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1] shrink-0 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label={da ? 'Gemte modulvisninger' : 'Saved module views'}
              className="absolute right-0 top-full mt-1.5 z-40 w-[300px] sm:w-[320px] rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] shadow-md py-1.5"
            >
              <div className="px-3 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {da ? 'Forudindstillinger' : 'Presets'}
              </div>
              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {availableBuiltIns.map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        onApplyBuiltInPreset(preset);
                        setMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors ${
                        isActive ? 'bg-[#F8FAFC] dark:bg-[#0F172A]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                          {da ? preset.labelDa : preset.labelEn}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug mt-0.5">
                          {da ? preset.descDa : preset.descEn}
                        </div>
                      </div>
                      {isActive && (
                        <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {savedPresets.length > 0 && (
                <div className="mt-1 pt-1.5 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  <div className="px-3 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {da ? 'Mine gemte visninger' : 'My saved views'}
                  </div>
                  <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {savedPresets.map((preset) => {
                      const isActive = activePresetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                            isActive ? 'bg-[#F8FAFC] dark:bg-[#0F172A]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70'
                          }`}
                        >
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={isActive}
                            onClick={() => {
                              onApplySavedPreset(preset);
                              setMenuOpen(false);
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                              <span className="truncate">{preset.name}</span>
                              {isActive && (
                                <Check className="w-3.5 h-3.5 text-[#157A5B] dark:text-[#34D399] shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular">
                              {preset.placements.length}{' '}
                              {da ? 'budgetmoduler' : 'budget modules'}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSavedPreset(preset.id);
                            }}
                            aria-label={
                              da ? `Slet visning ${preset.name}` : `Delete view ${preset.name}`
                            }
                            title={da ? 'Slet gemt visning' : 'Delete saved view'}
                            className="w-6 h-6 inline-flex items-center justify-center rounded text-[#94A3B8] dark:text-[#64748B] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#FFF1F2] dark:hover:bg-[#4C1423]/70 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Save current layout as a named preset */}
              <div className="mt-1 pt-1.5 border-t border-[#E2E8F0] dark:border-[#1E293B] px-2.5 pb-1">
                {savingNew ? (
                  <form onSubmit={handleSaveSubmit} className="space-y-1.5 pt-1">
                    <input
                      type="text"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      autoFocus
                      maxLength={40}
                      placeholder={
                        da
                          ? 'Navn på visning (f.eks. Mit overblik)'
                          : 'View name (e.g. Monthly check)'
                      }
                      className="w-full h-8 px-2.5 text-[12px] bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] rounded-md text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:border-[#0F172A] dark:focus:border-[#93A8E8]"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSavingNew(false);
                          setPresetName('');
                        }}
                        className="h-7 px-2.5 rounded text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]"
                      >
                        {da ? 'Annullér' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={!presetName.trim()}
                        className="h-7 px-2.5 rounded bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[11.5px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] disabled:opacity-40 transition-colors"
                      >
                        {da ? 'Gem visning' : 'Save view'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => setSavingNew(true)}
                      className="w-full h-8 px-2 rounded-md inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <Save className="w-3.5 h-3.5 text-[#475569] dark:text-[#94A3B8] shrink-0" />
                      <span>
                        {da
                          ? 'Gem nuværende opsætning som visning'
                          : 'Save current layout as view'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetToDefaultView();
                        setMenuOpen(false);
                      }}
                      className="w-full h-8 px-2 rounded-md inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                      <span>
                        {da
                          ? 'Nulstil til standardvisning'
                          : 'Reset to default view'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onResetToDefaultView}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F1F5F9] dark:bg-[#1E293B] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#334155] hover:border-[#94A3B8] dark:hover:border-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/25 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#334155] dark:text-[#CBD5E1] shrink-0" />
          <span>
            {da ? 'Nulstil til standardvisning' : 'Reset to default view'}
          </span>
        </button>

        <span
          aria-hidden="true"
          className="hidden sm:block h-4 w-px bg-[#CBD5E1] dark:bg-[#334155] mx-0.5"
        />

        <button
          type="button"
          onClick={onOpenAddModule}
          className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md border border-[#0F172A] dark:border-[#94A3B8] bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/35 dark:focus-visible:ring-[#93A8E8]/40 focus-visible:ring-offset-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>{da ? 'Tilføj modul' : 'Add module'}</span>
        </button>
      </div>
    </div>
  );
};
