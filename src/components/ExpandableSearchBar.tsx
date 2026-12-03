import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Search, X } from 'lucide-react';

export interface ExpandableSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  triggerLabel?: string;
  compact?: boolean;
  size?: 'sm' | 'md';
  enableSlashShortcut?: boolean;
  defaultExpanded?: boolean;
  fullWidthWhenExpanded?: boolean;
  className?: string;
  inputClassName?: string;
}

export function ExpandableSearchBar({
  value,
  onChange,
  placeholder = 'Cari data…',
  ariaLabel,
  id,
  inputRef,
  triggerLabel = 'Cari',
  compact = false,
  size = 'md',
  enableSlashShortcut = false,
  defaultExpanded = false,
  fullWidthWhenExpanded = false,
  className = '',
  inputClassName = '',
}: ExpandableSearchBarProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = inputRef ?? internalInputRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [manualExpanded, setManualExpanded] = useState<boolean>(
    defaultExpanded || Boolean(value)
  );
  const isExpanded = manualExpanded || value.length > 0;

  useEffect(() => {
    if (value.length > 0) {
      setManualExpanded(true);
    }
  }, [value]);

  useEffect(() => {
    if (!isExpanded) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        containerRef.current &&
        target &&
        !containerRef.current.contains(target) &&
        value.length === 0
      ) {
        setManualExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isExpanded, value]);

  const handleExpand = () => {
    setManualExpanded(true);
    window.requestAnimationFrame(() => {
      resolvedInputRef.current?.focus();
    });
  };

  const handleActionClick = () => {
    if (value.length > 0) {
      onChange('');
      resolvedInputRef.current?.focus();
    } else {
      setManualExpanded(false);
      resolvedInputRef.current?.blur();
    }
  };

  return (
    <div
      ref={containerRef}
      className={[
        's5-exp-search',
        isExpanded ? 'is-expanded' : 'is-collapsed',
        compact ? 'is-compact' : '',
        size === 'sm' ? 'is-sm' : 'is-md',
        fullWidthWhenExpanded ? 'is-full-expanded' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className="s5-exp-search-trigger"
        onClick={handleExpand}
        aria-expanded={isExpanded}
        aria-controls={inputId}
        aria-label={ariaLabel ? `Buka ${ariaLabel}` : `Buka ${placeholder}`}
        title={enableSlashShortcut ? `${triggerLabel} (Tekan /)` : triggerLabel}
        tabIndex={isExpanded ? -1 : 0}
      >
        <span className="s5-exp-search-jewel" aria-hidden="true">
          <Search size={size === 'sm' ? 13 : 14} strokeWidth={2} />
        </span>
        {!compact && <span className="s5-exp-search-trigger-label">{triggerLabel}</span>}
        {!compact && enableSlashShortcut && (
          <kbd className="s5-exp-search-kbd" aria-hidden="true">
            /
          </kbd>
        )}
      </button>

      <div className="s5-exp-search-field">
        <Search
          size={size === 'sm' ? 13 : 15}
          className="s5-exp-search-icon"
          aria-hidden="true"
        />
        <input
          ref={resolvedInputRef}
          id={inputId}
          type="search"
          className={['s5-exp-search-input', inputClassName].filter(Boolean).join(' ')}
          aria-label={ariaLabel ?? placeholder}
          placeholder={placeholder}
          value={value}
          onFocus={() => setManualExpanded(true)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              if (value.length > 0) {
                onChange('');
              } else {
                setManualExpanded(false);
                resolvedInputRef.current?.blur();
              }
            }
          }}
        />
        <button
          type="button"
          className="s5-exp-search-clear"
          onClick={handleActionClick}
          aria-label={value.length > 0 ? 'Hapus kata kunci pencarian' : 'Tutup kolom pencarian'}
          title={value.length > 0 ? 'Hapus pencarian' : 'Tutup pencarian (Esc)'}
          tabIndex={isExpanded ? 0 : -1}
        >
          <X size={size === 'sm' ? 12 : 14} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
