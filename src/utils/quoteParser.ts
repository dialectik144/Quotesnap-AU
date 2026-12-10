import type { BusinessProfile, DocumentType, GstMode, QuoteDocument, QuoteLineItem } from '../types/quote';
import { addDaysIso, getTodayIso, roundCurrency } from './quoteMath';

export const DEMO_TRADIE_PROFILE: BusinessProfile = {
  businessName: 'Southern Cross Fencing & Carpentry Pty Ltd',
  abn: '51 824 753 556',
  phone: '0412 889 341',
  email: 'quotes@southerncrossfencing.com.au',
  bsb: '062-000',
  accountNumber: '1048 9231',
  accountName: 'Southern Cross Fencing & Carpentry',
  payId: '0412 889 341',
  logoDataUrl: '',
  gstRegistered: true,
  defaultValidityDays: 14,
};

export const EMPTY_BUSINESS_PROFILE: BusinessProfile = {
  businessName: '',
  abn: '',
  phone: '',
  email: '',
  bsb: '',
  accountNumber: '',
  accountName: '',
  payId: '',
  logoDataUrl: '',
  gstRegistered: true,
  defaultValidityDays: 14,
};

export interface TradeLinePreset {
  id: string;
  label: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
  isMaterialsMarkup?: boolean;
}

export const TRADE_LINE_PRESETS: TradeLinePreset[] = [
  {
    id: 'callout',
    label: 'Call-Out Fee',
    description: 'Standard call-out & site assessment fee',
    qty: 1,
    unit: 'ea',
    unitPrice: 120,
  },
  {
    id: 'labour',
    label: 'Labour / hr',
    description: 'Licensed trade labour',
    qty: 1,
    unit: 'hrs',
    unitPrice: 95,
  },
  {
    id: 'materials-markup',
    label: 'Materials + Markup %',
    description: 'Trade materials supply (inc. 20% markup)',
    qty: 1,
    unit: 'lot',
    unitPrice: 480,
    isMaterialsMarkup: true,
  },
  {
    id: 'disposal',
    label: 'Disposal / Tip Fee',
    description: 'Rubbish removal & tip disposal fee',
    qty: 1,
    unit: 'load',
    unitPrice: 180,
  },
  {
    id: 'emergency',
    label: 'Emergency After-Hours',
    description: 'Emergency after-hours call-out & labour',
    qty: 1,
    unit: 'hrs',
    unitPrice: 220,
  },
];

export interface SampleJobNote {
  id: string;
  trade: string;
  label: string;
  note: string;
}

export const SAMPLE_JOB_NOTES: SampleJobNote[] = [
  {
    id: 'colorbond-fence',
    trade: 'Fencing',
    label: 'Colorbond Fence',
    note: '40m Colorbond fence at 14 King St, Marrickville NSW for Dave Thompson, materials $2400, 2 days labour at $95/hr, concrete and post mix $320, old paling disposal $280, add GST',
  },
  {
    id: 'hot-water-plumbing',
    trade: 'Plumbing',
    label: 'Hot Water System',
    note: 'Supply and install 250L Rheem electric hot water unit at 88 Pacific Hwy, Roseville for Sarah Chen, unit and valves $1680, 4 hours labour at $125/hr, tempering valve kit $165, remove old tank $95, add GST',
  },
  {
    id: 'switchboard-sparky',
    trade: 'Electrical',
    label: 'Switchboard Upgrade',
    note: 'Upgrade main switchboard to 12-circuit RCBO enclosure at 22 Banksia Rd, Geelong VIC for Mark Evans, RCBO board and switchgear $980, 6 hours labour at $115/hr, test and electrical safety certificate $150, add GST',
  },
];

export const DEFAULT_AU_TRADE_EXCLUSIONS: string[] = [
  'Price is based on clear site access and standard soil/site conditions. Rock excavation, hidden services, or council permits are excluded unless itemised above.',
  'A 30% deposit is required to secure materials and lock in the scheduled start date, with balance due upon practical completion.',
  'Any variations requested outside the listed scope of works will be priced and agreed in writing prior to proceeding.',
  'All works carried out in compliance with relevant Australian Standards and state licensing requirements.',
];

function createItemId(index: number): string {
  return `item-${Date.now().toString(36)}-${index}`;
}

