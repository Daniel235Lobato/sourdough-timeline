import React, { useState, useEffect, useRef, useMemo } from 'react';
import { BellRing, Sparkles } from 'lucide-react';
import { ScheduledStep } from '../../types/timeline';
import { CountdownResult } from '../../hooks/useCountdown';

interface FluidStepTimerProps {
  currentStep: ScheduledStep;
  nextStep?: ScheduledStep;
  countdown: CountdownResult;
  isTimerRunning: boolean;
  isZeroDurationStep: boolean;
}

interface FlipCardProps {
  value: string;
  label: string;
  isComplete?: boolean;
  isLarge?: boolean;
  resetKey: string;
}

/**
 * Single mechanical 3D split-flap card (e.g. "29" with top/bottom folding leaves).
 */
const FlipCard: React.FC<FlipCardProps> = ({
  value,
  label,
  isComplete = false,
  isLarge = false,
  resetKey
}) => {
  const [prevValue, setPrevValue] = useState<string>(value);
  const [isFlipping, setIsFlipping] = useState<boolean>(false);
  const [flipId, setFlipId] = useState<number>(0);
  const lastValueRef = useRef<string>(value);
  const lastResetKeyRef = useRef<string>(resetKey);

  useEffect(() => {
    // If the active step changed, snap immediately without flipping
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      lastValueRef.current = value;
      setPrevValue(value);
      setIsFlipping(false);
      return;
    }

    if (value !== lastValueRef.current) {
      const oldVal = lastValueRef.current;
      lastValueRef.current = value;
      setPrevValue(oldVal);
      setIsFlipping(true);
      setFlipId((id) => id + 1);

      const timer = setTimeout(() => {
        setPrevValue(value);
        setIsFlipping(false);
      }, 560);

      return () => clearTimeout(timer);
    }
  }, [value, resetKey]);

  const cardSizeClass = isLarge
    ? 'w-[86px] h-[84px] sm:w-[98px] sm:h-[96px]'
    : 'w-[70px] h-[74px] sm:w-[82px] sm:h-[86px]';

  const digitSizeClass = isLarge
    ? 'text-[44px] sm:text-[52px]'
    : 'text-[36px] sm:text-[44px]';

  const topSurface = isComplete
    ? 'bg-gradient-to-b from-[#A87655] to-[#986A4C] text-[#FAF5EE]'
    : 'bg-gradient-to-b from-[#3A271B] to-[#2E1E14] text-[#FAF5EE]';

  const bottomSurface = isComplete
    ? 'bg-gradient-to-b from-[#8A5E42] to-[#7D5338] text-[#FAF5EE]'
    : 'bg-gradient-to-b from-[#26180F] to-[#2E1E14] text-[#FAF5EE]';

  return (
    <div className="flex flex-col items-center">
      <div
        className={`relative ${cardSizeClass} rounded-2xl shadow-md border border-[#2E1E14]/20 select-none flip-perspective`}
      >
        {/* 1. Static Top Half (reveals NEW value underneath as top leaf falls) */}
        <div
          className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-2xl ${topSurface}`}
        >
          <div className="w-full h-[200%] flex items-center justify-center">
            <span className={`font-mono font-extrabold tabular-nums leading-none tracking-tight ${digitSizeClass}`}>
              {value}
            </span>
          </div>
        </div>

        {/* 2. Static Bottom Half (shows OLD value until bottom leaf snaps down) */}
        <div
          className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-2xl ${bottomSurface}`}
        >
          <div className="w-full h-[200%] -translate-y-1/2 flex items-center justify-center">
            <span className={`font-mono font-extrabold tabular-nums leading-none tracking-tight ${digitSizeClass}`}>
              {isFlipping ? prevValue : value}
            </span>
          </div>
        </div>

        {/* 3. Animated Top Leaf (OLD value folding downward) */}
        {isFlipping && (
          <div
            key={`top-${flipId}`}
            className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-2xl z-20 flip-top-leaf ${topSurface}`}
          >
            <div className="w-full h-[200%] flex items-center justify-center">
              <span className={`font-mono font-extrabold tabular-nums leading-none tracking-tight ${digitSizeClass}`}>
                {prevValue}
              </span>
            </div>
          </div>
        )}

        {/* 4. Animated Bottom Leaf (NEW value unfolding into place) */}
        {isFlipping && (
          <div
            key={`bottom-${flipId}`}
            className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-2xl z-20 flip-bottom-leaf ${bottomSurface}`}
          >
            <div className="w-full h-[200%] -translate-y-1/2 flex items-center justify-center">
              <span className={`font-mono font-extrabold tabular-nums leading-none tracking-tight ${digitSizeClass}`}>
                {value}
              </span>
            </div>
          </div>
        )}

        {/* Center Split Hinge Line & Side Notches */}
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-black/35 z-30 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-[4px] h-2.5 rounded-r-sm bg-[#D1C1A8]/70 z-30"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-[4px] h-2.5 rounded-l-sm bg-[#D1C1A8]/70 z-30"
          aria-hidden="true"
        />
      </div>

      <span className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2E1E14]/60">
        {label}
      </span>
    </div>
  );
};

