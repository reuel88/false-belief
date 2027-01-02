import {OBJECT_DIMENSIONS} from '../config/world-scale.ts';
import type {Fixture} from './environment.ts';

/** Car rotates around the grid corner southeast of its anchor tile. */
export function fixtureOffsets(f:Fixture):readonly {x:number;y:number}[]{
  if(f.kind!=='furniture'||f.style!=='car')return [{x:0,y:0}];
  const turns=(f.rotation??0)/90,points=[];
  for(let y=1-OBJECT_DIMENSIONS.car.length/2;y<=OBJECT_DIMENSIONS.car.length/2;y++)for(let x=0;x<OBJECT_DIMENSIONS.car.width;x++){
    let dx=x-.5,dy=y-.5;
    for(let i=0;i<turns;i++)[dx,dy]=[-dy,dx];
    points.push({x:dx+.5,y:dy+.5});
  }
  return points;
}
export function fixtureCells(f:Fixture,width:number,position=f.cell):number[]{
  return fixtureOffsets(f).map(p=>position+p.y*width+p.x);
}

export function assertCarFootprints(grid:import('./grid.ts').Grid,fixtures:readonly Fixture[],actors:ReadonlySet<number>){
  for(const car of fixtures){
    if(car.kind!=='furniture'||car.style!=='car')continue;
    const origin=grid.point(car.cell),offsets=fixtureOffsets(car);
    for(const p of offsets){
      const x=origin.x+p.x,y=origin.y+p.y;
      if(x<0||y<0||x>=grid.width||y>=grid.height||!grid.isWalkable(y*grid.width+x))throw new Error('Keep the entire car on floor tiles.');
    }
    const cells=new Set(fixtureCells(car,grid.width));
    if([...cells].some(c=>actors.has(c))||fixtures.some(f=>f.id!==car.id&&(f.kind==='case'?[f.cell,f.movedCell]:fixtureCells(f,grid.width)).some(c=>cells.has(c))))throw new Error('The car would overlap an object or actor route.');
    for(const c of cells)for(const d of [c+1,c+grid.width])if(cells.has(d)&&grid.edgeBetween(c,d))throw new Error('The car cannot straddle a wall or doorway.');
  }
}
