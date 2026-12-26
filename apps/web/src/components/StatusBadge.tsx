import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

type BadgeTone = 'success' | 'warning' | 'danger' | 'info';

/**
 * Always renders status with BOTH icon and text (never colour alone — design.md §2).
 */
export function StatusBadge({ tone, label }: { tone: BadgeTone; label: string }) {
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'danger'
          ? XCircle
          : Info;

  return (
    <span className={`fg-badge fg-badge-${tone}`}>
      <Icon size={14} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
