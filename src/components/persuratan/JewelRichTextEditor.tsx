import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { mergeAttributes, type AnyExtension, type EditorOptions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Mention from '@tiptap/extension-mention';
import CharacterCount from '@tiptap/extension-character-count';
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
  type VirtualElement,
} from '@floating-ui/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AtSign,
  Bold,
  CheckCircle2,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Redo2,
  Sparkles,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import type { DocumentStudioPageSettings, TipTapJSONContent } from '../../domain/persuratan/types';
import {
  applyIndonesianLintFix,
  findIndonesianLintIssues,
  IndonesianLinterExtension,
  type IndonesianLintIssue,
} from './extensions/indonesianLinter';
import {
  cleanPastedOfficialHtml,
  computePageFitTelemetry,
  getSmartVariableDisplayLabel,
  type SmartVariableCatalogItem,
} from './persuratanStudioTools';
import './JewelRichTextEditor.css';

export interface MentionPopupState {
  query: string;
  items: SmartVariableCatalogItem[];
  selectedIndex: number;
  clientRect: (() => DOMRect | null) | null;
  command: (item: { id: string; label?: string }) => void;
}

export interface CreateJewelExtensionsOptions {
  extraExtensions?: AnyExtension[];
  getVariableItems?: () => SmartVariableCatalogItem[];
  resolveVariableDisplay?: (id: string, fallbackLabel: string) => string;
  onMentionStateChange?: (state: MentionPopupState | null) => void;
  onSelectLintIssue?: (issue: IndonesianLintIssue, anchorEl?: HTMLElement | null) => void;
}

/**
 * Pure MIT open-source Tiptap extension stack for SIGNAL V3.2 Jewel Luxury.
 * Registers StarterKit (heading 1-3, lists, hr), Underline, TextAlign, Table suite,
 * Mention (@ smart variables), CharacterCount, and Indonesian Formal Word Linter.
 */
