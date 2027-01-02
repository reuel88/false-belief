import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftBackup,parseDraftBackup,loadDraftBackup,saveDraftBackup,DRAFT_STORAGE_KEY,MAX_DRAFT_BYTES} from '../../src/editor/draft-backup.ts';
import {DEFAULT_SCENARIO,parseScenario,type Scenario} from '../../src/scenarios/scenario.ts';
import {mansionExample} from '../../src/scenarios/mansion-example.ts';
import {editHistory,undoHistory} from '../../src/editor/editor-model.ts';

const blank = ():Scenario => ({schemaVersion:2,name:'Unfinished house',seed:1,rows:Array(8).fill(' '.repeat(10)),boundaries:[],guards:[],fixtures:[],spawn:-1,exit:-1,objective:-1});
const encode=(s:Scenario)=>JSON.stringify(createDraftBackup(s));
test('draft backups roundtrip empty and disconnected layouts without making them playable',()=>{
  for(const s of [blank(),{...blank(),rows:['..      ..','..      ..',...Array(6).fill(' '.repeat(10))]}]){
    const backup=parseDraftBackup(encode(s));assert.deepEqual(backup.draft,s);assert.throws(()=>parseScenario(backup.draft));
  }
});
test('backups preserve sandbox and mansion furniture, people, behaviours and links',()=>{
  for(const s of [DEFAULT_SCENARIO,mansionExample()]){
    assert.deepEqual(parseDraftBackup(encode(s)).draft,JSON.parse(JSON.stringify(s)));
  }
});
test('recovery preserves editable name/seed errors and overlapping mission markers',()=>{
  const s={...blank(),name:'',seed:-1,rows:Array(8).fill('..........'),spawn:11,exit:12,objective:11};
  assert.deepEqual(parseDraftBackup(encode(s)).draft,s);assert.throws(()=>parseScenario(s));
});
test('storage roundtrip is independent, and unavailable/quota storage reports failures',()=>{
  const values=new Map<string,string>();const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
  assert.equal(loadDraftBackup(storage),null);const draft=blank();saveDraftBackup(storage,draft);draft.name='Changed';
  assert.equal(loadDraftBackup(storage)!.draft.name,'Unfinished house');assert.ok(values.has(DRAFT_STORAGE_KEY));
  assert.throws(()=>saveDraftBackup({...storage,setItem:()=>{throw new Error('quota');}},draft),/quota/);
  assert.throws(()=>loadDraftBackup({...storage,getItem:()=>{throw new Error('unavailable');}}),/unavailable/);
});
test('corrupt, oversized and unsupported backups are rejected',()=>{
  for(const text of ['{',JSON.stringify({}),JSON.stringify({...createDraftBackup(blank()),version:2}),' '.repeat(MAX_DRAFT_BYTES+1)])assert.throws(()=>parseDraftBackup(text));
  for(const patch of [{rows:['invalid']},{guards:[{}]},{fixtures:[{id:'f',name:'f',cell:0,kind:'unknown'}]},{spawn:9999},{searchAreas:[{name:'Broken',cells:null}]},{floorAreas:[null]}])assert.throws(()=>parseDraftBackup(encode({...blank(),...patch} as Scenario)));
});
test('opening a recovered draft is one undoable change',()=>{
  const original=structuredClone(DEFAULT_SCENARIO),restored=parseDraftBackup(encode(blank())).draft;
  const history=editHistory({past:[],present:original,future:[]},restored);
  assert.deepEqual(history.present,restored);assert.deepEqual(undoHistory(history).present,original);
});
