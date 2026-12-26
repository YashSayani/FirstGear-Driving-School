import { AlertTriangle, CheckCircle2, Info, Layers, XCircle } from 'lucide-react';

type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/**
 * Always renders status with BOTH icon and text (never colour alone).
 * Exact Figma Make pill styles ported from FirstGear_figma/src/App.tsx.
 */
export function StatusBadge({ tone, label }: { tone: BadgeTone; label: string }) {
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'danger'
          ? XCircle
          : tone === 'neutral'
            ? Layers
            : Info;

  return (
    <span className={`fg-badge fg-badge-${tone}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
