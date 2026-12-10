import type {
  BusinessProfile,
  DiscountType,
  DocumentType,
  GstMode,
  QuoteDocument,
  QuoteLineItem,
  QuoteStatus,
} from '../types/quote';

export const DEFAULT_FREE_QUOTE_LIMIT = 3;
export const AU_GST_RATE = 0.1;

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateLineTotal(qty: number, unitPrice: number): number {
  const safeQty = Number.isFinite(qty) && qty >= 0 ? qty : 0;
  const safePrice = Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0;
  return roundCurrency(safeQty * safePrice);
}

export function applyMaterialsMarkup(baseCost: number, markupPercent: number): number {
  const safeCost = Number.isFinite(baseCost) && baseCost >= 0 ? baseCost : 0;
  const safeMarkup = Number.isFinite(markupPercent) && markupPercent >= 0 ? markupPercent : 0;
  return roundCurrency(safeCost * (1 + safeMarkup / 100));
}

export interface QuoteTotals {
  rawSubtotal: number;
  discountAmount: number;
  subtotal: number;
  gstAmount: number;
  totalAud: number;
}

/**
 * Calculates Australian GST (10%) or GST-free totals from itemized line items and optional discount.
 * - 'add': unit prices are ex-GST; applies discount then adds 10% GST.
 * - 'included': unit prices already include 10% GST; applies discount then extracts 1/11th GST component.
 * - 'gst_free': for non-GST-registered sole traders; 0% GST applied after discount.
 */
export function calculateQuoteTotals(
  items: QuoteLineItem[],
  gstMode: GstMode = 'add',
  discountType: DiscountType = 'fixed',
  discountValue: number = 0
): QuoteTotals {
  const rawSubtotal = roundCurrency(
    items.reduce((sum, item) => sum + calculateLineTotal(item.qty, item.unitPrice), 0)
  );

  const safeDiscountVal = Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0;
  const computedDiscount =
    discountType === 'percent'
      ? roundCurrency(rawSubtotal * (Math.min(100, safeDiscountVal) / 100))
      : roundCurrency(safeDiscountVal);
  const discountAmount = Math.min(rawSubtotal, computedDiscount);
  const discountedAmount = roundCurrency(Math.max(0, rawSubtotal - discountAmount));

  if (gstMode === 'gst_free') {
    return {
      rawSubtotal,
      discountAmount,
      subtotal: discountedAmount,
      gstAmount: 0,
      totalAud: discountedAmount,
    };
  }

  if (gstMode === 'included') {
    const gstAmount = roundCurrency(discountedAmount / 11);
    const subtotal = roundCurrency(discountedAmount - gstAmount);
    return {
      rawSubtotal,
      discountAmount,
      subtotal,
      gstAmount,
      totalAud: discountedAmount,
    };
  }

  const subtotal = discountedAmount;
  const gstAmount = roundCurrency(subtotal * AU_GST_RATE);
  const totalAud = roundCurrency(subtotal + gstAmount);

  return {
    rawSubtotal,
    discountAmount,
    subtotal,
    gstAmount,
    totalAud,
  };
}

export interface MonthlyRevenueSummary {
  monthLabel: string;
  paidRevenueAud: number;
  paidGstAud: number;
  pipelineAud: number;
  counts: Record<QuoteStatus, number>;
}

/**
 * Computes running monthly revenue, BAS GST collected, and pipeline totals for the given YYYY-MM month.
 */
export function calculateMonthlySummary(
  documents: QuoteDocument[],
  referenceIsoDate: string = getTodayIso()
): MonthlyRevenueSummary {
  const monthPrefix = referenceIsoDate.slice(0, 7); // YYYY-MM
  const [yearStr, monthStr] = monthPrefix.split('-');
  const labelDate = new Date(Number(yearStr) || 2026, (Number(monthStr) || 1) - 1, 1);
  const monthLabel = new Intl.DateTimeFormat('en-AU', { month: 'short', year: 'numeric' }).format(labelDate);

  const counts: Record<QuoteStatus, number> = {
    Draft: 0,
    Sent: 0,
    Accepted: 0,
    Paid: 0,
  };

  let paidRevenueAud = 0;
  let paidGstAud = 0;
  let pipelineAud = 0;

  for (const doc of documents) {
    const status: QuoteStatus = doc.status || 'Draft';
    counts[status] = (counts[status] || 0) + 1;

    const totals = calculateQuoteTotals(
      doc.lineItems,
      doc.gstMode,
      doc.discountType || 'fixed',
      doc.discountValue || 0
    );

    const isSameMonth = (doc.issueDate || '').startsWith(monthPrefix);

    if (status === 'Paid' && isSameMonth) {
      paidRevenueAud = roundCurrency(paidRevenueAud + totals.totalAud);
      paidGstAud = roundCurrency(paidGstAud + totals.gstAmount);
    } else if (status === 'Sent' || status === 'Accepted') {
      pipelineAud = roundCurrency(pipelineAud + totals.totalAud);
    }
  }

  return {
    monthLabel,
    paidRevenueAud,
    paidGstAud,
    pipelineAud,
    counts,
  };
}

