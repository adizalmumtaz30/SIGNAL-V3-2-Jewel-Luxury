import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
} from '@floating-ui/react';
import { MoreHorizontal } from 'lucide-react';

export interface RowKebabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
}

export interface TableRowActionsProps {
  primary?: {
    label: string;
    icon?: ReactNode;
    iconOnly?: boolean;
    onClick: () => void;
    disabled?: boolean;
    title?: string;
    ariaLabel?: string;
  };
  items: RowKebabItem[];
  ariaLabel?: string;
}

/**
 * Attio / Linear Style Row Actions:
 * - Selalu tampil lembut (mudah ditemukan) dan menguat saat hover/fokus
 * - Menu kebab dirender via FloatingPortal + autoUpdate/flip/shift agar
 *   tidak pernah terpotong oleh wadah tabel overflow: hidden / auto
 */
export function TableRowActions({ primary, items, ariaLabel = 'Opsi baris' }: TableRowActionsProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const menuId = useId();

  const floating = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-end',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip({ padding: 10 }), shift({ padding: 10 })],
  });

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        window.requestAnimationFrame(() => {
          if (triggerRef.current?.isConnected) {
            triggerRef.current.focus();
          }
        });
      }
      return;
    }

    wasOpenRef.current = true;
    const focusTimer = window.setTimeout(() => {
      const firstItem = floating.refs.floating.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])',
      );
      firstItem?.focus();
    }, 15);

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inRoot = rootRef.current?.contains(target) ?? false;
      const inFloating = floating.refs.floating.current?.contains(target) ?? false;
      if (!inRoot && !inFloating) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0) return;

      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
        const menuItems = Array.from(
          floating.refs.floating.current?.querySelectorAll<HTMLButtonElement>(
            '[role="menuitem"]:not([disabled])',
          ) ?? [],
        );
        if (menuItems.length === 0) return;
        event.preventDefault();
        if (event.key === 'Home') {
          menuItems[0]?.focus();
          return;
        }
        if (event.key === 'End') {
          menuItems[menuItems.length - 1]?.focus();
          return;
        }
        const curIdx = menuItems.indexOf(document.activeElement as HTMLButtonElement);
        const nextIdx =
          event.key === 'ArrowDown'
            ? (curIdx + 1) % menuItems.length
            : (curIdx - 1 + menuItems.length) % menuItems.length;
        menuItems[nextIdx]?.focus();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, floating.refs.floating]);

  return (
    <div
      ref={rootRef}
      className={`s5-row-actions ${open ? 'is-open' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      {primary && (
        <button
          type="button"
          className={`s5-row-action-primary ${primary.iconOnly && primary.icon ? 'is-icon-only' : ''} s5-tooltip-end`}
          disabled={primary.disabled}
          data-s5-tooltip={primary.title ?? primary.label}
          aria-label={primary.ariaLabel ?? primary.label}
          onClick={primary.onClick}
        >
          {primary.icon}
          {primary.iconOnly && primary.icon ? (
            <span className="sr-only">{primary.label}</span>
          ) : (
            <span>{primary.label}</span>
          )}
        </button>
      )}

      {items.length > 0 && (
        <div className="s5-row-kebab-wrap">
          <button
            ref={(node) => {
              triggerRef.current = node;
              floating.refs.setReference(node);
            }}
            type="button"
            className={`s5-row-kebab-btn s5-tooltip-end ${open ? 'is-active' : ''}`}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            aria-label={ariaLabel}
            data-s5-tooltip="Menu aksi"
            onClick={() => setOpen((prev) => !prev)}
          >
            <MoreHorizontal size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {open && (
            <FloatingPortal>
              <div
                id={menuId}
                ref={floating.refs.setFloating}
                style={floating.floatingStyles}
                className="s5-row-kebab-menu s5-row-kebab-menu-portal"
                role="menu"
                aria-label={ariaLabel}
                data-lenis-prevent="true"
                onClick={(e) => e.stopPropagation()}
              >
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    className={`s5-menu-item ${item.tone === 'danger' ? 'danger' : ''}`}
                    onClick={() => {
                      setOpen(false);
                      item.onClick();
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </FloatingPortal>
          )}
        </div>
      )}
    </div>
  );
}
