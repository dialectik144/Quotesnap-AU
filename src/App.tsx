import { useEffect, useState } from 'react';
import { BusinessProfileModal } from './components/BusinessProfileModal';
import { JobsAndProfileView } from './components/JobsAndProfileView';
import { MobileBottomNav, type MobileTabId } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { QuoteDocumentPreview } from './components/QuoteDocumentPreview';
import { TopBar } from './components/TopBar';
import { VoiceCapturePanel } from './components/VoiceCapturePanel';
import type {
  BusinessProfile,
  DocumentType,
  PublicAppConfig,
  QuoteDocument,
  QuoteLineItem,
  QuoteStatus,
  SavedClient,
  UsageState,
} from './types/quote';
import {
  addDaysIso,
  canGenerateFreeQuote,
  DEFAULT_FREE_QUOTE_LIMIT,
  getRemainingFreeQuotes,
  getTodayIso,
} from './utils/quoteMath';
import {
  DEFAULT_AU_TRADE_EXCLUSIONS,
  DEMO_TRADIE_PROFILE,
  parseTradeNoteDeterministic,
} from './utils/quoteParser';
import {
  bumpSequenceNumber,
  deleteQuoteFromHistory,
  deleteSavedClient,
  loadBusinessProfile,
  loadNextSequenceNumber,
  loadQuoteHistory,
  loadSavedClients,
  loadUsageState,
  saveBusinessProfile,
  saveClientRecord,
  saveQuoteToHistory,
  saveUsageState,
} from './utils/storage';

