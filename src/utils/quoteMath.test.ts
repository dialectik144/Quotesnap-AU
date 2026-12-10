import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  applyMaterialsMarkup,
  buildSmsSummary,
  calculateLineTotal,
  calculateMonthlySummary,
  calculateQuoteTotals,
  canGenerateFreeQuote,
  formatAbn,
  formatAud,
  formatBsb,
  formatDocumentReference,
  getRemainingFreeQuotes,
  isValidAbnDigits,
  isValidBsb,
  validateHttpsUrl,
} from './quoteMath';
import { DEMO_TRADIE_PROFILE } from './quoteParser';
import type { QuoteDocument } from '../types/quote';

test('calculates 10% Australian GST cleanly when adding GST', () => {
  const totals = calculateQuoteTotals(
    [
      { id: '1', description: 'Colorbond materials', qty: 1, unit: 'lot', unitPrice: 2400 },
      { id: '2', description: 'Labour (2 days)', qty: 16, unit: 'hrs', unitPrice: 95 },
    ],
    'add'
  );
  assert.equal(totals.subtotal, 3920);
  assert.equal(totals.gstAmount, 392);
  assert.equal(totals.totalAud, 4312);
});

test('extracts 1/11th Australian GST component when prices are GST-inclusive', () => {
  const totals = calculateQuoteTotals(
    [{ id: '1', description: 'Fixed price callout', qty: 1, unit: 'lot', unitPrice: 1100 }],
    'included'
  );
  assert.equal(totals.totalAud, 1100);
  assert.equal(totals.gstAmount, 100);
  assert.equal(totals.subtotal, 1000);
});

test('supports GST-free sole trader mode and applies fixed & percentage discounts before GST', () => {
  const gstFree = calculateQuoteTotals(
    [{ id: '1', description: 'Handyman labour', qty: 4, unit: 'hrs', unitPrice: 85 }],
    'gst_free'
  );
  assert.equal(gstFree.subtotal, 340);
  assert.equal(gstFree.gstAmount, 0);
  assert.equal(gstFree.totalAud, 340);

  const percentDiscount = calculateQuoteTotals(
    [{ id: '1', description: 'Fencing supply', qty: 1, unit: 'lot', unitPrice: 1000 }],
    'add',
    'percent',
    10
  );
  assert.equal(percentDiscount.discountAmount, 100);
  assert.equal(percentDiscount.subtotal, 900);
  assert.equal(percentDiscount.gstAmount, 90);
  assert.equal(percentDiscount.totalAud, 990);

  const cappedDiscount = calculateQuoteTotals(
    [{ id: '1', description: 'Small fix', qty: 1, unit: 'lot', unitPrice: 200 }],
    'add',
    'fixed',
    500
  );
  assert.equal(cappedDiscount.discountAmount, 200);
  assert.equal(cappedDiscount.totalAud, 0);
});

test('calculates materials markup accurately', () => {
  assert.equal(applyMaterialsMarkup(1000, 20), 1200);
  assert.equal(applyMaterialsMarkup(250, 15), 287.5);
});

test('computes monthly paid revenue, BAS GST collected, and active pipeline summary', () => {
  const baseDoc: Omit<QuoteDocument, 'id' | 'status' | 'issueDate' | 'lineItems' | 'gstMode'> = {
    docType: 'TAX INVOICE',
    sequenceNumber: 1042,
    dueDate: '2026-12-24',
    clientName: 'Dave',
    jobSiteAddress: '14 King St',
    scopeOfWorks: 'Fence',
    discountType: 'fixed',
    discountValue: 0,
    sitePhotos: [],
    customerSignature: null,
    exclusionsAndTerms: [],
    sourceNote: '',
    createdAt: '2026-12-10T00:00:00.000Z',
  };

  const docs: QuoteDocument[] = [
    {
      ...baseDoc,
      id: '1',
      status: 'Paid',
      issueDate: '2026-12-05',
      gstMode: 'add',
      lineItems: [{ id: 'a', description: 'Work', qty: 1, unit: 'lot', unitPrice: 2000 }],
    },
    {
      ...baseDoc,
      id: '2',
      status: 'Accepted',
      issueDate: '2026-12-08',
      gstMode: 'add',
      lineItems: [{ id: 'b', description: 'Work', qty: 1, unit: 'lot', unitPrice: 1000 }],
    },
    {
      ...baseDoc,
      id: '3',
      status: 'Paid',
      issueDate: '2026-11-20', // Previous month — excluded from Dec paid revenue
      gstMode: 'add',
      lineItems: [{ id: 'c', description: 'Old', qty: 1, unit: 'lot', unitPrice: 5000 }],
    },
  ];

  const summary = calculateMonthlySummary(docs, '2026-12-10');
  assert.equal(summary.paidRevenueAud, 2200);
  assert.equal(summary.paidGstAud, 200);
  assert.equal(summary.pipelineAud, 1100);
  assert.equal(summary.counts.Paid, 2);
  assert.equal(summary.counts.Accepted, 1);
});

