import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Blocks,
  FileSpreadsheet,
  LayoutGrid,
  Layers,
} from 'lucide-react';
import { LanguageCode, WorkspaceDataset } from '../types/budget';
import { DOMAIN_THEME } from '../utils/domainTheme';
import { getModeLabel, t } from '../utils/i18n';

interface BudgetOnboardingChoiceProps {
  workspace: WorkspaceDataset;
  language: LanguageCode;
  onBackToOverview: () => void;
  onStartGuided: () => void;
  onOpenFullWorkspace: () => void;
  onOpenFullAndImportCsv: () => void;
}

export const BudgetOnboardingChoice: React.FC<BudgetOnboardingChoiceProps> = ({
  workspace,
  language,
  onBackToOverview,
  onStartGuided,
  onOpenFullWorkspace,
  onOpenFullAndImportCsv,
}) => {
  const da = language === 'da';
  const theme = DOMAIN_THEME[workspace.mode];
  const isBusiness = workspace.mode !== 'personal';

  const starterModules = [
    {
      id: 'income',
      accent: 'bg-[#157A5B]',
      label: da ? 'Indtægtsmodul' : 'Income module',
      hint: da ? 'Løn, SU eller omsætning' : 'Salary, grants, or revenue',
    },
    {
      id: 'expense',
      accent: 'bg-[#B42840]',
      label: da ? 'Udgiftsmodul' : 'Expenses module',
      hint: da ? 'Faste regninger & kvartaler' : 'Fixed & quarterly bills',
    },
    {
      id: 'balance',
      accent: 'bg-[#172A3A]',
      label: da ? 'Saldo- & Overførselsmodul' : 'Balance & Transfer module',
      hint: da ? 'Undgå minus over hele året' : 'Avoid dips across all 12 mo',
    },
    {
      id: 'savings',
      accent: 'bg-[#1A6B62]',
      label: da ? 'Opsparingsmodul' : 'Savings module',
      hint: da ? 'Buffer & mål (valgfrit)' : 'Buffer & goals (optional)',
    },
  ];

  return (
    <div className="no-print max-w-[880px] mx-auto py-4 sm:py-10">
      {/* Top Back Action */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToOverview}
          className="h-9 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] text-[12.5px] font-medium text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          <span>{t(language, 'builderBackToOverview')}</span>
        </button>

        <div className="flex items-center gap-2 text-[12px] text-[#64748B]">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-[2px] shrink-0 ${theme.swatch}`}
          />
          <span className="font-medium text-[#334155] truncate max-w-[200px]">
            {workspace.workspaceName}
          </span>
          <span aria-hidden="true">·</span>
          <span>{getModeLabel(workspace.mode, language)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular">{workspace.annualPlan.year}</span>
        </div>
      </div>

      <section className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-xl overflow-hidden">
        {/* Quiet context header */}
        <div className="px-6 sm:px-8 pt-7 pb-6 border-b border-[#EDF1F5]">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
            <Blocks className="w-3.5 h-3.5 text-[#172A3A] shrink-0" />
            <span>
              {da
                ? 'Modulær budgetbygger · Fra enkel til udvidet'
                : 'Modular budget builder · Simple to complex'}
            </span>
          </div>

          <h1
            className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em] text-[#0F172A] leading-snug"
            style={{ textWrap: 'balance' }}
          >
            {t(language, 'builderChoiceTitle')}
          </h1>
          <p className="mt-1.5 text-[14px] text-[#475569] leading-relaxed max-w-[620px]">
            {t(language, 'builderChoiceSubtitle')}
          </p>

          {/* Visual Budget Modules Strip */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {starterModules.map((mod, index) => (
              <div
                key={mod.id}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden"
              >
                <div className={`h-[3px] w-full ${mod.accent}`} />
                <div className="px-3 py-2.5">
                  <div className="text-[10.5px] font-medium text-[#64748B] tabular">
                    {da ? `Modul ${index + 1}` : `Module ${index + 1}`}
                  </div>
                  <div className="mt-0.5 text-[12px] font-semibold text-[#0F172A] leading-snug">
                    {mod.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#64748B] leading-snug">
                    {mod.hint}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 text-[11.5px] text-[#64748B]">
            {isBusiness
              ? da
                ? 'Du kan når som helst tilføje Virksomheds- og Momsmoduler (25% DK moms, P&L, løn og runway) i Budgetmoduler.'
                : 'You can add Business & VAT modules (25% DK VAT, P&L, payroll, and runway) anytime in Budget Modules.'
              : da
              ? 'Start let med basismodulerne — du kan altid tilføje flere moduler til din privatøkonomi i Budgetmoduler.'
              : 'Start light with the core modules — you can always add more modules for your personal finances in Budget Modules.'}
          </p>
        </div>

        {/* Two Clear Choices */}
        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {/* Choice 1: Step-by-step (Primary focal anchor) */}
          <div className="flex flex-col justify-between p-5 sm:p-6 rounded-lg border border-[#172A3A] bg-[#F8FAFC]">
            <div>
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#157A5B]">
                <Layers className="w-4 h-4 shrink-0" />
                <span>
                  {da ? 'Anbefalet til første budget' : 'Recommended for your first budget'}
                </span>
              </div>

              <h2 className="mt-2.5 text-[16px] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug">
                {t(language, 'builderChoiceGuidedTitle')}
              </h2>

              <p className="mt-2 text-[13px] text-[#475569] leading-relaxed">
                {t(language, 'builderChoiceGuidedDesc')}
              </p>

              <ol className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-2 text-[12.5px] text-[#334155]">
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded bg-[#FFFFFF] border border-[#CBD5E1] text-[11px] font-semibold text-[#157A5B] inline-flex items-center justify-center shrink-0 tabular">
                    1
                  </span>
                  <span>
                    {da
                      ? 'Indtægtsmodul — hvad kommer ind hver måned'
                      : 'Income module — what comes in each month'}
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded bg-[#FFFFFF] border border-[#CBD5E1] text-[11px] font-semibold text-[#B42840] inline-flex items-center justify-center shrink-0 tabular">
                    2
                  </span>
                  <span>
                    {da
                      ? 'Udgiftsmodul — faste og kvartalsvise regninger'
                      : 'Expenses module — fixed and quarterly bills'}
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded bg-[#FFFFFF] border border-[#CBD5E1] text-[11px] font-semibold text-[#172A3A] inline-flex items-center justify-center shrink-0 tabular">
                    3
                  </span>
                  <span>
                    {da
                      ? 'Saldo-, Overførsels- & Opsparingsmodul'
                      : 'Balance, Transfer & Savings modules'}
                  </span>
                </li>
              </ol>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={onStartGuided}
                className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 rounded-md bg-[#172A3A] text-[13px] font-medium text-[#FFFFFF] hover:bg-[#223B50] transition-colors whitespace-nowrap"
              >
                <span>{da ? 'Byg med budgetmoduler' : 'Build with budget modules'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* Choice 2: Full overview / Import CSV (Calm secondary option) */}
          <div className="flex flex-col justify-between p-5 sm:p-6 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]">
            <div>
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#64748B]">
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>
                  {da ? 'Til øvede eller bank-import' : 'For experienced users or bank import'}
                </span>
              </div>

              <h2 className="mt-2.5 text-[16px] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug">
                {t(language, 'builderChoiceFullTitle')}
              </h2>

              <p className="mt-2 text-[13px] text-[#475569] leading-relaxed">
                {t(language, 'builderChoiceFullDesc')}
              </p>

              <div className="mt-4 pt-4 border-t border-[#EDF1F5] text-[12.5px] text-[#64748B] leading-relaxed">
                {da
                  ? 'Du får straks adgang til 12-måneders budgetmatrix, saldomoduler, diagrammer og CSV-import. Du kan altid tilføje eller skjule budgetmoduler i Budgetmoduler.'
                  : 'Opens the 12-month budget matrix, balance modules, charts, and CSV import right away. You can add or hide budget modules anytime in Budget Modules.'}
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={onOpenFullWorkspace}
                className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#94A3B8] transition-colors whitespace-nowrap"
              >
                <LayoutGrid className="w-4 h-4 text-[#475569] shrink-0" />
                <span>{da ? 'Åbn fuld budgettavle' : 'Open full workspace'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenFullAndImportCsv}
                className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-md text-[12px] font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#157A5B] shrink-0" />
                <span>{da ? 'Importér CSV direkte' : 'Import CSV directly'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Local Planning & Scenario Testing Note */}
        <div className="px-6 sm:px-8 py-4 bg-[#F8FAFC] border-t border-[#EDF1F5] text-[12px] text-[#526273] leading-relaxed">
          {da
            ? 'maybee budget er bygget til at planlægge, analysere og afprøve "hvad nu hvis"-scenarier i dit budget. Alle tal gemmes kun lokalt på din egen enhed — intet sendes videre, og du kan frit teste ændringer.'
            : 'maybee budget is built for planning, analyzing, and testing "what if" scenarios in your budget. All figures stay stored locally on your own device — nothing is sent elsewhere, so you can test changes freely.'}
        </div>
      </section>
    </div>
  );
};
