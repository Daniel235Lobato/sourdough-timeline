import React from 'react';
import { Undo2, X, CheckCircle2 } from 'lucide-react';
import { useSourdough } from '../../context/SourdoughContext';

export const ToastBar: React.FC = () => {
  const { toast, canUndo, undoLastAction, dismissToast } = useSourdough();

  if (!toast) return null;

  return (
    <div
      className="fixed left-0 right-0 bottom-24 z-50 px-4 flex justify-center pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-auto max-w-md w-full bg-[#2E1E14] text-[#FAF5EE] rounded-2xl px-3.5 py-2.5 shadow-lg border border-[#986A4C]/40 flex items-center justify-between gap-2.5 animate-fade-in">
        <div className="flex items-center space-x-2 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-[#E7CEB5] shrink-0" />
          <span className="text-xs font-semibold truncate">{toast.message}</span>
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {toast.canUndo && canUndo && (
            <button
              type="button"
              onClick={undoLastAction}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-[#E7CEB5] hover:bg-[#FAF5EE] text-[#2E1E14] font-bold text-[11px] transition-colors active-press"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
          )}

          <button
            type="button"
            onClick={dismissToast}
            className="p-1 rounded-lg text-[#FAF5EE]/70 hover:text-[#FAF5EE] hover:bg-white/10 transition-colors"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
