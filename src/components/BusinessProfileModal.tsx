import { useEffect, useRef, useState } from 'react';
import { Building2, ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import type { BusinessProfile } from '../types/quote';
import { compressImageFile } from '../utils/imageResize';
import { formatAbn, formatBsb, isValidAbnDigits, isValidBsb } from '../utils/quoteMath';
import { DEMO_TRADIE_PROFILE } from '../utils/quoteParser';

interface BusinessProfileModalProps {
  isOpen: boolean;
  profile: BusinessProfile;
  onClose: () => void;
  onSave: (profile: BusinessProfile) => void;
}

const VALIDITY_PRESETS = [7, 14, 30];

export function BusinessProfileModal({
  isOpen,
  profile,
  onClose,
  onSave,
}: BusinessProfileModalProps) {
  const [draft, setDraft] = useState<BusinessProfile>(profile);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(profile);
      setErrors({});
      setLogoError(null);
    }
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoadDemo = () => {
    setDraft({ ...DEMO_TRADIE_PROFILE });
    setErrors({});
    setLogoError(null);
  };

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLogoError(null);
    try {
      const dataUrl = await compressImageFile(file, 320, 140, 0.85, 'image/png');
      setDraft((prev) => ({ ...prev, logoDataUrl: dataUrl }));
    } catch {
      setLogoError('Could not process that logo file. Please use a PNG or JPG image.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!draft.businessName.trim()) {
      nextErrors.businessName = 'Enter your business or trading name.';
    }
    if (!draft.abn.trim() || !isValidAbnDigits(draft.abn)) {
      nextErrors.abn = 'Enter a valid 11-digit Australian Business Number (ABN).';
    }
    if (draft.bsb.trim() && !isValidBsb(draft.bsb)) {
      nextErrors.bsb = 'BSB must be 6 digits (e.g. 062-000).';
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const cleaned: BusinessProfile = {
      businessName: draft.businessName.trim(),
      abn: formatAbn(draft.abn),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      bsb: draft.bsb.trim() ? formatBsb(draft.bsb) : '',
      accountNumber: draft.accountNumber.trim(),
      accountName: draft.accountName.trim() || draft.businessName.trim(),
      payId: draft.payId.trim(),
      logoDataUrl: draft.logoDataUrl || '',
      gstRegistered: draft.gstRegistered !== false,
      defaultValidityDays: Math.min(90, Math.max(1, Math.round(Number(draft.defaultValidityDays) || 14))),
    };

    onSave(cleaned);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-profile-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#0F172A] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-amber-400 shrink-0">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="business-profile-title" className="font-display text-lg font-bold text-slate-50 truncate">
                Business Profile &amp; Branding
              </h2>
              <p className="text-xs text-slate-400">Saved locally on this device for your quotes &amp; tax invoices</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close business profile drawer"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white hover:border-slate-500 transition-colors shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="business-profile-form" onSubmit={handleSubmit} className="overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
          {/* One-tap demo button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-amber-300">Testing QuoteSnap AU?</p>
              <p className="text-xs text-slate-300">Auto-fill a realistic Sydney fencing &amp; carpentry profile in one tap.</p>
            </div>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Load Demo Tradie Profile
            </button>
          </div>

          {/* Business Logo Upload */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-200">Business Logo (Optional)</p>
                <p className="text-xs text-slate-400">Appears in the top-left corner of your white A4 PDF sheet.</p>
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoSelected}
                className="sr-only"
                aria-label="Upload business logo"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 text-sm font-semibold text-slate-100 hover:border-amber-400/70 transition-colors shrink-0"
              >
                <ImagePlus className="h-4 w-4 text-amber-400" aria-hidden="true" />
                {draft.logoDataUrl ? 'Change' : 'Upload'}
              </button>
            </div>
            {draft.logoDataUrl && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-white px-3 py-2">
                <img
                  src={draft.logoDataUrl}
                  alt="Uploaded business logo preview"
                  className="max-h-12 max-w-[180px] object-contain"
                />
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, logoDataUrl: '' }))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            )}
            {logoError && <p className="text-xs font-medium text-rose-400">{logoError}</p>}
          </div>

          {/* Core Business Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="profile-business-name" className="block text-sm font-semibold text-slate-200 mb-1.5">
                Business / Trading Name *
              </label>
              <input
                id="profile-business-name"
                type="text"
                value={draft.businessName}
                onChange={(e) => {
                  setDraft({ ...draft, businessName: e.target.value });
                  if (errors.businessName) setErrors({ ...errors, businessName: '' });
                }}
                placeholder="e.g. Southern Cross Plumbing Pty Ltd"
                className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              {errors.businessName && <p className="mt-1.5 text-xs font-medium text-rose-400">{errors.businessName}</p>}
            </div>

            <div>
              <label htmlFor="profile-abn" className="block text-sm font-semibold text-slate-200 mb-1.5">
                ABN (11 Digits) *
              </label>
              <input
                id="profile-abn"
                type="text"
                inputMode="numeric"
                value={draft.abn}
                onChange={(e) => {
                  setDraft({ ...draft, abn: formatAbn(e.target.value) });
                  if (errors.abn) setErrors({ ...errors, abn: '' });
                }}
                placeholder="51 824 753 556"
                className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 font-mono tabular-nums text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              {errors.abn && <p className="mt-1.5 text-xs font-medium text-rose-400">{errors.abn}</p>}
            </div>

            <div>
              <label htmlFor="profile-phone" className="block text-sm font-semibold text-slate-200 mb-1.5">
                Mobile / Phone
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="0412 889 341"
                className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 font-mono tabular-nums text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="profile-email" className="block text-sm font-semibold text-slate-200 mb-1.5">
                Business Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={draft.email}
                onChange={(e) => {
                  setDraft({ ...draft, email: e.target.value });
                  if (errors.email) setErrors({ ...errors, email: '' });
                }}
                placeholder="quotes@yourtrade.com.au"
                className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
              />
              {errors.email && <p className="mt-1.5 text-xs font-medium text-rose-400">{errors.email}</p>}
            </div>
          </div>

          {/* GST Registration Toggle */}
          <div className="border-t border-slate-800 pt-5 space-y-2.5">
            <p className="text-sm font-bold text-slate-200">GST Registration Status</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, gstRegistered: true })}
                className={`min-h-[48px] rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition-colors ${
                  draft.gstRegistered !== false
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                }`}
              >
                Registered for GST (10%)
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, gstRegistered: false })}
                className={`min-h-[48px] rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition-colors ${
                  draft.gstRegistered === false
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                }`}
              >
                Not Registered (GST-Free Sole Trader)
              </button>
            </div>
          </div>

          {/* Bank & PayID Details Section */}
          <div className="border-t border-slate-800 pt-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-200">EFT Bank &amp; PayID Details (Printed on Sheet)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-bsb" className="block text-sm font-semibold text-slate-200 mb-1.5">
                  BSB (6 Digits)
                </label>
                <input
                  id="profile-bsb"
                  type="text"
                  inputMode="numeric"
                  value={draft.bsb}
                  onChange={(e) => {
                    setDraft({ ...draft, bsb: formatBsb(e.target.value) });
                    if (errors.bsb) setErrors({ ...errors, bsb: '' });
                  }}
                  placeholder="062-000"
                  className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 font-mono tabular-nums text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
                {errors.bsb && <p className="mt-1.5 text-xs font-medium text-rose-400">{errors.bsb}</p>}
              </div>

              <div>
                <label htmlFor="profile-account" className="block text-sm font-semibold text-slate-200 mb-1.5">
                  Account Number
                </label>
                <input
                  id="profile-account"
                  type="text"
                  inputMode="numeric"
                  value={draft.accountNumber}
                  onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value.replace(/[^\d\s]/g, '').slice(0, 14) })}
                  placeholder="1048 9231"
                  className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 font-mono tabular-nums text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="profile-account-name" className="block text-sm font-semibold text-slate-200 mb-1.5">
                  Account Name (optional)
                </label>
                <input
                  id="profile-account-name"
                  type="text"
                  value={draft.accountName}
                  onChange={(e) => setDraft({ ...draft, accountName: e.target.value })}
                  placeholder="Defaults to Business Name"
                  className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="profile-payid" className="block text-sm font-semibold text-slate-200 mb-1.5">
                  PayID (Phone, Email, or ABN)
                </label>
                <input
                  id="profile-payid"
                  type="text"
                  value={draft.payId}
                  onChange={(e) => setDraft({ ...draft, payId: e.target.value })}
                  placeholder="0412 889 341 or ABN"
                  className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800/90 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Default Quote Validity */}
          <div className="border-t border-slate-800 pt-5 space-y-3">
            <label htmlFor="profile-validity" className="block text-sm font-semibold text-slate-200">
              Default Quote Validity / Payment Terms (Days)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {VALIDITY_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDraft({ ...draft, defaultValidityDays: days })}
                  className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition-colors ${
                    draft.defaultValidityDays === days
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {days} days
                </button>
              ))}
              <input
                id="profile-validity"
                type="number"
                min={1}
                max={90}
                value={draft.defaultValidityDays}
                onChange={(e) => setDraft({ ...draft, defaultValidityDays: Number(e.target.value) || 14 })}
                aria-label="Custom validity days"
                className="w-24 min-h-[44px] rounded-xl border border-slate-700 bg-slate-800/90 px-3 font-mono tabular-nums text-base text-slate-50 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>
        </form>

        {/* Pinned Footer Actions */}
        <div className="safe-bottom flex items-center justify-end gap-3 border-t border-slate-800 px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-5 text-sm font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="business-profile-form"
            className="min-h-[48px] rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.98] transition-all"
          >
            Save Profile
          </button>
        </div>
      </div>
    </div>
  );
}
