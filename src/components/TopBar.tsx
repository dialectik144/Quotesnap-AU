import { Building2, CheckCircle2, Zap } from 'lucide-react';
import type { BusinessProfile } from '../types/quote';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  profile: BusinessProfile;
  activeSection: 'builder' | 'jobs';
  historyCount: number;
  onSelectSection: (section: 'builder' | 'jobs') => void;
  onOpenProfile: () => void;
  onOpenProModal: () => void;
}

export function TopBar({
  profile,
  activeSection,
  historyCount,
  onSelectSection,
  onOpenProfile,
  onOpenProModal,
}: TopBarProps) {
  const hasProfile = Boolean(profile.businessName.trim());

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-800 bg-[#0F172A]/95 backdrop-blur-md safe-top">
      <div className="mx-auto flex h-14 md:h-16 max-w-[1440px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('builder');
          }}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 rounded-md"
        >
          <span className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shrink-0">
            <Zap className="h-4 w-4 sm:h-5 sm:w-5 fill-slate-950 stroke-[2.25]" aria-hidden="true" />
          </span>
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-50">
            QuoteSnap <span className="text-amber-400">AU</span>
          </span>
        </a>

        {/* Zone 2: Clean single-line desktop navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          <button
            type="button"
            onClick={() => onSelectSection('builder')}
            className={`min-h-[44px] text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeSection === 'builder'
                ? 'border-amber-400 text-slate-50'
                : 'border-transparent text-slate-300 hover:text-slate-50'
            }`}
          >
            Quote Builder
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('jobs')}
            className={`min-h-[44px] text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
              activeSection === 'jobs'
                ? 'border-amber-400 text-slate-50'
                : 'border-transparent text-slate-300 hover:text-slate-50'
            }`}
          >
            Jobs &amp; Profile{historyCount > 0 ? ` (${historyCount})` : ''}
          </button>
          <button
            type="button"
            onClick={onOpenProModal}
            className="min-h-[44px] text-sm font-medium whitespace-nowrap shrink-0 text-slate-300 hover:text-amber-400 transition-colors border-b-2 border-transparent"
          >
            Pro Plan
          </button>
        </nav>

        {/* Zone 3: Install prompt (when eligible) + Business Profile action */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex min-h-[44px] items-center gap-1.5 sm:gap-2 rounded-xl border border-slate-700 bg-slate-800 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-50 hover:border-amber-400/70 hover:bg-slate-700/80 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            {hasProfile ? (
              <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            ) : (
              <Building2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            )}
            <span className="max-w-[112px] sm:max-w-[200px] truncate">
              {hasProfile ? profile.businessName : 'Business Profile'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
