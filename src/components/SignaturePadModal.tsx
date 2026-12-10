import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, X } from 'lucide-react';
import type { CustomerSignature } from '../types/quote';
import { getTodayIso } from '../utils/quoteMath';

interface SignaturePadModalProps {
  isOpen: boolean;
  defaultSignerName: string;
  onClose: () => void;
  onSave: (signature: CustomerSignature) => void;
}

export function SignaturePadModal({
  isOpen,
  defaultSignerName,
  onClose,
  onSave,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [signedBy, setSignedBy] = useState(defaultSignerName);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSignedBy(defaultSignerName && defaultSignerName !== 'Valued Client' ? defaultSignerName : '');
    setHasStrokes(false);
    setError('');

    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.round(rect.width || 320));
    const height = Math.max(180, Math.round(rect.height || 200));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  }, [isOpen, defaultSignerName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getPoint(e);
    isDrawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHasStrokes(true);
    setError('');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width || canvas.width, rect.height || canvas.height);
    setHasStrokes(false);
    setError('');
  };

  const handleSave = () => {
    if (!hasStrokes) {
      setError('Ask the customer to sign inside the box first.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave({
      dataUrl,
      signedBy: signedBy.trim() || defaultSignerName || 'Customer',
      signedAt: getTodayIso(),
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#0F172A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <PenTool className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="signature-modal-title" className="font-display text-lg font-bold text-slate-50">
                Customer Approval Signature
              </h2>
              <p className="text-xs text-slate-400">Sign with finger or stylus on screen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signature pad"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label htmlFor="signer-name-input" className="block text-sm font-semibold text-slate-200 mb-1.5">
              Customer Name
            </label>
            <input
              id="signer-name-input"
              type="text"
              value={signedBy}
              onChange={(e) => setSignedBy(e.target.value)}
              placeholder="e.g. Dave Thompson"
              className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">Sign Below</span>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border-2 border-dashed border-slate-600 bg-white">
              <canvas
                ref={canvasRef}
                data-testid="signature-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block h-48 w-full touch-none cursor-crosshair"
              />
            </div>
            {error && <p className="text-xs font-medium text-rose-400">{error}</p>}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-800 px-5 py-4 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Save Signature
          </button>
        </div>
      </div>
    </div>
  );
}
