import { cellCenter, distance as pointDistance, seesPoint, visibleFromPoint } from '../world/movement.ts';
import { soundDistances } from '../world/sound.ts';
import { visibleInLight } from '../world/environment.ts';
import type { NoiseKind } from './belief.ts';
import type { Cell, Grid, Vector } from '../world/grid.ts';
import { RULES } from '../config/game-config.ts';

export type Sound = Readonly<{ source: Cell; position?: Vector; kind: NoiseKind; range?: number; eventId?: string; throughWalls?: boolean }>;
export type Evidence = Readonly<{ id: string; tick: number; sensor: 'guard-vision' | 'guard-hearing' }> & (
  | Readonly<{ type: 'theft'; cell: Cell }>
  | Readonly<{ type: 'environment'; cell: Cell; kind: 'disabled-light' | 'moved-object' | 'opened-door' | 'spent-decoy'; name: string; fixtureId?: string; occurrences?: number; soundId?: string }>
  | Readonly<{ type: 'glimpse'; cells: readonly Cell[] }>
  | Readonly<{ type: 'sight'; cell: Cell }>
  | Readonly<{ type: 'sound'; source: Cell; category: 'footstep' | 'clang'; throughWalls?: boolean; eventId?: string }>
  | Readonly<{ type: 'empty'; cells: ReadonlySet<Cell> }>
);
export type Observation = Readonly<{
  instantRecognition?: boolean;
  acquiring?: boolean;
  seenDistance?: number;
  seenPosition?: Vector;
  evidence: readonly Evidence[];
  visible: ReadonlySet<Cell>;
  seen: Cell | null;
  heard: Sound | null;
}>;

/** The only layer that reads ground truth to produce guard observations. */
export function perceive(grid: Grid, guard: Cell, facing: Vector, player: Cell, sounds: readonly Sound[], random: () => number, tick = 0, objective?: Readonly<{ cell: Cell; missing: boolean; discovered: boolean }>, dark: ReadonlySet<Cell> = new Set(), blocked: ReadonlySet<Cell> = new Set(), throughWalls = false, positions?: {guard:Vector;player:Vector}, recognition?: {enabled:boolean;brightness:number}): Observation {
  const visible = positions?visibleFromPoint(grid,positions.guard,facing,RULES.visionRange,blocked,dark):visibleInLight(grid, guard, facing, RULES.visionRange, dark, blocked);
  const narrowRecognition=!!recognition?.enabled && recognition.brightness>=RULES.recognitionBrightness && seesPoint(grid,positions?.guard??cellCenter(grid,guard),facing,positions?.player??cellCenter(grid,player),RULES.recognitionRange,blocked,RULES.recognitionAngle);
  const seen=narrowRecognition || (positions?seesPoint(grid,positions.guard,facing,positions.player,RULES.visionRange,blocked):visible.has(player));
  const instantRecognition=seen && recognition!==undefined && recognition.brightness>=RULES.recognitionBrightness;
  const distance = soundDistances(grid, guard, throughWalls);
  // Prefer the loudest audible event this tick; don't treat simultaneous noise as independent.
  const hearingDistance=(sound:Sound)=>positions&&throughWalls?pointDistance(positions.guard,sound.position??cellCenter(grid,sound.source)):distance[sound.source];
  const heard = sounds.filter(sound => hearingDistance(sound) >= 0 &&
    hearingDistance(sound) <= (sound.range ?? (sound.kind === 'footstep' ? RULES.footstepRange : RULES.decoyRange)))
    .sort((a, b) => Number(b.kind === 'decoy') - Number(a.kind === 'decoy'))[0];
  let report: Sound | null = null;
  if (heard) {
    // A distant sound's apparent origin may be one tile off. Never pass the actual player position.
    const candidates = [heard.source, ...grid.neighbours[heard.source]];
    const source = distance[heard.source] <= 2 || random() < 0.65
      ? heard.source : candidates[Math.floor(random() * candidates.length)];
    report = { source, kind: heard.kind, ...(heard.eventId ? {eventId:heard.eventId} : {}), ...(throughWalls ? {throughWalls:true} : {}) };
  }
  const evidence: Evidence[] = seen
    ? [{ id: `${tick}:vision`, tick, sensor: 'guard-vision', type: 'sight', cell: player }]
    : [
      ...(report ? [{ id: `${tick}:hearing`, tick, sensor: 'guard-hearing' as const, type: 'sound' as const, source: report.source, ...(report.eventId ? {eventId:report.eventId} : {}), ...(throughWalls ? {throughWalls:true} : {}), category: report.kind !== 'footstep' ? 'clang' as const : 'footstep' as const }] : []),
      { id: `${tick}:vision`, tick, sensor: 'guard-vision', type: 'empty', cells: visible },
    ];
  if (objective?.missing && !objective.discovered && grid.visibleFrom(guard, facing, RULES.visionRange, blocked).has(objective.cell)) {
    evidence.push({ id: 'objective:missing', tick, sensor: 'guard-vision', type: 'theft', cell: objective.cell });
  }
  return { ...(instantRecognition?{instantRecognition:true}:{}), evidence, visible, seen: seen ? player : null, heard: report, ...(seen&&positions?{seenDistance:pointDistance(positions.guard,positions.player),seenPosition:{...positions.player}}:{}) };
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