export function createJewelRichTextExtensions(
  options: CreateJewelExtensionsOptions = {},
): AnyExtension[] {
  const extras = options.extraExtensions ?? [];
  const extraNames = new Set(extras.map((e) => e.name));

  const tableExtensions: AnyExtension[] = [];
  if (!extraNames.has('table')) {
    tableExtensions.push(Table.configure({ resizable: true }));
  }
  if (!extraNames.has('tableRow')) {
    tableExtensions.push(TableRow);
  }
  if (!extraNames.has('tableCell')) {
    tableExtensions.push(TableCell);
  }
  if (!extraNames.has('tableHeader')) {
    tableExtensions.push(TableHeader);
  }

  const mentionExtension = !extraNames.has('mention')
    ? [
        Mention.configure({
          HTMLAttributes: {
            class: 'jewel-var-pill',
            'data-smart-variable': 'true',
          },
          renderText({ node }) {
            const id = String(node.attrs?.id ?? '').trim();
            return id ? `{{${id}}}` : String(node.attrs?.label ?? '');
          },
          renderHTML({ node, options: mentionOpts }) {
            const id = String(node.attrs?.id ?? '').trim();
            const rawLabel = String(node.attrs?.label ?? '').trim();
            const fallbackLabel =
              rawLabel && !rawLabel.startsWith('{{')
                ? rawLabel
                : id
                  ? getSmartVariableDisplayLabel(id)
                  : '........................';
            const display = options.resolveVariableDisplay
              ? options.resolveVariableDisplay(id, fallbackLabel)
              : fallbackLabel;
            return [
              'span',
              mergeAttributes(mentionOpts.HTMLAttributes, {
                'data-type': 'mention',
                'data-id': id,
              }),
              display,
            ];
          },
          suggestion: {
            char: '@',
            allowSpaces: false,
            items: ({ query }) => {
              const all = options.getVariableItems?.() ?? [];
              const q = query.trim().toLowerCase();
              if (!q) return all.slice(0, 10);
              return all
                .filter(
                  (item) =>
                    (item.displayName ?? item.label).toLowerCase().includes(q) ||
                    item.label.toLowerCase().includes(q) ||
                    item.description.toLowerCase().includes(q) ||
                    item.key.toLowerCase().includes(q),
                )
                .slice(0, 10);
            },
            command: ({ editor, range, props }) => {
              const item = props as unknown as SmartVariableCatalogItem;
              if (item.insertMode === 'text' && item.textToInsert) {
                editor
                  .chain()
                  .focus()
                  .insertContentAt(range, item.textToInsert)
                  .run();
                return;
              }
              editor
                .chain()
                .focus()
                .insertContentAt(range, [
                  {
                    type: 'mention',
                    attrs: {
                      id: item.key,
                      label: item.displayName || getSmartVariableDisplayLabel(item.key),
                    },
                  },
                  {
                    type: 'text',
                    text: ' ',
                  },
                ])
                .run();
            },
            render: () => {
              let currentState: MentionPopupState | null = null;
              return {
                onStart: (props) => {
                  currentState = {
                    query: props.query,
                    items: (props.items ?? []) as SmartVariableCatalogItem[],
                    selectedIndex: 0,
                    clientRect: props.clientRect ?? null,
                    command: (item) => props.command(item),
                  };
                  options.onMentionStateChange?.(currentState);
                },
                onUpdate: (props) => {
                  currentState = {
                    query: props.query,
                    items: (props.items ?? []) as SmartVariableCatalogItem[],
                    selectedIndex: 0,
                    clientRect: props.clientRect ?? null,
                    command: (item) => props.command(item),
                  };
                  options.onMentionStateChange?.(currentState);
                },
                onKeyDown: (props) => {
                  if (!currentState || currentState.items.length === 0) {
                    if (props.event.key === 'Escape') {
                      options.onMentionStateChange?.(null);
                      return true;
                    }
                    return false;
                  }
                  if (props.event.key === 'Escape') {
                    options.onMentionStateChange?.(null);
                    return true;
                  }
                  if (props.event.key === 'ArrowDown') {
                    const nextIdx = (currentState.selectedIndex + 1) % currentState.items.length;
                    currentState = { ...currentState, selectedIndex: nextIdx };
                    options.onMentionStateChange?.(currentState);
                    return true;
                  }
                  if (props.event.key === 'ArrowUp') {
                    const nextIdx =
                      (currentState.selectedIndex - 1 + currentState.items.length) %
                      currentState.items.length;
                    currentState = { ...currentState, selectedIndex: nextIdx };
                    options.onMentionStateChange?.(currentState);
                    return true;
                  }
                  if (props.event.key === 'Enter' || props.event.key === 'Tab') {
                    const chosen =
                      currentState.items[
                        Math.min(currentState.selectedIndex, currentState.items.length - 1)
                      ];
                    if (chosen) {
                      currentState.command(chosen as unknown as { id: string; label?: string });
                    }
                    options.onMentionStateChange?.(null);
                    return true;
                  }
                  return false;
                },
                onExit: () => {
                  currentState = null;
                  options.onMentionStateChange?.(null);
                },
              };
            },
          },
        }),
      ]
    : [];

  const characterCountExt = !extraNames.has('characterCount') ? [CharacterCount] : [];
  const linterExt = !extraNames.has('indonesianLinter')
    ? [
        IndonesianLinterExtension.configure({
          onSelectIssue: options.onSelectLintIssue,
        }),
      ]
    : [];

  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      blockquote: false,
      code: false,
      codeBlock: false,
      strike: false,
      link: false,
      underline: false,
    }),
    Underline,
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    ...tableExtensions,
    ...mentionExtension,
    ...characterCountExt,
    ...linterExt,
    ...extras,
  ];
}

