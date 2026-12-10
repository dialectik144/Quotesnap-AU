import type { BusinessProfile, DocumentType, GstMode, QuoteDocument, QuoteLineItem } from '../types/quote';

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

export interface QuoteTotals {
  subtotal: number;
  gstAmount: number;
  totalAud: number;
}

/**
 * Calculates Australian GST (10%) totals from itemized line items.
 * - 'add': line item unit prices are ex-GST; adds 10% GST to subtotal.
 * - 'included': line item unit prices already include 10% GST; extracts 1/11th GST component.
 */
export function calculateQuoteTotals(items: QuoteLineItem[], gstMode: GstMode = 'add'): QuoteTotals {
  const rawSum = roundCurrency(
    items.reduce((sum, item) => sum + calculateLineTotal(item.qty, item.unitPrice), 0)
  );

  if (gstMode === 'included') {
    const gstAmount = roundCurrency(rawSum / 11);
    const subtotal = roundCurrency(rawSum - gstAmount);
    return {
      subtotal,
      gstAmount,
      totalAud: rawSum,
    };
  }

  const subtotal = rawSum;
  const gstAmount = roundCurrency(subtotal * AU_GST_RATE);
  const totalAud = roundCurrency(subtotal + gstAmount);

  return {
    subtotal,
    gstAmount,
    totalAud,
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
  const totals = calculateQuoteTotals(quote.lineItems, quote.gstMode);
  const ref = formatDocumentReference(quote.docType, quote.sequenceNumber);
  const label = quote.docType === 'TAX INVOICE' ? 'Tax Invoice' : 'Quote';
  const greetingName = quote.clientName && quote.clientName !== 'Valued Client' ? quote.clientName.split(' ')[0] : 'there';
  const businessName = profile.businessName.trim() || 'Our Trade Team';

  const lines: string[] = [
    `G'day ${greetingName},`,
    `Here is ${label} ${ref} from ${businessName}${quote.jobSiteAddress ? ` for ${quote.jobSiteAddress}` : ''}:`,
    '',
    `Scope: ${quote.scopeOfWorks}`,
    `Total: ${formatAud(totals.totalAud)} AUD (inc. 10% GST of ${formatAud(totals.gstAmount)})`,
  ];

  if (quote.docType === 'TAX INVOICE') {
    lines.push(`Due by: ${formatAuDate(quote.dueDate)}`);
    if (profile.bsb && profile.accountNumber) {
      lines.push(`EFT Payment: BSB ${formatBsb(profile.bsb)} | Acc ${profile.accountNumber} (Ref: ${ref})`);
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
