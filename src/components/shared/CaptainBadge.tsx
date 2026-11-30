import { Crown } from './Crown';

/** Marks a house's House Captain. */
export function CaptainBadge({ className }: { className?: string }) {
  return (
    <span className={`chip inline-flex items-center gap-1 border-gold/60 align-middle font-heading text-[9px] uppercase tracking-wider text-gold-light ${className ?? ''}`} title="House Captain">
      <Crown size={12} />
      Captain
    </span>
  );
}
