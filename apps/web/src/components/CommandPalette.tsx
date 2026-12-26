import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search, X, type LucideIcon } from 'lucide-react';

export interface CommandItem {
  to: string;
  label: string;
  group: string;
  icon: LucideIcon;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
}

export function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) => it.label.toLowerCase().includes(q) || it.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <div
      className="fg-modal-backdrop fg-palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick navigation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fg-card fg-palette fg-modal-animate">
        <div className="fg-palette-input-row">
          <Search size={18} className="fg-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            className="fg-palette-input"
            placeholder="Jump to a page… (e.g. Payments, Schedule, RTO)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault();
                go(filtered[activeIdx]!.to);
              }
            }}
          />
          <button
            type="button"
            className="fg-btn fg-btn-ghost fg-btn-icon"
            aria-label="Close quick jump"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="fg-palette-list">
          {filtered.length === 0 ? (
            <div className="fg-small fg-muted" style={{ padding: '20px 16px', textAlign: 'center' }}>
              No matching pages.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={item.to}
                  type="button"
                  className={`fg-palette-item${isSelected ? ' selected' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => go(item.to)}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span style={{ flex: 1, textAlign: 'left' }}>{item.label}</span>
                  <span className="fg-small fg-muted">{item.group}</span>
                  {isSelected && <CornerDownLeft size={14} className="fg-muted" aria-hidden="true" />}
                </button>
              );
            })
          )}
        </div>
        <div className="fg-palette-footer fg-small fg-muted">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