test('guards against negative or NaN line item inputs', () => {
  assert.equal(calculateLineTotal(-5, 100), 0);
  assert.equal(calculateLineTotal(2, Number.NaN), 0);
  assert.equal(calculateLineTotal(2.5, 95), 237.5);
});

test('formats and validates 11-digit Australian ABN and 6-digit BSB', () => {
  assert.equal(formatAbn('51824753556'), '51 824 753 556');
  assert.equal(isValidAbnDigits('51 824 753 556'), true);
  assert.equal(isValidAbnDigits('51 824 753'), false);

  assert.equal(formatBsb('062000'), '062-000');
  assert.equal(isValidBsb('062-000'), true);
  assert.equal(isValidBsb('062'), false);
});

test('switches document reference prefix between QUOTE and TAX INVOICE', () => {
  assert.equal(formatDocumentReference('QUOTE', 1042), 'QT-1042');
  assert.equal(formatDocumentReference('TAX INVOICE', 1042), 'INV-1042');
});

test('tracks 3 free quote generations and blocks 4th attempt', () => {
  assert.equal(getRemainingFreeQuotes(0), 3);
  assert.equal(canGenerateFreeQuote(0), true);
  assert.equal(getRemainingFreeQuotes(2), 1);
  assert.equal(canGenerateFreeQuote(2), true);
  assert.equal(getRemainingFreeQuotes(3), 0);
  assert.equal(canGenerateFreeQuote(3), false);
  assert.equal(getRemainingFreeQuotes(9), 0);
});

test('validates Stripe payment URLs strictly to HTTPS', () => {
  assert.equal(validateHttpsUrl('https://buy.stripe.com/test_abc123'), 'https://buy.stripe.com/test_abc123');
  assert.equal(validateHttpsUrl('javascript:alert(1)'), null);
  assert.equal(validateHttpsUrl('http://insecure.example.com'), null);
  assert.equal(validateHttpsUrl(''), null);
});

test('builds SMS summary with AUD total, GST, EFT, and PayID on tax invoices', () => {
  const doc: QuoteDocument = {
    id: 'doc-1',
    docType: 'TAX INVOICE',
    status: 'Sent',
    sequenceNumber: 1050,
    issueDate: '2026-12-10',
    dueDate: addDaysIso('2026-12-10', 14),
    clientName: 'Dave Thompson',
    jobSiteAddress: '14 King St, Marrickville NSW',
    scopeOfWorks: '40m Colorbond fence installation.',
    lineItems: [{ id: '1', description: 'Materials', qty: 1, unit: 'lot', unitPrice: 2000 }],
    gstMode: 'add',
    discountType: 'fixed',
    discountValue: 0,
    sitePhotos: [],
    customerSignature: null,
    exclusionsAndTerms: [],
    sourceNote: '',
    createdAt: '2026-12-10T00:00:00.000Z',
  };

  const sms = buildSmsSummary(doc, DEMO_TRADIE_PROFILE);
  assert.match(sms, /G'day Dave/);
  assert.match(sms, /Tax Invoice INV-1050/);
  assert.match(sms, /\$2,200\.00 AUD/);
  assert.match(sms, /BSB 062-000/);
  assert.match(sms, /PayID:/);
  assert.equal(formatAud(2200), '$2,200.00');
});
