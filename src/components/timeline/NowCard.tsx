import React, { useState, useEffect, useCallback } from 'react';
import { 
  CheckCircle, 
  Play, 
  ChevronDown, 
  ChevronUp, 
  Undo2
} from 'lucide-react';
import { ScheduledStep } from '../../types/timeline';
import { useSourdough } from '../../context/SourdoughContext';
import { useCountdown } from '../../hooks/useCountdown';
import { FluidStepTimer } from './FluidStepTimer';

interface NowCardProps {
  currentStep: ScheduledStep;
  nextStep?: ScheduledStep;
  onOpenRunningBehind: () => void;
}

export const NowCard: React.FC<NowCardProps> = ({
  currentStep,
  nextStep,
  onOpenRunningBehind
}) => {
  const { 
    startCurrentStepNow, 
    completeCurrentStep, 
    goToPreviousStep,
    triggerBiologicalReady, 
    activeSession
  } = useSourdough();

  const isZeroDurationStep = currentStep.durationMinutes === 0;
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  const isAlreadyStarted = Boolean(currentStep.actualStartTime);
  const [hasStartedCurrentStep, setHasStartedCurrentStep] = useState(isAlreadyStarted);

  useEffect(() => {
    setHasStartedCurrentStep(Boolean(currentStep.actualStartTime));
    setIsDetailsOpen(false);
  }, [currentStep.id, currentStep.actualStartTime]);

  const countdown = useCountdown(
    currentStep.startTime,
    currentStep.endTime,
    !hasStartedCurrentStep && !isAlreadyStarted,
    currentStep.durationMinutes
  );

  const handleActionClick = useCallback(() => {
    if (isZeroDurationStep) {
      completeCurrentStep();
      return;
    }

    if (!hasStartedCurrentStep && !isAlreadyStarted) {
      setHasStartedCurrentStep(true);
      startCurrentStepNow();
    } else {
      completeCurrentStep();
      setHasStartedCurrentStep(false);
    }
  }, [isZeroDurationStep, hasStartedCurrentStep, isAlreadyStarted, startCurrentStepNow, completeCurrentStep]);

  const handleBiologicalOverride = () => {
    triggerBiologicalReady(currentStep.id);
  };

  const isTimerRunning = hasStartedCurrentStep || isAlreadyStarted;

  const hasExtraInfo = Boolean(
    currentStep.description ||
    (currentStep.ingredientsUsed && currentStep.ingredientsUsed.length > 0) ||
    (currentStep.detailedInstructions && currentStep.detailedInstructions.length > 0) ||
    currentStep.fermentationCues ||
    currentStep.temperatureNote
  );

  // Universal Usability: Space starts/completes step; 'i' toggles guide
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable);
      if (isTyping || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleActionClick();
      } else if (e.key.toLowerCase() === 'i' && hasExtraInfo) {
        e.preventDefault();
        setIsDetailsOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleActionClick, hasExtraInfo]);

  return (
    <div 
      className="scroll-mt-4 rounded-3xl bg-[#E7CEB5] border border-[#D1C1A8] text-[#2E1E14] p-4 sm:p-6 shadow-xs transition-all relative w-full max-w-full min-w-0 box-border"
    >
      {/* 1. Header: Subtle breadcrumb + quiet Behind link */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[#D1C1A8]/60 mb-3">
        <span className="text-xs font-semibold text-[#2E1E14]/70">
          Step {currentStep.index + 1} of {activeSession?.steps.length} · <span className="capitalize">{currentStep.phase}</span>
        </span>

        <button
          onClick={onOpenRunningBehind}
          className="text-xs font-semibold text-[#986A4C] hover:text-[#2E1E14] transition-colors"
        >
          Running behind?
        </button>
      </div>

      {/* 2. Minimalist Step Title */}
      <div className="mb-2 text-center">
        <h2 className="font-serif text-2xl sm:text-3xl font-extrabold text-[#2E1E14] leading-tight">
          {currentStep.name}
        </h2>
      </div>

      {/* 3. Fluid Artisan Chronometer Timer */}
      <FluidStepTimer
        currentStep={currentStep}
        nextStep={nextStep}
        countdown={countdown}
        isTimerRunning={isTimerRunning}
        isZeroDurationStep={isZeroDurationStep}
      />

      {/* 4. One Primary Action Button */}
      <div className="space-y-2.5">
        <button
          onClick={handleActionClick}
          className="w-full py-3.5 px-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center space-x-2 transition-all duration-200 active-press shadow-xs bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE]"
        >
          {isZeroDurationStep ? (
            <>
              <CheckCircle className="w-4 h-4" />
              <span>Complete Step ✓</span>
            </>
          ) : isTimerRunning ? (
            <>
              <CheckCircle className="w-4 h-4" />
              <span>Step Complete ✓</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-[#FAF5EE]" />
              <span>Start Step</span>
            </>
          )}
        </button>

        {/* 5. Quiet Secondary Actions (Understated, never shouting) */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-1 text-xs">
          {currentStep.index > 0 && (
            <button
              type="button"
              onClick={goToPreviousStep}
              className="text-[#2E1E14]/65 hover:text-[#2E1E14] font-semibold inline-flex items-center space-x-1 transition-colors"
              aria-label="Go back to previous step"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
          )}

          {currentStep.canOverrideCompletion && (
            <button
              type="button"
              onClick={handleBiologicalOverride}
              className="text-[#986A4C] hover:text-[#2E1E14] font-semibold transition-colors"
            >
              {currentStep.phase === 'starter' ? 'Starter ready early?' : 'Dough ready early?'}
            </button>
          )}

          {hasExtraInfo && (
            <button
              type="button"
              onClick={() => setIsDetailsOpen(!isDetailsOpen)}
              className="text-[#2E1E14]/75 hover:text-[#2E1E14] font-semibold inline-flex items-center space-x-1 transition-colors"
              aria-expanded={isDetailsOpen}
            >
              <span>{isDetailsOpen ? 'Hide guide' : 'Detailed instructions & cues'}</span>
              {isDetailsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* 6. Expandable Guidance Tray (All step details, ingredients, instructions & cues) */}
      {hasExtraInfo && isDetailsOpen && (
        <div className="mt-4 pt-3.5 border-t border-[#D1C1A8] space-y-3 animate-fade-in text-xs text-[#2E1E14]">
          {/* Step Overview */}
          {currentStep.description && (
            <div className="bg-[#FAF5EE] p-3.5 rounded-2xl border border-[#D1C1A8] leading-relaxed text-[#2E1E14]/85">
              {currentStep.description}
            </div>
          )}

          {/* Ingredients Used */}
          {currentStep.ingredientsUsed && currentStep.ingredientsUsed.length > 0 && (
            <div className="bg-[#FAF5EE] p-3.5 rounded-2xl border border-[#D1C1A8] space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2E1E14]/70 block">
                Ingredients:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentStep.ingredientsUsed.map((ing, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center px-2.5 py-1 rounded-xl bg-[#E7CEB5]/55 border border-[#D1C1A8] text-xs text-[#2E1E14]"
                  >
                    <strong className="font-mono font-bold mr-1">{ing.amount}{ing.unit}</strong>
                    <span>{ing.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Step Instructions */}
          {currentStep.detailedInstructions && currentStep.detailedInstructions.length > 0 && (
            <div className="space-y-1.5 bg-[#FAF5EE] p-3.5 rounded-2xl border border-[#D1C1A8]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2E1E14]/70 block">
                How-to Instructions:
              </span>
              <div className="space-y-1.5">
                {currentStep.detailedInstructions.map((instruction, idx) => (
                  <div key={idx} className="flex items-start space-x-2 leading-relaxed">
                    <span className="w-4 h-4 rounded-full bg-[#E7CEB5] text-[#2E1E14] font-mono font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{instruction}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Visual Cues */}
          {currentStep.fermentationCues && (
            <div className="p-3.5 rounded-2xl bg-[#FAF5EE] border border-[#D1C1A8] space-y-1.5">
              <p className="font-bold text-[#2E1E14]">
                👀 {currentStep.fermentationCues.visualCue}
              </p>
              <ul className="space-y-1 pt-0.5">
                {currentStep.fermentationCues.checklist.map((item, idx) => (
                  <li key={idx} className="flex items-start space-x-2 leading-relaxed text-[#2E1E14]/85">
                    <span className="text-[#986A4C] font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {currentStep.fermentationCues.proTip && (
                <p className="pt-1.5 border-t border-[#D1C1A8] text-[11px] italic text-[#986A4C] font-semibold">
                  💡 {currentStep.fermentationCues.proTip}
                </p>
              )}
            </div>
          )}

          {/* Target Temperature */}
          {currentStep.temperatureNote && (
            <div className="p-2.5 rounded-xl bg-[#FAF5EE] border border-[#D1C1A8] text-[#2E1E14] flex items-center space-x-2">
              <span className="text-[#986A4C] font-bold">🌡️</span>
              <span>Target Temp: <strong>{currentStep.temperatureNote}</strong></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
