import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  ShieldCheck,
} from 'lucide-react';
import { CurrencyCode, LanguageCode, WorkspaceDataset } from '../types/budget';
import { getAmbientStarterPrompts } from '../utils/localAnalystEngine';

const STRIP_COLLAPSED_STORAGE_KEY = 'maybee_assistant_strip_collapsed';

interface AmbientAssistantStripProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  currency: CurrencyCode;
  eurRate: number;
  activeModeBadge?: string;
  isLlmActive?: boolean;
  onSubmitPrompt: (prompt: string) => void;
  onOpenDrawer: () => void;
}

export const AmbientAssistantStrip: React.FC<AmbientAssistantStripProps> = ({
  workspace,
  language,
  currency,
  eurRate,
  activeModeBadge = 'Standard',
  isLlmActive = false,
  onSubmitPrompt,
  onOpenDrawer,
}) => {
  const da = language === 'da';
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STRIP_COLLAPSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STRIP_COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const starterPrompts = useMemo(
    () => getAmbientStarterPrompts(workspace, language, currency, eurRate),
    [workspace, language, currency, eurRate]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      onOpenDrawer();
      return;
    }
    setQuery('');
    onSubmitPrompt(trimmed);
  };

  if (collapsed) {
    return (
      <section
        aria-label={da ? 'Budgetassistent' : 'Budget Assistant'}
        className="no-print bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-4 py-2 mb-4 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#3A4C86] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
            <span>{da ? 'Budgetassistent' : 'Budget Assistant'}</span>
          </button>
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10.5px] font-medium leading-none ${
              isLlmActive
                ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399]'
                : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8]'
            }`}
          >
            {activeModeBadge}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34D399] whitespace-nowrap">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            <span>{da ? 'Kører lokalt' : 'Runs locally'}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="h-7 px-2.5 inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569] transition-colors whitespace-nowrap"
          >
            <span>{da ? 'Åbn assistent' : 'Open assistant'}</span>
            <ArrowRight className="w-3 h-3 text-[#64748B] dark:text-[#94A3B8]" />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={false}
            className="h-7 px-2 inline-flex items-center gap-1 rounded-md text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap"
          >
            <span>{da ? 'Udvid' : 'Expand'}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={da ? 'Budgetassistent' : 'Budget Assistant'}
      className="no-print bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg px-4 sm:px-5 py-3 mb-5"
    >
      {/* Row 1: Quiet Identity + Active Mode Badge + Custom Question Input + Collapse Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center justify-between lg:justify-start gap-x-2 gap-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <button
              type="button"
              onClick={onOpenDrawer}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#3A4C86] dark:hover:text-[#B5C6F5] transition-colors whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
              <span>{da ? 'Budgetassistent' : 'Budget Assistant'}</span>
            </button>
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10.5px] font-medium leading-none ${
                isLlmActive
                  ? 'border-[#A7F3D0] dark:border-[#14533E] bg-[#ECFDF5] dark:bg-[#052E23]/60 text-[#065F46] dark:text-[#34D399]'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              {activeModeBadge}
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
              ·
            </span>
            <span
              title={
                da
                  ? 'Alle beregninger kører 100% lokalt i din browser'
                  : 'All calculations run 100% locally in your browser'
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#059669] dark:text-[#34D399] whitespace-nowrap"
            >
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>{da ? 'Kører lokalt' : 'Runs locally'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={true}
            title={
              da
                ? 'Skjul hurtiglinje (Budgetassistent er altid tilgængelig i topbaren)'
                : 'Collapse inline bar (Budget Assistant remains in the top bar)'
            }
            className="lg:hidden h-7 px-2 inline-flex items-center gap-1 rounded-md text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 transition-colors whitespace-nowrap"
          >
            <span>{da ? 'Skjul' : 'Hide'}</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 flex-1 lg:min-w-[380px] xl:min-w-[440px]"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={
                da
                  ? 'Stil et spørgsmål til dit budget'
                  : 'Ask a question about your budget'
              }
              placeholder={
                da
                  ? `Spørg f.eks. "Hvad hvis jeg vil spare ${currency === 'DKK' ? '2.000 kr.' : '€250'}/md.?"`
                  : `Ask e.g. "What if I want to save ${currency === 'DKK' ? '2,000 kr.' : '€250'}/mo?"`
              }
              className="flex-1 h-8 px-3 rounded-md bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] text-[12px] text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-[#FFFFFF] dark:focus:bg-[#111827] focus:outline-none focus:border-[#3A4C86] dark:focus:border-[#93A8E8]"
            />
            <button
              type="submit"
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap shrink-0"
            >
              <span>{da ? 'Spørg' : 'Ask'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={true}
            title={
              da
                ? 'Skjul hurtiglinje (Budgetassistent er altid tilgængelig i topbaren)'
                : 'Collapse inline bar (Budget Assistant remains in the top bar)'
            }
            className="hidden lg:inline-flex h-8 px-2 items-center gap-1 rounded-md border border-transparent text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/70 hover:border-[#E2E8F0] dark:hover:border-[#334155] transition-colors whitespace-nowrap shrink-0"
          >
            <span>{da ? 'Skjul' : 'Hide'}</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: 3 Concise Clickable Starter Questions Tailored to Active Budget */}
      <div className="mt-2.5 pt-2.5 border-t border-[#F1F5F9] dark:border-[#1E293B] flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap mr-0.5">
          {da ? 'Prøv:' : 'Try:'}
        </span>
        {starterPrompts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSubmitPrompt(item.prompt)}
            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0F172A] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:border-[#CBD5E1] dark:hover:border-[#475569] transition-colors whitespace-nowrap tabular"
          >
            <span>{item.label}</span>
            <ArrowRight className="w-3 h-3 text-[#94A3B8] dark:text-[#64748B]" />
          </button>
        ))}
      </div>
    </section>
  );
};