export default function App() {
  const [profile, setProfile] = useState<BusinessProfile>(() => loadBusinessProfile());
  const [usage, setUsage] = useState<UsageState>(() => loadUsageState());
  const [history, setHistory] = useState<QuoteDocument[]>(() => loadQuoteHistory());
  const [savedClients, setSavedClients] = useState<SavedClient[]>(() => loadSavedClients());
  const [config, setConfig] = useState<PublicAppConfig>({
    stripePaymentLink: null,
    aiConfigured: false,
  });

  const [activeSection, setActiveSection] = useState<'builder' | 'jobs'>('builder');
  const [mobileTab, setMobileTab] = useState<MobileTabId>('new');
  const [previewBadgeCount, setPreviewBadgeCount] = useState(0);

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
        // Keep safe offline defaults
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const remainingFreeQuotes = getRemainingFreeQuotes(usage.quotesGenerated, usage.freeLimit);
  const defaultGstMode = profile.gstRegistered === false ? 'gst_free' : 'add';

  const createDraftQuote = (overrides?: Partial<QuoteDocument>): QuoteDocument => {
    const seq = loadNextSequenceNumber();
    bumpSequenceNumber(seq);
    const today = getTodayIso();
    return {
      id: `manual-${Date.now().toString(36)}`,
      docType,
      status: 'Draft',
      sequenceNumber: seq,
      issueDate: today,
      dueDate: addDaysIso(today, profile.defaultValidityDays || 14),
      clientName: 'Valued Client',
      clientPhone: '',
      clientEmail: '',
      jobSiteAddress: '',
      scopeOfWorks: 'Supply materials and complete works as itemised below.',
      lineItems: [],
      gstMode: defaultGstMode,
      discountType: 'fixed',
      discountValue: 0,
      sitePhotos: [],
      customerSignature: null,
      exclusionsAndTerms: [...DEFAULT_AU_TRADE_EXCLUSIONS],
      sourceNote: note.trim(),
      generatedBy: 'manual',
      createdAt: new Date().toISOString(),
      ...overrides,
    };
  };

  const handleSelectDesktopSection = (section: 'builder' | 'jobs') => {
    setActiveSection(section);
    if (section === 'jobs') {
      setMobileTab('jobs');
    } else if (mobileTab === 'jobs') {
      setMobileTab('new');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectMobileTab = (tab: MobileTabId) => {
    setMobileTab(tab);
    if (tab === 'jobs') {
      setActiveSection('jobs');
    } else {
      setActiveSection('builder');
    }
    if (tab === 'preview') {
      setPreviewBadgeCount(0);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSaveProfile = (nextProfile: BusinessProfile) => {
    setProfile(nextProfile);
    saveBusinessProfile(nextProfile);
    if (activeQuote) {
      const updatedDue = addDaysIso(activeQuote.issueDate, nextProfile.defaultValidityDays);
      const updatedQuote: QuoteDocument = {
        ...activeQuote,
        dueDate: updatedDue,
        gstMode: nextProfile.gstRegistered === false ? 'gst_free' : activeQuote.gstMode === 'gst_free' ? 'add' : activeQuote.gstMode,
      };
      setActiveQuote(updatedQuote);
      setHistory(saveQuoteToHistory(updatedQuote));
    }
  };

  const handleLoadDemoProfile = () => {
    handleSaveProfile({ ...DEMO_TRADIE_PROFILE });
  };

  const handleDocTypeChange = (nextType: DocumentType) => {
    setDocType(nextType);
    if (activeQuote) {
      const updated: QuoteDocument = { ...activeQuote, docType: nextType };
      setActiveQuote(updated);
      setHistory(saveQuoteToHistory(updated));
    }
  };

  const handleUpdateQuote = (updated: QuoteDocument) => {
    setActiveQuote(updated);
    setDocType(updated.docType);
    setHistory(saveQuoteToHistory(updated));
  };

  const handleStartBlankQuote = () => {
    const blank = createDraftQuote({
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
    });
    setActiveQuote(blank);
    setHistory(saveQuoteToHistory(blank));
    handleSelectMobileTab('preview');
  };

  const handleAddPresetLineItem = (item: Omit<QuoteLineItem, 'id'>) => {
    const newItem: QuoteLineItem = {
      ...item,
      id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };

    if (!activeQuote) {
      const created = createDraftQuote({
        lineItems: [newItem],
      });
      setActiveQuote(created);
      setHistory(saveQuoteToHistory(created));
    } else {
      const updated: QuoteDocument = {
        ...activeQuote,
        lineItems: [...activeQuote.lineItems, newItem],
      };
      setActiveQuote(updated);
      setHistory(saveQuoteToHistory(updated));
    }

    if (mobileTab !== 'preview') {
      setPreviewBadgeCount((prev) => prev + 1);
    }
  };

  const handleApplySavedClient = (client: SavedClient) => {
    if (!activeQuote) {
      const created = createDraftQuote({
        clientName: client.name,
        clientPhone: client.phone,
        clientEmail: client.email,
        jobSiteAddress: client.siteAddress,
      });
      setActiveQuote(created);
      setHistory(saveQuoteToHistory(created));
    } else {
      const updated: QuoteDocument = {
        ...activeQuote,
        clientName: client.name,
        clientPhone: client.phone,
        clientEmail: client.email,
        jobSiteAddress: client.siteAddress,
      };
      setActiveQuote(updated);
      setHistory(saveQuoteToHistory(updated));
    }

    if (mobileTab !== 'preview') {
      setPreviewBadgeCount((prev) => prev + 1);
    }
  };

  const handleSaveClientFromQuote = (quote: QuoteDocument) => {
    if (!quote.clientName.trim()) return;
    const next = saveClientRecord({
      name: quote.clientName.trim(),
      phone: quote.clientPhone || '',
      email: quote.clientEmail || '',
      siteAddress: quote.jobSiteAddress || '',
    });
    setSavedClients(next);
  };

  const handleSaveClient = (client: Omit<SavedClient, 'id' | 'updatedAt'>) => {
    setSavedClients(saveClientRecord(client));
  };

  const handleDeleteClient = (id: string) => {
    setSavedClients(deleteSavedClient(id));
  };

  const handleUseClientInQuote = (client: SavedClient) => {
    handleApplySavedClient(client);
    handleSelectMobileTab('new');
  };

  const handleUpdateHistoryStatus = (id: string, status: QuoteStatus) => {
    const target = history.find((item) => item.id === id);
    if (!target) return;
    const updated: QuoteDocument = { ...target, status };
    setHistory(saveQuoteToHistory(updated));
    if (activeQuote && activeQuote.id === id) {
      setActiveQuote(updated);
    }
  };

  const handleConvertHistoryDocToInvoice = (id: string) => {
    const target = history.find((item) => item.id === id);
    if (!target) return;
    const converted: QuoteDocument = {
      ...target,
      docType: 'TAX INVOICE',
      status: target.status === 'Draft' ? 'Sent' : target.status,
    };
    setHistory(saveQuoteToHistory(converted));
    setActiveQuote(converted);
    setDocType('TAX INVOICE');
    handleSelectMobileTab('preview');
  };

  const handleDeleteHistoryDoc = (id: string) => {
    const updated = deleteQuoteFromHistory(id);
    setHistory(updated);
    if (activeQuote && activeQuote.id === id) {
      setActiveQuote(null);
    }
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

    const gstFree = profile.gstRegistered === false;

    try {
      const seq = loadNextSequenceNumber();

      // True offline support: structure quote locally when browser has no network signal
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const offlineDoc = parseTradeNoteDeterministic(
          trimmed,
          docType,
          profile.defaultValidityDays || 14,
          seq,
          gstFree
        );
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
        handleSelectMobileTab('preview');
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
          gstFree,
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
      handleSelectMobileTab('preview');
    } catch {
      if (options?.useLocalParser) {
        const seq = loadNextSequenceNumber();
        const localDoc = parseTradeNoteDeterministic(
          trimmed,
          docType,
          profile.defaultValidityDays || 14,
          seq,
          gstFree
        );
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
        handleSelectMobileTab('preview');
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
    handleSelectMobileTab('preview');
  };

  const showJobsView = activeSection === 'jobs' || mobileTab === 'jobs';

  return (
    <div id="top" className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0F172A] text-slate-50 flex flex-col">
      <TopBar
        profile={profile}
        activeSection={activeSection}
        historyCount={history.length}
        onSelectSection={handleSelectDesktopSection}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenProModal={() => setProModalState({ open: true, reason: 'upgrade' })}
      />

      <OfflineIndicator />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 pb-24 sm:px-6 md:pb-7 lg:px-8 lg:py-7">
        {/* Jobs & Profile View (Tab 3 on mobile, or Jobs & Profile on desktop) */}
        <div className={showJobsView ? 'block' : 'hidden'}>
          <JobsAndProfileView
            history={history}
            savedClients={savedClients}
            profile={profile}
            onOpenQuote={handleOpenHistoryQuote}
            onUpdateStatus={handleUpdateHistoryStatus}
            onConvertToInvoice={handleConvertHistoryDocToInvoice}
            onDeleteQuote={handleDeleteHistoryDoc}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
            onUseClientInQuote={handleUseClientInQuote}
            onOpenProfileModal={() => setIsProfileOpen(true)}
            onLoadDemoProfile={handleLoadDemoProfile}
            onNewQuote={() => handleSelectMobileTab('new')}
          />
        </div>

        {/* Builder View: Mobile uses 3-tab routing (new / preview), Desktop shows side-by-side split */}
        <div
          className={
            showJobsView
              ? 'hidden print:block'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start'
          }
        >
          {/* Left Column: Voice, Text Capture & Quick Trade Presets */}
          <div className={`min-w-0 lg:col-span-5 ${mobileTab === 'new' ? 'block' : 'hidden md:block'} print:hidden`}>
            <VoiceCapturePanel
              note={note}
              docType={docType}
              isGenerating={isGenerating}
              remainingFreeQuotes={remainingFreeQuotes}
              freeLimit={usage.freeLimit}
              errorMessage={errorMessage}
              canUseLocalFallback={canUseLocalFallback}
              savedClients={savedClients}
              onNoteChange={(val) => {
                setNote(val);
                if (errorMessage) setErrorMessage(null);
              }}
              onDocTypeChange={handleDocTypeChange}
              onGenerate={handleGenerateQuote}
              onAddPresetLineItem={handleAddPresetLineItem}
              onApplySavedClient={handleApplySavedClient}
              onOpenProModal={() => setProModalState({ open: true, reason: 'upgrade' })}
            />
          </div>

          {/* Right Column: Live Editable Crisp White A4 Document Preview */}
          <div className={`min-w-0 lg:col-span-7 ${mobileTab === 'preview' ? 'block' : 'hidden md:block'} print:block`}>
            <QuoteDocumentPreview
              quote={activeQuote}
              docType={docType}
              profile={profile}
              onUpdateQuote={handleUpdateQuote}
              onConvertDocType={handleDocTypeChange}
              onSaveClientFromQuote={handleSaveClientFromQuote}
              onStartBlankQuote={handleStartBlankQuote}
              onOpenProfile={() => setIsProfileOpen(true)}
            />
          </div>
        </div>
      </main>

      {/* Desktop Footer (hidden on mobile where fixed 3-tab bar owns bottom chrome) */}
      <footer className="no-print hidden md:block border-t border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>QuoteSnap AU · Built for Australian tradies (10% GST, GST-Free &amp; ATO Tax Invoice compliant)</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectDesktopSection(activeSection === 'jobs' ? 'builder' : 'jobs')}
              className="hover:text-slate-200 transition-colors"
            >
              {activeSection === 'jobs' ? 'Back to Builder' : `Jobs & Profile (${history.length})`}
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

      {/* Mobile 3-Tab Bottom Navigation (< 768px) */}
      <MobileBottomNav
        activeTab={mobileTab}
        previewBadgeCount={previewBadgeCount}
        hasActiveQuote={Boolean(activeQuote)}
        jobsCount={history.length}
        onSelectTab={handleSelectMobileTab}
      />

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
