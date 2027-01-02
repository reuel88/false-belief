import type { Cell, Grid } from '../../world/grid.ts';
import { audibleTiles } from '../../world/sound.ts';
import type { RadioReport } from '../../ai/radio.ts';

export type YellSettings = Readonly<{ range: number; recipientId?: string }>;
export type Warning = Readonly<{ sourceCell: Cell; range: number; recipientId?: string; report: RadioReport }>;
/** Local sight can originate a warning; received warnings never originate another. */
export class YellBehaviour {
  private sent = new Set<string>();
  reset() { this.sent.clear(); }
  propose(sourceId: string, sourceCell: Cell, seen: Cell | null, observedAt: number, tick: number, settings?: YellSettings): Warning | undefined {
    if (!settings || seen === null) return;
    const id = `witness:${sourceId}:${observedAt}`;
    if (this.sent.has(id)) return;
    this.sent.add(id);
    return { sourceCell, ...settings, report: { id, sourceId, observedAt, deliverAt: tick, reliability: 1, kind: 'sight', cells: [seen], witness: true, channel: 'witness' } };
  }
}
export function warningRecipients(grid: Grid, warning: Warning, people: readonly { id: string; cell: Cell }[], throughWalls: boolean) {
  const audible = new Set(audibleTiles(grid, warning.sourceCell, warning.range, throughWalls));
  return people.filter(p => p.id !== warning.report.sourceId && (!warning.recipientId || p.id === warning.recipientId) && audible.has(p.cell));
}
export function validateYell(value: unknown): asserts value is YellSettings | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== 'object') throw new Error('Invalid yell settings.');
  const v = value as YellSettings;
  if (!Number.isFinite(v.range) || v.range < 1 || v.range > 30 || (v.recipientId !== undefined && (typeof v.recipientId !== 'string' || !v.recipientId.length))) throw new Error('Yell range must be 1–30 tiles with an optional recipient.');
}