export interface JewelRichTextToolbarProps {
  editor: Editor | null;
  ariaLabel?: string;
  className?: string;
  toolbarMode?: 'capsule' | 'compact';
  dataStudioToolbarMode?: string;
  /** Optional contextual group rendered right after Undo/Redo (e.g. Gaya Teks H1/H2/H3 dropdown) */
  beforeFormatSlot?: ReactNode;
  /** Optional contextual group rendered after Lists & Align (e.g. Sisipkan / Slash menu hint) */
  afterFormatSlot?: ReactNode;
  /** Optional right-aligned controls (e.g. Outline & Drawer toggles) */
  rightSlot?: ReactNode;
  /** Optional callback to open or trigger variable insertion picker */
  onInsertVariableClick?: () => void;
  /** Optional Zen / Focus Editorial mode toggle */
  isZenMode?: boolean;
  onToggleZenMode?: () => void;
  disabled?: boolean;
}

function preserveEditorFocusMouseDown(e: MouseEvent<HTMLButtonElement>) {
  e.preventDefault();
}

export function JewelRichTextToolbar({
  editor,
  ariaLabel = 'Toolbar pemformatan naskah dokumen',
  className = '',
  toolbarMode = 'capsule',
  dataStudioToolbarMode,
  beforeFormatSlot,
  afterFormatSlot,
  rightSlot,
  onInsertVariableClick,
  isZenMode,
  onToggleZenMode,
  disabled = false,
}: JewelRichTextToolbarProps) {
  const canUndo = !disabled && Boolean(editor?.can().undo());
  const canRedo = !disabled && Boolean(editor?.can().redo());
  const isAlignLeft = Boolean(editor?.isActive({ textAlign: 'left' }));
  const isAlignCenter = Boolean(editor?.isActive({ textAlign: 'center' }));
  const isAlignRight = Boolean(editor?.isActive({ textAlign: 'right' }));
  const isAlignJustify = Boolean(editor?.isActive({ textAlign: 'justify' }));

  return (
    <div
      className={`jewel-rte-toolbar ${toolbarMode === 'capsule' ? 'is-capsule' : ''} ${className}`.trim()}
      role="toolbar"
      aria-label={ariaLabel}
      data-studio-toolbar-mode={dataStudioToolbarMode}
    >
      <div className="jewel-rte-groups" data-s04-tool-menu="true">
        {/* Undo / Redo */}
        <div className="jewel-rte-group" role="group" aria-label="Riwayat suntingan">
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Urungkan (Undo)"
            title="Urungkan (Ctrl+Z)"
            data-tooltip="Urungkan (Ctrl+Z)"
            disabled={!canUndo}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <Undo2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Ulangi (Redo)"
            title="Ulangi (Ctrl+Y)"
            data-tooltip="Ulangi (Ctrl+Y)"
            disabled={!canRedo}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <Redo2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {beforeFormatSlot}

        {/* Bold / Italic / Underline */}
        <div className="jewel-rte-group" role="group" aria-label="Gaya huruf">
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Tebal (Bold)"
            aria-pressed={editor?.isActive('bold') ?? false}
            title="Tebal (Ctrl+B)"
            data-tooltip="Tebal (Ctrl+B)"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold size={14} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Miring (Italic)"
            aria-pressed={editor?.isActive('italic') ?? false}
            title="Miring (Ctrl+I)"
            data-tooltip="Miring (Ctrl+I)"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Garis Bawah (Underline)"
            aria-pressed={editor?.isActive('underline') ?? false}
            title="Garis Bawah (Ctrl+U)"
            data-tooltip="Garis Bawah (Ctrl+U)"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Bullet List & Ordered List */}
        <div className="jewel-rte-group" role="group" aria-label="Daftar poin dan bernomor">
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Daftar Poin (Bullet List)"
            aria-pressed={editor?.isActive('bulletList') ?? false}
            title="Daftar Poin"
            data-tooltip="Daftar poin"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
          >
            <List size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Daftar Bernomor (Ordered List)"
            aria-pressed={editor?.isActive('orderedList') ?? false}
            title="Daftar Bernomor"
            data-tooltip="Daftar bernomor"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Align Left / Center / Right / Justify */}
        <div className="jewel-rte-group" role="group" aria-label="Perataan paragraf">
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Rata Kiri"
            aria-pressed={isAlignLeft}
            title="Rata Kiri"
            data-tooltip="Rata kiri"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
          >
            <AlignLeft size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Rata Tengah"
            aria-pressed={isAlignCenter}
            title="Rata Tengah"
            data-tooltip="Rata tengah"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
          >
            <AlignCenter size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Rata Kanan"
            aria-pressed={isAlignRight}
            title="Rata Kanan"
            data-tooltip="Rata kanan"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
          >
            <AlignRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="jewel-rte-btn is-icon"
            aria-label="Rata Kiri-Kanan (Justify)"
            aria-pressed={isAlignJustify}
            title="Rata Kiri-Kanan (Justify)"
            data-tooltip="Rata kiri-kanan"
            disabled={disabled}
            onMouseDown={preserveEditorFocusMouseDown}
            onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
          >
            <AlignJustify size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {onInsertVariableClick && (
          <div className="jewel-rte-group" role="group" aria-label="Variabel pintar">
            <button
              type="button"
              className="jewel-rte-btn"
              aria-label="Sisipkan Variabel Pintar (@)"
              title="Sisipkan Variabel Pintar (ketik @)"
              data-tooltip="Sisipkan Variabel (@)"
              disabled={disabled}
              onMouseDown={preserveEditorFocusMouseDown}
              onClick={onInsertVariableClick}
            >
              <AtSign size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>Variabel</span>
            </button>
          </div>
        )}

        {afterFormatSlot}
      </div>

      {(rightSlot || onToggleZenMode) && (
        <div className="jewel-rte-right-slot">
          {onToggleZenMode && (
            <button
              type="button"
              className={`jewel-rte-btn ${isZenMode ? 'is-active' : ''}`}
              aria-pressed={Boolean(isZenMode)}
              aria-label={isZenMode ? 'Keluar Mode Fokus Penuh' : 'Mode Fokus Penuh (Zen)'}
              onMouseDown={preserveEditorFocusMouseDown}
              onClick={onToggleZenMode}
            >
              {isZenMode ? (
                <Minimize2 size={13} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Maximize2 size={13} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isZenMode ? 'Keluar Zen' : 'Mode Zen'}</span>
            </button>
          )}
          {rightSlot}
        </div>
      )}
    </div>
  );
}

