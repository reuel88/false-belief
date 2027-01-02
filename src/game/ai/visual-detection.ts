import { AI } from '../config/ai-config.ts';
import { RULES } from '../config/game-config.ts';
import type { Cell, Grid } from '../world/grid.ts';
import type { Observation } from './perception.ts';

export type DetectionSnapshot = Readonly<{ radius: number; origin: Cell; visible: readonly Cell[]; acquiring: boolean }>;

/** Temporal perception: raw visibility is not yet identification. One glimpse per contact episode. */
export class VisualDetection {
  private radius = 0;
  private contact = false;
  private identified = false;
  private enabled = true;
  private origin: Cell = 0;
  private visible: Cell[] = [];
  private acquiring = false;
  snapshot(): DetectionSnapshot {
    return { radius: this.radius, origin: this.origin, visible: [...this.visible], acquiring: this.acquiring };
  }
  update(grid: Grid, guard: Cell, raw: Observation, tick: number, enabled: boolean, intrusionConfirmed = false, brightness = 1, darknessSpeed = .25, fillSpeed = 1): Observation {
    if (enabled !== this.enabled) { this.radius = 0; this.contact = false; this.identified = false; }
    this.enabled = enabled;
    this.acquiring = false;
    // Confirmation belongs to the guard and survives lost sight and experiment toggles.
    // Pass through only actual perception: confirmation never reveals a hidden player.
    if (intrusionConfirmed || raw.instantRecognition || !enabled) { this.radius = 0; return raw; }
    if (raw.seen === null) {
      this.radius = Math.max(0, this.radius - AI.detectionFadePerTick);
      this.contact = false; this.identified = false;
      return raw;
    }
    this.origin = guard; this.visible = [...raw.visible];
    const minimum=Number.isFinite(darknessSpeed)?Math.max(.05,Math.min(1,darknessSpeed)):.25;
    this.radius = Math.min(RULES.visionRange, this.radius + AI.detectionTilesPerTick * (Number.isFinite(fillSpeed)?Math.max(.25,Math.min(4,fillSpeed)):1) * (minimum + (1-minimum) * Math.max(0,Math.min(1,brightness))));
    const a = grid.point(guard), b = grid.point(raw.seen);
    if (this.identified || this.radius >= (raw.seenDistance??Math.hypot(a.x-b.x,a.y-b.y))) {
      this.identified = true; this.contact = true;
      return raw;
    }
    this.acquiring = true;
    // Report a coarse patch, not a perfect player location. No empty evidence in that patch.
    const cells = [raw.seen, ...grid.neighbours[raw.seen]];
    const evidence = raw.evidence.filter(e => e.type !== 'sight');
    if (!this.contact) evidence.push({ id: `${tick}:glimpse`, tick, sensor: 'guard-vision', type: 'glimpse', cells });
    if (raw.heard) evidence.push({ id: `${tick}:hearing`, tick, sensor: 'guard-hearing', type: 'sound', source: raw.heard.source, ...(raw.heard.eventId ? {eventId:raw.heard.eventId} : {}), ...(raw.heard.throughWalls ? {throughWalls:true} : {}), category: raw.heard.kind !== 'footstep' ? 'clang' : 'footstep' });
    evidence.push({ id: `${tick}:empty`, tick, sensor: 'guard-vision', type: 'empty', cells: new Set([...raw.visible].filter(c => !cells.includes(c))) });
    this.contact = true;
    return { ...raw, seen: null, seenPosition:undefined, seenDistance:undefined, acquiring: true, evidence };
  }
}
