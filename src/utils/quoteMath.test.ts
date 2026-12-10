import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildSmsSummary,
  calculateLineTotal,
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

test('builds SMS summary with AUD total, GST, and EFT details on tax invoices', () => {
  const doc: QuoteDocument = {
    id: 'doc-1',
    docType: 'TAX INVOICE',
    sequenceNumber: 1050,
    issueDate: '2026-12-10',
    dueDate: addDaysIso('2026-12-10', 14),
    clientName: 'Dave Thompson',
    jobSiteAddress: '14 King St, Marrickville NSW',
    scopeOfWorks: '40m Colorbond fence installation.',
    lineItems: [{ id: '1', description: 'Materials', qty: 1, unit: 'lot', unitPrice: 2000 }],
    gstMode: 'add',
    exclusionsAndTerms: [],
    sourceNote: '',
    createdAt: '2026-12-10T00:00:00.000Z',
  };

  const sms = buildSmsSummary(doc, DEMO_TRADIE_PROFILE);
  assert.match(sms, /G'day Dave/);
  assert.match(sms, /Tax Invoice INV-1050/);
  assert.match(sms, /\$2,200\.00 AUD/);
  assert.match(sms, /BSB 062-000/);
  assert.equal(formatAud(2200), '$2,200.00');
});
