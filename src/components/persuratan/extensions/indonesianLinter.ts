import { Extension, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface IndonesianLintRule {
  wrong: string;
  correct: string;
  reason: string;
}

export const INDONESIAN_FORMAL_WORD_RULES: readonly IndonesianLintRule[] = [
  { wrong: 'aktifitas', correct: 'aktivitas', reason: 'Bentuk baku KBBI/EYD: aktivitas' },
  { wrong: 'ijin', correct: 'izin', reason: 'Bentuk baku KBBI/EYD: izin' },
  { wrong: 'praktek', correct: 'praktik', reason: 'Bentuk baku KBBI/EYD: praktik' },
  { wrong: 'silahkan', correct: 'silakan', reason: 'Bentuk baku KBBI/EYD: silakan' },
  { wrong: 'sekedar', correct: 'sekadar', reason: 'Bentuk baku KBBI/EYD: sekadar' },
  { wrong: 'nasehat', correct: 'nasihat', reason: 'Bentuk baku KBBI/EYD: nasihat' },
  { wrong: 'analisa', correct: 'analisis', reason: 'Bentuk baku KBBI/EYD: analisis' },
  { wrong: 'sistim', correct: 'sistem', reason: 'Bentuk baku KBBI/EYD: sistem' },
  { wrong: 'hakekat', correct: 'hakikat', reason: 'Bentuk baku KBBI/EYD: hakikat' },
  { wrong: 'kwitansi', correct: 'kuitansi', reason: 'Bentuk baku KBBI/EYD: kuitansi' },
  { wrong: 'resiko', correct: 'risiko', reason: 'Bentuk baku KBBI/EYD: risiko' },
  { wrong: 'apotik', correct: 'apotek', reason: 'Bentuk baku KBBI/EYD: apotek' },
  { wrong: 'jadual', correct: 'jadwal', reason: 'Bentuk baku KBBI/EYD: jadwal' },
  { wrong: 'kwalitas', correct: 'kualitas', reason: 'Bentuk baku KBBI/EYD: kualitas' },
  { wrong: 'obyek', correct: 'objek', reason: 'Bentuk baku KBBI/EYD: objek' },
  { wrong: 'subyek', correct: 'subjek', reason: 'Bentuk baku KBBI/EYD: subjek' },
  { wrong: 'tehnik', correct: 'teknik', reason: 'Bentuk baku KBBI/EYD: teknik' },
  { wrong: 'prosentase', correct: 'persentase', reason: 'Bentuk baku KBBI/EYD: persentase' },
  { wrong: 'karir', correct: 'karier', reason: 'Bentuk baku KBBI/EYD: karier' },
  { wrong: 'atlit', correct: 'atlet', reason: 'Bentuk baku KBBI/EYD: atlet' },
  { wrong: 'standarisasi', correct: 'standardisasi', reason: 'Bentuk baku KBBI/EYD: standardisasi' },
  { wrong: 'menteri', correct: 'menteri', reason: '' }, // noop guard filtered below
].filter((r) => r.wrong !== r.correct);

export interface IndonesianLintIssue {
  id: string;
  from: number;
  to: number;
  found: string;
  suggestion: string;
  reason: string;
  kind: 'spelling' | 'spacing';
}

function preserveMatchedCase(sample: string, replacement: string): string {
  if (!sample) return replacement;
  if (sample === sample.toUpperCase()) {
    return replacement.toUpperCase();
  }
  const first = sample[0];
  const rest = sample.slice(1);
  if (first === first.toUpperCase() && rest === rest.toLowerCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

const RULE_MAP = new Map<string, IndonesianLintRule>(
  INDONESIAN_FORMAL_WORD_RULES.map((rule) => [rule.wrong.toLowerCase(), rule]),
);

const WORD_REGEX = new RegExp(
  `\\b(${INDONESIAN_FORMAL_WORD_RULES.map((r) => r.wrong).join('|')})\\b`,
  'gi',
);

// Detect double/multi spaces between non-whitespace words, while ignoring aligned colon paddings ("Pada tanggal  :")
const DOUBLE_SPACE_REGEX = /(?<=\S) {2,}(?=[^\s:])/g;

export function findIndonesianLintIssuesInText(text: string): Array<Omit<IndonesianLintIssue, 'from' | 'to' | 'id'> & { startOffset: number; endOffset: number }> {
  const results: Array<
    Omit<IndonesianLintIssue, 'from' | 'to' | 'id'> & { startOffset: number; endOffset: number }
  > = [];

  WORD_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = WORD_REGEX.exec(text)) !== null) {
    const found = match[0];
    const rule = RULE_MAP.get(found.toLowerCase());
    if (!rule) continue;
    const suggestion = preserveMatchedCase(found, rule.correct);
    results.push({
      startOffset: match.index,
      endOffset: match.index + found.length,
      found,
      suggestion,
      reason: rule.reason,
      kind: 'spelling',
    });
  }

  DOUBLE_SPACE_REGEX.lastIndex = 0;
  while ((match = DOUBLE_SPACE_REGEX.exec(text)) !== null) {
    results.push({
      startOffset: match.index,
      endOffset: match.index + match[0].length,
      found: match[0],
      suggestion: ' ',
      reason: 'Spasi ganda berlebih antar kata',
      kind: 'spacing',
    });
  }

  return results.sort((a, b) => a.startOffset - b.startOffset);
}

export function findIndonesianLintIssues(doc: ProseMirrorNode): IndonesianLintIssue[] {
  const issues: IndonesianLintIssue[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || typeof node.text !== 'string') {
      return true;
    }
    const localHits = findIndonesianLintIssuesInText(node.text);
    for (const hit of localHits) {
      const from = pos + hit.startOffset;
      const to = pos + hit.endOffset;
      issues.push({
        id: `${hit.kind}-${from}-${to}`,
        from,
        to,
        found: hit.found,
        suggestion: hit.suggestion,
        reason: hit.reason,
        kind: hit.kind,
      });
    }
    return false;
  });
  return issues;
}

