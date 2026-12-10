import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTradeNoteDeterministic, SAMPLE_JOB_NOTES } from './quoteParser';
import { calculateQuoteTotals } from './quoteMath';

test('parses Colorbond fence note with days-to-hours labour and materials accurately', () => {
  const note =
    '40m Colorbond fence at 14 King St, Marrickville NSW for Dave Thompson, materials $2400, 2 days labour at $95/hr, concrete and post mix $320, old paling disposal $280, add GST';
  const doc = parseTradeNoteDeterministic(note, 'QUOTE', 14, 1042);

  assert.equal(doc.clientName, 'Dave Thompson');
  assert.equal(doc.jobSiteAddress, '14 King St, Marrickville NSW');
  assert.equal(doc.gstMode, 'add');
  assert.equal(doc.lineItems.length, 4);

  const labourItem = doc.lineItems.find((item) => item.unit === 'hrs');
  assert.ok(labourItem, 'Expected labour line item in hours');
  assert.equal(labourItem.qty, 16);
  assert.equal(labourItem.unitPrice, 95);

  const totals = calculateQuoteTotals(doc.lineItems, doc.gstMode);
  assert.equal(totals.subtotal, 4520);
  assert.equal(totals.gstAmount, 452);
  assert.equal(totals.totalAud, 4972);
});

test('parses all built-in Australian sample job notes cleanly with positive totals', () => {
  for (const sample of SAMPLE_JOB_NOTES) {
    const doc = parseTradeNoteDeterministic(sample.note, 'QUOTE', 14, 1055);
    assert.ok(doc.lineItems.length >= 2, `Expected multiple items for ${sample.id}`);
    const totals = calculateQuoteTotals(doc.lineItems, doc.gstMode);
    assert.ok(totals.totalAud > 0, `Expected positive total for ${sample.id}`);
    assert.ok(doc.jobSiteAddress.length > 0, `Expected extracted job address for ${sample.id}`);
  }
});

test('detects GST-inclusive wording and falls back safely when no prices are spoken', () => {
  const incDoc = parseTradeNoteDeterministic('Fix leaking kitchen tap at 5 Oak Rd, callout and washer $220 inc GST');
  assert.equal(incDoc.gstMode, 'included');
  const incTotals = calculateQuoteTotals(incDoc.lineItems, incDoc.gstMode);
  assert.equal(incTotals.totalAud, 220);
  assert.equal(incTotals.gstAmount, 20);

  const noPriceDoc = parseTradeNoteDeterministic('Inspect roof flashing leak at 9 Pine St');
  assert.equal(noPriceDoc.lineItems.length, 1);
  assert.equal(noPriceDoc.lineItems[0].unitPrice, 0);
});
