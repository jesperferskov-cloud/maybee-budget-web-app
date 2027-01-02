import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, GripVertical, HelpCircle, Link2, X } from 'lucide-react';
import { GridSpan, LanguageCode } from '../../types/budget';

interface WidgetFrameProps {
  instanceId: string;
  title: string;
  subtitle?: string;
  helpText?: string;
  blockKindLabel?: string;
  accentClass?: string;
  language?: LanguageCode;
  colSpan: GridSpan;
  allowedSpans: GridSpan[];
  forceFullWidth?: boolean;
  hideWidthToggle?: boolean;
  matrixSyncLabel?: string;
  matrixSyncDetail?: string;
  onOpenMatrixView?: () => void;
  isDragging: boolean;
  isDropTarget: boolean;
  dropPosition: 'before' | 'after' | null;
  onDragStartCard: (instanceId: string) => void;
  onDragOverCard: (instanceId: string, position: 'before' | 'after') => void;
  onDropOnCard: (targetInstanceId: string, position: 'before' | 'after') => void;
  onDragEndCard: () => void;
  onSelectSpan: (span: GridSpan) => void;
  onRemove: () => void;
  headerAction?: React.ReactNode;
  noPadding?: boolean;
  children: React.ReactNode;
}

function getColSpanClass(span: GridSpan, forceFullWidth = false): string {
  if (forceFullWidth) return 'col-span-12';
  switch (span) {
    case 4:
      return 'col-span-12 md:col-span-6 xl:col-span-4';
    case 6:
      return 'col-span-12 lg:col-span-6';
    case 12:
    default:
      return 'col-span-12';
  }
}