export function formatAud(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(safe)
    .replace('A$', '$');
}

export function stripDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatAbn(raw: string): string {
  const digits = stripDigits(raw).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
}

export function isValidAbnDigits(raw: string): boolean {
  return stripDigits(raw).length === 11;
}

export function formatBsb(raw: string): string {
  const digits = stripDigits(raw).slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

export function isValidBsb(raw: string): boolean {
  return stripDigits(raw).length === 6;
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setDate(date.getDate() + Math.max(0, Math.round(days)));
  return getTodayIso(date);
}

export function formatAuDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat('en-AU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDocumentReference(docType: DocumentType, sequenceNumber: number): string {
  const prefix = docType === 'TAX INVOICE' ? 'INV' : 'QT';
  const safeNum = Number.isFinite(sequenceNumber) && sequenceNumber > 0 ? Math.floor(sequenceNumber) : 1001;
  return `${prefix}-${safeNum}`;
}

export function getRemainingFreeQuotes(usedCount: number, limit: number = DEFAULT_FREE_QUOTE_LIMIT): number {
  const safeUsed = Number.isFinite(usedCount) && usedCount > 0 ? Math.floor(usedCount) : 0;
  return Math.max(0, limit - safeUsed);
}

export function canGenerateFreeQuote(usedCount: number, limit: number = DEFAULT_FREE_QUOTE_LIMIT): boolean {
  return getRemainingFreeQuotes(usedCount, limit) > 0;
}

export function validateHttpsUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildSmsSummary(quote: QuoteDocument, profile: BusinessProfile): string {
  const totals = calculateQuoteTotals(
    quote.lineItems,
    quote.gstMode,
    quote.discountType || 'fixed',
    quote.discountValue || 0
  );
  const ref = formatDocumentReference(quote.docType, quote.sequenceNumber);
  const label = quote.docType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote';
  const greetingName =
    quote.clientName && quote.clientName !== 'Valued Client' ? quote.clientName.split(' ')[0] : 'there';
  const businessName = profile.businessName.trim() || 'Our Trade Team';

  const gstPhrase =
    quote.gstMode === 'gst_free'
      ? 'GST-free (not registered for GST)'
      : `inc. 10% GST of ${formatAud(totals.gstAmount)}`;

  const lines: string[] = [
    `G'day ${greetingName},`,
    `Here is ${label} ${ref} from ${businessName}${quote.jobSiteAddress ? ` for ${quote.jobSiteAddress}` : ''}:`,
    '',
    `Scope: ${quote.scopeOfWorks}`,
    `Total: ${formatAud(totals.totalAud)} AUD (${gstPhrase})`,
  ];

  if (quote.docType === 'TAX INVOICE') {
    lines.push(`Due by: ${formatAuDate(quote.dueDate)}`);
    if (profile.bsb && profile.accountNumber) {
      lines.push(`EFT: BSB ${formatBsb(profile.bsb)} | Acc ${profile.accountNumber} (Ref: ${ref})`);
    }
    if (profile.payId?.trim()) {
      lines.push(`PayID: ${profile.payId.trim()} (Ref: ${ref})`);
    }
  } else {
    lines.push(`Valid until: ${formatAuDate(quote.dueDate)}`);
    lines.push('Reply YES to lock in a start date or give me a bell if you have any questions.');
  }

  const footerParts = [businessName];
  if (profile.abn) footerParts.push(`ABN ${formatAbn(profile.abn)}`);
  if (profile.phone) footerParts.push(profile.phone);
  lines.push('', `Cheers, ${footerParts.join(' · ')}`);

  return lines.join('\n');
}
