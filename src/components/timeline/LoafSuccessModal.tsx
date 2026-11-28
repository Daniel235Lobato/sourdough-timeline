import React, { useState } from 'react';
import { format } from 'date-fns';
import { Star, Bookmark, RotateCcw, Check, X } from 'lucide-react';
import { useSourdough } from '../../context/SourdoughContext';
import { CompletedLoafAnimation } from '../animations/CompletedLoafAnimation';
import { Modal } from '../common/Modal';

interface LoafSuccessModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onBakeAnother: () => void;
}

export const LoafSuccessModal: React.FC<LoafSuccessModalProps> = ({ isOpen, onClose, onBakeAnother }) => {
  const { activeSession, finishAndSaveBake, resetSession } = useSourdough();
  const [rating, setRating] = useState<number>(5);
  const [notes, setNotes] = useState<string>('');
  const [ambientTemp, setAmbientTemp] = useState<number>(75);
  const [flourType, setFlourType] = useState<string>('Unbleached Bread Flour');
  const [isSaved, setIsSaved] = useState<boolean>(false);

  if (!isOpen || !activeSession) return null;

  const bakeStep = activeSession.steps.find(s => s.isBakeStep);

  const handleSave = () => {
    finishAndSaveBake(
      rating,
      notes.trim() || 'Completed sourdough bake.',
      ambientTemp,
      flourType
    );
    setIsSaved(true);
  };

  const handleRestart = () => {
    resetSession();
    onBakeAnother();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => onClose && onClose()}
      maxWidthClass="max-w-md"
      backdropClass="bg-[#2E1E14]/60 backdrop-blur-sm"
      cardClass="max-h-[95vh] bg-[#FAF5EE] border border-[#D1C1A8] text-[#2E1E14]"
    >
      {/* Top Close / Return to Timeline Button */}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Return to completed timeline"
          className="absolute top-4 right-4 p-1.5 rounded-full text-[#2E1E14]/60 hover:text-[#2E1E14] hover:bg-[#E7CEB5] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* Animated Celebration & Completion Badge */}
      <CompletedLoafAnimation />
      <div className="flex justify-center mt-1">
        <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#E7CEB5] border border-[#D1C1A8] text-[11px] font-bold text-[#2E1E14]">
          <Check className="w-3.5 h-3.5 text-[#986A4C]" />
          <span>All {activeSession.steps.length} of {activeSession.steps.length} Steps Completed</span>
        </span>
      </div>

        {/* Loaf Specs Grid */}
        <div className="bg-[#E7CEB5] rounded-2xl p-4 my-4 border border-[#D1C1A8]">
          <div className="grid grid-cols-3 gap-2 text-center pb-3 border-b border-[#D1C1A8]">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#2E1E14]/70">Yield</span>
              <p className="font-serif text-sm font-bold text-[#2E1E14]">
                {activeSession.loavesCount} Loaves
              </p>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-[#2E1E14]/70">Hydration</span>
              <p className="font-serif text-sm font-bold text-[#2E1E14]">
                {activeSession.hydration}%
              </p>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-[#2E1E14]/70">Retard</span>
              <p className="font-serif text-sm font-bold text-[#2E1E14]">
                {activeSession.coldRetardHours}h
              </p>
            </div>
          </div>

          <div className="pt-3 space-y-1.5 text-xs text-[#2E1E14]">
            <div className="flex justify-between">
              <span className="text-[#2E1E14]/75">Started:</span>
              <span className="font-mono font-bold">{format(activeSession.startedAt, 'EEE, h:mm a')}</span>
            </div>
            {bakeStep && (
              <div className="flex justify-between">
                <span className="text-[#2E1E14]/75">Baked:</span>
                <span className="font-mono font-bold">{format(bakeStep.startTime, 'EEE, h:mm a')}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#986A4C]">
              <span>Loaf Ready:</span>
              <span className="font-mono">{format(new Date(), 'EEE, h:mm a')}</span>
            </div>
          </div>
        </div>

        {/* Rating & Notes */}
        {!isSaved ? (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#2E1E14] mb-1.5 text-center">
                How did your bake turn out?
              </label>
              <div className="flex items-center justify-center space-x-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} out of 5 stars`}
                    className="p-1.5 transition-transform hover:scale-125 focus:outline-none"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= rating
                          ? 'fill-[#2E1E14] text-[#2E1E14] drop-shadow-xs'
                          : 'text-[#D1C1A8]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#2E1E14]/70 uppercase tracking-wider mb-1">
                Bake Notes & Observations:
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Crumb texture, oven spring, taste, adjustments for next time..."
                rows={2}
                className="w-full bg-[#E7CEB5] border border-[#D1C1A8] rounded-xl p-3 text-xs text-[#2E1E14] placeholder:text-[#2E1E14]/50 focus:outline-none focus:ring-2 focus:ring-[#2E1E14] resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-[#2E1E14]/70 uppercase tracking-wider mb-1">Room Temp (°F)</label>
                <input
                  type="number"
                  value={ambientTemp}
                  onChange={(e) => setAmbientTemp(Number(e.target.value))}
                  className="w-full bg-[#E7CEB5] border border-[#D1C1A8] rounded-xl p-2.5 text-xs font-semibold text-[#2E1E14] focus:outline-none focus:ring-2 focus:ring-[#2E1E14]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#2E1E14]/70 uppercase tracking-wider mb-1">Flour Used</label>
                <input
                  type="text"
                  value={flourType}
                  onChange={(e) => setFlourType(e.target.value)}
                  className="w-full bg-[#E7CEB5] border border-[#D1C1A8] rounded-xl p-2.5 text-xs font-semibold text-[#2E1E14] focus:outline-none focus:ring-2 focus:ring-[#2E1E14]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="w-full py-3.5 px-4 bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE] rounded-2xl font-bold text-sm flex items-center justify-center space-x-2 shadow-md transition-all active-press"
            >
              <Bookmark className="w-4 h-4" />
              <span>Save to History</span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              className="w-full py-2.5 px-4 text-[#2E1E14]/70 hover:text-[#2E1E14] font-semibold text-xs flex items-center justify-center space-x-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Skip &amp; Plan Another Bake</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-[#E7CEB5] rounded-2xl border border-[#D1C1A8] text-center space-y-1 text-[#2E1E14]">
              <div className="flex items-center justify-center space-x-1.5 text-[#2E1E14] font-bold text-xs">
                <Check className="w-4 h-4 text-[#986A4C]" />
                <span>Saved to your Bake History!</span>
              </div>
              <p className="text-[11px] text-[#2E1E14]/75">
                Your timing, crumb rating, and notes are preserved.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRestart}
              className="w-full py-3.5 bg-[#2E1E14] hover:bg-[#986A4C] text-[#FAF5EE] rounded-2xl font-bold text-sm flex items-center justify-center space-x-2 transition-all active-press shadow-xs"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Plan Another Bake</span>
            </button>
          </div>
        )}
    </Modal>
  );
};
