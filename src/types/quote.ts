export type DocumentType = 'QUOTE' | 'TAX INVOICE';

export type GstMode = 'add' | 'included' | 'gst_free';

export type QuoteStatus = 'Draft' | 'Sent' | 'Accepted' | 'Paid';

export type DiscountType = 'fixed' | 'percent';

export interface BusinessProfile {
  businessName: string;
  abn: string;
  phone: string;
  email: string;
  bsb: string;
  accountNumber: string;
  accountName: string;
  payId: string;
  logoDataUrl: string;
  gstRegistered: boolean;
  defaultValidityDays: number;
}

export interface SavedClient {
  id: string;
  name: string;
  phone: string;
  email: string;
  siteAddress: string;
  updatedAt: string;
}

export interface QuoteLineItem {
  id: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface SitePhoto {
  id: string;
  dataUrl: string;
  caption: string;
}

export interface CustomerSignature {
  dataUrl: string;
  signedBy: string;
  signedAt: string; // YYYY-MM-DD
}

export interface QuoteDocument {
  id: string;
  docType: DocumentType;
  status: QuoteStatus;
  sequenceNumber: number;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  jobSiteAddress: string;
  scopeOfWorks: string;
  lineItems: QuoteLineItem[];
  gstMode: GstMode;
  discountType: DiscountType;
  discountValue: number;
  sitePhotos: SitePhoto[];
  customerSignature: CustomerSignature | null;
  exclusionsAndTerms: string[];
  sourceNote: string;
  generatedBy?: 'gemini' | 'parser' | 'manual';
  createdAt: string;
}

export interface UsageState {
  quotesGenerated: number;
  freeLimit: number;
  waitlistEmail: string | null;
}

export interface PublicAppConfig {
  stripePaymentLink: string | null;
  aiConfigured: boolean;
}
