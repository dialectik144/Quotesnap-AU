import { useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Camera,
  Check,
  MessageSquareText,
  PenTool,
  Plus,
  Printer,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  BusinessProfile,
  CustomerSignature,
  DiscountType,
  DocumentType,
  GstMode,
  QuoteDocument,
  QuoteLineItem,
  QuoteStatus,
} from '../types/quote';
import { compressImageFile } from '../utils/imageResize';
import {
  buildSmsSummary,
  calculateLineTotal,
  calculateQuoteTotals,
  formatAbn,
  formatAuDate,
  formatAud,
  formatBsb,
  formatDocumentReference,
} from '../utils/quoteMath';
import { SignaturePadModal } from './SignaturePadModal';

interface QuoteDocumentPreviewProps {
  quote: QuoteDocument | null;
  docType: DocumentType;
  profile: BusinessProfile;
  onUpdateQuote: (updated: QuoteDocument) => void;
  onConvertDocType: (nextType: DocumentType) => void;
  onSaveClientFromQuote: (quote: QuoteDocument) => void;
  onStartBlankQuote: () => void;
  onOpenProfile: () => void;
}

const QUOTE_STATUSES: QuoteStatus[] = ['Draft', 'Sent', 'Accepted', 'Paid'];

export function QuoteDocumentPreview({
  quote,
  docType,
  profile,
  onUpdateQuote,
  onConvertDocType,
  onSaveClientFromQuote,
  onStartBlankQuote,
  onOpenProfile,
}: QuoteDocumentPreviewProps) {
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [clientSavedToast, setClientSavedToast] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePrintPdf = () => {
    window.print();
  };

  const copyTextToClipboard = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch {
      // Fallback below
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  };

  const handleNativeShare = async () => {
    if (!quote) return;
    const summary = buildSmsSummary(quote, profile);
    const ref = formatDocumentReference(quote.docType, quote.sequenceNumber);
    const title = `${quote.docType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote'} ${ref} — ${profile.businessName || 'QuoteSnap AU'}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: summary });
        if (quote.status === 'Draft') {
          onUpdateQuote({ ...quote, status: 'Sent' });
        }
        setShareFeedback('Shared!');
        window.setTimeout(() => setShareFeedback(null), 2400);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    await copyTextToClipboard(summary);
    if (quote.status === 'Draft') {
      onUpdateQuote({ ...quote, status: 'Sent' });
    }
    setShareFeedback('Copied for SMS / WhatsApp / Email');
    window.setTimeout(() => setShareFeedback(null), 2600);
  };

  const handleCopySms = async () => {
    if (!quote) return;
    const summary = buildSmsSummary(quote, profile);
    await copyTextToClipboard(summary);
    setShareFeedback('Copied SMS summary');
    window.setTimeout(() => setShareFeedback(null), 2400);
  };

  const handleFieldChange = <K extends keyof QuoteDocument>(key: K, value: QuoteDocument[K]) => {
    if (!quote) return;
    onUpdateQuote({ ...quote, [key]: value });
  };

  const handleLineItemChange = (id: string, patch: Partial<QuoteLineItem>) => {
    if (!quote) return;
    const nextItems = quote.lineItems.map((item) => (item.id === id ? { ...item, ...patch } : item));
    onUpdateQuote({ ...quote, lineItems: nextItems });
  };

  const handleAddLineItem = () => {
    if (!quote) return;
    const newItem: QuoteLineItem = {
      id: `manual-${Date.now().toString(36)}`,
      description: 'Additional materials or labour',
      qty: 1,
      unit: 'lot',
      unitPrice: 0,
    };
    onUpdateQuote({ ...quote, lineItems: [...quote.lineItems, newItem] });
  };

  const handleRemoveLineItem = (id: string) => {
    if (!quote || quote.lineItems.length <= 1) return;
    onUpdateQuote({
      ...quote,
      lineItems: quote.lineItems.filter((item) => item.id !== id),
    });
  };

  const handleTermChange = (index: number, value: string) => {
    if (!quote) return;
    const nextTerms = [...quote.exclusionsAndTerms];
    nextTerms[index] = value;
    onUpdateQuote({ ...quote, exclusionsAndTerms: nextTerms });
  };

  const handleGstModeChange = (mode: GstMode) => {
    if (!quote) return;
    onUpdateQuote({ ...quote, gstMode: mode });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!quote) return;
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setPhotoError(null);

    const remainingSlots = Math.max(0, 2 - (quote.sitePhotos?.length || 0));
    if (remainingSlots === 0) {
      setPhotoError('Maximum 2 site photos per quote.');
      e.target.value = '';
      return;
    }

    try {
      const addedPhotos = [];
      for (const file of Array.from(files).slice(0, remainingSlots)) {
        const dataUrl = await compressImageFile(file, 900, 700, 0.74, 'image/jpeg');
        addedPhotos.push({
          id: `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          caption: `Site photo ${(quote.sitePhotos?.length || 0) + addedPhotos.length + 1}`,
        });
      }
      onUpdateQuote({
        ...quote,
        sitePhotos: [...(quote.sitePhotos || []), ...addedPhotos].slice(0, 2),
      });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not attach photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    if (!quote) return;
    onUpdateQuote({
      ...quote,
      sitePhotos: (quote.sitePhotos || []).filter((p) => p.id !== photoId),
    });
  };

  const handlePhotoCaptionChange = (photoId: string, caption: string) => {
    if (!quote) return;
    onUpdateQuote({
      ...quote,
      sitePhotos: (quote.sitePhotos || []).map((p) => (p.id === photoId ? { ...p, caption } : p)),
    });
  };

  const handleSaveSignature = (signature: CustomerSignature) => {
    if (!quote) return;
    onUpdateQuote({
      ...quote,
      customerSignature: signature,
      status: quote.status === 'Draft' || quote.status === 'Sent' ? 'Accepted' : quote.status,
    });
  };

  const handleSaveClientClick = () => {
    if (!quote || !quote.clientName.trim()) return;
    onSaveClientFromQuote(quote);
    setClientSavedToast(true);
    window.setTimeout(() => setClientSavedToast(false), 2200);
  };

  const activeDocType = quote?.docType ?? docType;
  const totals = quote
    ? calculateQuoteTotals(quote.lineItems, quote.gstMode, quote.discountType || 'fixed', quote.discountValue || 0)
    : null;
  const docRef = quote
    ? formatDocumentReference(quote.docType, quote.sequenceNumber)
    : formatDocumentReference(docType, 1042);

  return (
    <section aria-label="Live editable quote preview" className="print-only-container flex flex-col gap-3.5 min-w-0">
      {/* Action & Export Toolbar (Hidden in Print) */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 sm:p-4">
        {/* Primary Export Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!quote}
            onClick={handleNativeShare}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-100 hover:border-amber-400/70 hover:bg-slate-700/80 disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            {shareFeedback ? (
              <>
                <Check className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{shareFeedback}</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Share Quote (SMS / WhatsApp)</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!quote}
            onClick={handlePrintPdf}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download PDF / Print</span>
          </button>
        </div>

        {/* Secondary Quote Controls: GST Mode + One-Tap Tax Invoice Convert + Status */}
        {quote && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
            {/* 3-Way GST Selector */}
            <div
              role="group"
              aria-label="GST calculation mode"
              className="grid grid-cols-3 rounded-xl border border-slate-700 bg-[#0F172A] p-0.5 w-full sm:w-auto"
            >
              <button
                type="button"
                onClick={() => handleGstModeChange('add')}
                className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  quote.gstMode === 'add' ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                +10% GST
              </button>
              <button
                type="button"
                onClick={() => handleGstModeChange('included')}
                className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  quote.gstMode === 'included' ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Inc. GST
              </button>
              <button
                type="button"
                onClick={() => handleGstModeChange('gst_free')}
                className={`min-h-[38px] rounded-lg px-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  quote.gstMode === 'gst_free' ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                GST-Free
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {/* One-tap Quote <-> Tax Invoice Converter */}
              <button
                type="button"
                onClick={() => onConvertDocType(quote.docType === 'QUOTE' ? 'TAX INVOICE' : 'QUOTE')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {quote.docType === 'QUOTE' ? 'Convert to Tax Invoice' : 'Switch to Quote'}
              </button>

              {/* Status Selector */}
              <select
                aria-label="Quote status"
                value={quote.status || 'Draft'}
                onChange={(e) => handleFieldChange('status', e.target.value as QuoteStatus)}
                className="min-h-[40px] rounded-xl border border-slate-700 bg-[#0F172A] px-3 text-base sm:text-xs font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {QUOTE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleCopySms}
                aria-label="Copy SMS Summary"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 whitespace-nowrap"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Copy SMS
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Crisp Print-Ready White A4 Sheet */}
      <article
        data-testid="quote-a4-sheet"
        className="print-sheet rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-black/40 p-4 sm:p-8 lg:p-10 min-w-0"
      >
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 sm:gap-6 border-b-2 border-slate-900 pb-5">
          <div className="flex items-start gap-3.5 min-w-0 max-w-lg">
            {profile.logoDataUrl && (
              <img
                src={profile.logoDataUrl}
                alt={`${profile.businessName || 'Business'} logo`}
                className="h-14 w-14 sm:h-16 sm:w-16 rounded-lg object-contain border border-slate-200 bg-white p-1 shrink-0"
              />
            )}
            <div className="space-y-1 min-w-0">
              {profile.businessName.trim() ? (
                <>
                  <h2 className="font-display text-xl sm:text-[22px] font-extrabold leading-snug tracking-tight text-slate-950 text-balance">
                    {profile.businessName}
                  </h2>
                  <div className="space-y-0.5 text-sm text-slate-600">
                    {profile.abn && (
                      <p className="font-mono tabular-nums font-semibold text-slate-800">
                        ABN {formatAbn(profile.abn)}
                      </p>
                    )}
                    <p className="flex flex-wrap items-center gap-x-2 break-all sm:break-normal">
                      {profile.phone && <span className="font-mono tabular-nums">{profile.phone}</span>}
                      {profile.phone && profile.email && <span aria-hidden="true">·</span>}
                      {profile.email && <span>{profile.email}</span>}
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-slate-900">Your Trade Business Name</h2>
                  <p className="text-xs font-mono text-slate-500">ABN 00 000 000 000</p>
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs font-bold text-slate-800 hover:bg-amber-100 hover:border-amber-400 transition-colors"
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Business Details, ABN &amp; Logo
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="sm:text-right space-y-1 shrink-0">
            <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              {activeDocType === 'TAX INVOICE' && quote?.gstMode === 'gst_free' ? 'INVOICE' : activeDocType}
            </p>
            <dl className="grid grid-cols-2 sm:flex sm:flex-col gap-x-4 gap-y-0.5 text-xs sm:text-sm text-slate-600">
              <div className="flex sm:justify-end gap-1.5">
                <dt className="font-medium text-slate-500">Ref:</dt>
                <dd className="font-mono tabular-nums font-bold text-slate-900">{docRef}</dd>
              </div>
              {quote && (
                <>
                  <div className="flex sm:justify-end gap-1.5">
                    <dt className="font-medium text-slate-500">Issued:</dt>
                    <dd className="font-mono tabular-nums text-slate-800">{formatAuDate(quote.issueDate)}</dd>
                  </div>
                  <div className="flex sm:justify-end gap-1.5">
                    <dt className="font-medium text-slate-500">
                      {activeDocType === 'TAX INVOICE' ? 'Due:' : 'Valid Until:'}
                    </dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatAuDate(quote.dueDate)}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>
        </div>

        {/* Empty / Ready Sheet Body */}
        {!quote ? (
          <div className="py-10 sm:py-16 text-center space-y-4">
            <p className="font-display text-xl font-bold text-slate-900">
              Ready to build a GST-compliant {activeDocType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote'}
            </p>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
              Speak your job details, tap a Quick Trade Preset, or load a sample job note. Every line item, discount,
              site photo, and customer signature is editable right here.
            </p>
            <div className="no-print pt-2">
              <button
                type="button"
                onClick={onStartBlankQuote}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-5 text-sm font-bold text-slate-800 hover:bg-slate-100 transition-colors"
              >
                Or start with a blank editable sheet
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Client & Site Details (Inline Editable + Quick Save Client) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">Client &amp; Job Site</span>
                <button
                  type="button"
                  onClick={handleSaveClientClick}
                  className="no-print inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:border-amber-500 hover:bg-amber-50 transition-colors"
                >
                  {clientSavedToast ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Client Saved
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      Save Client
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sheet-client-name" className="block text-xs font-semibold text-slate-500 mb-0.5">
                    Client Name
                  </label>
                  <input
                    id="sheet-client-name"
                    type="text"
                    value={quote.clientName}
                    onChange={(e) => handleFieldChange('clientName', e.target.value)}
                    className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-base font-bold text-slate-950 hover:border-slate-300 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sheet-job-address" className="block text-xs font-semibold text-slate-500 mb-0.5">
                    Job Site Address
                  </label>
                  <input
                    id="sheet-job-address"
                    type="text"
                    value={quote.jobSiteAddress}
                    onChange={(e) => handleFieldChange('jobSiteAddress', e.target.value)}
                    placeholder="Enter street address & suburb"
                    className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-base font-medium text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sheet-client-phone" className="block text-xs font-semibold text-slate-500 mb-0.5">
                    Client Phone (optional)
                  </label>
                  <input
                    id="sheet-client-phone"
                    type="tel"
                    value={quote.clientPhone || ''}
                    onChange={(e) => handleFieldChange('clientPhone', e.target.value)}
                    placeholder="04XX XXX XXX"
                    className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 font-mono tabular-nums text-base sm:text-sm text-slate-800 placeholder:text-slate-400 hover:border-slate-300 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sheet-client-email" className="block text-xs font-semibold text-slate-500 mb-0.5">
                    Client Email (optional)
                  </label>
                  <input
                    id="sheet-client-email"
                    type="email"
                    value={quote.clientEmail || ''}
                    onChange={(e) => handleFieldChange('clientEmail', e.target.value)}
                    placeholder="client@email.com.au"
                    className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-base sm:text-sm text-slate-800 placeholder:text-slate-400 hover:border-slate-300 focus:border-amber-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Scope of Works */}
            <div className="space-y-1">
              <label htmlFor="sheet-scope" className="block text-xs font-bold text-slate-500">
                Scope of Works
              </label>
              <textarea
                id="sheet-scope"
                rows={2}
                value={quote.scopeOfWorks}
                onChange={(e) => handleFieldChange('scopeOfWorks', e.target.value)}
                className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-base sm:text-sm leading-relaxed text-slate-800 hover:border-slate-300 focus:border-amber-500 focus:bg-slate-50 focus:outline-none"
              />
            </div>

            {/* Itemized Breakdown — Zero-Overflow Stacked Mobile Cards (< sm) + Clean A4 Table (>= sm & print) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-500">Itemised Breakdown (Tap to Edit)</h3>
                <span className="text-xs text-slate-400 font-mono">AUD</span>
              </div>

              {/* Mobile Stacked Line Item Cards (hidden on sm+ and hidden on print) */}
              <div className="sm:hidden print:hidden space-y-2.5">
                {quote.lineItems.map((item, idx) => {
                  const lineAmount = calculateLineTotal(item.qty, item.unitPrice);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="text"
                          aria-label={`Mobile item ${idx + 1} description`}
                          value={item.description}
                          onChange={(e) => handleLineItemChange(item.id, { description: e.target.value })}
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-base font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(item.id)}
                          disabled={quote.lineItems.length <= 1}
                          aria-label={`Remove ${item.description}`}
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 disabled:opacity-30 shrink-0"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 items-end">
                        <div>
                          <span className="block text-[11px] font-semibold text-slate-500 mb-0.5">Qty</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            aria-label={`Mobile item ${idx + 1} quantity`}
                            value={item.qty}
                            onChange={(e) =>
                              handleLineItemChange(item.id, { qty: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums text-base text-slate-900 focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <span className="block text-[11px] font-semibold text-slate-500 mb-0.5">Unit ($)</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            aria-label={`Mobile item ${idx + 1} unit price`}
                            value={item.unitPrice}
                            onChange={(e) =>
                              handleLineItemChange(item.id, {
                                unitPrice: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono tabular-nums text-base text-slate-900 focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        <div className="text-right pb-2">
                          <span className="block text-[11px] font-semibold text-slate-500 mb-0.5">Amount</span>
                          <span className="font-mono tabular-nums text-sm font-extrabold text-slate-950">
                            {formatAud(lineAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop & Print A4 Table */}
              <table className="hidden sm:table print:table w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-900 text-xs font-bold text-slate-700">
                    <th className="py-2.5 pr-2">Description</th>
                    <th className="py-2.5 px-2 text-right w-20">Qty</th>
                    <th className="py-2.5 px-2 text-right w-28">Unit Price</th>
                    <th className="py-2.5 pl-2 text-right w-28">Amount</th>
                    <th className="no-print py-2.5 pl-1 w-9">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quote.lineItems.map((item, idx) => {
                    const lineAmount = calculateLineTotal(item.qty, item.unitPrice);
                    return (
                      <tr key={item.id} className="align-middle group">
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            aria-label={`Line item ${idx + 1} description`}
                            value={item.description}
                            onChange={(e) => handleLineItemChange(item.id, { description: e.target.value })}
                            className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm font-medium text-slate-900 hover:border-slate-300 focus:border-amber-500 focus:bg-amber-50/40 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-1 text-right">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            aria-label={`Line item ${idx + 1} quantity`}
                            value={item.qty}
                            onChange={(e) =>
                              handleLineItemChange(item.id, { qty: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-16 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-right font-mono tabular-nums text-sm text-slate-800 hover:border-slate-300 focus:border-amber-500 focus:bg-amber-50/40 focus:outline-none"
                          />
                        </td>
                        <td className="py-2 px-1 text-right">
                          <div className="inline-flex items-center justify-end">
                            <span className="text-slate-400 font-mono text-xs mr-0.5">$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              aria-label={`Line item ${idx + 1} unit price`}
                              value={item.unitPrice}
                              onChange={(e) =>
                                handleLineItemChange(item.id, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-20 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-right font-mono tabular-nums text-sm text-slate-900 hover:border-slate-300 focus:border-amber-500 focus:bg-amber-50/40 focus:outline-none"
                            />
                          </div>
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-slate-950 whitespace-nowrap">
                          {formatAud(lineAmount)}
                        </td>
                        <td className="no-print py-2 pl-1 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveLineItem(item.id)}
                            disabled={quote.lineItems.length <= 1}
                            aria-label={`Remove ${item.description}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <button
                type="button"
                onClick={handleAddLineItem}
                className="no-print inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3.5 text-xs font-bold text-slate-700 hover:border-slate-500 hover:bg-slate-50 transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Line Item
              </button>
            </div>

            {/* Totals & Payment Block (with Optional Discount + PayID + GST-Free Notice) */}
            {totals && (
              <div className="print-break-inside-avoid grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-slate-200 pt-5">
                {/* EFT & PayID Payment Details */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                  <h3 className="text-xs font-bold text-slate-600">Payment Details (EFT / PayID)</h3>
                  {profile.bsb && profile.accountNumber || profile.payId ? (
                    <dl className="space-y-1 text-slate-700">
                      {profile.accountName || profile.businessName ? (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Account Name</dt>
                          <dd className="font-semibold text-slate-900 text-right">
                            {profile.accountName || profile.businessName}
                          </dd>
                        </div>
                      ) : null}
                      {profile.bsb && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">BSB</dt>
                          <dd className="font-mono tabular-nums font-bold text-slate-900">{formatBsb(profile.bsb)}</dd>
                        </div>
                      )}
                      {profile.accountNumber && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">Account No.</dt>
                          <dd className="font-mono tabular-nums font-bold text-slate-900">{profile.accountNumber}</dd>
                        </div>
                      )}
                      {profile.payId?.trim() && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-slate-500">PayID</dt>
                          <dd className="font-mono tabular-nums font-bold text-slate-900 text-right break-all">
                            {profile.payId.trim()}
                          </dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Reference</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-900">{docRef}</dd>
                      </div>
                    </dl>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
                        Add your BSB, Account Number, or PayID so clients can pay on the spot.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="no-print text-xs font-bold text-amber-700 underline underline-offset-2 hover:text-amber-900"
                      >
                        Add Bank / PayID Details
                      </button>
                    </div>
                  )}
                </div>

                {/* Discount, GST & Total AUD Box */}
                <div className="rounded-xl border border-slate-900 bg-slate-950 text-white p-4 sm:p-5 space-y-2.5">
                  {/* Inline Discount Editor (Hidden in Print if 0) */}
                  <div className={`flex items-center justify-between gap-2 text-xs ${totals.discountAmount === 0 ? 'no-print' : ''}`}>
                    <span className="text-slate-300 font-medium">Discount</span>
                    <div className="no-print flex items-center gap-1.5">
                      <select
                        aria-label="Discount type"
                        value={quote.discountType || 'fixed'}
                        onChange={(e) => handleFieldChange('discountType', e.target.value as DiscountType)}
                        className="h-9 rounded-md border border-slate-700 bg-slate-800 px-2 text-base sm:text-xs font-bold text-slate-100"
                      >
                        <option value="fixed">$</option>
                        <option value="percent">%</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        aria-label="Discount amount"
                        value={quote.discountValue || 0}
                        onChange={(e) =>
                          handleFieldChange('discountValue', Math.max(0, Number(e.target.value) || 0))
                        }
                        className="w-20 h-9 rounded-md border border-slate-700 bg-slate-800 px-2 text-right font-mono tabular-nums text-base sm:text-xs text-slate-50"
                      />
                    </div>
                    {totals.discountAmount > 0 && (
                      <span className="hidden print:inline font-mono tabular-nums font-semibold text-amber-300">
                        -{formatAud(totals.discountAmount)}
                      </span>
                    )}
                  </div>

                  {totals.discountAmount > 0 && (
                    <div className="no-print flex items-center justify-between text-xs text-amber-300">
                      <span>Discount Applied</span>
                      <span className="font-mono tabular-nums font-semibold">
                        -{formatAud(totals.discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-sm text-slate-300">
                    <span>{quote.gstMode === 'gst_free' ? 'Subtotal' : 'Subtotal (Ex. GST)'}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-100" data-testid="quote-subtotal">
                      {formatAud(totals.subtotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm text-slate-300">
                    <span>{quote.gstMode === 'gst_free' ? 'GST (Not Registered)' : 'GST (10%)'}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-100" data-testid="quote-gst">
                      {formatAud(totals.gstAmount)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-slate-700 pt-3">
                    <div>
                      <span className="block font-display text-base font-bold text-white">Total AUD</span>
                      <span className="block text-[11px] text-slate-400">
                        {quote.gstMode === 'gst_free'
                          ? 'No GST has been charged'
                          : 'Includes 10% Australian GST'}
                      </span>
                    </div>
                    <span
                      className="font-mono tabular-nums text-2xl font-extrabold text-amber-400"
                      data-testid="quote-total-aud"
                    >
                      {formatAud(totals.totalAud)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* On-Site Job Photos (Up to 2) & Customer Approval Signature */}
            <div className="print-break-inside-avoid border-t border-slate-200 pt-5 space-y-5">
              {/* Action Triggers (Hidden in Print) */}
              <div className="no-print flex flex-wrap items-center gap-2.5">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                  aria-label="Upload site photos"
                />
                <button
                  type="button"
                  disabled={(quote.sitePhotos?.length || 0) >= 2}
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-800 hover:border-amber-500 hover:bg-amber-50 disabled:opacity-45 transition-colors"
                >
                  <Camera className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  Attach Site Photo ({quote.sitePhotos?.length || 0}/2)
                </button>

                <button
                  type="button"
                  onClick={() => setIsSignatureOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-bold text-slate-800 hover:border-amber-500 hover:bg-amber-50 transition-colors"
                >
                  <PenTool className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  {quote.customerSignature ? 'Update Customer Signature' : 'Capture Customer Signature'}
                </button>
              </div>

              {photoError && <p className="no-print text-xs font-semibold text-rose-600">{photoError}</p>}

              {/* Attached Site Photos Grid */}
              {quote.sitePhotos && quote.sitePhotos.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-500">On-Site Job Photos</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3">
                    {quote.sitePhotos.map((photo) => (
                      <div key={photo.id} className="relative rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1.5">
                        <img
                          src={photo.dataUrl}
                          alt={photo.caption}
                          className="h-40 w-full rounded-lg object-cover bg-slate-200"
                        />
                        <input
                          type="text"
                          value={photo.caption}
                          onChange={(e) => handlePhotoCaptionChange(photo.id, e.target.value)}
                          aria-label="Site photo caption"
                          className="w-full rounded px-1.5 py-0.5 text-base sm:text-xs font-medium text-slate-700 bg-transparent focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          aria-label={`Remove ${photo.caption}`}
                          className="no-print absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Signed Customer Approval Block */}
              {quote.customerSignature && (
                <div className="rounded-xl border border-slate-300 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold text-slate-600">Customer Approval &amp; Acceptance</h3>
                      <button
                        type="button"
                        onClick={() => handleFieldChange('customerSignature', null)}
                        className="no-print text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      Signed by: {quote.customerSignature.signedBy}
                    </p>
                    <p className="text-xs font-mono text-slate-600">
                      Date: {formatAuDate(quote.customerSignature.signedAt)}
                    </p>
                  </div>
                  <img
                    src={quote.customerSignature.dataUrl}
                    alt={`Signature of ${quote.customerSignature.signedBy}`}
                    className="h-16 max-w-[200px] rounded-lg border border-slate-200 bg-white p-1.5 object-contain"
                  />
                </div>
              )}
            </div>

            {/* Exclusions & Standard Australian Trade Terms */}
            <div className="print-break-inside-avoid border-t border-slate-200 pt-5 space-y-2">
              <h3 className="text-xs font-bold text-slate-500">Exclusions &amp; Trade Terms</h3>
              <ul className="space-y-1.5">
                {quote.exclusionsAndTerms.map((term, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs text-slate-600">
                    <span className="font-mono text-slate-400 mt-1 select-none">{index + 1}.</span>
                    <input
                      type="text"
                      aria-label={`Trade term ${index + 1}`}
                      value={term}
                      onChange={(e) => handleTermChange(index, e.target.value)}
                      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-base sm:text-xs leading-relaxed text-slate-700 hover:border-slate-300 focus:border-amber-500 focus:bg-slate-50 focus:outline-none"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </article>

      <SignaturePadModal
        isOpen={isSignatureOpen}
        defaultSignerName={quote?.clientName || ''}
        onClose={() => setIsSignatureOpen(false)}
        onSave={handleSaveSignature}
      />
    </section>
  );
}