export const WidgetFrame: React.FC<WidgetFrameProps> = ({
  instanceId,
  title,
  subtitle,
  helpText,
  blockKindLabel,
  accentClass,
  language = 'da',
  colSpan,
  allowedSpans,
  forceFullWidth = false,
  hideWidthToggle = false,
  matrixSyncLabel,
  matrixSyncDetail,
  onOpenMatrixView,
  isDragging,
  isDropTarget,
  dropPosition,
  onDragStartCard,
  onDragOverCard,
  onDropOnCard,
  onDragEndCard,
  onSelectSpan,
  onRemove,
  headerAction,
  noPadding = false,
  children,
}) => {
  const [dragArmed, setDragArmed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpRef = useRef<HTMLDivElement>(null);
  const da = language === 'da';

  // Release drag arm cleanly on mouseup anywhere so it never gets stuck
  useEffect(() => {
    if (!dragArmed) return;
    const disarm = () => setDragArmed(false);
    window.addEventListener('mouseup', disarm);
    return () => window.removeEventListener('mouseup', disarm);
  }, [dragArmed]);

  // Close compact "?" info popover on outside click or Escape
  useEffect(() => {
    if (!helpOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (helpRef.current && !helpRef.current.contains(e.target as Node)) {
        setHelpOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHelpOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [helpOpen]);

  const effectiveSpan: GridSpan = forceFullWidth ? 12 : colSpan;
  const spanOptions: { span: GridSpan; label: string }[] = [
    { span: 6, label: da ? '1/2' : '1/2' },
    { span: 12, label: da ? 'Fuld' : 'Full' },
  ];

  const handleDragStart = (e: React.DragEvent<HTMLElement>) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', instanceId);
    onDragStartCard(instanceId);
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const isHalfDesktop = effectiveSpan === 6 && window.innerWidth >= 1024;
    const isFirstHalf = isHalfDesktop
      ? e.clientX - rect.left < rect.width / 2
      : e.clientY - rect.top < rect.height / 2;
    onDragOverCard(instanceId, isFirstHalf ? 'before' : 'after');
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const isHalfDesktop = effectiveSpan === 6 && window.innerWidth >= 1024;
    const isFirstHalf = isHalfDesktop
      ? e.clientX - rect.left < rect.width / 2
      : e.clientY - rect.top < rect.height / 2;
    onDropOnCard(instanceId, isFirstHalf ? 'before' : 'after');
  };

  return (
    <section
      draggable={dragArmed}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDragEnd={() => {
        setDragArmed(false);
        onDragEndCard();
      }}
      className={`${getColSpanClass(colSpan, forceFullWidth)} relative min-w-0 transition-opacity duration-150 print-break-avoid ${
        isDragging ? 'opacity-40' : 'opacity-100'
      }`}
    >
      {/* Clear visual drop-zone placeholder BEFORE */}
      {isDropTarget && dropPosition === 'before' && (
        <>
          <div
            aria-hidden="true"
            className="no-print mb-2.5 h-10 rounded-lg border-2 border-dashed border-[#0F172A]/45 dark:border-[#94A3B8]/60 bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center justify-center text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] pointer-events-none"
          >
            {da
              ? `Slip her for at placere før "${title}"`
              : `Drop here to place before "${title}"`}
          </div>
          {effectiveSpan === 6 && (
            <div
              aria-hidden="true"
              className="no-print hidden lg:block absolute -left-2.5 top-12 bottom-2 w-1 rounded-full bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] pointer-events-none z-20"
            />
          )}
        </>
      )}

      <div
        className={`bg-[#FFFFFF] dark:bg-[#111827] rounded-lg flex flex-col min-w-0 print-card transition-colors duration-150 ${
          isDragging
            ? 'border border-dashed border-[#94A3B8] dark:border-[#475569]'
            : isDropTarget
            ? 'border border-[#0F172A] dark:border-[#94A3B8] ring-2 ring-[#0F172A]/10 dark:ring-[#F1F5F9]/15'
            : 'border border-[#E2E8F0] dark:border-[#1E293B]'
        }`}
      >
        {/* Subtle 2px top edge accent */}
        {accentClass && (
          <div
            aria-hidden="true"
            className={`no-print h-[2px] w-full rounded-t-[7px] ${accentClass}`}
          />
        )}

        <header
          className={`px-4 sm:px-5 py-3 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-[#FAFBFD] dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-2.5 min-h-[52px] ${
            accentClass ? '' : 'rounded-t-[7px]'
          }`}
        >
          <div
            onMouseDown={() => setDragArmed(true)}
            className="flex items-center gap-2 min-w-0 flex-1 cursor-grab active:cursor-grabbing select-none"
            title={
              da
                ? 'Træk i håndtaget for at flytte budgetmodulet'
                : 'Drag handle to reorder budget module'
            }
          >
            {/* 6-dot Drag Handle */}
            <span
              aria-label={
                da
                  ? `Træk ${title} for at flytte`
                  : `Drag ${title} to reorder`
              }
              className="no-print -ml-1.5 w-6 h-7 inline-flex items-center justify-center rounded text-[#8B99A8] dark:text-[#64748B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B] shrink-0 transition-colors"
            >
              <GripVertical className="w-4 h-4" />
            </span>

            <div className="min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2 className="text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-[-0.01em] truncate">
                  {title}
                </h2>
                {blockKindLabel && (
                  <span className="no-print hidden sm:inline text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                    · {blockKindLabel}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerAction}

            {/* Compact "?" Info Popover */}
            {helpText && (
              <div ref={helpRef} className="relative no-print shrink-0">
                <button
                  type="button"
                  onClick={() => setHelpOpen((prev) => !prev)}
                  aria-expanded={helpOpen}
                  aria-haspopup="dialog"
                  aria-label={
                    da
                      ? `Om ${title} og påvirkning på 12-mdr. matrix`
                      : `About ${title} and 12-month matrix impact`
                  }
                  title={
                    da
                      ? 'Om modulet og kobling til 12-mdr. matrix'
                      : 'About this module and 12-month matrix sync'
                  }
                  className={`w-7 h-7 inline-flex items-center justify-center rounded border transition-colors focus-visible:outline-2 focus-visible:outline-[#3A4C86] dark:focus-visible:outline-[#93A8E8] focus-visible:outline-offset-1 ${
                    helpOpen
                      ? 'border-[#CBD5E1] dark:border-[#334155] bg-[#EDF1F5] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F1F5F9]'
                      : 'border-transparent text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#EDF1F5] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                </button>

                {helpOpen && (
                  <div
                    role="dialog"
                    aria-label={da ? 'Modulforklaring' : 'Module explanation'}
                    className="absolute right-0 top-full mt-1.5 z-40 w-72 sm:w-80 rounded-lg bg-[#FFFFFF] dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] shadow-md p-3.5 text-left"
                  >
                    <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          {title}
                        </div>
                        {blockKindLabel && (
                          <div className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                            {blockKindLabel}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setHelpOpen(false)}
                        aria-label={da ? 'Luk forklaring' : 'Close explanation'}
                        className="w-6 h-6 -mr-1 -mt-0.5 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="mt-2 text-[12px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                      {helpText}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Uniform Width Toggle (1/2 | Fuld) */}
            {!hideWidthToggle && (
              <div
                role="group"
                aria-label={da ? `Bredde for ${title}` : `${title} width`}
                className="no-print inline-flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded text-[11px] shrink-0"
              >
                {spanOptions.map((opt) => {
                  const supported = allowedSpans.includes(opt.span);
                  const active = colSpan === opt.span;
                  return (
                    <button
                      key={opt.span}
                      type="button"
                      disabled={!supported}
                      aria-pressed={active}
                      onClick={() => onSelectSpan(opt.span)}
                      title={
                        supported
                          ? da
                            ? `Sæt bredde til ${opt.label}`
                            : `Set width to ${opt.label}`
                          : da
                          ? `${opt.label} bredde ikke tilgængelig`
                          : `${opt.label} width not available`
                      }
                      className={`px-2 py-0.5 rounded font-medium tabular transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#FFFFFF] dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9] border border-[#CBD5E1] dark:border-[#334155]'
                          : supported
                          ? 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] border border-transparent'
                          : 'text-[#CBD5E1] dark:text-[#334155] cursor-not-allowed border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Hide / Remove Button */}
            <button
              type="button"
              onClick={onRemove}
              title={
                da
                  ? 'Skjul modul fra visningen'
                  : 'Hide module from view'
              }
              aria-label={da ? `Skjul ${title}` : `Hide ${title}`}
              className="no-print w-7 h-7 inline-flex items-center justify-center rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#B42840] dark:hover:text-[#FDA4AF] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        <div
          className={`${noPadding ? 'flex-1 min-w-0' : 'p-5 flex-1 min-w-0'} ${
            matrixSyncLabel ? '' : 'rounded-b-[7px]'
          } overflow-x-auto`}
        >
          {children}
        </div>

        {/* Discreet Single-Source-of-Truth Sync Indicator */}
        {matrixSyncLabel && (
          <div className="no-print px-4 sm:px-5 py-2 border-t border-[#F1F5F9] dark:border-[#1E293B] bg-[#FAFBFD] dark:bg-[#0F172A] rounded-b-[7px] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link2
                aria-hidden="true"
                className="w-3 h-3 text-[#157A5B] dark:text-[#34D399] shrink-0"
              />
              <span className="font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                {matrixSyncLabel}
              </span>
              {matrixSyncDetail && (
                <>
                  <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#334155]">
                    ·
                  </span>
                  <span className="truncate tabular">{matrixSyncDetail}</span>
                </>
              )}
            </div>
            {onOpenMatrixView && (
              <button
                type="button"
                onClick={onOpenMatrixView}
                className="inline-flex items-center gap-1 font-medium text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{da ? 'Vis i Matrix' : 'View in Matrix'}</span>
                <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clear visual drop-zone placeholder AFTER */}
      {isDropTarget && dropPosition === 'after' && (
        <>
          <div
            aria-hidden="true"
            className="no-print mt-2.5 h-10 rounded-lg border-2 border-dashed border-[#0F172A]/45 dark:border-[#94A3B8]/60 bg-[#F8FAFC] dark:bg-[#0F172A] flex items-center justify-center text-[11.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] pointer-events-none"
          >
            {da
              ? `Slip her for at placere efter "${title}"`
              : `Drop here to place after "${title}"`}
          </div>
          {effectiveSpan === 6 && (
            <div
              aria-hidden="true"
              className="no-print hidden lg:block absolute -right-2.5 top-2 bottom-12 w-1 rounded-full bg-[#0F172A] dark:bg-[#F1F5F9] dark:text-[#0B1120] pointer-events-none z-20"
            />
          )}
        </>
      )}
    </section>
  );
};