export interface JewelBubbleMenuProps {
  editor: Editor | null;
}

/**
 * Floating Bubble Menu using official `@tiptap/react/menus` + `@floating-ui/dom`
 * viewport clamping (`shift` & `flip`) on frosted hairline glass surface.
 */
export function JewelBubbleMenu({ editor }: JewelBubbleMenuProps) {
  if (!editor) return null;

  return (
    <BubbleMenu
      editor={editor}
      options={{
        strategy: 'fixed',
        placement: 'top',
        offset: 8,
        flip: { padding: 12 },
        shift: { padding: 12 },
        inline: true,
      }}
      shouldShow={({ editor: ed, state }) => {
        const { empty } = state.selection;
        if (empty) return false;
        if (ed.isActive('docImage')) return false;
        return ed.isEditable;
      }}
    >
      <div
        className="jewel-bubble-menu"
        role="toolbar"
        aria-label="Toolbar melayang format teks terpilih"
      >
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Tebal (Bubble)"
          aria-pressed={editor.isActive('bold')}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={13} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Miring (Bubble)"
          aria-pressed={editor.isActive('italic')}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={13} strokeWidth={1.85} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Garis Bawah (Bubble)"
          aria-pressed={editor.isActive('underline')}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon size={13} strokeWidth={1.85} aria-hidden="true" />
        </button>
        <span className="jewel-bubble-sep" aria-hidden="true" />
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Rata Kiri (Bubble)"
          aria-pressed={editor.isActive({ textAlign: 'left' })}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft size={13} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Rata Tengah (Bubble)"
          aria-pressed={editor.isActive({ textAlign: 'center' })}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter size={13} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Rata Kanan (Bubble)"
          aria-pressed={editor.isActive({ textAlign: 'right' })}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight size={13} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="jewel-bubble-btn"
          aria-label="Rata Kiri-Kanan (Bubble)"
          aria-pressed={editor.isActive({ textAlign: 'justify' })}
          onMouseDown={preserveEditorFocusMouseDown}
          onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        >
          <AlignJustify size={13} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </BubbleMenu>
  );
}

