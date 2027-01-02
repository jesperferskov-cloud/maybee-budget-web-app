import React, { useState } from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { LanguageCode } from '../types/budget';
import { LearningProgressStatus } from '../utils/learningProgress';

interface BusinessUnlockPanelProps {
  language: LanguageCode;
  progress: LearningProgressStatus;
  compact?: boolean;
  onUnlockByBypass: () => void;
  onStartPersonalPractice?: () => void;
}

export const BusinessUnlockPanel: React.FC<BusinessUnlockPanelProps> = ({
  language,
  progress,
  compact = false,
  onUnlockByBypass,
  onStartPersonalPractice,
}) => {
  const da = language === 'da';
  const [confirmingBypass, setConfirmingBypass] = useState(false);

  return (
    <div
      className={`rounded-lg border border-[#D5DDEC] dark:border-[#26355C] bg-[#F8FAFC] dark:bg-[#0F172A] ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } flex flex-col gap-3`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#111C28] dark:text-[#F1F5F9]">
            <Lock className="w-3.5 h-3.5 text-[#3A4C86] dark:text-[#93A8E8] shrink-0" />
            <span>
              {da
                ? 'Virksomhed låses op gennem øvelse i Privat'
                : 'Business unlocks through practice in Personal'}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
            {da
              ? 'Virksomhed tilføjer Etableringsbudget, Driftsbudget, 25% moms og skat. Start i Privat for at øve indtægter, faste udgifter og overførsler først.'
              : 'Business adds Startup Budget, Operating Budget, 25% VAT, and tax reserves. Start in Personal first to practice income, regular expenses, and monthly transfers.'}
          </p>
        </div>

        <span className="text-[11.5px] font-medium text-[#3A4C86] dark:text-[#93A8E8] tabular whitespace-nowrap shrink-0">
          {progress.completedCount}/{progress.requiredCount}{' '}
          {da ? 'trin' : 'steps'}
        </span>
      </div>

      {/* Compact Milestone Checklist */}
      <ul className="space-y-1.5 pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B] text-[12px]">
        {progress.milestones.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border ${
                m.completed
                  ? 'bg-[#EDF7F3] dark:bg-[#052E23]/60 border-[#157A5B] dark:border-[#34D399] text-[#157A5B] dark:text-[#34D399]'
                  : 'bg-[#FFFFFF] dark:bg-[#111827] border-[#CBD5E1] dark:border-[#334155] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5" />
            </span>
            <span
              className={
                m.completed
                  ? 'text-[#157A5B] dark:text-[#34D399] font-medium'
                  : 'text-[#475569] dark:text-[#94A3B8]'
              }
            >
              {da ? m.labelDa : m.labelEn}
            </span>
          </li>
        ))}
      </ul>

      {/* Actions: Practice in Privat OR Frictionless Bypass */}
      <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-col gap-2">
        {!confirmingBypass ? (
          <div className="flex flex-wrap items-center gap-2">
            {onStartPersonalPractice && (
              <button
                type="button"
                onClick={onStartPersonalPractice}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] dark:bg-[#F1F5F9] dark:text-[#0B1120] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] dark:hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
              >
                <span>{da ? 'Start med Privat' : 'Start with Personal'}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmingBypass(true)}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111827] text-[12px] font-medium text-[#111C28] dark:text-[#F1F5F9] hover:border-[#3A4C86] dark:hover:border-[#93A8E8] hover:text-[#3A4C86] dark:hover:text-[#B5C6F5] transition-colors text-left"
            >
              <span>
                {da
                  ? 'Jeg har erfaring med budgetter — åbn Virksomhed nu'
                  : 'I have budgeting experience — open Business now'}
              </span>
            </button>
          </div>
        ) : (
          <div className="p-3 rounded-md bg-[#FFFFFF] dark:bg-[#111827] border border-[#CBD5E1] dark:border-[#334155] flex flex-col gap-2.5">
            <p className="text-[12px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
              {da
                ? 'Virksomhedsregnskab, 25% moms og skat kræver omhu. maybee budget er bygget til planlægning, øvelse og scenarier lokalt på din enhed og erstatter ikke en revisor. Privat og Virksomhed holdes helt adskilt.'
                : 'Business accounting, 25% VAT, and tax require care. maybee budget is designed for local planning, practice, and scenarios on your device and does not replace an accountant. Personal and Business data stay strictly separated.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmingBypass(false);
                  onUnlockByBypass();
                }}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-md bg-[#3A4C86] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#2E3E72] transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {da ? 'Forstået — åbn Virksomhed nu' : 'Understood — open Business now'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmingBypass(false)}
                className="h-8 px-3 rounded-md text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap"
              >
                {da ? 'Annullér' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
