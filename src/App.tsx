import { useEffect, useState } from 'react';
import { Clock, FileText, ReceiptText } from 'lucide-react';
import { BusinessProfileModal } from './components/BusinessProfileModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { QuoteDocumentPreview } from './components/QuoteDocumentPreview';
import { TopBar } from './components/TopBar';
import { VoiceCapturePanel } from './components/VoiceCapturePanel';
import type { BusinessProfile, DocumentType, PublicAppConfig, QuoteDocument, UsageState } from './types/quote';
import {
  addDaysIso,
  calculateQuoteTotals,
  canGenerateFreeQuote,
  DEFAULT_FREE_QUOTE_LIMIT,
  formatAuDate,
  formatAud,
  formatDocumentReference,
  getRemainingFreeQuotes,
  getTodayIso,
} from './utils/quoteMath';
import { DEFAULT_AU_TRADE_EXCLUSIONS, parseTradeNoteDeterministic } from './utils/quoteParser';
import {
  bumpSequenceNumber,
  loadBusinessProfile,
  loadNextSequenceNumber,
  loadQuoteHistory,
  loadUsageState,
  saveBusinessProfile,
  saveQuoteToHistory,
  saveUsageState,
} from './utils/storage';

export default function App() {
  const [profile, setProfile] = useState<BusinessProfile>(() => loadBusinessProfile());
  const [usage, setUsage] = useState<UsageState>(() => loadUsageState());
  const [history, setHistory] = useState<QuoteDocument[]>(() => loadQuoteHistory());
  const [config, setConfig] = useState<PublicAppConfig>({
    stripePaymentLink: null,
    aiConfigured: false,
  });

  const [activeSection, setActiveSection] = useState<'builder' | 'history'>('builder');
  const [mobileTab, setMobileTab] = useState<'capture' | 'preview'>('capture');
  const [note, setNote] = useState('');
  const [docType, setDocType] = useState<DocumentType>('QUOTE');
  const [activeQuote, setActiveQuote] = useState<QuoteDocument | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canUseLocalFallback, setCanUseLocalFallback] = useState(false);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [proModalState, setProModalState] = useState<{ open: boolean; reason: 'limit' | 'upgrade' }>({
    open: false,
    reason: 'upgrade',
  });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicAppConfig | null) => {
        if (!cancelled && data) {
          setConfig({
            stripePaymentLink: data.stripePaymentLink ?? null,
            aiConfigured: Boolean(data.aiConfigured),
          });
        }
      })
      .catch(() => {
        // Keep safe defaults
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const remainingFreeQuotes = getRemainingFreeQuotes(usage.quotesGenerated, usage.freeLimit);

  const handleSaveProfile = (nextProfile: BusinessProfile) => {
    setProfile(nextProfile);
    saveBusinessProfile(nextProfile);
    if (activeQuote) {
      const updatedDue = addDaysIso(activeQuote.issueDate, nextProfile.defaultValidityDays);
      const updatedQuote = { ...activeQuote, dueDate: updatedDue };
      setActiveQuote(updatedQuote);
      setHistory(saveQuoteToHistory(updatedQuote));
    }
  };

  const handleDocTypeChange = (nextType: DocumentType) => {
    setDocType(nextType);
    if (activeQuote) {
      const updated = { ...activeQuote, docType: nextType };
      setActiveQuote(updated);
      setHistory(saveQuoteToHistory(updated));
    }
  };

  const handleUpdateQuote = (updated: QuoteDocument) => {
    setActiveQuote(updated);
    setHistory(saveQuoteToHistory(updated));
  };

  const handleStartBlankQuote = () => {
    const seq = loadNextSequenceNumber();
    bumpSequenceNumber(seq);
    const today = getTodayIso();
    const blank: QuoteDocument = {
      id: `manual-${Date.now().toString(36)}`,
      docType,
      sequenceNumber: seq,
      issueDate: today,
      dueDate: addDaysIso(today, profile.defaultValidityDays || 14),
      clientName: 'Valued Client',
      jobSiteAddress: '',
      scopeOfWorks: 'Supply materials and complete works as itemised below.',
      lineItems: [
        {
          id: `row-${Date.now().toString(36)}`,
          description: 'Materials & supply',
          qty: 1,
          unit: 'lot',
          unitPrice: 0,
        },
        {
          id: `row-${Date.now().toString(36)}-2`,
          description: 'Trade labour',
          qty: 8,
          unit: 'hrs',
          unitPrice: 95,
        },
      ],
      gstMode: 'add',
      exclusionsAndTerms: [...DEFAULT_AU_TRADE_EXCLUSIONS],
      sourceNote: '',
      generatedBy: 'manual',
      createdAt: new Date().toISOString(),
    };
    setActiveQuote(blank);
    setHistory(saveQuoteToHistory(blank));
    setMobileTab('preview');
  };

  const handleGenerateQuote = async (options?: { useLocalParser?: boolean }) => {
    const trimmed = note.trim();
    if (!trimmed) {
      setErrorMessage('Speak your job details or tap "Try Sample Job Note" first.');
      setCanUseLocalFallback(false);
      return;
    }

    if (!canGenerateFreeQuote(usage.quotesGenerated, usage.freeLimit)) {
      setProModalState({ open: true, reason: 'limit' });
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setCanUseLocalFallback(false);

    try {
      const seq = loadNextSequenceNumber();

      // True offline support: structure quote locally when browser has no network signal
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineDoc = parseTradeNoteDeterministic(trimmed, docType, profile.defaultValidityDays || 14, seq);
        bumpSequenceNumber(seq);
        setActiveQuote(offlineDoc);
        setHistory(saveQuoteToHistory(offlineDoc));
        const nextUsage: UsageState = {
          ...usage,
          quotesGenerated: usage.quotesGenerated + 1,
          freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
        };
        setUsage(nextUsage);
        saveUsageState(nextUsage);
        setMobileTab('preview');
        return;
      }

      const response = await fetch('/api/generate-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          note: trimmed,
          docType,
          validityDays: profile.defaultValidityDays || 14,
          sequenceNumber: seq,
          useLocalParser: options?.useLocalParser === true,
        }),
      });

      const payload = (await response.json()) as {
        quote?: QuoteDocument;
        error?: string;
        canUseLocalParser?: boolean;
      };

      if (!response.ok || !payload.quote) {
        setErrorMessage(payload.error || 'Could not structure quote. Please try again.');
        setCanUseLocalFallback(Boolean(payload.canUseLocalParser));
        return;
      }

      bumpSequenceNumber(seq);
      setActiveQuote(payload.quote);
      setHistory(saveQuoteToHistory(payload.quote));

      const nextUsage: UsageState = {
        ...usage,
        quotesGenerated: usage.quotesGenerated + 1,
        freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
      };
      setUsage(nextUsage);
      saveUsageState(nextUsage);
      setMobileTab('preview');
    } catch {
      if (options?.useLocalParser) {
        const seq = loadNextSequenceNumber();
        const localDoc = parseTradeNoteDeterministic(trimmed, docType, profile.defaultValidityDays || 14, seq);
        bumpSequenceNumber(seq);
        setActiveQuote(localDoc);
        setHistory(saveQuoteToHistory(localDoc));
        const nextUsage: UsageState = {
          ...usage,
          quotesGenerated: usage.quotesGenerated + 1,
          freeLimit: DEFAULT_FREE_QUOTE_LIMIT,
        };
        setUsage(nextUsage);
        saveUsageState(nextUsage);
        setMobileTab('preview');
        return;
      }
      setErrorMessage('Network error contacting the quote service. Check your connection or use the local parser.');
      setCanUseLocalFallback(true);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveWaitlist = (email: string) => {
    const nextUsage: UsageState = { ...usage, waitlistEmail: email };
    setUsage(nextUsage);
    saveUsageState(nextUsage);
  };

  const handleOpenHistoryQuote = (doc: QuoteDocument) => {
    setActiveQuote(doc);
    setDocType(doc.docType);
    if (doc.sourceNote) setNote(doc.sourceNote);
    setActiveSection('builder');
    setMobileTab('preview');
  };

  return (
    <div id="top" className="min-h-screen bg-[#0F172A] text-slate-50 flex flex-col">
      <TopBar
        profile={profile}
        activeSection={activeSection}
        historyCount={history.length}
        onSelectSection={setActiveSection}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenProModal={() => setProModalState({ open: true, reason: 'upgrade' })}
      />

      <OfflineIndicator />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Mobile Section Switcher (in-flow, never bloats sticky height) */}
        {activeSection === 'builder' && (
          <div className="no-print mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab('capture')}
              className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
                mobileTab === 'capture' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              1. Job Details
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`min-h-[44px] rounded-lg text-sm font-bold transition-colors ${
                mobileTab === 'preview' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              2. Live Quote{activeQuote ? ' (Ready)' : ''}
            </button>
          </div>
        )}

        {activeSection === 'history' ? (
          <section aria-label="Recent quotes and invoices" className="no-print max-w-4xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-50">Recent Quotes &amp; Invoices</h1>
                <p className="text-sm text-slate-400">Saved locally on this device — tap any job to edit or print.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('builder')}
                className="min-h-[44px] rounded-xl bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                New Quote
              </button>
            </div>

            {history.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-10 text-center space-y-3">
                <Clock className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
                <p className="font-display text-lg font-semibold text-slate-200">No saved jobs yet</p>
                <p className="text-sm text-slate-400">
                  Your generated quotes and tax invoices will automatically appear here for quick re-printing.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden">
                {history.map((item) => {
                  const totals = calculateQuoteTotals(item.lineItems, item.gstMode);
                  const ref = formatDocumentReference(item.docType, item.sequenceNumber);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenHistoryQuote(item)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-800/80 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-amber-400 shrink-0">
                          {item.docType === 'TAX INVOICE' ? (
                            <ReceiptText className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-100 truncate">
                            {ref} · {item.clientName}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            {item.jobSiteAddress || item.scopeOfWorks}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {item.docType} · Issued {formatAuDate(item.issueDate)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-base font-bold text-amber-400">{formatAud(totals.totalAud)}</p>
                        <p className="text-[11px] text-slate-400">inc. GST</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left Column: Voice & Text Capture */}
            <div className={`min-w-0 lg:col-span-5 ${mobileTab === 'capture' ? 'block' : 'hidden lg:block'}`}>
              <VoiceCapturePanel
                note={note}
                docType={docType}
                isGenerating={isGenerating}
                remainingFreeQuotes={remainingFreeQuotes}
                freeLimit={usage.freeLimit}
                errorMessage={errorMessage}
                canUseLocalFallback={canUseLocalFallback}
                onNoteChange={(val) => {
                  setNote(val);
                  if (errorMessage) setErrorMessage(null);
                }}
                onDocTypeChange={handleDocTypeChange}
                onGenerate={handleGenerateQuote}
                onOpenProModal={() => setProModalState({ open: true, reason: 'upgrade' })}
              />
            </div>

            {/* Right Column: Live Editable Crisp White A4 Document Preview */}
            <div className={`min-w-0 lg:col-span-7 ${mobileTab === 'preview' ? 'block' : 'hidden lg:block'}`}>
              <QuoteDocumentPreview
                quote={activeQuote}
                docType={docType}
                profile={profile}
                onUpdateQuote={handleUpdateQuote}
                onStartBlankQuote={handleStartBlankQuote}
                onOpenProfile={() => setIsProfileOpen(true)}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>QuoteSnap AU · Built for Australian tradies (10% GST &amp; ATO Tax Invoice compliant)</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSection(activeSection === 'history' ? 'builder' : 'history')}
              className="hover:text-slate-200 transition-colors"
            >
              {activeSection === 'history' ? 'Back to Builder' : `Recent Jobs (${history.length})`}
            </button>
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="hover:text-slate-200 transition-colors"
            >
              Business Profile
            </button>
          </div>
        </div>
      </footer>

      <BusinessProfileModal
        isOpen={isProfileOpen}
        profile={profile}
        onClose={() => setIsProfileOpen(false)}
        onSave={handleSaveProfile}
      />

      <ProUpgradeModal
        isOpen={proModalState.open}
        reason={proModalState.reason}
        stripePaymentLink={config.stripePaymentLink}
        defaultEmail={profile.email}
        existingWaitlistEmail={usage.waitlistEmail}
        onClose={() => setProModalState((prev) => ({ ...prev, open: false }))}
        onSaveWaitlist={handleSaveWaitlist}
      />
    </div>
  );
}
