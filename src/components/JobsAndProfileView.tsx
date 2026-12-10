import { useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Clock,
  FileText,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { BusinessProfile, QuoteDocument, QuoteStatus, SavedClient } from '../types/quote';
import {
  calculateMonthlySummary,
  calculateQuoteTotals,
  formatAbn,
  formatAuDate,
  formatAud,
  formatBsb,
  formatDocumentReference,
} from '../utils/quoteMath';

interface JobsAndProfileViewProps {
  history: QuoteDocument[];
  savedClients: SavedClient[];
  profile: BusinessProfile;
  onOpenQuote: (doc: QuoteDocument) => void;
  onUpdateStatus: (id: string, status: QuoteStatus) => void;
  onConvertToInvoice: (id: string) => void;
  onDeleteQuote: (id: string) => void;
  onSaveClient: (client: Omit<SavedClient, 'id' | 'updatedAt'>) => void;
  onDeleteClient: (id: string) => void;
  onUseClientInQuote: (client: SavedClient) => void;
  onOpenProfileModal: () => void;
  onLoadDemoProfile: () => void;
  onNewQuote: () => void;
}

const STATUS_FILTERS: Array<'All' | QuoteStatus> = ['All', 'Draft', 'Sent', 'Accepted', 'Paid'];
const STATUS_OPTIONS: QuoteStatus[] = ['Draft', 'Sent', 'Accepted', 'Paid'];

export function JobsAndProfileView({
  history,
  savedClients,
  profile,
  onOpenQuote,
  onUpdateStatus,
  onConvertToInvoice,
  onDeleteQuote,
  onSaveClient,
  onDeleteClient,
  onUseClientInQuote,
  onOpenProfileModal,
  onLoadDemoProfile,
  onNewQuote,
}: JobsAndProfileViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | QuoteStatus>('All');
  const [showAddClient, setShowAddClient] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  const summary = calculateMonthlySummary(history);
  const filteredHistory =
    statusFilter === 'All' ? history : history.filter((doc) => (doc.status || 'Draft') === statusFilter);
  const hasProfile = Boolean(profile.businessName.trim());

  const handleAddClientSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    onSaveClient({
      name: clientName.trim(),
      phone: clientPhone.trim(),
      email: clientEmail.trim(),
      siteAddress: clientAddress.trim(),
    });
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setClientAddress('');
    setShowAddClient(false);
  };

  return (
    <section aria-label="Jobs, clients, and business profile" className="no-print max-w-5xl mx-auto space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50">Jobs &amp; Profile</h1>
          <p className="text-sm text-slate-400">Track quote statuses, monthly BAS GST, repeat clients, and ABN settings.</p>
        </div>
        <button
          type="button"
          onClick={onNewQuote}
          className="min-h-[44px] rounded-xl bg-amber-500 px-5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
        >
          New Quote
        </button>
      </div>

      {/* Running Monthly Revenue & GST Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Paid ({summary.monthLabel})
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {formatAud(summary.paidRevenueAud)}
          </p>
          <p className="text-xs text-slate-400">{summary.counts.Paid} paid total</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            GST Collected ({summary.monthLabel})
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-amber-400">
            {formatAud(summary.paidGstAud)}
          </p>
          <p className="text-xs text-slate-400">BAS-ready 10% GST estimate</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Open Pipeline
          </p>
          <p className="font-mono text-2xl font-bold tabular-nums text-slate-100">
            {formatAud(summary.pipelineAud)}
          </p>
          <p className="text-xs text-slate-400">
            {summary.counts.Sent} sent · {summary.counts.Accepted} accepted
          </p>
        </div>
      </div>

      {/* Saved Quotes & Tax Invoices */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <h2 className="font-display text-base font-bold text-slate-100">
            Saved Quotes &amp; Invoices ({history.length})
          </h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter jobs by status">
            {STATUS_FILTERS.map((status) => {
              const count = status === 'All' ? history.length : summary.counts[status];
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    statusFilter === status
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {status} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Clock className="mx-auto h-7 w-7 text-slate-500" aria-hidden="true" />
            <p className="font-display text-base font-semibold text-slate-200">
              {history.length === 0 ? 'No saved jobs yet' : `No ${statusFilter.toLowerCase()} jobs`}
            </p>
            <p className="text-xs text-slate-400">
              Quotes and tax invoices you create are saved offline on this device.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {filteredHistory.map((item) => {
              const totals = calculateQuoteTotals(
                item.lineItems,
                item.gstMode,
                item.discountType || 'fixed',
                item.discountValue || 0
              );
              const ref = formatDocumentReference(item.docType, item.sequenceNumber);
              const currentStatus = item.status || 'Draft';

              return (
                <div key={item.id} className="p-4 sm:px-5 space-y-3 hover:bg-slate-800/40 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenQuote(item)}
                      className="flex items-start gap-3 text-left min-w-0 flex-1"
                    >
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
                    </button>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="text-base font-bold text-amber-400">{formatAud(totals.totalAud)}</p>
                      <p className="text-[11px] text-slate-400">
                        {item.gstMode === 'gst_free' ? 'GST-free' : 'inc. GST'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Job Actions: Status + Convert to Invoice + Open + Delete */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="sr-only" htmlFor={`job-status-${item.id}`}>
                      Job status for {ref}
                    </label>
                    <select
                      id={`job-status-${item.id}`}
                      value={currentStatus}
                      onChange={(e) => onUpdateStatus(item.id, e.target.value as QuoteStatus)}
                      className="min-h-[42px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-base font-semibold text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          Status: {st}
                        </option>
                      ))}
                    </select>

                    {item.docType === 'QUOTE' && (
                      <button
                        type="button"
                        onClick={() => onConvertToInvoice(item.id)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Convert to Tax Invoice
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenQuote(item)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:border-slate-500 transition-colors"
                    >
                      Open PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteQuote(item.id)}
                      aria-label={`Delete ${ref}`}
                      className="ml-auto inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Saved Repeat Clients */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-100">
              Saved Clients ({savedClients.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddClient((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 hover:border-amber-400/70 transition-colors"
          >
            <UserPlus className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            {showAddClient ? 'Close Form' : 'Add Client'}
          </button>
        </div>

        {showAddClient && (
          <form onSubmit={handleAddClientSubmit} className="rounded-xl border border-slate-700 bg-slate-950/60 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-client-name" className="block text-xs font-semibold text-slate-300 mb-1">
                  Client Name *
                </label>
                <input
                  id="new-client-name"
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Sarah Mitchell"
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-client-phone" className="block text-xs font-semibold text-slate-300 mb-1">
                  Phone / Mobile
                </label>
                <input
                  id="new-client-phone"
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="0418 223 901"
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-900 px-3 font-mono text-base text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-client-email" className="block text-xs font-semibold text-slate-300 mb-1">
                  Email
                </label>
                <input
                  id="new-client-email"
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@email.com.au"
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="new-client-address" className="block text-xs font-semibold text-slate-300 mb-1">
                  Job Site Address
                </label>
                <input
                  id="new-client-address"
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="14 King St, Newtown NSW"
                  className="w-full min-h-[44px] rounded-lg border border-slate-700 bg-slate-900 px-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Save Client
              </button>
            </div>
          </form>
        )}

        {savedClients.length === 0 ? (
          <p className="text-xs text-slate-400">
            No repeat clients saved yet. Tap &ldquo;Add Client&rdquo; above or save directly from any quote preview.
          </p>
        ) : (
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 overflow-hidden">
            {savedClients.map((client) => (
              <div key={client.id} className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-100 truncate">{client.name}</p>
                  <p className="text-xs text-slate-400 truncate">
                    {[client.siteAddress, client.phone, client.email].filter(Boolean).join(' · ') || 'No contact info'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseClientInQuote(client)}
                    className="min-h-[40px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-colors"
                  >
                    Use in Quote
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClient(client.id)}
                    aria-label={`Delete client ${client.name}`}
                    className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Business Profile & ABN Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-amber-400 shrink-0">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-100 truncate">
                {hasProfile ? profile.businessName : 'Business Profile Not Set'}
              </h2>
              <p className="text-xs text-slate-400">
                {hasProfile
                  ? `ABN ${formatAbn(profile.abn)} · ${profile.gstRegistered !== false ? 'Registered for 10% GST' : 'GST-Free Sole Trader'}`
                  : 'Add your ABN, logo, BSB, and PayID so every PDF is ATO-ready.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {!hasProfile && (
              <button
                type="button"
                onClick={onLoadDemoProfile}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Load Demo Profile
              </button>
            )}
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-bold text-slate-100 hover:border-amber-400/70 transition-colors"
            >
              {hasProfile ? 'Edit Profile & Logo' : 'Set Up Profile'}
            </button>
          </div>
        </div>

        {hasProfile && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-800 pt-3.5 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-slate-400 uppercase tracking-wide text-[11px]">Contact</p>
              <p className="text-slate-200 font-mono">{profile.phone || '—'}</p>
              <p className="text-slate-300 truncate">{profile.email || '—'}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-400 uppercase tracking-wide text-[11px]">EFT &amp; PayID</p>
              <p className="text-slate-200 font-mono">
                {profile.bsb ? `BSB ${formatBsb(profile.bsb)}` : 'BSB —'} · Acc {profile.accountNumber || '—'}
              </p>
              {profile.payId && <p className="text-amber-300 font-mono truncate">PayID: {profile.payId}</p>}
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-400 uppercase tracking-wide text-[11px]">Logo &amp; Terms</p>
              {profile.logoDataUrl ? (
                <img
                  src={profile.logoDataUrl}
                  alt={`${profile.businessName} logo`}
                  className="max-h-9 max-w-[130px] rounded bg-white p-1 object-contain"
                />
              ) : (
                <p className="text-slate-400">No logo uploaded</p>
              )}
              <p className="text-slate-300">Default terms: {profile.defaultValidityDays || 14} days</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
