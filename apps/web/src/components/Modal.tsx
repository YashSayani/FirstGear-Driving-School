import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: number;
  children: ReactNode;
  ariaLabelledBy?: string;
}

/**
 * Accessible shared modal dialog with Escape key close, backdrop dismiss,
 * body scroll lock, and return-focus on close.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  maxWidth = 520,
  children,
  ariaLabelledBy,
}: ModalProps) {
  const titleId = ariaLabelledBy ?? 'fg-shared-modal-title';
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      const focusable = dialogRef.current?.querySelector<HTMLElement>(
        'input, select, textarea, button:not([data-modal-close])',
      );
      focusable?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, []);

  return (
    <div
      className="fg-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="fg-card fg-modal fg-modal-animate"
        style={{ maxWidth }}
      >
        <div className="fg-modal-head">
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} className="fg-h2">
              {title}
            </h2>
            {subtitle && (
              <p className="fg-small fg-muted" style={{ margin: '4px 0 0' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            data-modal-close
            className="fg-btn fg-btn-ghost fg-btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
