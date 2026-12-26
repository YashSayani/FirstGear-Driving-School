import type { ReactNode } from 'react';

/**
 * Exact FirstGear amber geometric mark and wordmark from FirstGear_figma/src/App.tsx.
 */
export function Brand({ compact = false, darkSurface = true }: { compact?: boolean; darkSurface?: boolean }) {
  return (
    <div className="fg-brand">
      <span className="fg-brand-mark" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 28 28" fill="none">
          <path d="M5 22 11 6h12l-1.5 4H14l-1.4 4H19l-1.5 4h-6.4l-1.5 4H5Z" fill="currentColor" />
          <path d="m18.5 22 1.5-4h4l-1.5 4h-4Z" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <div className="fg-brand-text">
          <div className="fg-brand-title" style={{ color: darkSurface ? 'var(--fg-surface)' : 'var(--fg-text)' }}>
            FirstGear
          </div>
          <div className="fg-brand-sub" style={{ color: darkSurface ? 'var(--fg-rail-sub)' : 'var(--fg-text-muted)' }}>
            Driving School Management
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Exact subtle teal road-map vector art from FirstGear_figma/src/App.tsx.
 */
export function RoadArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 560 250"
      preserveAspectRatio="xMidYMid slice"
      className="fg-road-art"
    >
      <defs>
        <pattern id="fg-road-grid" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M26 0H0v26" fill="none" stroke="var(--fg-road-grid)" strokeOpacity="0.17" />
        </pattern>
      </defs>
      <path d="M0 0h560v250H0z" fill="url(#fg-road-grid)" />
      <g fill="none" stroke="var(--fg-road-line)" strokeOpacity="0.45">
        <path d="M-40 192H154c48 0 70-14 92-52l36-62c17-29 42-44 77-44h229M-40 224H158c57 0 90-21 116-66l36-62c12-21 27-30 51-30h227" />
        <path d="M64-30v79c0 46 24 67 64 67h27c30 0 49 21 49 49v116m-31 0V169c0-15-7-23-23-23h-27c-54 0-89-32-89-94v-82M404-34v106c0 29 15 46 43 57l63 27c30 13 45 33 45 59v74m-31 0v-72c0-16-9-25-27-33l-62-26c-42-18-63-44-63-86V-34" />
        <path
          d="M-40 208H157c50 0 78-18 102-59l36-62c15-25 34-37 65-37h229M49-30v79c0 54 30 82 78 82h26c22 0 35 15 35 36v114m200-315v106c0 36 17 56 53 72l63 26c23 10 36 24 36 46v73"
          strokeDasharray="4 7"
        />
      </g>
      <path
        d="M114 208h43c50 0 78-18 102-59l36-62c15-25 34-37 65-37h85"
        fill="none"
        stroke="var(--fg-accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="3 6"
      />
      <circle cx="114" cy="208" r="8" fill="var(--fg-road-origin)" stroke="var(--fg-accent)" strokeWidth="2" />
      <circle cx="445" cy="50" r="15" fill="var(--fg-accent)" fillOpacity="0.16" />
      <circle cx="445" cy="50" r="7" fill="var(--fg-accent)" />
      <path d="M344 189h37m-18.5-18.5v37M91 64h18m-9-9v18" stroke="var(--fg-road-cross)" strokeOpacity="0.55" />
    </svg>
  );
}

/**
 * Figma Make page header with teal kicker label, bold 32px display title, and action slot.
 */
export function PageHeader({
  kicker = 'Workspace',
  title,
  subtitle,
  actions,
}: {
  kicker?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="fg-page-header">
      <div className="fg-page-header-copy">
        <p className="fg-kicker">{kicker}</p>
        <h1 className="fg-h1">{title}</h1>
        {subtitle && <p className="fg-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="fg-page-header-actions">{actions}</div>}
    </header>
  );
}
