import type { CivilianSnapshot } from '../civilians/civilian-types.ts';
import type { SpeedSettings } from '../config/speed-settings.ts';
import type { GuardSnapshot } from '../ai/guard-agent.ts';
import type { FixtureState, Interaction } from '../world/environment.ts';
import type { DecoyDevice } from './decoy-devices.ts';
import type { DetectionSnapshot } from '../ai/visual-detection.ts';
import type { Cell, Vector } from '../world/grid.ts';
import type { StepRipple } from '../world/sound.ts';

export type GameStatus = 'playing' | 'won' | 'caught';
export type GameInput = Readonly<{ civiliansEnabled?: boolean; longRangeRecognition?: boolean; darknessDetectionSpeed?: number; detectionFillSpeed?: number; speeds?: Partial<SpeedSettings>; freeMovement?: boolean; deceptionEnabled?: boolean; decoyDelay?: number; playerPrediction?: boolean; soundThroughWalls?: boolean; footstepRange?: number; sneakRange?: number; decoyRange?: number; move?: Vector; sneak?: boolean; audibleSneaking?: boolean; gradualDetection?: boolean; radioEnabled?: boolean; decoy?: Cell; interact?: string }>;
export type LogEntry = Readonly<{ tick: number; kind: 'intel' | 'state' | 'player'; text: string; guardId?: string }>;
export type Snapshot = GuardSnapshot & Readonly<{ people?:ReturnType<import('../people/person-system.ts').PersonSystem['snapshot']>;
  civilians?: readonly CivilianSnapshot[]; civiliansEnabled?:boolean;
  guards: readonly (GuardSnapshot & { detection: DetectionSnapshot })[];
  fixtures: readonly FixtureState[]; interactions: readonly Interaction[]; illumination: readonly number[]; playerIllumination?:number; darkCells: ReadonlySet<Cell>; closedDoors: ReadonlySet<Cell>;
  yellRipples?:readonly import('../people/communication/communication-network.ts').YellRipple[];
  decoyRipples: readonly Readonly<{id:string;cell:Cell;tick:number;range:number;throughWalls:boolean}>[];
  decoyDevices: readonly DecoyDevice[];
  longRangeRecognition: boolean;
  radioPending: number;
  tick: number; frame: number; elapsedMs: number; freeMovement: boolean; playerPosition: Vector; status: GameStatus; player: Cell; sneaking: boolean;
  throwTargets: readonly Cell[]; hasObjective: boolean; decoys: number;
  steps: readonly StepRipple[]; lastNoise: { cell: Cell; tick: number; range: number; throughWalls: boolean } | null;
}>;

