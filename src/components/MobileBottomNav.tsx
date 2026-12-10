import { Briefcase, FileText, Mic } from 'lucide-react';

export type MobileTabId = 'new' | 'preview' | 'jobs';

interface MobileBottomNavProps {
  activeTab: MobileTabId;
  previewBadgeCount: number;
  hasActiveQuote: boolean;
  jobsCount: number;
  onSelectTab: (tab: MobileTabId) => void;
}

export function MobileBottomNav({
  activeTab,
  previewBadgeCount,
  hasActiveQuote,
  jobsCount,
  onSelectTab,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-800 bg-[#0F172A]/95 backdrop-blur-md safe-bottom"
    >
      <div className="grid grid-cols-3 h-16 max-w-full">
        <button
          type="button"
          onClick={() => onSelectTab('new')}
          aria-current={activeTab === 'new' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] px-2 transition-colors ${
            activeTab === 'new' ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-bold leading-none whitespace-nowrap">New Quote</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('preview')}
          aria-current={activeTab === 'preview' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] px-2 transition-colors ${
            activeTab === 'preview' ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="relative inline-flex">
            <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
            {previewBadgeCount > 0 && (
              <span
                aria-label={`${previewBadgeCount} quote updates`}
                className="absolute -top-1.5 -right-3 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[10px] font-bold text-slate-950"
              >
                {previewBadgeCount > 9 ? '9+' : previewBadgeCount}
              </span>
            )}
            {previewBadgeCount === 0 && hasActiveQuote && activeTab !== 'preview' && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-amber-400"
              />
            )}
          </span>
          <span className="text-[11px] font-bold leading-none whitespace-nowrap">Preview &amp; PDF</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('jobs')}
          aria-current={activeTab === 'jobs' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 min-h-[48px] px-2 transition-colors ${
            activeTab === 'jobs' ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <span className="relative inline-flex">
            <Briefcase className="h-5 w-5 shrink-0" aria-hidden="true" />
            {jobsCount > 0 && (
              <span className="absolute -top-1.5 -right-3.5 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-slate-700 px-1 font-mono text-[10px] font-bold text-slate-100">
                {jobsCount > 99 ? '99' : jobsCount}
              </span>
            )}
          </span>
          <span className="text-[11px] font-bold leading-none whitespace-nowrap">Jobs &amp; Profile</span>
        </button>
      </div>
    </nav>
  );
}
