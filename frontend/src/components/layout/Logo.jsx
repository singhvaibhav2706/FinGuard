import { ShieldCheck } from 'lucide-react';

export function Logo({ compact = false }) {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </span>
      {!compact && <span className="text-lg">FinGuard</span>}
    </span>
  );
}
