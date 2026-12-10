import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Plus,
  ReceiptText,
  Sparkles,
  UserCheck,
  Wand2,
  Zap,
} from 'lucide-react';
import type { DocumentType, QuoteLineItem, SavedClient } from '../types/quote';
import { applyMaterialsMarkup, formatAud } from '../utils/quoteMath';
import { SAMPLE_JOB_NOTES, TRADE_LINE_PRESETS, type TradeLinePreset } from '../utils/quoteParser';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
}

interface VoiceCapturePanelProps {
  note: string;
  docType: DocumentType;
  isGenerating: boolean;
  remainingFreeQuotes: number;
  freeLimit: number;
  errorMessage: string | null;
  canUseLocalFallback: boolean;
  savedClients: SavedClient[];
  onNoteChange: (value: string) => void;
  onDocTypeChange: (nextType: DocumentType) => void;
  onGenerate: (options?: { useLocalParser?: boolean }) => void;
  onAddPresetLineItem: (item: Omit<QuoteLineItem, 'id'>) => void;
  onApplySavedClient: (client: SavedClient) => void;
  onOpenProModal: () => void;
}

export function VoiceCapturePanel({
  note,
  docType,
  isGenerating,
  remainingFreeQuotes,
  freeLimit,
  errorMessage,
  canUseLocalFallback,
  savedClients,
  onNoteChange,
  onDocTypeChange,
  onGenerate,
  onAddPresetLineItem,
  onApplySavedClient,
  onOpenProModal,
}: VoiceCapturePanelProps) {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [showMarkupCalc, setShowMarkupCalc] = useState(false);
  const [materialsCost, setMaterialsCost] = useState('400');
  const [markupPercent, setMarkupPercent] = useState('20');
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const pressStartRef = useRef<number>(0);
  const startedOnPointerDownRef = useRef<boolean>(false);
  const baseNoteRef = useRef<string>('');
  const noteRef = useRef<string>(note);
  noteRef.current = note;

  const isSpeechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore teardown errors
      }
    };
  }, []);

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsListening(false);
    setInterimTranscript('');
  };

  const startListening = () => {
    if (!isSpeechSupported) {
      setSpeechNotice('Voice dictation is not supported in this browser — type or paste your job notes below.');
      return;
    }

    setSpeechNotice(null);
    const SpeechCtor = (window as SpeechWindow).SpeechRecognition || (window as SpeechWindow).webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'en-AU';
      recognition.continuous = true;
      recognition.interimResults = true;

      baseNoteRef.current = noteRef.current.trim();

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        if (finalChunk.trim()) {
          const nextBase = baseNoteRef.current
            ? `${baseNoteRef.current} ${finalChunk.trim()}`
            : finalChunk.trim();
          baseNoteRef.current = nextBase;
          onNoteChange(nextBase);
        }
        setInterimTranscript(interimChunk.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechNotice('Microphone permission blocked. Allow mic access or type your job notes below.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSpeechNotice('Voice capture paused — tap again or keep typing your job details.');
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setSpeechNotice('Could not start microphone right now. Type or paste your job details below.');
      setIsListening(false);
    }
  };

  const handleVoicePointerDown = () => {
    pressStartRef.current = Date.now();
    if (!isListening && isSpeechSupported) {
      startedOnPointerDownRef.current = true;
      startListening();
    } else {
      startedOnPointerDownRef.current = false;
    }
  };

  const handleVoicePointerUp = () => {
    const heldMs = Date.now() - pressStartRef.current;
    if (heldMs > 450 && isListening) {
      stopListening();
      startedOnPointerDownRef.current = false;
    }
  };

  const handleVoiceButtonClick = () => {
    if (startedOnPointerDownRef.current) {
      startedOnPointerDownRef.current = false;
      return;
    }
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleFillSampleNote = () => {
    const sample = SAMPLE_JOB_NOTES[sampleIndex % SAMPLE_JOB_NOTES.length];
    onNoteChange(sample.note);
    setSampleIndex((prev) => (prev + 1) % SAMPLE_JOB_NOTES.length);
    setSpeechNotice(null);
  };

  const showAddedFeedback = (label: string) => {
    setPresetFeedback(`Added "${label}" to Preview`);
    window.setTimeout(() => setPresetFeedback(null), 2200);
  };

  const handlePresetTap = (preset: TradeLinePreset) => {
    if (preset.isMaterialsMarkup) {
      setShowMarkupCalc((prev) => !prev);
      return;
    }
    onAddPresetLineItem({
      description: preset.description,
      qty: preset.qty,
      unit: preset.unit,
      unitPrice: preset.unitPrice,
    });
    showAddedFeedback(preset.label);
  };

  const handleAddMarkedUpMaterials = () => {
    const base = Math.max(0, Number(materialsCost) || 0);
    const pct = Math.max(0, Number(markupPercent) || 0);
    const finalPrice = applyMaterialsMarkup(base, pct);
    onAddPresetLineItem({
      description: `Trade materials supply (inc. ${pct}% markup)`,
      qty: 1,
      unit: 'lot',
      unitPrice: finalPrice,
    });
    setShowMarkupCalc(false);
    showAddedFeedback(`Materials + ${pct}%`);
  };

  const nextSampleLabel = SAMPLE_JOB_NOTES[sampleIndex % SAMPLE_JOB_NOTES.length].label;
  const computedMaterialsTotal = applyMaterialsMarkup(Number(materialsCost) || 0, Number(markupPercent) || 0);

  return (
    <section
      aria-label="Job details capture"
      className="no-print flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-6"
    >
      {/* Heading + subtle unboxed usage counter */}
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-50 text-balance leading-tight">
          Voice or Note to GST Quote
        </h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-300">
          <span className="font-mono tabular-nums font-medium text-amber-400">
            {remainingFreeQuotes} of {freeLimit} free quotes remaining
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenProModal}
            className="font-semibold text-slate-200 underline decoration-amber-500/60 underline-offset-4 hover:text-amber-300 transition-colors"
          >
            Upgrade to Unlimited — $25/mo
          </button>
        </div>
      </div>

      {/* Document Type Toggle: QUOTE vs TAX INVOICE */}
      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-slate-400">Document Type</span>
        <div
          role="group"
          aria-label="Document type"
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-700/80 bg-[#0F172A] p-1"
        >
          <button
            type="button"
            onClick={() => onDocTypeChange('QUOTE')}
            aria-pressed={docType === 'QUOTE'}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold transition-all whitespace-nowrap ${
              docType === 'QUOTE'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
          >
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            QUOTE
          </button>
          <button
            type="button"
            onClick={() => onDocTypeChange('TAX INVOICE')}
            aria-pressed={docType === 'TAX INVOICE'}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold transition-all whitespace-nowrap ${
              docType === 'TAX INVOICE'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
          >
            <ReceiptText className="h-4 w-4 shrink-0" aria-hidden="true" />
            TAX INVOICE
          </button>
        </div>
      </div>

      {/* Repeat Client Quick-Pick (when saved clients exist) */}
      {savedClients.length > 0 && (
        <div className="space-y-1.5">
          <label htmlFor="quick-client-select" className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <UserCheck className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Quick-Fill Repeat Client
          </label>
          <select
            id="quick-client-select"
            defaultValue=""
            onChange={(e) => {
              const found = savedClients.find((c) => c.id === e.target.value);
              if (found) {
                onApplySavedClient(found);
                showAddedFeedback(`Client: ${found.name}`);
                e.target.value = '';
              }
            }}
            className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-[#0F172A] px-3.5 text-base text-slate-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="">Select a saved client ({savedClients.length})...</option>
            {savedClients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
                {client.siteAddress ? ` — ${client.siteAddress}` : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Large Thumb-Friendly Voice Capture Button */}
      <div className="space-y-2">
        <button
          type="button"
          onPointerDown={handleVoicePointerDown}
          onPointerUp={handleVoicePointerUp}
          onClick={handleVoiceButtonClick}
          aria-pressed={isListening}
          className={`flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl border-2 px-4 py-3 text-base font-bold transition-all active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
            isListening
              ? 'border-rose-400 bg-rose-500/20 text-rose-100'
              : 'border-amber-500/60 bg-slate-800 text-slate-50 hover:border-amber-400 hover:bg-slate-800/80'
          }`}
        >
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-full shrink-0 ${
              isListening ? 'bg-rose-500 text-white animate-pulse' : 'bg-amber-500 text-slate-950'
            }`}
          >
            {isListening ? (
              <MicOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <span className="text-left leading-snug min-w-0">
            <span className="block">
              {isListening ? 'Listening (en-AU) — Tap to Stop' : 'Hold or Tap to Speak Job Details'}
            </span>
            <span className="block text-xs font-medium text-slate-300 truncate">
              {isListening
                ? interimTranscript || 'Speak materials, hours, rate, address, and GST...'
                : 'Australian English voice dictation · hands-free on site'}
            </span>
          </span>
        </button>

        {speechNotice && (
          <p className="text-xs font-medium text-amber-300" role="status">
            {speechNotice}
          </p>
        )}
      </div>

      {/* Editable Job Note Textarea + Sample Pill Button */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="job-note-input" className="text-sm font-semibold text-slate-200">
            Rough Job Notes
          </label>
          <button
            type="button"
            onClick={handleFillSampleNote}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Try Sample ({nextSampleLabel})
          </button>
        </div>

        <textarea
          id="job-note-input"
          rows={4}
          value={interimTranscript ? `${note}${note ? ' ' : ''}${interimTranscript}` : note}
          onChange={(e) => {
            setInterimTranscript('');
            onNoteChange(e.target.value);
          }}
          placeholder='e.g. "40m Colorbond fence at 14 King St, materials $2400, 2 days labour at $95/hr, add GST"'
          className="w-full rounded-xl border border-slate-700 bg-[#0F172A] p-3.5 text-base leading-relaxed text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
        />
      </div>

      {/* Error State with Explicit Local Parser Recovery */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-3 text-sm text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
          {canUseLocalFallback && (
            <button
              type="button"
              onClick={() => onGenerate({ useLocalParser: true })}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 text-xs font-bold text-amber-200 hover:bg-amber-500/30 transition-colors"
            >
              Use Instant Local Parser Instead
            </button>
          )}
        </div>
      )}

      {/* Primary Action CTA: Hi-Vis Amber */}
      <button
        type="button"
        disabled={isGenerating}
        onClick={() => onGenerate()}
        className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 text-base font-extrabold text-slate-950 hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-lg shadow-amber-500/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        {isGenerating ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Structuring {docType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote'}...
          </>
        ) : (
          <>
            <Wand2 className="h-5 w-5" aria-hidden="true" />
            Generate {docType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote'}
          </>
        )}
      </button>

      {/* Quick Australian Trade Line-Item Presets */}
      <div className="border-t border-slate-800 pt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-300">Quick Trade Presets (Tap to Add)</span>
          {presetFeedback && (
            <span role="status" className="text-xs font-semibold text-emerald-400">
              {presetFeedback}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {TRADE_LINE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handlePresetTap(preset)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all active:scale-[0.98] ${
                preset.isMaterialsMarkup && showMarkupCalc
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-slate-700 bg-slate-800/90 text-slate-100 hover:border-amber-400/60 hover:bg-slate-800'
              }`}
            >
              <Plus className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {showMarkupCalc && (
          <div className="rounded-xl border border-amber-500/30 bg-[#0F172A] p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="preset-materials-cost" className="block text-xs font-semibold text-slate-300 mb-1">
                  Materials Cost ($)
                </label>
                <input
                  id="preset-materials-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={materialsCost}
                  onChange={(e) => setMaterialsCost(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-800 px-3 font-mono tabular-nums text-base text-slate-50 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="preset-markup-pct" className="block text-xs font-semibold text-slate-300 mb-1">
                  Markup (%)
                </label>
                <input
                  id="preset-markup-pct"
                  type="number"
                  min={0}
                  max={300}
                  step="any"
                  value={markupPercent}
                  onChange={(e) => setMarkupPercent(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-800 px-3 font-mono tabular-nums text-base text-slate-50 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleAddMarkedUpMaterials}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Materials Line ({formatAud(computedMaterialsTotal)})
            </button>
          </div>
        )}
      </div>

      {/* Subtle Upgrade Row */}
      <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3.5">
        <div className="text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-100">Quoting every week?</span>{' '}
          Unlock unlimited AI quotes &amp; tax invoices.
        </div>
        <button
          type="button"
          onClick={onOpenProModal}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-slate-800 px-3.5 text-xs font-bold text-amber-400 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Zap className="h-3.5 w-3.5 fill-amber-400" aria-hidden="true" />
          Go Pro · $25/mo
        </button>
      </div>
    </section>
  );
}
