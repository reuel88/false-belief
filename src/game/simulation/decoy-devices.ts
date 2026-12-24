import type { Cell, Grid } from '../world/grid.ts';
import type { EnvironmentalClue } from '../world/environment.ts';

export type DecoyDevice = Readonly<{id: string; cell: Cell; triggerAt: number; spent: boolean}>;

/** Physical devices; no guard learns about one until it sounds or is inspected. */
export class DecoyDevices {
  private devices: DecoyDevice[] = [];
  private discovered = new Map<string,Set<string>>();
  place(cell: Cell, tick: number, delay: number): DecoyDevice {
    const device = {id:`decoy-${this.devices.length+1}`,cell,triggerAt:tick+delay,spent:false};
    this.devices.push(device);
    return {...device};
  }
  trigger(tick: number): readonly DecoyDevice[] {
    const due = this.devices.filter(d=>!d.spent && d.triggerAt<=tick);
    this.devices = this.devices.map(d=>due.includes(d)?{...d,spent:true}:d);
    return due.map(d=>({...d,spent:true}));
  }
  discover(guardId: string, grid: Grid, guard: Cell, visible: ReadonlySet<Cell>): readonly EnvironmentalClue[] {
    const known = this.discovered.get(guardId) ?? new Set<string>();
    this.discovered.set(guardId,known);
    const from=grid.point(guard);
    return this.devices.filter(d=>{
      const to=grid.point(d.cell);
      return d.spent && visible.has(d.cell) && Math.hypot(to.x-from.x,to.y-from.y)<=2 && !known.has(d.id);
    }).map(d=>{
      known.add(d.id);
      return {id:`environment:${d.id}`,fixtureId:d.id,cell:d.cell,kind:'spent-decoy',name:'spent distraction device',soundId:`sound:${d.id}`};
    });
  }
  snapshot(): readonly DecoyDevice[] { return this.devices.map(d=>({...d})); }
}