export function JewelMentionSuggestionPopover({
  mentionState,
  onClose,
}: {
  mentionState: MentionPopupState | null;
  onClose: () => void;
}) {
  const { refs, floatingStyles } = useFloating({
    open: Boolean(mentionState),
    placement: 'bottom-start',
    strategy: 'fixed',
    middleware: [offset(6), flip({ padding: 10 }), shift({ padding: 10 })],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    if (!mentionState?.clientRect) return;
    const virtualEl: VirtualElement = {
      getBoundingClientRect: () =>
        mentionState.clientRect?.() ?? new DOMRect(16, 120, 0, 18),
    };
    refs.setReference(virtualEl);
  }, [mentionState, refs]);

  if (!mentionState) return null;

  return (
    <div
      ref={refs.setFloating}
      style={floatingStyles}
      className="jewel-mention-popover"
      data-lenis-prevent="true"
      role="listbox"
      aria-label="Daftar Variabel Pintar & Data Master"
    >
      <div className="jewel-mention-head">
        <span>Sisipkan Variabel / Data Master (@)</span>
        <button
          type="button"
          className="jewel-mention-close"
          onClick={onClose}
          aria-label="Tutup daftar variabel"
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>
      {mentionState.items.length === 0 ? (
        <div className="jewel-mention-empty">Tidak ada variabel yang cocok.</div>
      ) : (
        <div className="jewel-mention-list">
          {mentionState.items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === mentionState.selectedIndex}
              className={`jewel-mention-item ${
                idx === mentionState.selectedIndex ? 'is-selected' : ''
              }`}
              onMouseDown={preserveEditorFocusMouseDown}
              onClick={() =>
                mentionState.command(item as unknown as { id: string; label?: string })
              }
            >
              <div className="jewel-mention-item-main">
                <span className="jewel-mention-pill-preview">{item.displayName ?? item.label}</span>
                <small>{item.description}</small>
              </div>
              <span className="jewel-mention-cat">
                {item.category === 'penerima'
                  ? 'Mail-Merge'
                  : item.category === 'guru'
                    ? 'Guru'
                    : item.category === 'kelas'
                      ? 'Kelas'
                      : 'Institusi'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function JewelLinterIssuePopover({
  editor,
  activeIssue,
  anchorEl,
  onClose,
}: {
  editor: Editor | null;
  activeIssue: IndonesianLintIssue | null;
  anchorEl: HTMLElement | null;
  onClose: () => void;
}) {
  const { refs, floatingStyles } = useFloating({
    open: Boolean(activeIssue && anchorEl),
    placement: 'top-start',
    strategy: 'fixed',
    middleware: [offset(6), flip({ padding: 10 }), shift({ padding: 10 })],
    whileElementsMounted: autoUpdate,
  });

  useEffect(() => {
    if (anchorEl) {
      refs.setReference(anchorEl);
    }
  }, [anchorEl, refs]);

  if (!activeIssue || !anchorEl || !editor) return null;

  return (
    <div
      ref={refs.setFloating}
      style={floatingStyles}
      className="jewel-linter-popover"
      data-lenis-prevent="true"
      role="dialog"
      aria-label="Saran perbaikan kata baku bahasa Indonesia"
    >
      <div className="jewel-linter-popover-head">
        <Sparkles size={13} aria-hidden="true" />
        <span>Saran Kata Baku</span>
        <button
          type="button"
          className="jewel-mention-close"
          onClick={onClose}
          aria-label="Tutup saran kata baku"
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>
      <div className="jewel-linter-popover-body">
        <span className="jewel-linter-reason">{activeIssue.reason}</span>
        <div className="jewel-linter-diff">
          <del>{activeIssue.found === ' ' || /^\s+$/.test(activeIssue.found) ? '[spasi ganda]' : activeIssue.found}</del>
          <span aria-hidden="true">→</span>
          <strong>{activeIssue.suggestion === ' ' ? '[1 spasi]' : activeIssue.suggestion}</strong>
        </div>
      </div>
      <button
        type="button"
        className="jewel-linter-fix-btn"
        onMouseDown={preserveEditorFocusMouseDown}
        onClick={() => {
          applyIndonesianLintFix(editor, activeIssue);
          onClose();
        }}
      >
        <CheckCircle2 size={13} aria-hidden="true" />
        <span>Terapkan Perbaikan 1-Klik</span>
      </button>
    </div>
  );
}

export interface JewelEditorStatusBarProps {
  editor: Editor | null;
  docJson?: TipTapJSONContent;
  pageSettings?: DocumentStudioPageSettings;
  measuredPages?: number;
  lintIssues?: IndonesianLintIssue[];
  onFixAllLint?: () => void;
  onSelectLintIssue?: (issue: IndonesianLintIssue) => void;
  rightSlot?: ReactNode;
}

const DEFAULT_STATUS_PAGE_SETTINGS: DocumentStudioPageSettings = {
  paperSize: 'a4',
  orientation: 'portrait',
  marginsMm: { top: 20, right: 20, bottom: 20, left: 25 },
};

export function JewelEditorStatusBar({
  editor,
  docJson,
  pageSettings = DEFAULT_STATUS_PAGE_SETTINGS,
  measuredPages,
  lintIssues = [],
  onFixAllLint,
  onSelectLintIssue,
  rightSlot,
}: JewelEditorStatusBarProps) {
  const ccStorage = (editor?.storage as { characterCount?: { words?: () => number; characters?: () => number } } | undefined)
    ?.characterCount;
  const charCountOverride = typeof ccStorage?.characters === 'function' ? ccStorage.characters() : undefined;
  const wordCountOverride = typeof ccStorage?.words === 'function' ? ccStorage.words() : undefined;

  const fallbackDoc: TipTapJSONContent = useMemo(
    () =>
      docJson ??
      ((editor ? editor.getJSON() : { type: 'doc', content: [] }) as TipTapJSONContent),
    [docJson, editor],
  );

  const telemetry = useMemo(
    () =>
      computePageFitTelemetry({
        content: fallbackDoc,
        pageSettings,
        measuredPages,
        charCountOverride,
        wordCountOverride,
      }),
    [fallbackDoc, pageSettings, measuredPages, charCountOverride, wordCountOverride],
  );

  return (
    <div
      className="jewel-rte-statusbar s5-tnum tabular-nums"
      role="status"
      aria-label="Telemetri naskah dan estimasi halaman"
    >
      <div className="jewel-rte-status-metrics">
        <span className="jewel-rte-metric">{telemetry.wordCount} kata</span>
        <span className="jewel-rte-metric-sep" aria-hidden="true">·</span>
        <span className="jewel-rte-metric">{telemetry.charCount} karakter</span>
        <span className="jewel-rte-metric-sep" aria-hidden="true">·</span>
        <span
          className={`jewel-rte-fit-badge ${telemetry.isMultiPage ? 'is-warn' : 'is-fit'}`}
        >
          {telemetry.fitStatusLabel}
        </span>
      </div>

      <div className="jewel-rte-status-actions">
        {lintIssues.length > 0 ? (
          <div className="jewel-rte-lint-summary">
            <button
              type="button"
              className="jewel-rte-lint-pill"
              onClick={() => {
                if (lintIssues[0]) onSelectLintIssue?.(lintIssues[0]);
              }}
              title={`${lintIssues[0]?.found} → ${lintIssues[0]?.suggestion}`}
            >
              <Sparkles size={11} aria-hidden="true" />
              <span>{lintIssues.length} saran kata baku</span>
            </button>
            {onFixAllLint && (
              <button
                type="button"
                className="jewel-rte-lint-fixall"
                onClick={onFixAllLint}
              >
                Perbaiki Semua
              </button>
            )}
          </div>
        ) : (
          <span className="jewel-rte-lint-clean">
            <CheckCircle2 size={11} aria-hidden="true" />
            <span>Bahasa dinas bersih</span>
          </span>
        )}
        {rightSlot}
      </div>
    </div>
  );
}

export interface JewelRichTextChangePayload {
  html: string;
  json: TipTapJSONContent;
  text: string;
}

export interface JewelRichTextEditorProps {
  /** Optional external Tiptap editor instance when parent coordinates toolbar/outline/modals */
  editor?: Editor | null;
  /** Initial or controlled HTML / TipTapJSONContent for standalone usage */
  content?: string | TipTapJSONContent;
  onChange?: (payload: JewelRichTextChangePayload) => void;
  onEditorReady?: (editor: Editor | null) => void;
  extraExtensions?: AnyExtension[];
  editorProps?: EditorOptions['editorProps'];
  editable?: boolean;
  showToolbar?: boolean;
  showBubbleMenu?: boolean;
  showStatusBar?: boolean;
  pageSettings?: DocumentStudioPageSettings;
  measuredPages?: number;
  variableItems?: SmartVariableCatalogItem[];
  mentionState?: MentionPopupState | null;
  onCloseMention?: () => void;
  activeLintIssue?: { issue: IndonesianLintIssue; anchorEl: HTMLElement | null } | null;
  onCloseLintPopover?: () => void;
  variant?: 'standalone' | 'paper-body';
  ariaLabel?: string;
  toolbarAriaLabel?: string;
  className?: string;
  editorClassName?: string;
  /** Optional SSR/initial fallback rendered while ProseMirror client instance is null */
  ssrFallback?: ReactNode;
}

function JewelControlledSurface({
  editor,
  showToolbar = true,
  showBubbleMenu = true,
  showStatusBar = false,
  pageSettings,
  measuredPages,
  mentionState,
  onCloseMention,
  activeLintIssue,
  onCloseLintPopover,
  variant = 'paper-body',
  ariaLabel = 'Editor isi naskah surat resmi',
  toolbarAriaLabel,
  className = '',
  editorClassName = '',
  ssrFallback,
}: Omit<JewelRichTextEditorProps, 'content' | 'onChange' | 'extraExtensions' | 'editorProps'>) {
  const editorDoc = editor?.state.doc;
  const lintIssues = useMemo(() => {
    if (!editorDoc) return [];
    return findIndonesianLintIssues(editorDoc);
  }, [editorDoc]);

  const handleFixAllLint = useCallback(() => {
    if (!editor) return;
    const issues = findIndonesianLintIssues(editor.state.doc);
    if (issues.length === 0) return;
    let tr = editor.state.tr;
    // Apply from end to start so earlier offsets remain exact
    const sorted = [...issues].sort((a, b) => b.from - a.from);
    for (const issue of sorted) {
      tr = tr.insertText(issue.suggestion, issue.from, issue.to);
    }
    editor.view.dispatch(tr);
  }, [editor]);

  return (
    <div
      className={`jewel-rte-shell is-${variant} ${className}`.trim()}
      data-jewel-rte="true"
      data-lenis-prevent="true"
    >
      {showToolbar && (
        <JewelRichTextToolbar
          editor={editor ?? null}
          ariaLabel={toolbarAriaLabel}
        />
      )}
      <div className={`jewel-rte-surface ${editorClassName}`.trim()}>
        {editor ? (
          <>
            {showBubbleMenu && <JewelBubbleMenu editor={editor} />}
            <EditorContent editor={editor} />
          </>
        ) : (
          <div
            className="jewel-rte-prosemirror s04-prosemirror"
            aria-label={ariaLabel}
          >
            {ssrFallback ?? null}
          </div>
        )}
      </div>

      {mentionState && onCloseMention && (
        <JewelMentionSuggestionPopover mentionState={mentionState} onClose={onCloseMention} />
      )}

      {activeLintIssue && onCloseLintPopover && (
        <JewelLinterIssuePopover
          editor={editor ?? null}
          activeIssue={activeLintIssue.issue}
          anchorEl={activeLintIssue.anchorEl}
          onClose={onCloseLintPopover}
        />
      )}

      {showStatusBar && (
        <JewelEditorStatusBar
          editor={editor ?? null}
          pageSettings={pageSettings}
          measuredPages={measuredPages}
          lintIssues={lintIssues}
          onFixAllLint={handleFixAllLint}
        />
      )}
    </div>
  );
}

function JewelStandaloneEditor({
  content = '<p></p>',
  onChange,
  onEditorReady,
  extraExtensions,
  editorProps,
  editable = true,
  showToolbar = true,
  showBubbleMenu = true,
  showStatusBar = true,
  pageSettings,
  measuredPages,
  variableItems = [],
  variant = 'standalone',
  ariaLabel = 'Editor isi naskah surat resmi',
  toolbarAriaLabel,
  className = '',
  editorClassName = '',
  ssrFallback,
}: Omit<JewelRichTextEditorProps, 'editor'>) {
  const variableItemsRef = useRef(variableItems);
  variableItemsRef.current = variableItems;
  const [mentionState, setMentionState] = useState<MentionPopupState | null>(null);
  const [activeLintIssue, setActiveLintIssue] = useState<{
    issue: IndonesianLintIssue;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: createJewelRichTextExtensions({
      extraExtensions,
      getVariableItems: () => variableItemsRef.current,
      onMentionStateChange: setMentionState,
      onSelectLintIssue: (issue, anchorEl) =>
        setActiveLintIssue({ issue, anchorEl: anchorEl ?? null }),
    }),
    content,
    editorProps: {
      transformPastedHTML: (html: string) => cleanPastedOfficialHtml(html),
      ...editorProps,
      attributes: {
        class: `jewel-rte-prosemirror s04-prosemirror`,
        'aria-label': ariaLabel,
        spellcheck: 'true',
        ...(editorProps?.attributes && typeof editorProps.attributes === 'object'
          ? editorProps.attributes
          : {}),
      },
    },
    onUpdate: ({ editor: ed }) => {
      setActiveLintIssue(null);
      onChange?.({
        html: ed.getHTML(),
        json: ed.getJSON() as TipTapJSONContent,
        text: ed.getText(),
      });
    },
  });

  useEffect(() => {
    onEditorReady?.(editor ?? null);
  }, [editor, onEditorReady]);

  useEffect(() => {
    if (!editor || typeof content !== 'string') return;
    if (editor.getHTML() !== content && !editor.isFocused) {
      editor.commands.setContent(content, { emitUpdate: false });
    }
  }, [editor, content]);

  return (
    <JewelControlledSurface
      editor={editor}
      showToolbar={showToolbar}
      showBubbleMenu={showBubbleMenu}
      showStatusBar={showStatusBar}
      pageSettings={pageSettings}
      measuredPages={measuredPages}
      mentionState={mentionState}
      onCloseMention={() => setMentionState(null)}
      activeLintIssue={activeLintIssue}
      onCloseLintPopover={() => setActiveLintIssue(null)}
      variant={variant}
      ariaLabel={ariaLabel}
      toolbarAriaLabel={toolbarAriaLabel}
      className={className}
      editorClassName={editorClassName}
      ssrFallback={ssrFallback}
    />
  );
}

export function JewelRichTextEditor(props: JewelRichTextEditorProps) {
  if (props.editor !== undefined) {
    return <JewelControlledSurface {...props} />;
  }
  return <JewelStandaloneEditor {...props} />;
}
