export type DocumentType = 'QUOTE' | 'TAX INVOICE';

export type GstMode = 'add' | 'included';

export interface BusinessProfile {
  businessName: string;
  abn: string;
  phone: string;
  email: string;
  bsb: string;
  accountNumber: string;
  accountName: string;
  defaultValidityDays: number;
}

export interface QuoteLineItem {
  id: string;
  description: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface QuoteDocument {
  id: string;
  docType: DocumentType;
  sequenceNumber: number;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  clientName: string;
  jobSiteAddress: string;
  scopeOfWorks: string;
  lineItems: QuoteLineItem[];
  gstMode: GstMode;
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
