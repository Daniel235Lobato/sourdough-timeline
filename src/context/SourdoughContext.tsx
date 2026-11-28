import React, { createContext, useContext, useState, useEffect, useRef, ReactNode, useCallback } from 'react';
import { Recipe, BakeSession, BakeHistoryEntry, ScheduleMode } from '../types/timeline';
import { DEFAULT_RECIPES, getRecipeWithSteps } from '../data/defaultRecipes';
import { 
  calculateForwardSchedule, 
  calculateReverseSchedule, 
  rescheduleFromCurrentStep,
  startFromChosenStep
} from '../engine/scheduler';
import { useAudioChime } from '../hooks/useAudioChime';
import { useNotifications } from '../hooks/useNotifications';

export interface ToastNotification {
  id: number;
  message: string;
  canUndo?: boolean;
}

interface UndoSnapshot {
  label: string;
  activeSession: BakeSession | null;
  bakeHistory: BakeHistoryEntry[];
  recipes: Recipe[];
  selectedRecipe: Recipe;
}

interface SourdoughContextType {
  recipes: Recipe[];
  selectedRecipe: Recipe;
  setSelectedRecipe: (recipe: Recipe) => void;
  activeSession: BakeSession | null;
  bakeHistory: BakeHistoryEntry[];
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  notificationsEnabled: boolean;
  setNotificationsEnabled: (val: boolean) => void;

  // Informative Feedback & Easy Reversal (Undo)
  toast: ToastNotification | null;
  showToast: (message: string, canUndo?: boolean) => void;
  dismissToast: () => void;
  canUndo: boolean;
  lastUndoLabel: string | null;
  undoLastAction: () => void;
  goToPreviousStep: () => void;
  
  // Push Notifications (PWA / Web Push)
  isPushSubscribed: boolean;
  isPushSubscribing: boolean;
  serverStatus: 'connected' | 'unreachable' | 'checking';
  lastSyncError: string | null;
  apiBaseUrl: string;
  isIOS: boolean;
  isStandalone: boolean;
  subscribeToPushNotifications: () => Promise<PushSubscription | null>;
  sendTestPush: () => Promise<{ success: boolean; error?: string }>;
  scheduleRemotePush: (params: { stepId: string; stepName: string; nextStepName?: string; fireTimestamp: number; recipeName?: string; title?: string; body?: string }) => Promise<void>;
  cancelRemotePush: (stepId?: string) => Promise<void>;
  setCustomPushServerUrl: (url: string) => void;

  // Core Actions
  startNewBake: (mode: ScheduleMode, targetDate: Date, coldRetardHours?: number, recipeToUse?: Recipe, startFrom?: 'feed' | 'peak') => void;
  startCurrentStepNow: () => void;
  completeCurrentStep: () => void;
  advanceToStepIndex: (index: number) => void;
  triggerBiologicalReady: (stepId: string) => void;
  adjustRunningBehind: (type: 'starter_late' | 'bulk_late' | 'started_late' | 'bake_later' | 'bake_sooner', customMinutes?: number) => void;
  startFromStep: (stepIndex: number, effectiveTime?: Date) => void;
  updateColdRetardHours: (newHours: number) => void;
  finishAndSaveBake: (rating: number, notes: string, ambientTemp?: number, flourType?: string) => void;
  resetSession: () => void;
  deleteHistoryEntry: (id: string) => void;
  clearAllHistory: () => void;
  
  // Recipe Management
  saveRecipe: (recipe: Recipe) => void;
  deleteRecipe: (id: string) => void;
  scaleRecipeLoaves: (recipeId: string, newLoavesCount: number) => void;
  updateCustomSeedGrams: (recipeId: string, customSeedGrams?: number) => void;
}

const STORAGE_KEYS = {
  ACTIVE_SESSION: 'levain_active_session_v1',
  CUSTOM_RECIPES: 'levain_custom_recipes_v1',
  SELECTED_RECIPE_ID: 'levain_selected_recipe_id_v1',
  BAKE_HISTORY: 'levain_bake_history_v1',
  SETTINGS: 'levain_settings_v1',
};

const SourdoughContext = createContext<SourdoughContextType | undefined>(undefined);

