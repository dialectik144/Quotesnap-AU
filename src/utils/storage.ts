import type { BusinessProfile, QuoteDocument, SavedClient, UsageState } from '../types/quote';
import { DEFAULT_FREE_QUOTE_LIMIT } from './quoteMath';
import { EMPTY_BUSINESS_PROFILE } from './quoteParser';

const PROFILE_KEY = 'quotesnap_au_profile_v1';
const USAGE_KEY = 'quotesnap_au_usage_v1';
const HISTORY_KEY = 'quotesnap_au_history_v1';
const SEQUENCE_KEY = 'quotesnap_au_seq_v1';
const CLIENTS_KEY = 'quotesnap_au_clients_v1';

export function loadBusinessProfile(): BusinessProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...EMPTY_BUSINESS_PROFILE };
    const parsed = JSON.parse(raw) as Partial<BusinessProfile>;
    return {
      businessName: typeof parsed.businessName === 'string' ? parsed.businessName : '',
      abn: typeof parsed.abn === 'string' ? parsed.abn : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      bsb: typeof parsed.bsb === 'string' ? parsed.bsb : '',
      accountNumber: typeof parsed.accountNumber === 'string' ? parsed.accountNumber : '',
      accountName: typeof parsed.accountName === 'string' ? parsed.accountName : '',
      payId: typeof parsed.payId === 'string' ? parsed.payId : '',
      logoDataUrl:
        typeof parsed.logoDataUrl === 'string' && parsed.logoDataUrl.startsWith('data:image/')
          ? parsed.logoDataUrl
          : '',
      gstRegistered: typeof parsed.gstRegistered === 'boolean' ? parsed.gstRegistered : true,
      defaultValidityDays:
        typeof parsed.defaultValidityDays === 'number' && parsed.defaultValidityDays > 0
          ? Math.min(90, Math.round(parsed.defaultValidityDays))
          : 14,
    };
  } catch {
    return { ...EMPTY_BUSINESS_PROFILE };
  }
}

export function saveBusinessProfile(profile: BusinessProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUsageState(): UsageState {
  try {
    const raw = window.localStorage.getItem(USAGE_KEY);
    if (!raw) {
      return {
        quotesGenerated: 0,
        freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
        waitlistEmail: null,
      };
    }
    const parsed = JSON.parse(raw) as Partial<UsageState>;
    return {
      quotesGenerated:
        typeof parsed.quotesGenerated === 'number' && parsed.quotesGenerated >= 0
          ? Math.floor(parsed.quotesGenerated)
          : 0,
      freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
      waitlistEmail: typeof parsed.waitlistEmail === 'string' ? parsed.waitlistEmail : null,
    };
  } catch {
    return {
      quotesGenerated: 0,
      freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
      waitlistEmail: null,
    };
  }
}

export function saveUsageState(usage: UsageState): void {
  try {
    window.localStorage.setItem(USAGE_KEY, JSON.stringify(usage));
  } catch {
    // Ignore
  }
}

export function loadNextSequenceNumber(): number {
  try {
    const raw = window.localStorage.getItem(SEQUENCE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 1042;
    return Number.isFinite(parsed) && parsed >= 1000 ? parsed : 1042;
  } catch {
    return 1042;
  }
}

export function bumpSequenceNumber(current: number): number {
  const next = current + 1;
  try {
    window.localStorage.setItem(SEQUENCE_KEY, String(next));
  } catch {
    // Ignore
  }
  return next;
}

function normalizeQuoteRecord(raw: Partial<QuoteDocument>): QuoteDocument {
  return {
    id: typeof raw.id === 'string' ? raw.id : `doc-${Date.now().toString(36)}`,
    docType: raw.docType === 'TAX INVOICE' ? 'TAX INVOICE' : 'QUOTE',
    status:
      raw.status === 'Sent' || raw.status === 'Accepted' || raw.status === 'Paid' ? raw.status : 'Draft',
    sequenceNumber: typeof raw.sequenceNumber === 'number' ? raw.sequenceNumber : 1042,
    issueDate: typeof raw.issueDate === 'string' ? raw.issueDate : new Date().toISOString().slice(0, 10),
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : new Date().toISOString().slice(0, 10),
    clientName: typeof raw.clientName === 'string' ? raw.clientName : 'Valued Client',
    clientPhone: typeof raw.clientPhone === 'string' ? raw.clientPhone : '',
    clientEmail: typeof raw.clientEmail === 'string' ? raw.clientEmail : '',
    jobSiteAddress: typeof raw.jobSiteAddress === 'string' ? raw.jobSiteAddress : '',
    scopeOfWorks: typeof raw.scopeOfWorks === 'string' ? raw.scopeOfWorks : '',
    lineItems: Array.isArray(raw.lineItems) ? raw.lineItems : [],
    gstMode: raw.gstMode === 'included' || raw.gstMode === 'gst_free' ? raw.gstMode : 'add',
    discountType: raw.discountType === 'percent' ? 'percent' : 'fixed',
    discountValue: typeof raw.discountValue === 'number' && raw.discountValue >= 0 ? raw.discountValue : 0,
    sitePhotos: Array.isArray(raw.sitePhotos) ? raw.sitePhotos.slice(0, 2) : [],
    customerSignature:
      raw.customerSignature && typeof raw.customerSignature.dataUrl === 'string'
        ? raw.customerSignature
        : null,
    exclusionsAndTerms: Array.isArray(raw.exclusionsAndTerms) ? raw.exclusionsAndTerms : [],
    sourceNote: typeof raw.sourceNote === 'string' ? raw.sourceNote : '',
    generatedBy: raw.generatedBy,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

export function loadQuoteHistory(): QuoteDocument[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 25).map((item) => normalizeQuoteRecord(item as Partial<QuoteDocument>));
  } catch {
    return [];
  }
}

export function saveQuoteToHistory(doc: QuoteDocument): QuoteDocument[] {
  const existing = loadQuoteHistory();
  const filtered = existing.filter((item) => item.id !== doc.id);
  const updated = [normalizeQuoteRecord(doc), ...filtered].slice(0, 25);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // If localStorage hits quota with large photos, strip photos from oldest entries and retry
    try {
      const trimmed = updated.map((entry, idx) => (idx >= 5 ? { ...entry, sitePhotos: [] } : entry));
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore
    }
  }
  return updated;
}

export function deleteQuoteFromHistory(id: string): QuoteDocument[] {
  const updated = loadQuoteHistory().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function loadSavedClients(): SavedClient[] {
  try {
    const raw = window.localStorage.getItem(CLIENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 40) as SavedClient[];
  } catch {
    return [];
  }
}

export function saveClientRecord(client: Omit<SavedClient, 'id' | 'updatedAt'> & { id?: string }): SavedClient[] {
  const existing = loadSavedClients();
  const normalizedName = client.name.trim().toLowerCase();
  const matched = existing.find(
    (c) => (client.id && c.id === client.id) || c.name.trim().toLowerCase() === normalizedName
  );

  const record: SavedClient = {
    id: matched?.id || client.id || `cli-${Date.now().toString(36)}`,
    name: client.name.trim(),
    phone: client.phone.trim(),
    email: client.email.trim(),
    siteAddress: client.siteAddress.trim(),
    updatedAt: new Date().toISOString(),
  };

  const updated = [record, ...existing.filter((c) => c.id !== record.id)].slice(0, 40);
  try {
    window.localStorage.setItem(CLIENTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function deleteSavedClient(id: string): SavedClient[] {
  const updated = loadSavedClients().filter((c) => c.id !== id);
  try {
    window.localStorage.setItem(CLIENTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
