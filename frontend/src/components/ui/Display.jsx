/** Small display components: badges, progress bars, stat cards, tabs, pagination. */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toneForPercent } from '../../lib/format';

const BADGE = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  red: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  blue: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
};

export function Badge({ tone = 'neutral', className = '', children }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[tone]} ${className}`}>{children}</span>;
}

export function CategoryDot({ color }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />;
}


const BAR = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500', blue: 'bg-sky-500' };

export function ProgressBar({ value, tone, label, className = '', marker }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const t = tone || toneForPercent(Number(value) || 0);
  return (
    <div
      className={`relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(Number(value) || 0)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ${BAR[t]}`} style={{ width: `${pct}%` }} />
      {marker !== undefined && marker !== null && (
        <div className="absolute top-0 h-full w-0.5 bg-slate-900/60 dark:bg-white/70" style={{ left: `${Math.min(100, marker)}%` }} title="Projected" />
      )}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral' }) {
  const iconTone = {
    neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    red: 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400',
    blue: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
  }[tone];
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-3">
        <p className="muted text-sm">{label}</p>
        {Icon && (
          <span className={`rounded-lg p-1.5 ${iconTone}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="muted mt-1 text-xs">{hint}</p>}
    </div>
  );
}

/** Segmented tabs (role=tablist) with arrow-key support. */
export function Tabs({ tabs, value, onChange, label, className = '' }) {
  function onKeyDown(e) {
    const i = tabs.findIndex((t) => t.value === value);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      onChange(next.value);
      document.getElementById(`tab-${next.value}`)?.focus();
    }
  }
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown}
      className={`inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-slate-800/70 ${className}`}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            id={`tab-${t.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({ page, pages, total, onChange, noun = 'items' }) {
  if (!total) return null;
  return (
    <nav className="flex items-center justify-between gap-3 px-4 py-3 text-sm" aria-label="Pagination">
      <p className="muted">
        {total} {noun} · page {page} of {Math.max(pages, 1)}
      </p>
      <div className="flex gap-1">
        <button type="button" className="icon-btn" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button type="button" className="icon-btn" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="muted mt-1 text-sm">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
