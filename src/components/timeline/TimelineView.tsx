import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { 
  Clock, 
  RotateCcw, 
  Sliders, 
  Snowflake, 
  Play,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useSourdough } from '../../context/SourdoughContext';
import { ScheduledStep } from '../../types/timeline';
import { Modal } from '../common/Modal';
import { NowCard } from './NowCard';
import { TimelineItem } from './TimelineItem';
import { RunningBehindModal } from './RunningBehindModal';
import { StartFromStepModal } from './StartFromStepModal';
import { LoafSuccessModal } from './LoafSuccessModal';
import { StepDetailModal } from './StepDetailModal';

interface TimelineViewProps {
  onNavigateHome: () => void;
}

export const TimelineView: React.FC<TimelineViewProps> = ({ onNavigateHome }) => {
  const { 
    activeSession, 
    advanceToStepIndex, 
    updateColdRetardHours,
    resetSession 
  } = useSourdough();

  const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState(false);
  const [isJourneyOpen, setIsJourneyOpen] = useState(false);
  const [isRunningBehindOpen, setIsRunningBehindOpen] = useState(false);
  const [isStartFromStepOpen, setIsStartFromStepOpen] = useState(false);
  const [isAdjustRetardOpen, setIsAdjustRetardOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isSuccessDismissed, setIsSuccessDismissed] = useState(false);
  const [retardSliderVal, setRetardSliderVal] = useState<number>(activeSession?.coldRetardHours || 14);
  const [selectedDetailStep, setSelectedDetailStep] = useState<ScheduledStep | null>(null);

  useEffect(() => {
    if (activeSession?.coldRetardHours) {
      setRetardSliderVal(activeSession.coldRetardHours);
    }
  }, [activeSession?.coldRetardHours]);

  useEffect(() => {
    if (!activeSession?.isCompleted) {
      setIsSuccessDismissed(false);
    }
  }, [activeSession?.isCompleted]);

  if (!activeSession || activeSession.steps.length === 0) {
    return (
      <div className="py-20 px-4 text-center max-w-md mx-auto space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-[#E7CEB5] text-[#2E1E14] border border-[#D1C1A8] mx-auto flex items-center justify-center text-3xl shadow-sm">
          🧭
        </div>
        <h2 className="font-serif text-2xl font-extrabold text-[#2E1E14]">
          No Active Bake Timeline
        </h2>
        <p className="text-xs sm:text-sm text-[#2E1E14]/80">
          Start a new timeline by setting your start time or target bake-by time.
        </p>
        <button
          onClick={onNavigateHome}
          className="mt-2 py-3.5 px-6 bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE] rounded-2xl font-bold text-xs shadow-md transition-all active-press"
        >
          Plan a Sourdough Bake
        </button>
      </div>
    );
  }

  const currentStep = activeSession.steps[activeSession.currentStepIndex] || activeSession.steps[0];
  const nextStep = activeSession.steps[activeSession.currentStepIndex + 1];
  const retardIdx = activeSession.steps.findIndex(s => s.isColdRetard);
  const canAdjustRetard = retardIdx !== -1 && activeSession.currentStepIndex <= retardIdx && !activeSession.isCompleted;
  const bakeStep = activeSession.steps.find(s => s.isBakeStep);
  const previewBakeTime = (() => {
    if (!bakeStep || retardIdx === -1) return null;
    const diffMs = (retardSliderVal - activeSession.coldRetardHours) * 3600000;
    return new Date(bakeStep.startTime.getTime() + diffMs);
  })();

  const handleApplyRetardChange = () => {
    updateColdRetardHours(retardSliderVal);
    setIsAdjustRetardOpen(false);
  };

  return (
    <div className="pb-6 pt-1 w-full max-w-full overflow-x-hidden min-w-0 space-y-5 animate-fade-in text-[#2E1E14]">
      {/* "NOW" Prominent Experience Card */}
      {!activeSession.isCompleted ? (
        <NowCard
          currentStep={currentStep}
          nextStep={nextStep}
          onOpenRunningBehind={() => setIsRunningBehindOpen(true)}
        />
      ) : (
        <div className="rounded-3xl bg-[#E7CEB5] border border-[#D1C1A8] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="font-serif font-bold text-base text-[#2E1E14]">Bake Completed</p>
            <p className="text-xs text-[#2E1E14]/75">All {activeSession.steps.length} milestones finished.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsSuccessDismissed(false)}
            className="px-3.5 py-2 rounded-xl bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE] text-xs font-bold active-press shrink-0"
          >
            Save &amp; Finish
          </button>
        </div>
      )}

      {/* Collapsible Sourdough Journey Section */}
      <div className="space-y-3 pt-0.5">
        <div className="rounded-2xl bg-[#E7CEB5]/70 border border-[#D1C1A8] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsJourneyOpen(prev => !prev)}
            className="flex-1 flex items-center justify-between text-left min-w-0 pr-2 active-press"
            aria-expanded={isJourneyOpen}
            aria-label={isJourneyOpen ? 'Collapse Sourdough Journey' : 'Expand Sourdough Journey'}
          >
            <div className="min-w-0">
              <h1 className="font-serif text-lg sm:text-xl font-extrabold text-[#2E1E14] tracking-tight leading-tight">
                Sourdough Journey
              </h1>
              <p className="text-xs text-[#2E1E14]/70 mt-0.5">
                {activeSession.steps.length} Milestones · {isJourneyOpen ? 'Tap to hide' : 'Tap to view all steps'}
              </p>
            </div>
            <span className="w-7 h-7 rounded-xl bg-[#FAF5EE] border border-[#D1C1A8] flex items-center justify-center text-[#2E1E14] shrink-0 ml-2">
              {isJourneyOpen ? (
                <ChevronUp className="w-4 h-4 text-[#986A4C]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#986A4C]" />
              )}
            </span>
          </button>

          {/* Options Button to open Centered Modal */}
          <button
            type="button"
            onClick={() => setIsOptionsMenuOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#FAF5EE] hover:bg-[#E7CEB5] border border-[#D1C1A8] text-xs font-bold text-[#2E1E14] transition-all shadow-2xs active-press shrink-0"
            aria-haspopup="dialog"
            aria-expanded={isOptionsMenuOpen}
            aria-label="Open bake options menu"
          >
            <Sliders className="w-3.5 h-3.5 text-[#986A4C]" />
            <span>Options</span>
          </button>
        </div>

        {/* Milestone Steps (Only rendered when expanded) */}
        {isJourneyOpen && (
          <div className="space-y-3 pl-1 pt-1 animate-fade-in">
            {activeSession.steps.map((step, idx) => (
              <TimelineItem
                key={step.id}
                step={step}
                isActive={idx === activeSession.currentStepIndex && !activeSession.isCompleted}
                isFirst={idx === 0}
                isLast={idx === activeSession.steps.length - 1}
                onSelectStep={(targetIdx) => advanceToStepIndex(targetIdx)}
                onOpenDetail={(targetStep) => setSelectedDetailStep(targetStep)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Cold Retard Modal */}
      <Modal
        isOpen={isAdjustRetardOpen}
        onClose={() => setIsAdjustRetardOpen(false)}
        maxWidthClass="max-w-sm"
        cardClass="p-5 bg-[#FAF5EE] border border-[#D1C1A8] text-[#2E1E14]"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#D1C1A8]">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E7CEB5] border border-[#D1C1A8] flex items-center justify-center text-[#986A4C]">
              <Snowflake className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-base font-bold text-[#2E1E14]">
                Adjust Cold Retard
              </h3>
              <p className="text-xs text-[#2E1E14]/75">
                Current window: {activeSession.coldRetardHours}h
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAdjustRetardOpen(false)}
            className="p-1.5 rounded-full text-[#2E1E14]/60 hover:text-[#2E1E14] hover:bg-[#E7CEB5] transition-colors"
            aria-label="Close cold retard modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex justify-between items-center text-xs font-bold">
            <span className="text-[#2E1E14]/80">Duration:</span>
            <span className="font-mono text-sm font-extrabold px-2 py-0.5 rounded-lg bg-[#E7CEB5] border border-[#D1C1A8]">
              {retardSliderVal} Hours
            </span>
          </div>

          <input
            type="range"
            min="12"
            max="48"
            step="1"
            value={retardSliderVal}
            onChange={(e) => setRetardSliderVal(Number(e.target.value))}
            aria-label="Cold retard hours"
            className="w-full h-2 bg-[#E7CEB5] rounded-lg appearance-none cursor-pointer accent-[#2E1E14]"
          />
          <div className="flex justify-between text-[11px] text-[#2E1E14]/70 font-semibold">
            <span>12h (Min)</span>
            <span>48h (Max: 2 days)</span>
          </div>

          {previewBakeTime && (
            <div className="flex items-center justify-between text-xs bg-[#E7CEB5]/70 px-3 py-2 rounded-xl border border-[#D1C1A8]">
              <span className="text-[#2E1E14]/75 font-semibold">New Oven Bake Time:</span>
              <span className="font-mono font-bold text-[#986A4C]">
                {format(previewBakeTime, 'EEE, h:mm a')}
              </span>
            </div>
          )}

          <p className="text-xs text-[#2E1E14]/80 leading-relaxed bg-[#E7CEB5] p-3 rounded-xl border border-[#D1C1A8]">
            Extending cold retard slows yeast activity while enzymatic breakdown enhances deep flavor and blistered crust.
          </p>

          <button
            onClick={handleApplyRetardChange}
            disabled={retardSliderVal === activeSession.coldRetardHours}
            className="w-full py-3.5 bg-[#2E1E14] hover:bg-[#986A4C] disabled:opacity-45 disabled:cursor-not-allowed text-[#FAF5EE] rounded-xl font-bold text-xs shadow-xs transition-all active-press"
          >
            Update Cold Retard
          </button>
        </div>
      </Modal>

      {/* Centered Options Menu Modal Popup */}
      <Modal
        isOpen={isOptionsMenuOpen}
        onClose={() => setIsOptionsMenuOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-[#2E1E14]">
          {/* Header */}
          <div className="flex items-start justify-between pb-2 border-b border-[#D1C1A8]/70">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#E7CEB5] border border-[#D1C1A8] flex items-center justify-center shadow-2xs shrink-0">
                <Sliders className="w-5 h-5 text-[#2E1E14]" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#2E1E14] leading-tight">
                  Bake Options
                </h3>
                <p className="text-xs text-[#2E1E14]/70 mt-0.5">
                  Adjust schedule, retard &amp; progress
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOptionsMenuOpen(false)}
              className="p-1.5 rounded-xl text-[#2E1E14]/60 hover:text-[#2E1E14] hover:bg-[#E7CEB5]/50 transition-colors"
              aria-label="Close options"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Options List */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={activeSession.isCompleted}
              onClick={() => {
                setIsOptionsMenuOpen(false);
                setIsRunningBehindOpen(true);
              }}
              className="w-full flex items-center space-x-3 p-3 rounded-2xl bg-[#E7CEB5]/40 hover:bg-[#E7CEB5] disabled:opacity-45 disabled:cursor-not-allowed border border-[#D1C1A8] transition-all text-left group active-press"
            >
              <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#D1C1A8] flex items-center justify-center text-[#986A4C] shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs sm:text-sm text-[#2E1E14]">Adjust Schedule</div>
                <div className="text-[11px] text-[#2E1E14]/70">
                  {activeSession.isCompleted ? 'Bake already completed' : 'Running behind or shift times'}
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={!canAdjustRetard}
              onClick={() => {
                setIsOptionsMenuOpen(false);
                setIsAdjustRetardOpen(true);
              }}
              className="w-full flex items-center space-x-3 p-3 rounded-2xl bg-[#E7CEB5]/40 hover:bg-[#E7CEB5] disabled:opacity-45 disabled:cursor-not-allowed border border-[#D1C1A8] transition-all text-left group active-press"
            >
              <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#D1C1A8] flex items-center justify-center text-[#986A4C] shrink-0">
                <Snowflake className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs sm:text-sm text-[#2E1E14]">Cold Retard</div>
                <div className="text-[11px] text-[#2E1E14]/70">
                  {canAdjustRetard ? `${activeSession.coldRetardHours}h window duration` : 'Cold retard step already passed'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOptionsMenuOpen(false);
                setIsStartFromStepOpen(true);
              }}
              className="w-full flex items-center space-x-3 p-3 rounded-2xl bg-[#E7CEB5]/40 hover:bg-[#E7CEB5] border border-[#D1C1A8] transition-all text-left group active-press"
            >
              <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#D1C1A8] flex items-center justify-center text-[#986A4C] shrink-0">
                <Play className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs sm:text-sm text-[#2E1E14]">Jump to Step</div>
                <div className="text-[11px] text-[#2E1E14]/70">Switch to any milestone</div>
              </div>
            </button>

            <div className="pt-2 border-t border-[#D1C1A8]/60">
              <button
                type="button"
                onClick={() => {
                  setIsOptionsMenuOpen(false);
                  setIsResetConfirmOpen(true);
                }}
                className="w-full flex items-center space-x-3 p-3 rounded-2xl bg-[#FAF5EE] hover:bg-[#E7CEB5]/60 border border-[#D1C1A8] transition-all text-left group active-press"
              >
                <div className="w-9 h-9 rounded-xl bg-[#E7CEB5] border border-[#D1C1A8] flex items-center justify-center text-[#986A4C] shrink-0">
                  <RotateCcw className="w-4 h-4 text-[#986A4C]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-xs sm:text-sm text-[#986A4C]">Reset Bake</div>
                  <div className="text-[11px] text-[#2E1E14]/70">End current session</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Consistent Reset Bake Confirmation Modal (Rule 1 & Rule 5) */}
      <Modal
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#E7CEB5] border border-[#D1C1A8] mx-auto flex items-center justify-center shadow-xs">
            <RotateCcw className="w-6 h-6 text-[#986A4C]" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-[#2E1E14]">
              End Current Bake?
            </h3>
            <p className="text-xs text-[#2E1E14]/75 mt-1 leading-relaxed">
              This will clear your active <span className="font-semibold text-[#2E1E14]">{activeSession.recipeName}</span> timeline and cancel scheduled step timers. You can still Undo right after if needed.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsResetConfirmOpen(false)}
              className="w-full py-2.5 px-3 rounded-xl bg-[#FAF5EE] hover:bg-[#D1C1A8]/40 border border-[#D1C1A8] text-[#2E1E14] font-semibold text-xs transition-colors active-press"
            >
              Keep Baking
            </button>
            <button
              type="button"
              onClick={() => {
                setIsResetConfirmOpen(false);
                resetSession();
                onNavigateHome();
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE] font-bold text-xs shadow-xs transition-colors active-press"
            >
              End Session
            </button>
          </div>
        </div>
      </Modal>

      {/* Other Modals */}
      <StepDetailModal
        step={selectedDetailStep}
        isOpen={!!selectedDetailStep}
        onClose={() => setSelectedDetailStep(null)}
      />

      <RunningBehindModal
        isOpen={isRunningBehindOpen}
        onClose={() => setIsRunningBehindOpen(false)}
      />

      <StartFromStepModal
        isOpen={isStartFromStepOpen}
        onClose={() => setIsStartFromStepOpen(false)}
        onSyncComplete={() => {}}
      />

      <LoafSuccessModal
        isOpen={activeSession.isCompleted && !isSuccessDismissed}
        onClose={() => setIsSuccessDismissed(true)}
        onBakeAnother={onNavigateHome}
      />
    </div>
  );
};
