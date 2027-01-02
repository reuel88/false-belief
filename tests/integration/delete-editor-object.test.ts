import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deleteEditorObject} from '../../src/editor/delete-editor-object.ts';
import {editorObjects,editHistory,undoHistory} from '../../src/editor/editor-model.ts';
import {DEFAULT_SCENARIO} from '../../src/scenarios/scenario.ts';
import {draftPreview} from '../../src/editor/draft-preview.ts';
import {paintLayout} from '../../src/editor/layout-commands.ts';
test('deleting lights cleans switch links and undo restores them',()=>{
 const s=structuredClone(DEFAULT_SCENARIO),light=s.fixtures.find(f=>f.kind==='light')!;
 const o=editorObjects(s).find(o=>o.kind==='fixture'&&o.id===light.id)!;
 const next=deleteEditorObject(s,o);
 assert.ok(!next.fixtures.some(f=>f.id===light.id));
 assert.ok(next.fixtures.every(f=>f.kind!=='switch'||!f.lightIds.includes(light.id)));
 assert.deepEqual(undoHistory(editHistory({past:[],present:s,future:[]},next)).present,s);
});
test('actors and markers can be removed without breaking draft previews',()=>{
 let s=structuredClone(DEFAULT_SCENARIO);
 for(const kind of ['civilian','guard','guard','player','exit','data'] as const){
  const o=editorObjects(s).find(o=>o.kind===kind)!;s=deleteEditorObject(s,o);assert.doesNotThrow(()=>draftPreview(s));
 }
 assert.equal(s.spawn,-1);assert.equal(s.exit,-1);assert.equal(s.objective,-1);assert.equal(s.guards[0].spawn,-1);
});
test('last patrol stop becomes unplaced and can be replaced using the patrol tool',()=>{
 let s=structuredClone(DEFAULT_SCENARIO);s.guards[0]={...s.guards[0],patrol:[s.guards[0].spawn],patrolSettings:undefined};
 s=deleteEditorObject(s,editorObjects(s).find(o=>o.kind==='patrol')!);
 assert.deepEqual(s.guards[0].patrol,[-1]);assert.doesNotThrow(()=>draftPreview(s));
 s=paintLayout(s,'patrol',s.guards[0].spawn,s.guards[0].id);assert.deepEqual(s.guards[0].patrol,[s.guards[0].spawn]);
});
