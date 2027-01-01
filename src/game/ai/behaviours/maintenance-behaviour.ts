import type { GuardEnvironmentActions } from '../../world/environment.ts';
import type { Cell, Grid } from '../../world/grid.ts';
import { actionIntent, type ActionIntent, type Inspection, type WorldEffect } from '../actions/action-intent.ts';
import type { Observation } from '../perception.ts';
import type { GuardPolicy } from '../personality.ts';

export class MaintenanceBehaviour {
  readonly lightTasks = new Map<string, { cell: Cell; name: string; evidenceId: string; progress: number; occurrences: number; }>();
  readonly replacedBulbs = new Set<string>();
  observe(observation: Observation): void {
    for (const e of observation.evidence) if (e.type === 'environment' && e.kind === 'disabled-light' && e.fixtureId) {
      if (this.lightTasks.get(e.fixtureId)?.evidenceId !== e.id) this.lightTasks.set(e.fixtureId, { cell: e.cell, name: e.name, evidenceId: e.id, progress: 0, occurrences: e.occurrences ?? 1 });
    }
  }
  cancel(): void { for (const task of this.lightTasks.values()) task.progress = 0; }
  reset(): void { this.lightTasks.clear(); this.replacedBulbs.clear(); }
  plan(grid: Grid, guard: Cell, policy: GuardPolicy, environment: GuardEnvironmentActions | undefined, eligible: boolean): ActionIntent | undefined {
    const canMaintain = eligible && environment !== undefined;
    let target = guard, activity: string | null = null, inspection: Inspection | undefined;
    const effects: WorldEffect[] = [];
    if (canMaintain && this.lightTasks.size) {
      const distance = grid.distances(guard);
      const task = [...this.lightTasks.entries()].filter(([, t]) => distance[t.cell] >= 0).sort((a, b) => distance[a[1].cell] - distance[b[1].cell] || a[0].localeCompare(b[0]))[0];
      if (task) {
        const [id, light] = task;
        const replace = policy.replaceBulbAfter !== null && light.occurrences >= policy.replaceBulbAfter && !this.replacedBulbs.has(id);
        const maintenanceCell = environment.lightTarget?.(id, replace) ?? light.cell;
        const near = [maintenanceCell, ...grid.neighbours[maintenanceCell]].filter(c => distance[c] >= 0).sort((a, b) => distance[a] - distance[b]);
        target = near[0];
        inspection = { target, hold: false };
        if (guard === target) {
          light.progress++;
          const a = grid.point(guard), b = grid.point(maintenanceCell), length = Math.hypot(b.x - a.x, b.y - a.y);
          inspection = { target: guard, hold: true, facing: length ? { x: (b.x - a.x) / length, y: (b.y - a.y) / length } : undefined };
          const duration = policy.lightInspectionTicks + (replace ? policy.bulbReplacementTicks : 0);
          activity = replace && light.progress >= policy.lightInspectionTicks ? 'Replacing bulb…' : light.progress < duration ? 'Checking light…' : 'Restoring light…';
          if (light.progress >= duration) {
            if (replace && environment.replaceBulb) { effects.push({ kind: 'replace-bulb', id, from: guard }); this.replacedBulbs.add(id); }
            else effects.push({ kind: 'restore-light', id, from: guard });
            this.lightTasks.delete(id);
          }
        } else {
          light.progress = 0;
          activity = 'Going to check light…';
        }
      }
    } else if (!canMaintain) {
      for (const task of this.lightTasks.values()) task.progress = 0;
    }

    return activity && inspection ? actionIntent('maintenance', inspection, activity, effects) : undefined;
  }
}