function capitalizeSentence(text: string): string {
  const cleaned = text.trim().replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function extractClientName(note: string): string {
  const explicitMatch =
    /\b(?:for|client|customer|attn|attention)\s*:?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/.exec(note);
  if (explicitMatch && explicitMatch[1]) {
    const candidate = explicitMatch[1].trim();
    const blockedWords = ['Materials', 'Labour', 'Labor', 'Concrete', 'Supply', 'Install', 'Add', 'Gst'];
    if (!blockedWords.includes(candidate)) {
      return candidate;
    }
  }
  return 'Valued Client';
}

function extractJobAddress(note: string): string {
  const addressPattern =
    /\b(?:at|@|site|address)\s*:?\s*(\d{1,5}[A-Za-z]?(?:\/\d{1,5})?\s+[A-Za-z0-9\s.'-]+?(?:St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ln|Lane|Ct|Court|Pl|Place|Pde|Parade|Hwy|Highway|Cres|Crescent|Way|Tce|Terrace|Blvd|Boulevard)(?:,\s*[A-Za-z\s]+?)?)(?=,?\s+(?:for\s+[A-Z]|materials|labour|labor|concrete|unit|rcbo|add|inc|plus|\$)|,|$)/i;
  const match = addressPattern.exec(note);
  if (match && match[1]) {
    return match[1]
      .replace(/\s+for\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}$/, '')
      .trim()
      .replace(/,$/, '');
  }
  return '';
}

function detectGstMode(note: string, defaultGstFree: boolean = false): GstMode {
  if (/\b(?:no\s*gst|gst[\s-]*free|ex(?:empt)?\s*gst)\b/i.test(note)) {
    return 'gst_free';
  }
  if (/\b(?:inc(?:luding|l)?\.?\s*gst|gst\s*inc(?:luded|l)?)\b/i.test(note)) {
    return 'included';
  }
  if (/\b(?:add|plus)\s*gst\b/i.test(note)) {
    return 'add';
  }
  return defaultGstFree ? 'gst_free' : 'add';
}

function extractScopeSummary(note: string, address: string): string {
  const firstClause = note.split(',')[0]?.trim() || note.trim();
  const withoutClient = firstClause.replace(/\bfor\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g, '').trim();
  const withoutAddress = address
    ? withoutClient.replace(new RegExp(`\\b(?:at|@)\\s*${address.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '').trim()
    : withoutClient;
  const cleaned = withoutAddress.replace(/\s{2,}/g, ' ').replace(/,\s*$/, '').trim();
  if (cleaned.length >= 6) {
    return `Supply and complete works: ${capitalizeSentence(cleaned)}.`;
  }
  return `Supply materials and complete trade works as described: ${capitalizeSentence(note.slice(0, 140))}.`;
}

/**
 * Clean deterministic parser fallback for Australian trade notes.
 */
export function parseTradeNoteDeterministic(
  note: string,
  docType: DocumentType = 'QUOTE',
  validityDays: number = 14,
  sequenceNumber: number = 1042,
  defaultGstFree: boolean = false
): QuoteDocument {
  const cleanedNote = note.trim();
  const gstMode = detectGstMode(cleanedNote, defaultGstFree);
  const clientName = extractClientName(cleanedNote);
  const jobSiteAddress = extractJobAddress(cleanedNote);
  const scopeOfWorks = extractScopeSummary(cleanedNote, jobSiteAddress);

  const lineItems: QuoteLineItem[] = [];
  const segments = cleanedNote
    .split(/[,;\n]+|\band\s+(?=\d|\$|[a-z]+\s+\$)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const segment of segments) {
    if (/^(?:add|plus|no|inc(?:luding|l)?\.?)\s*gst$/i.test(segment)) continue;
    if (!/\$\s*\d/.test(segment)) continue;

    const daysHourlyMatch =
      /(\d+(?:\.\d+)?)\s*days?\s*(?:([a-z\s/-]+?)\s*)?(?:\((\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\)\s*)?(?:at|@)\s*\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*\/\s*(?:hr|hour)/i.exec(
        segment
      );
    if (daysHourlyMatch) {
      const days = parseFloat(daysHourlyMatch[1]);
      const explicitHrs = daysHourlyMatch[3] ? parseFloat(daysHourlyMatch[3]) : days * 8;
      const rate = parseFloat(daysHourlyMatch[4].replace(/,/g, ''));
      const rawDesc = (daysHourlyMatch[2] || 'Trade labour').trim();
      lineItems.push({
        id: createItemId(lineItems.length),
        description: `${capitalizeSentence(rawDesc)} (${days} ${days === 1 ? 'day' : 'days'} @ 8 hrs/day)`,
        qty: roundCurrency(explicitHrs),
        unit: 'hrs',
        unitPrice: roundCurrency(rate),
      });
      continue;
    }

    const hoursRateMatch =
      /(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)\s*(?:([a-z\s/-]+?)\s*)?(?:at|@)\s*\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:\/\s*(?:hr|hour))?/i.exec(
        segment
      );
    if (hoursRateMatch) {
      const hrs = parseFloat(hoursRateMatch[1]);
      const rate = parseFloat(hoursRateMatch[3].replace(/,/g, ''));
      const rawDesc = (hoursRateMatch[2] || 'Trade labour').trim();
      lineItems.push({
        id: createItemId(lineItems.length),
        description: capitalizeSentence(rawDesc || 'Trade labour'),
        qty: roundCurrency(hrs),
        unit: 'hrs',
        unitPrice: roundCurrency(rate),
      });
      continue;
    }

    const daysRateMatch =
      /(\d+(?:\.\d+)?)\s*days?\s*(?:([a-z\s/-]+?)\s*)?(?:at|@)\s*\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*\/\s*day/i.exec(
        segment
      );
    if (daysRateMatch) {
      const days = parseFloat(daysRateMatch[1]);
      const rate = parseFloat(daysRateMatch[3].replace(/,/g, ''));
      const rawDesc = (daysRateMatch[2] || 'Site labour').trim();
      lineItems.push({
        id: createItemId(lineItems.length),
        description: capitalizeSentence(rawDesc),
        qty: roundCurrency(days),
        unit: 'days',
        unitPrice: roundCurrency(rate),
      });
      continue;
    }

    const unitRateMatch =
      /(\d+(?:\.\d+)?)\s*(m2|sqm|m|lm|ea|units?)\s+([a-z0-9\s/-]+?)\s+(?:at|@)\s*\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?:\s*\/\s*[a-z0-9]+)?/i.exec(
        segment
      );
    if (unitRateMatch) {
      const qty = parseFloat(unitRateMatch[1]);
      const unit = unitRateMatch[2].toLowerCase();
      const desc = unitRateMatch[3].trim();
      const rate = parseFloat(unitRateMatch[4].replace(/,/g, ''));
      lineItems.push({
        id: createItemId(lineItems.length),
        description: capitalizeSentence(desc),
        qty: roundCurrency(qty),
        unit,
        unitPrice: roundCurrency(rate),
      });
      continue;
    }

    const priceMatch = /\$\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/.exec(segment);
    if (priceMatch) {
      const amount = parseFloat(priceMatch[1].replace(/,/g, ''));
      const descWithoutPrice = segment
        .replace(/\$\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/, '')
        .replace(/\b(?:add|plus|no|inc(?:luding|l)?\.?)\s*gst\b/gi, '')
        .replace(/\bfor\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

      const label = capitalizeSentence(descWithoutPrice) || 'Materials & trade supply';
      lineItems.push({
        id: createItemId(lineItems.length),
        description: label,
        qty: 1,
        unit: 'lot',
        unitPrice: roundCurrency(amount),
      });
    }
  }

  if (lineItems.length === 0) {
    lineItems.push({
      id: createItemId(0),
      description: capitalizeSentence(cleanedNote.slice(0, 90)) || 'Supply & installation works',
      qty: 1,
      unit: 'lot',
      unitPrice: 0,
    });
  }

  const issueDate = getTodayIso();
  const dueDate = addDaysIso(issueDate, validityDays);

  return {
    id: `doc-${Date.now().toString(36)}`,
    docType,
    status: 'Draft',
    sequenceNumber,
    issueDate,
    dueDate,
    clientName,
    jobSiteAddress,
    scopeOfWorks,
    lineItems,
    gstMode,
    discountType: 'fixed',
    discountValue: 0,
    sitePhotos: [],
    customerSignature: null,
    exclusionsAndTerms: [...DEFAULT_AU_TRADE_EXCLUSIONS],
    sourceNote: cleanedNote,
    generatedBy: 'parser',
    createdAt: new Date().toISOString(),
  };
}
