import type { BusinessProfile, QuoteDocument, UsageState } from '../types/quote';
import { DEFAULT_FREE_QUOTE_LIMIT } from './quoteMath';
import { EMPTY_BUSINESS_PROFILE } from './quoteParser';

const PROFILE_KEY = 'quotesnap_au_profile_v1';
const USAGE_KEY = 'quotesnap_au_usage_v1';
const HISTORY_KEY = 'quotesnap_au_history_v1';
const SEQUENCE_KEY = 'quotesnap_au_seq_v1';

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
    // Ignore storage quota errors in restricted browsers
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
    // Ignore storage quota errors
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

export function loadQuoteHistory(): QuoteDocument[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 12) as QuoteDocument[];
  } catch {
    return [];
  }
}

export function saveQuoteToHistory(doc: QuoteDocument): QuoteDocument[] {
  const existing = loadQuoteHistory();
  const filtered = existing.filter((item) => item.id !== doc.id);
  const updated = [doc, ...filtered].slice(0, 12);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