export const FluidStepTimer: React.FC<FluidStepTimerProps> = ({
  currentStep,
  nextStep,
  countdown,
  isTimerRunning,
  isZeroDurationStep
}) => {
  const isComplete = !isZeroDurationStep && isTimerRunning && countdown.isPast;

  // Compute display hours, minutes, seconds
  const { hoursStr, minutesStr, secondsStr, showHours } = useMemo(() => {
    if (!isTimerRunning) {
      const totalSeconds = Math.max(0, Math.floor(currentStep.durationMinutes * 60));
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      return {
        hoursStr: h.toString().padStart(2, '0'),
        minutesStr: m.toString().padStart(2, '0'),
        secondsStr: s.toString().padStart(2, '0'),
        showHours: h > 0
      };
    }

    const initialHasHours = currentStep.durationMinutes >= 60 || countdown.hours > 0;
    return {
      hoursStr: countdown.hours.toString().padStart(2, '0'),
      minutesStr: countdown.minutes.toString().padStart(2, '0'),
      secondsStr: countdown.seconds.toString().padStart(2, '0'),
      showHours: initialHasHours
    };
  }, [isTimerRunning, currentStep.durationMinutes, countdown.hours, countdown.minutes, countdown.seconds]);

  const progressPercent = useMemo(() => {
    if (isZeroDurationStep || isComplete) return 100;
    if (!isTimerRunning) return 0;
    return Math.min(100, Math.max(0, countdown.exactProgress));
  }, [isZeroDurationStep, isComplete, isTimerRunning, countdown.exactProgress]);

  const endClockString = useMemo(() => {
    if (!currentStep.endTime) return '';
    return new Date(currentStep.endTime).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit'
    });
  }, [currentStep.endTime]);

  const resetKey = `${currentStep.id}-${currentStep.index}`;

  return (
    <div
      className={`my-3.5 rounded-3xl border transition-all duration-500 px-3.5 py-4 flex flex-col items-center justify-center relative overflow-hidden ${
        isComplete
          ? 'bg-gradient-to-b from-[#FAF5EE] to-[#F3E4D2] border-[#986A4C]/70 shadow-sm'
          : 'bg-[#FAF5EE]/85 border-[#D1C1A8]/80'
      }`}
    >
      {/* Top Status Label */}
      <div className="mb-3 flex items-center justify-center">
        {isZeroDurationStep ? (
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-[#E7CEB5] border border-[#D1C1A8] text-[10px] font-bold uppercase tracking-wider text-[#2E1E14]">
            <Sparkles className="w-2.5 h-2.5 text-[#986A4C]" />
            <span>Milestone Ready</span>
          </span>
        ) : isComplete ? (
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-[#986A4C] text-[#FAF5EE] text-[10px] font-bold uppercase tracking-wider shadow-2xs animate-pulse">
            <BellRing className="w-2.5 h-2.5" />
            <span>Timer Complete</span>
          </span>
        ) : isTimerRunning ? (
          <span className="inline-flex items-center space-x-1.5 text-[10px] font-bold uppercase tracking-widest text-[#986A4C]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#986A4C] animate-pulse" />
            <span>Time Remaining</span>
          </span>
        ) : (
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#2E1E14]/60">
            Step Duration
          </span>
        )}
      </div>

      {/* Mechanical Split-Flap Flip Timer Display */}
      {isZeroDurationStep ? (
        <div className="py-2 flex flex-col items-center">
          <div className="px-7 py-4 rounded-2xl bg-[#2E1E14] text-[#FAF5EE] shadow-md relative overflow-hidden">
            <span className="font-serif text-2xl sm:text-3xl font-extrabold tracking-wide">
              Ready Now
            </span>
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-black/30" />
          </div>
          <span className="mt-2 text-[11px] font-medium text-[#2E1E14]/65">
            No timer needed
          </span>
        </div>
      ) : (
        <div className="flex items-start justify-center gap-2 sm:gap-2.5">
          {showHours && (
            <>
              <FlipCard
                value={hoursStr}
                label="HRS"
                isComplete={isComplete}
                isLarge={false}
                resetKey={resetKey}
              />
              <div className="h-[74px] sm:h-[86px] flex flex-col items-center justify-center gap-2.5 px-0.5" aria-hidden="true">
                <span className={`w-1.5 h-1.5 rounded-full ${isTimerRunning && !isComplete ? 'bg-[#986A4C] animate-pulse' : 'bg-[#2E1E14]/35'}`} />
                <span className={`w-1.5 h-1.5 rounded-full ${isTimerRunning && !isComplete ? 'bg-[#986A4C] animate-pulse' : 'bg-[#2E1E14]/35'}`} />
              </div>
            </>
          )}

          <FlipCard
            value={minutesStr}
            label="MIN"
            isComplete={isComplete}
            isLarge={!showHours}
            resetKey={resetKey}
          />

          <div
            className={`${showHours ? 'h-[74px] sm:h-[86px]' : 'h-[84px] sm:h-[96px]'} flex flex-col items-center justify-center gap-2.5 px-0.5`}
            aria-hidden="true"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isTimerRunning && !isComplete ? 'bg-[#986A4C] animate-pulse' : 'bg-[#2E1E14]/35'}`} />
            <span className={`w-1.5 h-1.5 rounded-full ${isTimerRunning && !isComplete ? 'bg-[#986A4C] animate-pulse' : 'bg-[#2E1E14]/35'}`} />
          </div>

          <FlipCard
            value={secondsStr}
            label="SEC"
            isComplete={isComplete}
            isLarge={!showHours}
            resetKey={resetKey}
          />
        </div>
      )}

      {/* Slim Fluid Progress Track + End Clock Readout */}
      {!isZeroDurationStep && (
        <div className="w-full max-w-xs mt-3.5 space-y-1.5">
          <div className="w-full h-1.5 rounded-full bg-[#D1C1A8]/55 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                isComplete
                  ? 'bg-[#986A4C]'
                  : 'bg-gradient-to-r from-[#986A4C] to-[#2E1E14]'
              }`}
              style={{
                width: `${progressPercent}%`,
                transition: isTimerRunning ? 'width 0.95s linear' : 'width 0.4s ease'
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-medium text-[#2E1E14]/65 px-0.5">
            {isComplete ? (
              <span className="font-semibold text-[#986A4C]">Ready for next step</span>
            ) : isTimerRunning ? (
              <>
                <span className="font-mono font-semibold text-[#2E1E14]/80">
                  {countdown.progressPercentage}%
                </span>
                {endClockString && <span>Ends {endClockString}</span>}
              </>
            ) : (
              <span className="w-full text-center">Tap Start Step below</span>
            )}
          </div>
        </div>
      )}

      {/* Next Step Reminder Strip */}
      {nextStep && (
        <div
          className={`mt-3 w-full max-w-xs px-3.5 py-2 rounded-2xl border text-xs flex items-center justify-between gap-2 transition-colors ${
            isComplete
              ? 'bg-[#2E1E14] text-[#FAF5EE] border-[#2E1E14]'
              : 'bg-[#E7CEB5]/55 text-[#2E1E14]/85 border-[#D1C1A8]/70'
          }`}
        >
          <span className="truncate">
            <span className={isComplete ? 'text-[#E7CEB5] font-medium' : 'text-[#2E1E14]/60'}>
              {isComplete ? 'Start next: ' : 'Next: '}
            </span>
            <strong className={isComplete ? 'text-[#FAF5EE] font-bold' : 'text-[#2E1E14] font-semibold'}>
              {nextStep.shortName || nextStep.name}
            </strong>
          </span>
          {!isZeroDurationStep && (
            <span
              className={`font-mono text-[11px] shrink-0 ${
                isComplete ? 'text-[#E7CEB5] font-semibold' : 'text-[#2E1E14]/65'
              }`}
            >
              {nextStep.startTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