export function applyIndonesianLintFix(editor: Editor | null, issue: IndonesianLintIssue): boolean {
  if (!editor) return false;
  return editor
    .chain()
    .focus()
    .insertContentAt({ from: issue.from, to: issue.to }, issue.suggestion)
    .run();
}

export const indonesianLinterPluginKey = new PluginKey<DecorationSet>('indonesianLinter');

function buildDecorations(doc: ProseMirrorNode): DecorationSet {
  const issues = findIndonesianLintIssues(doc);
  if (issues.length === 0) return DecorationSet.empty;
  const decos = issues.map((issue) =>
    Decoration.inline(issue.from, issue.to, {
      class:
        issue.kind === 'spacing'
          ? 'jewel-lint-underline is-spacing'
          : 'jewel-lint-underline is-spelling',
      'data-lint-id': issue.id,
      'data-lint-found': issue.found,
      'data-lint-suggestion': issue.suggestion,
      'data-lint-reason': issue.reason,
      title: `${issue.reason} — klik untuk ubah ke "${issue.suggestion === ' ' ? '1 spasi' : issue.suggestion}"`,
    }),
  );
  return DecorationSet.create(doc, decos);
}

export interface IndonesianLinterExtensionOptions {
  onSelectIssue?: (issue: IndonesianLintIssue, anchorEl?: HTMLElement | null) => void;
}

/**
 * ProseMirror DecorationSet plugin that highlights non-standard Indonesian administrative words
 * and double spaces without mutating the canonical TipTap JSON document schema.
 */
export const IndonesianLinterExtension = Extension.create<IndonesianLinterExtensionOptions>({
  name: 'indonesianLinter',

  addOptions() {
    return {
      onSelectIssue: undefined,
    };
  },

  addProseMirrorPlugins() {
    const extensionOptions = this.options;
    return [
      new Plugin({
        key: indonesianLinterPluginKey,
        state: {
          init: (_config, state) => buildDecorations(state.doc),
          apply: (tr, oldSet) => {
            if (!tr.docChanged) return oldSet;
            return buildDecorations(tr.doc);
          },
        },
        props: {
          decorations: (state) => indonesianLinterPluginKey.getState(state) ?? DecorationSet.empty,
          handleClick: (view, pos, event) => {
            const target = (event.target as HTMLElement | null)?.closest?.(
              '.jewel-lint-underline',
            ) as HTMLElement | null;
            const issues = findIndonesianLintIssues(view.state.doc);
            const hit = issues.find((item) => pos >= item.from && pos <= item.to);
            if (hit) {
              extensionOptions.onSelectIssue?.(hit, target);
              return false;
            }
            return false;
          },
        },
      }),
    ];
  },
});
