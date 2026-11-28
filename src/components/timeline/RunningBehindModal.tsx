import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { X, Clock, ArrowRight, Check } from 'lucide-react';
import { useSourdough } from '../../context/SourdoughContext';
import { Modal } from '../common/Modal';

interface RunningBehindModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type DelayReason = 'starter_late' | 'bulk_late' | 'started_late' | 'bake_later' | 'bake_sooner';

export const RunningBehindModal: React.FC<RunningBehindModalProps> = ({ isOpen, onClose }) => {
  const { adjustRunningBehind, activeSession } = useSourdough();
  const [selectedReason, setSelectedReason] = useState<DelayReason>('started_late');
  const [customMinutes, setCustomMinutes] = useState<number>(45);

  const stageFlags = useMemo(() => {
    if (!activeSession) {
      return {
        canDelayStarter: false,
        canDelayBulk: false,
        canExtendRetard: false,
        canShortenRetard: false,
        shortenBlockedReason: ''
      };
    }
    const currIdx = activeSession.currentStepIndex;
    const currentStep = activeSession.steps[currIdx];
    const bulkIdx = activeSession.steps.findIndex(
      s => s.id === 'bulk-complete' || s.id === 'stretch-fold-3' || s.id === 'stretch-fold-4'
    );
    const retardIdx = activeSession.steps.findIndex(s => s.isColdRetard);

    const canDelayStarter = currentStep?.phase === 'starter';
    const canDelayBulk = bulkIdx !== -1 ? currIdx <= bulkIdx : currentStep?.phase === 'ferment';
    const canExtendRetard = retardIdx !== -1 && currIdx <= retardIdx && activeSession.coldRetardHours < 48;
    const canShortenRetard = retardIdx !== -1 && currIdx <= retardIdx && activeSession.coldRetardHours > 12;

    let shortenBlockedReason = '';
    if (retardIdx === -1 || currIdx > retardIdx) {
      shortenBlockedReason = 'Cold retard step already passed';
    } else if (activeSession.coldRetardHours <= 12) {
      shortenBlockedReason = 'Already at 12h minimum cold retard';
    }

    return {
      canDelayStarter,
      canDelayBulk,
      canExtendRetard,
      canShortenRetard,
      shortenBlockedReason
    };
  }, [activeSession]);

  const reasons: {
    id: DelayReason;
    title: string;
    subtitle: string;
    defaultMinutes: number;
    explanation: string;
    disabled: boolean;
    disabledReason?: string;
  }[] = useMemo(() => [
    {
      id: 'starter_late',
      title: '🌱 Starter isn\'t peaked yet',
      subtitle: 'Needs more time to double and dome',
      defaultMinutes: 60,
      explanation: 'Extends starter fermentation and shifts all downstream steps forward.',
      disabled: !stageFlags.canDelayStarter,
      disabledReason: 'Starter phase already completed'
    },
    {
      id: 'bulk_late',
      title: '🌡️ Bulk fermentation isn\'t ready',
      subtitle: 'Dough has not reached 50–75% rise',
      defaultMinutes: 60,
      explanation: 'Adds extra bulk fermentation time so gluten and flavor develop properly before shaping.',
      disabled: !stageFlags.canDelayBulk,
      disabledReason: 'Bulk fermentation already completed'
    },
    {
      id: 'started_late',
      title: '⏱️ I started late / fell behind',
      subtitle: 'Shift current step start time to right now',
      defaultMinutes: 0,
      explanation: 'Aligns the current step timestamp with the current clock time.',
      disabled: false
    },
    {
      id: 'bake_later',
      title: '❄️ I need to bake later',
      subtitle: 'Extend cold retard safely (up to 48h)',
      defaultMinutes: 240,
      explanation: 'Extends cold retard to pause yeast while deepening flavor and crust blisters.',
      disabled: !stageFlags.canExtendRetard,
      disabledReason: activeSession && activeSession.coldRetardHours >= 48
        ? 'Already at 48h maximum cold retard'
        : 'Cold retard step already passed'
    },
    {
      id: 'bake_sooner',
      title: '🔥 I need to bake sooner',
      subtitle: 'Shorten cold retard (12h minimum)',
      defaultMinutes: 120,
      explanation: 'Shortens cold retard down to the 12-hour minimum needed for clean scoring.',
      disabled: !stageFlags.canShortenRetard,
      disabledReason: stageFlags.shortenBlockedReason
    }
  ], [stageFlags, activeSession]);

  // Auto-select first enabled reason when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const firstValid = reasons.find(r => !r.disabled);
    if (firstValid) {
      setSelectedReason(firstValid.id);
      setCustomMinutes(firstValid.defaultMinutes);
    }
  }, [isOpen, reasons]);

  // Live preview of resulting Oven Bake time (Rule 8: Reduce Short-Term Memory Load)
  const previewBakeTime = useMemo(() => {
    if (!activeSession) return null;
    const bakeStep = activeSession.steps.find(s => s.isBakeStep);
    if (!bakeStep) return null;

    const currStep = activeSession.steps[activeSession.currentStepIndex];
    let shiftMs = 0;

    if (selectedReason === 'starter_late' || selectedReason === 'bulk_late') {
      shiftMs = customMinutes * 60000;
    } else if (selectedReason === 'started_late' && currStep) {
      shiftMs = Date.now() - currStep.startTime.getTime();
    } else if (selectedReason === 'bake_later') {
      const currentRetardMin = activeSession.coldRetardHours * 60;
      const newRetardMin = Math.min(2880, currentRetardMin + (customMinutes || 240));
      shiftMs = (newRetardMin - currentRetardMin) * 60000;
    } else if (selectedReason === 'bake_sooner') {
      const currentRetardMin = activeSession.coldRetardHours * 60;
      const newRetardMin = Math.max(720, currentRetardMin - (customMinutes || 120));
      shiftMs = (newRetardMin - currentRetardMin) * 60000;
    }

    return new Date(bakeStep.startTime.getTime() + shiftMs);
  }, [activeSession, selectedReason, customMinutes]);

  if (!isOpen || !activeSession) return null;

  const currentOption = reasons.find(r => r.id === selectedReason) || reasons.find(r => !r.disabled)!;
  const durationPresets = selectedReason === 'bake_later' || selectedReason === 'bake_sooner'
    ? [60, 120, 240, 360]
    : [30, 45, 60, 120];

  const handleApply = () => {
    if (currentOption.disabled) return;
    adjustRunningBehind(selectedReason, customMinutes);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-md" cardClass="p-4 sm:p-5 bg-[#FAF5EE] border border-[#D1C1A8] text-[#2E1E14]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[#D1C1A8]">
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#E7CEB5] text-[#2E1E14] border border-[#D1C1A8] flex items-center justify-center shadow-xs">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2E1E14]">
              Adjust Schedule
            </h3>
            <p className="text-xs text-[#2E1E14]/75">
              Intelligent biological rescheduling
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close adjust schedule modal"
          className="p-2 rounded-full text-[#2E1E14]/70 hover:text-[#2E1E14] hover:bg-[#E7CEB5] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Reason Selector (Rule 5: invalid options clearly disabled) */}
      <div className="mt-4 space-y-2">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2E1E14]/70 mb-1">
          What's happening?
        </label>

        {reasons.map((r) => {
          const isSelected = selectedReason === r.id && !r.disabled;
          return (
            <button
              key={r.id}
              type="button"
              disabled={r.disabled}
              onClick={() => {
                setSelectedReason(r.id);
                setCustomMinutes(r.defaultMinutes);
              }}
              className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between ${
                r.disabled
                  ? 'border-[#D1C1A8]/50 bg-[#FAF5EE]/50 text-[#2E1E14]/45 opacity-55 cursor-not-allowed'
                  : isSelected
                    ? 'border-[#2E1E14] bg-[#E7CEB5] text-[#2E1E14] shadow-xs ring-1 ring-[#2E1E14]/30 active-press'
                    : 'border-[#D1C1A8] bg-[#FAF5EE] hover:bg-[#E7CEB5]/60 text-[#2E1E14] active-press'
              }`}
            >
              <div>
                <div className="font-bold text-sm font-serif">{r.title}</div>
                <div className="text-xs opacity-75 mt-0.5">
                  {r.disabled && r.disabledReason ? r.disabledReason : r.subtitle}
                </div>
              </div>
              {isSelected && (
                <div className="w-5 h-5 rounded-full bg-[#2E1E14] text-[#FAF5EE] flex items-center justify-center flex-shrink-0 shadow-xs">
                  <Check className="w-3.5 h-3.5" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Time adjustment selector */}
      {selectedReason !== 'started_late' && !currentOption.disabled && (
        <div className="mt-4 pt-3.5 border-t border-[#D1C1A8] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#2E1E14]">
              Adjustment Duration:
            </span>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-xl bg-[#E7CEB5] text-[#2E1E14] border border-[#D1C1A8]">
              {selectedReason === 'bake_sooner' ? '-' : '+'}
              {customMinutes >= 60 ? `${customMinutes / 60}h` : `${customMinutes}m`}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {durationPresets.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setCustomMinutes(mins)}
                className={`py-2 rounded-xl text-xs font-bold border transition-all active-press ${
                  customMinutes === mins
                    ? 'bg-[#2E1E14] text-[#FAF5EE] border-[#2E1E14] shadow-xs'
                    : 'bg-[#E7CEB5] text-[#2E1E14] border-[#D1C1A8] hover:bg-[#D1C1A8]/50'
                }`}
              >
                {selectedReason === 'bake_sooner' ? '-' : '+'}
                {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#2E1E14] leading-relaxed italic bg-[#E7CEB5] p-3 rounded-2xl border border-[#D1C1A8]">
            💡 {currentOption.explanation}
          </p>
        </div>
      )}

      {/* Previewed Bake Time */}
      {previewBakeTime && (
        <div className="mt-3.5 flex items-center justify-between text-xs bg-[#E7CEB5]/70 px-3.5 py-2.5 rounded-xl border border-[#D1C1A8]">
          <span className="font-semibold text-[#2E1E14]/80">New Oven Bake Time:</span>
          <span className="font-mono font-bold text-[#986A4C]">
            {format(previewBakeTime, 'EEE, h:mm a')}
          </span>
        </div>
      )}

      {/* Action Button */}
      <div className="mt-4">
        <button
          type="button"
          onClick={handleApply}
          disabled={currentOption.disabled}
          className="w-full py-3.5 px-4 bg-[#2E1E14] hover:bg-[#986A4C] disabled:opacity-45 disabled:cursor-not-allowed text-[#FAF5EE] rounded-2xl font-bold text-sm shadow-md flex items-center justify-center space-x-2 transition-all active-press"
        >
          <span>Update Schedule</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </Modal>
  );
};
