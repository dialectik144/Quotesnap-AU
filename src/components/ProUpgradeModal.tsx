import { useEffect, useState } from 'react';
import { Check, ExternalLink, ShieldCheck, X, Zap } from 'lucide-react';

interface ProUpgradeModalProps {
  isOpen: boolean;
  reason: 'limit' | 'upgrade';
  stripePaymentLink: string | null;
  defaultEmail: string;
  existingWaitlistEmail: string | null;
  onClose: () => void;
  onSaveWaitlist: (email: string) => void;
}

export function ProUpgradeModal({
  isOpen,
  reason,
  stripePaymentLink,
  defaultEmail,
  existingWaitlistEmail,
  onClose,
  onSaveWaitlist,
}: ProUpgradeModalProps) {
  const [email, setEmail] = useState(existingWaitlistEmail || defaultEmail || '');
  const [emailError, setEmailError] = useState('');
  const [submitted, setSubmitted] = useState(Boolean(existingWaitlistEmail));

  useEffect(() => {
    if (isOpen) {
      setEmail(existingWaitlistEmail || defaultEmail || '');
      setEmailError('');
      setSubmitted(Boolean(existingWaitlistEmail));
    }
  }, [isOpen, defaultEmail, existingWaitlistEmail]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleWaitlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Enter a valid email address so we can activate Pro for your business.');
      return;
    }
    setEmailError('');
    onSaveWaitlist(trimmed);
    setSubmitted(true);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-upgrade-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#0F172A] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-400">
              {reason === 'limit' ? 'Free Starter Limit Reached (3 of 3 Used)' : 'QuoteSnap AU Pro'}
            </p>
            <h2 id="pro-upgrade-title" className="font-display text-2xl font-bold text-slate-50 leading-tight">
              Upgrade to Unlimited — $25/mo
            </h2>
            <p className="text-sm text-slate-300">
              Built for busy Australian tradies quoting daily from the ute or jobsite.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade modal"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:text-white transition-colors shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5 safe-bottom space-y-5">
          {/* Concrete comparison */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
            <div className="flex items-baseline justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-base font-bold text-slate-50">Pro Trade Plan</p>
                <p className="text-xs text-slate-400">For solo tradies &amp; small crews</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <span className="text-2xl font-bold text-amber-400">$25</span>
                <span className="text-xs text-slate-400"> / mo AUD</span>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Unlimited voice-to-quote &amp; AI job note generations (vs. 3 on Free)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>One-tap conversion between Formal Quotes and ATO Tax Invoices</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Saved job history, reusable trade terms, and instant PDF / SMS export</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <span>Cancel any time — 100% tax-deductible business expense</span>
              </li>
            </ul>
          </div>

          {stripePaymentLink ? (
            <div className="space-y-3">
              <a
                href={stripePaymentLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition-all"
              >
                <Zap className="h-5 w-5 fill-slate-950" aria-hidden="true" />
                Upgrade Now with Stripe — $25/mo
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Secure Stripe checkout in AUD. Instant activation.
              </p>
            </div>
          ) : submitted ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <Check className="h-4 w-4" aria-hidden="true" />
                You&apos;re on the QuoteSnap Pro Activation List
              </div>
              <p className="text-sm text-slate-200">
                We&apos;ve registered <span className="font-mono text-amber-300">{email}</span>. Our Melbourne team will
                send your $25/mo activation link shortly. You can still edit and print your current quote anytime.
              </p>
            </div>
          ) : (
            <form onSubmit={handleWaitlistSubmit} className="space-y-3">
              <div>
                <label htmlFor="pro-waitlist-email" className="block text-sm font-semibold text-slate-200 mb-1.5">
                  Join Pro Waitlist / Contact to Activate
                </label>
                <input
                  id="pro-waitlist-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  placeholder="yourname@yourtrade.com.au"
                  className="w-full min-h-[48px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-base text-slate-50 placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
                {emailError && <p className="mt-1.5 text-xs font-medium text-rose-400">{emailError}</p>}
              </div>
              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-bold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition-all"
              >
                <Zap className="h-5 w-5 fill-slate-950" aria-hidden="true" />
                Join Pro Waitlist / Request Activation
              </button>
              <p className="text-center text-xs text-slate-400">
                Direct Stripe billing link not configured yet — we&apos;ll email your Pro invite directly.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
