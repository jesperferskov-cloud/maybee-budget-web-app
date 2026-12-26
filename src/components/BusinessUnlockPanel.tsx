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
      className={`rounded-lg border border-[#D5DDEC] bg-[#F8FAFC] ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } flex flex-col gap-3`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#111C28]">
            <Lock className="w-3.5 h-3.5 text-[#3A4C86] shrink-0" />
            <span>
              {da
                ? 'Virksomhed låses op gennem øvelse i Privat'
                : 'Business unlocks through practice in Personal'}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
            {da
              ? 'Virksomhed tilføjer Etableringsbudget, Driftsbudget, 25% moms og skat. Start i Privat for at øve indtægter, faste udgifter og overførsler først.'
              : 'Business adds Startup Budget, Operating Budget, 25% VAT, and tax reserves. Start in Personal first to practice income, regular expenses, and monthly transfers.'}
          </p>
        </div>

        <span className="text-[11.5px] font-medium text-[#3A4C86] tabular whitespace-nowrap shrink-0">
          {progress.completedCount}/{progress.requiredCount}{' '}
          {da ? 'trin' : 'steps'}
        </span>
      </div>

      {/* Compact Milestone Checklist */}
      <ul className="space-y-1.5 pt-2.5 border-t border-[#E2E8F0] text-[12px]">
        {progress.milestones.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 border ${
                m.completed
                  ? 'bg-[#EDF7F3] border-[#157A5B] text-[#157A5B]'
                  : 'bg-[#FFFFFF] border-[#CBD5E1] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5" />
            </span>
            <span
              className={
                m.completed
                  ? 'text-[#157A5B] font-medium'
                  : 'text-[#475569]'
              }
            >
              {da ? m.labelDa : m.labelEn}
            </span>
          </li>
        ))}
      </ul>

      {/* Actions: Practice in Privat OR Frictionless Bypass */}
      <div className="pt-2.5 border-t border-[#E2E8F0] flex flex-col gap-2">
        {!confirmingBypass ? (
          <div className="flex flex-wrap items-center gap-2">
            {onStartPersonalPractice && (
              <button
                type="button"
                onClick={onStartPersonalPractice}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#172A3A] text-[12px] font-medium text-[#FFFFFF] hover:bg-[#223B50] transition-colors whitespace-nowrap"
              >
                <span>{da ? 'Start med Privat' : 'Start with Personal'}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmingBypass(true)}
              className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#FFFFFF] text-[12px] font-medium text-[#111C28] hover:border-[#3A4C86] hover:text-[#3A4C86] transition-colors text-left"
            >
              <span>
                {da
                  ? 'Jeg har erfaring med budgetter — åbn Virksomhed nu'
                  : 'I have budgeting experience — open Business now'}
              </span>
            </button>
          </div>
        ) : (
          <div className="p-3 rounded-md bg-[#FFFFFF] border border-[#CBD5E1] flex flex-col gap-2.5">
            <p className="text-[12px] text-[#334155] leading-relaxed">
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
                className="h-8 px-3 rounded-md text-[12px] font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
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
