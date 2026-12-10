import { useState } from 'react';
import {
  Building2,
  Check,
  MessageSquareText,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type { BusinessProfile, DocumentType, GstMode, QuoteDocument, QuoteLineItem } from '../types/quote';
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

interface QuoteDocumentPreviewProps {
  quote: QuoteDocument | null;
  docType: DocumentType;
  profile: BusinessProfile;
  onUpdateQuote: (updated: QuoteDocument) => void;
  onStartBlankQuote: () => void;
  onOpenProfile: () => void;
}

export function QuoteDocumentPreview({
  quote,
  docType,
  profile,
  onUpdateQuote,
  onStartBlankQuote,
  onOpenProfile,
}: QuoteDocumentPreviewProps) {
  const [smsCopied, setSmsCopied] = useState(false);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopySms = async () => {
    if (!quote) return;
    const summary = buildSmsSummary(quote, profile);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summary);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = summary;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setSmsCopied(true);
    window.setTimeout(() => setSmsCopied(false), 2600);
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

  const activeDocType = quote?.docType ?? docType;
  const totals = quote ? calculateQuoteTotals(quote.lineItems, quote.gstMode) : null;
  const docRef = quote ? formatDocumentReference(quote.docType, quote.sequenceNumber) : formatDocumentReference(docType, 1042);

  return (
    <section aria-label="Live editable quote preview" className="print-only-container flex flex-col gap-4">
      {/* Export & Controls Bar (Hidden in Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-200">Live A4 Preview</span>
          {quote && (
            <div
              role="group"
              aria-label="GST calculation mode"
              className="ml-2 inline-flex rounded-lg border border-slate-700 bg-[#0F172A] p-0.5"
            >
              <button
                type="button"
                onClick={() => handleGstModeChange('add')}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  quote.gstMode === 'add' ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                + 10% GST
              </button>
              <button
                type="button"
                onClick={() => handleGstModeChange('included')}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  quote.gstMode === 'included' ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Inc. GST
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            disabled={!quote}
            onClick={handleCopySms}
            className="flex flex-1 sm:flex-initial min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 text-sm font-bold text-slate-100 hover:border-amber-400/70 hover:bg-slate-700/80 disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap"
          >
            {smsCopied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Copied for SMS / WhatsApp
              </>
            ) : (
              <>
                <MessageSquareText className="h-4 w-4 text-amber-400" aria-hidden="true" />
                Copy SMS Summary
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!quote}
            onClick={handlePrintPdf}
            className="flex flex-1 sm:flex-initial min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Download PDF / Print
          </button>
        </div>
      </div>

      {/* Crisp Print-Ready White A4 Sheet */}
      <article
        data-testid="quote-a4-sheet"
        className="print-sheet rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-black/40 p-5 sm:p-9 lg:p-10"
      >
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 border-b-2 border-slate-900 pb-6">
          <div className="space-y-1.5 max-w-lg">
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
                  <p className="flex flex-wrap items-center gap-x-2">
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
                  Add Business Details &amp; ABN
                </button>
              </div>
            )}
          </div>

          <div className="sm:text-right space-y-1.5 shrink-0">
            <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              {activeDocType}
            </p>
            <dl className="grid grid-cols-2 sm:flex sm:flex-col gap-x-4 gap-y-0.5 text-xs sm:text-sm text-slate-600">
              <div className="flex sm:justify-end gap-2">
                <dt className="font-medium text-slate-500">Ref:</dt>
                <dd className="font-mono tabular-nums font-bold text-slate-900">{docRef}</dd>
              </div>
              {quote && (
                <>
                  <div className="flex sm:justify-end gap-2">
                    <dt className="font-medium text-slate-500">Issued:</dt>
                    <dd className="font-mono tabular-nums text-slate-800">{formatAuDate(quote.issueDate)}</dd>
                  </div>
                  <div className="flex sm:justify-end gap-2">
                    <dt className="font-medium text-slate-500">
                      {activeDocType === 'TAX INVOICE' ? 'Due Date:' : 'Valid Until:'}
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
          <div className="py-12 sm:py-16 text-center space-y-4">
            <p className="font-display text-xl font-bold text-slate-900">
              Ready to build a GST-compliant {activeDocType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote'}
            </p>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
              Speak your job details or tap <span className="font-semibold text-slate-900">Try Sample Job Note</span> on
              the left, then hit Generate. Every line item and price stays tap-to-edit right here on the sheet.
            </p>
            <div className="no-print pt-2">
              <button
                type="button"
                onClick={onStartBlankQuote}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
              >
                Or start with a blank editable sheet
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-7">
            {/* Client & Site Details (Inline Editable) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div>
                <label htmlFor="sheet-client-name" className="block text-xs font-semibold text-slate-500 mb-1">
                  Prepared For (Client Name)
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
                <label htmlFor="sheet-job-address" className="block text-xs font-semibold text-slate-500 mb-1">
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
            </div>

            {/* Scope of Works */}
            <div className="space-y-1.5">
              <label htmlFor="sheet-scope" className="block text-xs font-bold text-slate-500">
                Scope of Works
              </label>
              <textarea
                id="sheet-scope"
                rows={2}
                value={quote.scopeOfWorks}
                onChange={(e) => handleFieldChange('scopeOfWorks', e.target.value)}
                className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm leading-relaxed text-slate-800 hover:border-slate-300 focus:border-amber-500 focus:bg-slate-50 focus:outline-none"
              />
            </div>

            {/* Itemized Table — Inline Tap-to-Edit */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-500">Itemised Breakdown (Tap Any Field to Edit)</h3>
                <span className="text-xs text-slate-400 font-mono">AUD</span>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full border-collapse text-left text-sm">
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
                          <td className="py-2.5 pr-2">
                            <input
                              type="text"
                              aria-label={`Line item ${idx + 1} description`}
                              value={item.description}
                              onChange={(e) => handleLineItemChange(item.id, { description: e.target.value })}
                              className="w-full min-w-[140px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm font-medium text-slate-900 hover:border-slate-300 focus:border-amber-500 focus:bg-amber-50/40 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-1 text-right">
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
                          <td className="py-2.5 px-1 text-right">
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
                          <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-slate-950 whitespace-nowrap">
                            {formatAud(lineAmount)}
                          </td>
                          <td className="no-print py-2.5 pl-1 text-right">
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
              </div>

              <button
                type="button"
                onClick={handleAddLineItem}
                className="no-print inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-bold text-slate-700 hover:border-slate-500 hover:bg-slate-50 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Line Item
              </button>
            </div>

            {/* Totals & Payment Block */}
            {totals && (
              <div className="print-break-inside-avoid grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 pt-6">
                {/* EFT Bank Payment Details */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                  <h3 className="text-xs font-bold text-slate-600">EFT Payment Details</h3>
                  {profile.bsb && profile.accountNumber ? (
                    <dl className="space-y-1 text-slate-700">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Account Name</dt>
                        <dd className="font-semibold text-slate-900 text-right">
                          {profile.accountName || profile.businessName}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">BSB</dt>
                        <dd className="font-mono tabular-nums font-bold text-slate-900">{formatBsb(profile.bsb)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Account No.</dt>
                        <dd className="font-mono tabular-nums font-bold text-slate-900">{profile.accountNumber}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Reference</dt>
                        <dd className="font-mono tabular-nums font-semibold text-slate-900">{docRef}</dd>
                      </div>
                    </dl>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
                        Add your BSB &amp; Account Number in Business Profile so clients can pay directly by EFT.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="no-print text-xs font-bold text-amber-700 underline underline-offset-2 hover:text-amber-900"
                      >
                        Add BSB &amp; Bank Details
                      </button>
                    </div>
                  )}
                </div>

                {/* GST & Total AUD Box */}
                <div className="rounded-xl border border-slate-900 bg-slate-950 text-white p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-sm text-slate-300">
                    <span>Subtotal (Ex. GST)</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-100" data-testid="quote-subtotal">
                      {formatAud(totals.subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-slate-300">
                    <span>GST (10%)</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-100" data-testid="quote-gst">
                      {formatAud(totals.gstAmount)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-slate-700 pt-3">
                    <div>
                      <span className="block font-display text-base font-bold text-white">Total AUD</span>
                      <span className="block text-[11px] text-slate-400">Includes 10% Australian GST</span>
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
                      className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs leading-relaxed text-slate-700 hover:border-slate-300 focus:border-amber-500 focus:bg-slate-50 focus:outline-none"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
