import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENARIO } from '../../src/scenarios/scenario.ts';
import { ReplaySession } from '../../src/replay/replay-session.ts';
import { parseRecording, type Recording } from '../../src/replay/recording.ts';
import { frameScenario, framePatch, forkRecording } from '../../src/replay/timeline.ts';
import { placeObject } from '../../src/editor/object-commands.ts';
import { makePrefab, placePrefab, parsePrefab, loadPrefabs, savePrefabs } from '../../src/editor/prefab-library.ts';

test('entity creation and deletion survives export and backwards replay seeking',()=>{
  const source:Recording={schemaVersion:2,engineVersion:'1.3',scenario:structuredClone(DEFAULT_SCENARIO),inputs:[{},{}]};
  const replay=new ReplaySession(source);
  const before=frameScenario(source.scenario,replay.level,replay.seek(0));
  let after=placeObject(before,'lamp',51);
  after={...after,guards:[...after.guards,{id:'C',name:'New guard',spawn:52,facing:{x:1,y:0},patrol:[52]}],civilians:after.civilians?.slice(1)};
  const patch=framePatch(before,after);assert.ok(patch.entities);
  const fork=forkRecording(source,1,patch,'Entities');
  const checked=parseRecording(JSON.parse(JSON.stringify(fork)));
  const session=new ReplaySession(checked);
  const later=session.seek(1);assert.equal(later.guards.length,3);assert.equal(later.civilians?.length,1);
  assert.ok(later.fixtures.some(f=>f.id===after.fixtures.at(-1)!.id));
  assert.equal(session.seek(0).guards.length,2);assert.deepEqual(session.seek(1),later);
  replay.dispose();session.dispose();
});
test('prefab roundtrip preserves internal links, allocates new IDs, persists, rejects corrupt imports',()=>{
  let s=structuredClone(DEFAULT_SCENARIO);s.fixtures=s.fixtures.filter(f=>f.kind==='door');
  s=placeObject(s,'light',51);s=placeObject(s,'switch',52);
  const light=s.fixtures.at(-2)!,control=s.fixtures.at(-1)!;
  s.fixtures=s.fixtures.map(f=>f.kind==='switch'?{...f,lightIds:[light.id]}:f);
  const p=makePrefab(s,s.fixtures.slice(-2),'Office lighting');
  const next=placePrefab(s,parsePrefab(JSON.parse(JSON.stringify(p))),74);
  const copies=next.fixtures.slice(-2);assert.equal(copies.length,2);
  assert.ok(copies[1].kind==='switch');assert.deepEqual(copies[1].lightIds,[copies[0].id]);
  assert.notEqual(copies[1].id,control.id);
  let stored='';const storage={getItem:()=>stored||null,setItem:(_k:string,v:string)=>{stored=v;}};
  savePrefabs(storage,[p]);assert.deepEqual(loadPrefabs(storage),[p]);
  assert.throws(()=>parsePrefab({...p,ids:['missing']}));
  assert.throws(()=>placePrefab(s,p,51));
});