export const SourdoughProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { playStepChime, playSuccessCelebration } = useAudioChime();
  const { 
    sendNotification, 
    requestPermission, 
    isSubscribed: isPushSubscribed,
    isSubscribing: isPushSubscribing,
    serverStatus,
    lastSyncError,
    apiBaseUrl,
    isIOS,
    isStandalone,
    subscribeToPushNotifications,
    scheduleRemotePush,
    syncSessionPushSchedules,
    cancelRemotePush,
    sendTestPush,
    setCustomPushServerUrl
  } = useNotifications();

  // Load custom recipes and combine with default recipes
  const [recipes, setRecipes] = useState<Recipe[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_RECIPES);
      if (saved) {
        const parsed: Recipe[] = JSON.parse(saved);
        return [...DEFAULT_RECIPES, ...parsed.map(getRecipeWithSteps)];
      }
    } catch {
      // Storage parsing fallback
    }
    return DEFAULT_RECIPES.map(getRecipeWithSteps);
  });

  const [selectedRecipe, setSelectedRecipeState] = useState<Recipe>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEYS.SELECTED_RECIPE_ID);
      const found = recipes.find(r => r.id === savedId);
      if (found) return getRecipeWithSteps(found);
    } catch {
      // Fallback
    }
    return getRecipeWithSteps(DEFAULT_RECIPES[0]);
  });

  const setSelectedRecipe = (recipe: Recipe) => {
    const full = getRecipeWithSteps(recipe);
    setSelectedRecipeState(full);
    localStorage.setItem(STORAGE_KEYS.SELECTED_RECIPE_ID, full.id);
  };

  // Active Bake Session
  const [activeSession, setActiveSession] = useState<BakeSession | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Revive Dates
        return {
          ...parsed,
          targetStartTime: new Date(parsed.targetStartTime),
          targetBakeByTime: parsed.targetBakeByTime ? new Date(parsed.targetBakeByTime) : undefined,
          startedAt: new Date(parsed.startedAt),
          completedAt: parsed.completedAt ? new Date(parsed.completedAt) : undefined,
          steps: parsed.steps.map((s: Record<string, unknown>) => ({
            ...s,
            startTime: new Date(s.startTime as string),
            endTime: new Date(s.endTime as string),
            actualStartTime: s.actualStartTime ? new Date(s.actualStartTime as string) : undefined,
            actualEndTime: s.actualEndTime ? new Date(s.actualEndTime as string) : undefined,
          }))
        };
      }
    } catch {
      // Fallback
    }
    return null;
  });

  // Bake History
  const [bakeHistory, setBakeHistory] = useState<BakeHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BAKE_HISTORY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback
    }
    return [
      {
        id: 'sample-bake-1',
        recipeName: 'Classic Sourdough',
        loavesCount: 2,
        hydration: 65,
        startedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        bakedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        completedAt: new Date(Date.now() - 86400000 * 2 + 7200000).toISOString(),
        actualBulkMinutes: 165,
        actualRetardHours: 15,
        rating: 5,
        notes: 'Incredible blistered crust and open ear! Room temp was 76°F, dough rose beautifully with 65% expansion in 2.75 hours.',
        ambientTempF: 76,
        flourType: 'King Arthur Bread Flour'
      }
    ];
  });

  // Persistent Settings (Sound & Notifications)
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.soundEnabled === 'boolean') return parsed.soundEnabled;
      }
    } catch {
      // Fallback
    }
    return true;
  });

  const [notificationsEnabled, setNotificationsEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.notificationsEnabled === 'boolean') return parsed.notificationsEnabled;
      }
    } catch {
      // Fallback
    }
    return true;
  });

  const setSoundEnabled = useCallback((val: boolean) => {
    setSoundEnabledState(val);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ ...saved, soundEnabled: val }));
    } catch {
      // Ignore storage error
    }
  }, []);

  const setNotificationsEnabled = useCallback((val: boolean) => {
    setNotificationsEnabledState(val);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ ...saved, notificationsEnabled: val }));
    } catch {
      // Ignore storage error
    }
  }, []);

  // Toast Feedback & Undo History Stack
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, canUndoAction: boolean = false) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, message, canUndo: canUndoAction });
    toastTimerRef.current = setTimeout(() => {
      setToast(prev => (prev?.id === id ? null : prev));
      toastTimerRef.current = null;
    }, canUndoAction ? 5500 : 3200);
  }, []);

  const cloneSession = useCallback((session: BakeSession | null): BakeSession | null => {
    if (!session) return null;
    return {
      ...session,
      targetStartTime: new Date(session.targetStartTime),
      targetBakeByTime: session.targetBakeByTime ? new Date(session.targetBakeByTime) : undefined,
      startedAt: new Date(session.startedAt),
      completedAt: session.completedAt ? new Date(session.completedAt) : undefined,
      steps: session.steps.map(s => ({
        ...s,
        startTime: new Date(s.startTime),
        endTime: new Date(s.endTime),
        actualStartTime: s.actualStartTime ? new Date(s.actualStartTime) : undefined,
        actualEndTime: s.actualEndTime ? new Date(s.actualEndTime) : undefined
      }))
    };
  }, []);

  const pushUndoSnapshot = useCallback((label: string) => {
    const snapshot: UndoSnapshot = {
      label,
      activeSession: cloneSession(activeSession),
      bakeHistory: [...bakeHistory],
      recipes: [...recipes],
      selectedRecipe
    };
    setUndoStack(prev => [...prev.slice(-9), snapshot]);
  }, [activeSession, bakeHistory, recipes, selectedRecipe, cloneSession]);

  const undoLastAction = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    setActiveSession(last.activeSession);
    setBakeHistory(last.bakeHistory);
    setRecipes(last.recipes);
    setSelectedRecipeState(last.selectedRecipe);
    try {
      const customOnly = last.recipes.filter(r => r.isCustom);
      localStorage.setItem(STORAGE_KEYS.CUSTOM_RECIPES, JSON.stringify(customOnly));
    } catch {
      // Ignore storage error
    }
    showToast(`Undid: ${last.label}`, false);
  }, [undoStack, showToast]);

  // Track notified steps so we only notify once when a timer finishes
  const [notifiedStepEndIds, setNotifiedStepEndIds] = useState<Set<string>>(new Set());

  // Sync activeSession to LocalStorage
  useEffect(() => {
    if (activeSession) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(activeSession));
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
    }
  }, [activeSession]);

  // Sync bakeHistory to LocalStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.BAKE_HISTORY, JSON.stringify(bakeHistory));
  }, [bakeHistory]);

  // Track the currently synced step synchronously to avoid redundant HTTP requests or missed cancellations on mount
  const lastSyncedStepRef = useRef<{ stepId: string; endMs: number } | null>((() => {
    try {
      const saved = localStorage.getItem('levain_last_synced_step_v1');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })());

  // 1. Auto-sync ONLY the currently active step timer with Web Push Server (for device lock-screen / iOS PWA background push)
  useEffect(() => {
    const currentStep = activeSession?.steps?.[activeSession.currentStepIndex];
    const endMs = currentStep?.endTime ? new Date(currentStep.endTime).getTime() : 0;

    if (!activeSession || activeSession.isCompleted || !notificationsEnabled) {
      if (lastSyncedStepRef.current !== null || localStorage.getItem('levain_scheduled_msg_ids_v1')) {
        lastSyncedStepRef.current = null;
        localStorage.removeItem('levain_last_synced_step_v1');
        if (isPushSubscribed) {
          cancelRemotePush();
        }
      }
      return;
    }

    if (isPushSubscribed && currentStep) {
      const isStepStarted = Boolean(currentStep.actualStartTime);

      // ONLY schedule a notification if the user has explicitly CLICKED "Start Step" AND step has a timer (> 0 min)
      if (isStepStarted && currentStep.durationMinutes > 0) {
        const now = Date.now();

        // Only schedule if the timer has not already finished
        if (endMs > now + 3000) {
          // If we already synced this exact step and end timestamp (even across PWA re-opens), skip redundant network call
          if (
            lastSyncedStepRef.current?.stepId === currentStep.id &&
            lastSyncedStepRef.current?.endMs === endMs
          ) {
            return;
          }

          lastSyncedStepRef.current = { stepId: currentStep.id, endMs };
          localStorage.setItem('levain_last_synced_step_v1', JSON.stringify({ stepId: currentStep.id, endMs }));

          const nextStep = activeSession.steps[activeSession.currentStepIndex + 1];
          const nextStepLabel = nextStep 
            ? `${nextStep.shortName || nextStep.name}${nextStep.durationMinutes > 0 ? ` (${nextStep.durationMinutes}m)` : ''}` 
            : undefined;
          const currentStepLabel = currentStep.shortName || currentStep.name;

          const scheduleItem = {
            stepId: currentStep.id,
            stepName: currentStepLabel,
            nextStepName: nextStepLabel,
            fireTimestamp: endMs,
            title: nextStepLabel
              ? `⏱️ Time for: ${nextStepLabel}`
              : `🍞 Bake Timer Complete!`,
            body: nextStepLabel
              ? `${currentStepLabel} timer finished · Time to start ${nextStepLabel}`
              : `${currentStepLabel} timer finished · Your sourdough is ready!`
          };

          // Sync ONLY the single current active step
          syncSessionPushSchedules([scheduleItem], activeSession.recipeName);
        } else {
          // Timer already reached 0
          if (lastSyncedStepRef.current !== null || localStorage.getItem('levain_scheduled_msg_ids_v1')) {
            lastSyncedStepRef.current = null;
            localStorage.removeItem('levain_last_synced_step_v1');
            cancelRemotePush();
          }
        }
      } else {
        // Step not started yet (paused waiting for user to tap "Start Step") or 0-minute milestone; cancel any remote push
        if (lastSyncedStepRef.current !== null || localStorage.getItem('levain_scheduled_msg_ids_v1')) {
          lastSyncedStepRef.current = null;
          localStorage.removeItem('levain_last_synced_step_v1');
          cancelRemotePush();
        }
      }
    }
  }, [
    activeSession?.currentStepIndex,
    activeSession?.steps,
    activeSession?.isCompleted,
    activeSession?.recipeName,
    notificationsEnabled,
    isPushSubscribed,
    syncSessionPushSchedules,
    cancelRemotePush
  ]);

  // 2. Monitor active step in foreground: trigger chime and in-app notification when timer hits 0
  useEffect(() => {
    if (!activeSession || activeSession.isCompleted) return;

    const currentStep = activeSession.steps[activeSession.currentStepIndex];
    const isStepStarted = Boolean(currentStep?.actualStartTime);
    if (!currentStep || !isStepStarted || currentStep.durationMinutes === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const endMs = new Date(currentStep.endTime).getTime();

      // Check if timer has just expired and hasn't notified yet (within a 5-minute window so stale sessions don't re-fire)
      if (now >= endMs && now - endMs < 5 * 60 * 1000 && !notifiedStepEndIds.has(currentStep.id)) {
        setNotifiedStepEndIds(prev => new Set(prev).add(currentStep.id));
        const nextStep = activeSession.steps[activeSession.currentStepIndex + 1];
        const currentStepLabel = currentStep.shortName || currentStep.name;
        const nextStepLabel = nextStep
          ? `${nextStep.shortName || nextStep.name}${nextStep.durationMinutes > 0 ? ` (${nextStep.durationMinutes}m)` : ''}`
          : undefined;

        if (soundEnabled) {
          playStepChime();
        }
        if (notificationsEnabled) {
          sendNotification(
            nextStepLabel ? `⏱️ Time for: ${nextStepLabel}` : `🍞 Bake Timer Complete!`,
            nextStepLabel
              ? `${currentStepLabel} timer finished · Time to start ${nextStepLabel}`
              : `${currentStepLabel} timer finished · Your sourdough is ready!`
          );
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeSession, soundEnabled, notificationsEnabled, notifiedStepEndIds, playStepChime, sendNotification]);

  // Clear notified set when resetting or switching sessions
  useEffect(() => {
    if (!activeSession) {
      setNotifiedStepEndIds(new Set());
    }
  }, [activeSession]);

  /**
   * Start a brand new bake session using Start When (forward) or Bake By (reverse)
   */
  const startNewBake = useCallback((
    mode: ScheduleMode,
    targetDate: Date,
    coldRetardHours: number = 14,
    recipeToUse: Recipe = selectedRecipe,
    startFrom: 'feed' | 'peak' = 'feed'
  ) => {
    const fullRecipe = getRecipeWithSteps(recipeToUse);
    let calculatedSteps = [];
    let startTime: Date;
    let targetBakeBy: Date | undefined;
    let initialStepIndex = 0;

    if (mode === 'start-when') {
      startTime = targetDate;
      if (startFrom === 'peak') {
        const mixIdx = fullRecipe.steps.findIndex(s => s.phase === 'mix' || s.id === 'mix-dough');
        initialStepIndex = mixIdx !== -1 ? mixIdx : 0;
        calculatedSteps = startFromChosenStep(fullRecipe, initialStepIndex, startTime, coldRetardHours);
      } else {
        calculatedSteps = calculateForwardSchedule(fullRecipe, startTime, coldRetardHours);
      }
      targetBakeBy = calculatedSteps[calculatedSteps.length - 1]?.endTime;
    } else {
      targetBakeBy = targetDate;
      const reverseResult = calculateReverseSchedule(fullRecipe, targetBakeBy, coldRetardHours);
      calculatedSteps = reverseResult.steps;
      startTime = reverseResult.calculatedStartTime;
    }

    const newSession: BakeSession = {
      id: `bake-${Date.now()}`,
      recipeId: fullRecipe.id,
      recipeName: fullRecipe.name,
      mode,
      targetStartTime: startTime,
      targetBakeByTime: targetBakeBy,
      coldRetardHours,
      steps: calculatedSteps,
      currentStepIndex: initialStepIndex,
      startedAt: new Date(),
      isCompleted: false,
      flourGrams: fullRecipe.flourGrams,
      waterGrams: fullRecipe.waterGrams,
      starterGrams: fullRecipe.starterGrams,
      saltGrams: fullRecipe.saltGrams,
      hydration: fullRecipe.hydration,
      loavesCount: fullRecipe.loavesCount
    };

    setActiveSession(newSession);
    showToast(`Started ${fullRecipe.name} timeline`, false);

    if (soundEnabled) {
      playStepChime();
    }
  }, [selectedRecipe, soundEnabled, playStepChime, showToast]);

  /**
   * Start current step timer right now and align schedule
   */
  const startCurrentStepNow = useCallback(() => {
    if (!activeSession) return;
    const now = new Date();
    const currIdx = activeSession.currentStepIndex;
    const currentStep = activeSession.steps[currIdx];

    pushUndoSnapshot(`Start ${currentStep.shortName || currentStep.name}`);

    const updatedSteps = [...activeSession.steps];
    const duration = currentStep.durationMinutes;
    const end = new Date(now.getTime() + duration * 60000);

    updatedSteps[currIdx] = {
      ...currentStep,
      startTime: now,
      endTime: end,
      actualStartTime: now
    };

    // Propagate subsequent steps forward
    let cursor = end;
    for (let i = currIdx + 1; i < updatedSteps.length; i++) {
      const step = updatedSteps[i];
      const sStart = cursor;
      const sEnd = new Date(sStart.getTime() + step.durationMinutes * 60000);
      updatedSteps[i] = {
        ...step,
        startTime: sStart,
        endTime: sEnd
      };
      cursor = sEnd;
    }

    setActiveSession({
      ...activeSession,
      steps: updatedSteps,
      targetBakeByTime: updatedSteps[updatedSteps.length - 1]?.endTime
    });
    showToast(`Timer started for ${currentStep.shortName || currentStep.name}`, true);

    if (soundEnabled) {
      playStepChime();
    }
  }, [activeSession, soundEnabled, playStepChime, pushUndoSnapshot, showToast]);

  /**
   * Mark current step complete and advance to next
   */
  const completeCurrentStep = useCallback(() => {
    if (!activeSession) return;
    const now = new Date();
    const currIdx = activeSession.currentStepIndex;
    const currentStep = activeSession.steps[currIdx];
    const nextIdx = currIdx + 1;

    pushUndoSnapshot(`Complete ${currentStep.shortName || currentStep.name}`);

    // Reschedule subsequent steps starting from now
    const updatedSteps = rescheduleFromCurrentStep(activeSession.steps, currIdx, now);
    const isNowCompleted = nextIdx >= updatedSteps.length;

    setActiveSession({
      ...activeSession,
      currentStepIndex: Math.min(nextIdx, updatedSteps.length - 1),
      steps: updatedSteps,
      isCompleted: isNowCompleted,
      completedAt: isNowCompleted ? now : undefined
    });

    showToast(
      isNowCompleted
        ? 'Bake complete! Time to enjoy your loaf'
        : `Completed ${currentStep.shortName || currentStep.name}`,
      true
    );

    if (soundEnabled) {
      if (isNowCompleted) {
        playSuccessCelebration();
      } else {
        playStepChime();
      }
    }
  }, [activeSession, soundEnabled, playStepChime, playSuccessCelebration, pushUndoSnapshot, showToast]);

  /**
   * Step back one milestone cleanly (Easy Reversal)
   */
  const goToPreviousStep = useCallback(() => {
    if (!activeSession || activeSession.currentStepIndex <= 0) return;
    const prevIdx = activeSession.currentStepIndex - 1;
    const prevStep = activeSession.steps[prevIdx];
    pushUndoSnapshot(`Return to ${prevStep.shortName || prevStep.name}`);

    const updatedSteps = activeSession.steps.map((step, idx) => {
      if (idx < prevIdx) {
        return { ...step, status: 'completed' as const };
      } else if (idx === prevIdx) {
        return {
          ...step,
          status: 'current' as const,
          actualStartTime: undefined,
          actualEndTime: undefined
        };
      } else {
        return {
          ...step,
          status: 'upcoming' as const,
          actualStartTime: undefined,
          actualEndTime: undefined
        };
      }
    });

    setActiveSession({
      ...activeSession,
      currentStepIndex: prevIdx,
      steps: updatedSteps,
      isCompleted: false,
      completedAt: undefined
    });
    showToast(`Returned to ${prevStep.shortName || prevStep.name}`, true);
  }, [activeSession, pushUndoSnapshot, showToast]);

  /**
   * Jump to specific step index
   */
  const advanceToStepIndex = useCallback((index: number) => {
    if (!activeSession || index < 0 || index >= activeSession.steps.length) return;
    const targetStep = activeSession.steps[index];
    pushUndoSnapshot(`Move to ${targetStep.shortName || targetStep.name}`);

    const now = new Date();
    const updatedSteps = activeSession.steps.map((step, idx) => {
      if (idx < index) {
        return { ...step, status: 'completed' as const, actualEndTime: now };
      } else if (idx === index) {
        return { ...step, status: 'current' as const, startTime: now, actualStartTime: undefined };
      } else {
        return { ...step, status: 'upcoming' as const, actualStartTime: undefined };
      }
    });

    // Re-propagate forward from this step
    const rescheduled = rescheduleFromCurrentStep(updatedSteps, index - 1 >= 0 ? index - 1 : 0, now);

    setActiveSession({
      ...activeSession,
      currentStepIndex: index,
      steps: rescheduled,
      isCompleted: index === rescheduled.length - 1 && rescheduled[index].isFinalMilestone === true
    });
    showToast(`Moved to ${targetStep.shortName || targetStep.name}`, true);
  }, [activeSession, pushUndoSnapshot, showToast]);

  /**
   * Biological Override: "Bulk is Ready Now" or "Starter Peaked"
   */
  const triggerBiologicalReady = useCallback((stepId: string) => {
    if (!activeSession) return;
    const stepIdx = activeSession.steps.findIndex(s => s.id === stepId);
    if (stepIdx !== -1) {
      const targetStep = activeSession.steps[stepIdx];
      pushUndoSnapshot(`Mark ${targetStep.shortName || targetStep.name} ready early`);

      // Complete this step right now and push forward
      const now = new Date();
      const updatedSteps = rescheduleFromCurrentStep(activeSession.steps, stepIdx, now);
      const nextIdx = Math.min(stepIdx + 1, updatedSteps.length - 1);

      setActiveSession({
        ...activeSession,
        currentStepIndex: nextIdx,
        steps: updatedSteps
      });
      showToast(`Advanced early from ${targetStep.shortName || targetStep.name}`, true);

      if (soundEnabled) playStepChime();
    }
  }, [activeSession, soundEnabled, playStepChime, pushUndoSnapshot, showToast]);

  /**
   * "I'm Running Behind" intelligent handler
   */
  const adjustRunningBehind = useCallback((
    type: 'starter_late' | 'bulk_late' | 'started_late' | 'bake_later' | 'bake_sooner',
    customMinutes: number = 45
  ) => {
    if (!activeSession) return;
    pushUndoSnapshot('Adjust schedule');

    const currentIdx = activeSession.currentStepIndex;
    const currentStep = activeSession.steps[currentIdx];
    const now = new Date();

    const updatedSteps = [...activeSession.steps];
    let updatedColdRetardHours = activeSession.coldRetardHours;

    if (type === 'starter_late') {
      // Extend starter or current step duration by customMinutes
      updatedSteps[currentIdx] = {
        ...currentStep,
        durationMinutes: currentStep.durationMinutes + customMinutes,
        endTime: new Date(currentStep.endTime.getTime() + customMinutes * 60000)
      };
    } else if (type === 'bulk_late') {
      // Find bulk step and add time
      const bulkIdx = updatedSteps.findIndex(s => s.id === 'bulk-complete' || s.id === 'stretch-fold-3' || s.id === 'stretch-fold-4');
      const targetIdx = bulkIdx !== -1 ? bulkIdx : currentIdx;
      updatedSteps[targetIdx] = {
        ...updatedSteps[targetIdx],
        durationMinutes: updatedSteps[targetIdx].durationMinutes + customMinutes,
        endTime: new Date(updatedSteps[targetIdx].endTime.getTime() + customMinutes * 60000)
      };
    } else if (type === 'started_late') {
      // Shift current step start time to right now
      updatedSteps[currentIdx] = {
        ...currentStep,
        startTime: now,
        endTime: new Date(now.getTime() + currentStep.durationMinutes * 60000)
      };
    } else if (type === 'bake_later') {
      // Extend cold retard by customMinutes
      const retardIdx = updatedSteps.findIndex(s => s.isColdRetard);
      if (retardIdx !== -1) {
        const addedMinutes = Math.max(30, customMinutes || 240);
        const newRetardDuration = Math.min(2880, updatedSteps[retardIdx].durationMinutes + addedMinutes);
        updatedSteps[retardIdx] = {
          ...updatedSteps[retardIdx],
          durationMinutes: newRetardDuration
        };
        updatedColdRetardHours = Math.round(newRetardDuration / 60);
      }
    } else if (type === 'bake_sooner') {
      // Shorten cold retard down to minimum 12 hours (720 min)
      const retardIdx = updatedSteps.findIndex(s => s.isColdRetard);
      if (retardIdx !== -1) {
        const newRetardDuration = Math.max(720, updatedSteps[retardIdx].durationMinutes - (customMinutes || 120));
        updatedSteps[retardIdx] = {
          ...updatedSteps[retardIdx],
          durationMinutes: newRetardDuration
        };
        updatedColdRetardHours = Math.round(newRetardDuration / 60);
      }
    }

    // Re-propagate the updated durations forward
    let cursor = updatedSteps[currentIdx].startTime;
    for (let i = currentIdx; i < updatedSteps.length; i++) {
      const step = updatedSteps[i];
      const start = cursor;
      const end = new Date(start.getTime() + step.durationMinutes * 60000);
      updatedSteps[i] = {
        ...step,
        startTime: start,
        endTime: end
      };
      cursor = end;
    }

    setActiveSession({
      ...activeSession,
      coldRetardHours: updatedColdRetardHours,
      steps: updatedSteps,
      targetBakeByTime: updatedSteps[updatedSteps.length - 1]?.endTime
    });
    showToast('Schedule adjusted', true);

    if (soundEnabled) playStepChime();
  }, [activeSession, soundEnabled, playStepChime, pushUndoSnapshot, showToast]);

  /**
   * Start schedule from chosen step mid-bake
   */
  const startFromStep = useCallback((stepIndex: number, effectiveTime: Date = new Date()) => {
    const safeIdx = Math.max(0, Math.min(stepIndex, selectedRecipe.steps.length - 1));
    const stepName = selectedRecipe.steps[safeIdx]?.shortName || selectedRecipe.steps[safeIdx]?.name || 'selected step';

    if (!activeSession) {
      // Create session on selected recipe
      const newSteps = startFromChosenStep(selectedRecipe, safeIdx, effectiveTime, 14);
      setActiveSession({
        id: `bake-${Date.now()}`,
        recipeId: selectedRecipe.id,
        recipeName: selectedRecipe.name,
        mode: 'start-when',
        targetStartTime: effectiveTime,
        targetBakeByTime: newSteps[newSteps.length - 1]?.endTime,
        coldRetardHours: 14,
        steps: newSteps,
        currentStepIndex: safeIdx,
        startedAt: effectiveTime,
        isCompleted: false,
        flourGrams: selectedRecipe.flourGrams,
        waterGrams: selectedRecipe.waterGrams,
        starterGrams: selectedRecipe.starterGrams,
        saltGrams: selectedRecipe.saltGrams,
        hydration: selectedRecipe.hydration,
        loavesCount: selectedRecipe.loavesCount
      });
      showToast(`Started from ${stepName}`, false);
      return;
    }

    pushUndoSnapshot(`Jump to ${stepName}`);
    const updated = startFromChosenStep(selectedRecipe, safeIdx, effectiveTime, activeSession.coldRetardHours);
    setActiveSession({
      ...activeSession,
      steps: updated,
      currentStepIndex: safeIdx,
      targetBakeByTime: updated[updated.length - 1]?.endTime
    });
    showToast(`Jumped to ${stepName}`, true);
  }, [activeSession, selectedRecipe, pushUndoSnapshot, showToast]);

  /**
   * Update Cold Retard Duration Slider (12h - 48h)
   */
  const updateColdRetardHours = useCallback((newHours: number) => {
    if (!activeSession) return;
    const clampedHours = Math.max(12, Math.min(48, newHours));
    const retardIdx = activeSession.steps.findIndex(s => s.isColdRetard);

    if (retardIdx !== -1) {
      pushUndoSnapshot(`Change cold retard to ${clampedHours}h`);
      const updatedSteps = [...activeSession.steps];
      updatedSteps[retardIdx] = {
        ...updatedSteps[retardIdx],
        durationMinutes: clampedHours * 60
      };

      // Propagate forward
      let cursor = updatedSteps[retardIdx].startTime;
      for (let i = retardIdx; i < updatedSteps.length; i++) {
        const step = updatedSteps[i];
        const s = cursor;
        const e = new Date(s.getTime() + step.durationMinutes * 60000);
        updatedSteps[i] = {
          ...step,
          startTime: s,
          endTime: e
        };
        cursor = e;
      }

      setActiveSession({
        ...activeSession,
        coldRetardHours: clampedHours,
        steps: updatedSteps,
        targetBakeByTime: updatedSteps[updatedSteps.length - 1]?.endTime
      });
      showToast(`Cold retard updated to ${clampedHours}h`, true);
    }
  }, [activeSession, pushUndoSnapshot, showToast]);

  /**
   * Save completed bake to history
   */
  const finishAndSaveBake = useCallback((
    rating: number,
    notes: string,
    ambientTemp?: number,
    flourType?: string
  ) => {
    if (!activeSession) return;
    const now = new Date();

    const bakeStep = activeSession.steps.find(s => s.isBakeStep);
    const bulkStep = activeSession.steps.find(s => s.id === 'stretch-fold-4' || s.id === 'bulk-complete');

    const newHistoryEntry: BakeHistoryEntry = {
      id: `history-${Date.now()}`,
      recipeName: activeSession.recipeName,
      loavesCount: activeSession.loavesCount,
      hydration: activeSession.hydration,
      startedAt: activeSession.startedAt.toISOString(),
      bakedAt: (bakeStep ? bakeStep.startTime : now).toISOString(),
      completedAt: now.toISOString(),
      actualBulkMinutes: bulkStep ? bulkStep.durationMinutes : 150,
      actualRetardHours: activeSession.coldRetardHours,
      rating,
      notes,
      ambientTempF: ambientTemp,
      flourType
    };

    setBakeHistory(prev => [newHistoryEntry, ...prev]);
    setActiveSession(prev => prev ? { ...prev, isCompleted: true, rating, notes, completedAt: now } : null);
    showToast('Bake saved to History', false);
  }, [activeSession, showToast]);

  /**
   * Reset session to start over
   */
  const resetSession = useCallback(() => {
    if (activeSession) {
      pushUndoSnapshot('Reset bake session');
    }
    setActiveSession(null);
    cancelRemotePush();
    showToast('Bake session ended', Boolean(activeSession));
  }, [activeSession, cancelRemotePush, pushUndoSnapshot, showToast]);

  /**
   * Delete single bake history entry
   */
  const deleteHistoryEntry = useCallback((id: string) => {
    pushUndoSnapshot('Delete history entry');
    setBakeHistory(prev => prev.filter(entry => entry.id !== id));
    showToast('Bake entry removed', true);
  }, [pushUndoSnapshot, showToast]);

  /**
   * Clear all bake history entries
   */
  const clearAllHistory = useCallback(() => {
    pushUndoSnapshot('Clear bake history');
    setBakeHistory([]);
    showToast('Bake history cleared', true);
  }, [pushUndoSnapshot, showToast]);

  /**
   * Recipe Management
   */
  const saveRecipe = useCallback((recipe: Recipe) => {
    const full = getRecipeWithSteps(recipe);
    setRecipes(prev => {
      const idx = prev.findIndex(r => r.id === full.id);
      let updated: Recipe[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = full;
      } else {
        updated = [...prev, full];
      }
      const customOnly = updated.filter(r => r.isCustom);
      localStorage.setItem(STORAGE_KEYS.CUSTOM_RECIPES, JSON.stringify(customOnly));
      return updated;
    });
    setSelectedRecipeState(full);
    showToast(`Saved "${full.name}"`, false);
  }, [showToast]);

  const deleteRecipe = useCallback((id: string) => {
    pushUndoSnapshot('Delete custom recipe');
    setRecipes(prev => {
      const filtered = prev.filter(r => r.id !== id);
      const customOnly = filtered.filter(r => r.isCustom);
      localStorage.setItem(STORAGE_KEYS.CUSTOM_RECIPES, JSON.stringify(customOnly));
      return filtered;
    });
    setSelectedRecipeState(DEFAULT_RECIPES[0]);
    showToast('Custom recipe deleted', true);
  }, [pushUndoSnapshot, showToast]);

  const scaleRecipeLoaves = useCallback((recipeId: string, newLoavesCount: number) => {
    if (newLoavesCount < 1 || newLoavesCount > 8) return;
    setRecipes(prev => {
      let updatedSelected: Recipe | null = null;
      const updated = prev.map(recipe => {
        if (recipe.id !== recipeId) return recipe;
        const scaleFactor = newLoavesCount / recipe.loavesCount;
        const newFlour = Math.round(recipe.flourGrams * scaleFactor);
        const newWater = Math.round(recipe.waterGrams * scaleFactor);
        const newStarter = Math.round(recipe.starterGrams * scaleFactor);
        const newSalt = Math.round(recipe.saltGrams * scaleFactor);

        const baseScaled: Recipe = {
          ...recipe,
          loavesCount: newLoavesCount,
          flourGrams: newFlour,
          waterGrams: newWater,
          starterGrams: newStarter,
          saltGrams: newSalt
        };
        const scaled = getRecipeWithSteps(baseScaled);
        updatedSelected = scaled;
        return scaled;
      });

      if (updatedSelected) {
        setSelectedRecipeState(updatedSelected);
      }
      return updated;
    });
    showToast(`Scaled to ${newLoavesCount} ${newLoavesCount === 1 ? 'loaf' : 'loaves'}`, false);
  }, [showToast]);

  const updateCustomSeedGrams = useCallback((recipeId: string, customSeedGrams?: number) => {
    setRecipes(prev => {
      let updatedSelected: Recipe | null = null;
      const updated = prev.map(recipe => {
        if (recipe.id !== recipeId) return recipe;
        const base: Recipe = {
          ...recipe,
          customSeedGrams
        };
        const full = getRecipeWithSteps(base);
        updatedSelected = full;
        return full;
      });
      if (updatedSelected) {
        setSelectedRecipeState(updatedSelected);
      }
      return updated;
    });
  }, []);

  return (
    <SourdoughContext.Provider value={{
      recipes,
      selectedRecipe,
      setSelectedRecipe,
      activeSession,
      bakeHistory,
      soundEnabled,
      setSoundEnabled,
      notificationsEnabled,
      setNotificationsEnabled,
      toast,
      showToast,
      dismissToast,
      canUndo: undoStack.length > 0,
      lastUndoLabel: undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null,
      undoLastAction,
      goToPreviousStep,
      isPushSubscribed,
      isPushSubscribing,
      serverStatus,
      lastSyncError,
      apiBaseUrl,
      isIOS,
      isStandalone,
      subscribeToPushNotifications,
      sendTestPush,
      scheduleRemotePush,
      cancelRemotePush,
      setCustomPushServerUrl,
      startNewBake,
      startCurrentStepNow,
      completeCurrentStep,
      advanceToStepIndex,
      triggerBiologicalReady,
      adjustRunningBehind,
      startFromStep,
      updateColdRetardHours,
      finishAndSaveBake,
      resetSession,
      deleteHistoryEntry,
      clearAllHistory,
      saveRecipe,
      deleteRecipe,
      scaleRecipeLoaves,
      updateCustomSeedGrams
    }}>
      {children}
    </SourdoughContext.Provider>
  );
};

export const useSourdough = () => {
  const context = useContext(SourdoughContext);
  if (!context) {
    throw new Error('useSourdough must be used within a SourdoughProvider');
  }
  return context;
};
