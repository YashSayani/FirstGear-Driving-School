import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface SideDrawerProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** When false, keeps the background calendar/queue interactive & unobstructed. */
  modal?: boolean;
  children: ReactNode;
}

/**
 * Flat right-edge side drawer for dispatch workflows (booking, rescheduling,
 * reassignment) that keeps the schedule or queue visible behind it.
 */
export function SideDrawer({
  title,
  subtitle,
  onClose,
  modal = false,
  children,
}: SideDrawerProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className={`fg-drawer-layer${modal ? ' modal' : ''}`}
      onMouseDown={(e) => {
        if (modal && e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="fg-drawer" role="dialog" aria-modal={modal} aria-label={title}>
        <div className="fg-drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2 className="fg-h2">{title}</h2>
            {subtitle && (
              <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="fg-btn fg-btn-ghost fg-btn-icon"
            aria-label="Close panel"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="fg-drawer-body">{children}</div>
      </aside>
    </div>
  );
}
