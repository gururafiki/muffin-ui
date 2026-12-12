/**
 * The tables a filing prints in its segment note that no figure on the page shows, made readable.
 *
 * PURE, AND IN ITS OWN MODULE for the same reason as `segment-other.ts`: the section imports
 * react-native, which `tsx` cannot transform. `scripts/segment-note-tables-check.ts` drives this.
 *
 * WHY THEY ARE SHOWN (the user, 2026-12-07): every table of a segment note is kept, text included,
 * and the page shows, as printed, the newest report's tables whose figures are not already on it.
 * A table the reader turned into a split is not repeated here; everything else is: goodwill by
 * segment, major customers, reconciliations, what each segment sells, and splits the reader could
 * not interpret. The cells are shown as the filing printed them and never summed.
 */

/** One row of `market.security_segment_note_table`, as the hook hands it over. */
export interface NoteTableRow {
  position: number;
  heading: string;
  rows: string[][];
  kind: string | null;
  outcome: string;
}

export interface NoteTable {
  key: string;
  heading: string;
  /** Why the reader read no figures from it, in a reader's words. */
  reason: string;
  rows: string[][];
  /** Rows not shown, beyond `MAX_SHOWN_ROWS`. */
  hidden: number;
}

/** A printed table is bounded, as everything the app renders is (`lib/agent/bound-text.ts`). */
export const MAX_SHOWN_ROWS = 40;

const REASON: Record<string, string> = {
  skipped_kind: 'Other segment information',
  no_anchor: 'Does not add up to a figure the filing tags',
  no_unit: 'No unit stated',
  no_kind: 'Not identified as a split',
  duplicate: 'Restates a split above',
};

/** Why a table's figures are not on the page. An outcome this app does not know is still shown. */
export function reasonFor(outcome: string): string {
  return REASON[outcome] ?? 'Not read into figures';
}

const blank = (cell: string) => cell.trim() === '';

/**
 * A table as printed, trimmed only of what prints nothing: rows with no text and columns with no
 * text in any row. A cell is never edited, merged or re-ordered.
 */
export function trimTable(rows: string[][]): string[][] {
  const kept = rows.filter((row) => row.some((c) => !blank(c)));
  const width = Math.max(0, ...kept.map((r) => r.length));
  const used = Array.from({ length: width }, (_, c) => kept.some((r) => !blank(r[c] ?? '')));
  return kept.map((r) => Array.from({ length: width }, (_, c) => r[c] ?? '').filter((_, c) => used[c]));
}

/** The note's tables in the filing's own order, each trimmed and bounded. */
export function prepareNoteTables(tables: NoteTableRow[]): NoteTable[] {
  return [...tables]
    .sort((a, b) => a.position - b.position)
    .map((t) => {
      const rows = trimTable(t.rows);
      return {
        key: String(t.position),
        heading: t.heading.trim(),
        reason: reasonFor(t.outcome),
        rows: rows.slice(0, MAX_SHOWN_ROWS),
        hidden: Math.max(0, rows.length - MAX_SHOWN_ROWS),
      };
    })
    .filter((t) => t.rows.length > 0);
}
