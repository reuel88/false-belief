import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLibraryDraft,loadDraftLibrary,openLibraryDraft,renameLibraryDraft,deleteLibraryDraft,DRAFT_LIBRARY_KEY,MAX_SAVED_DRAFTS} from '../../src/editor/draft-library.ts';
import type {Scenario} from '../../src/scenarios/scenario.ts';
const draft=():Scenario=>({schemaVersion:2,name:'House',seed:1,rows:Array(5).fill('     '),spawn:-1,exit:-1,objective:-1,fixtures:[],guards:[],boundaries:[]});
function storage(){const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};}

test('named copies preserve unfinished layouts independently of subsequent edits',()=>{
 const store=storage(),s=draft();assert.deepEqual(loadDraftLibrary(store),[]);
 saveLibraryDraft(store,s,'  Mansion sketch  ',undefined,'first');s.name='Other house';
 saveLibraryDraft(store,s,'Garage experiment',undefined,'second');
 assert.deepEqual(loadDraftLibrary(store).map(e=>e.name),['Mansion sketch','Garage experiment']);
 const restored=openLibraryDraft(store,'first');assert.equal(restored.name,'House');assert.equal(restored.spawn,-1);
 restored.rows[0]='.....';assert.equal(openLibraryDraft(store,'first').rows[0],'     ');
});
test('update and rename target only the selected copy; download payload stays portable',()=>{
 const store=storage();saveLibraryDraft(store,draft(),'One',undefined,'one');saveLibraryDraft(store,draft(),'Two',undefined,'two');
 const second=loadDraftLibrary(store)[1];
 saveLibraryDraft(store,{...draft(),seed:9},'One','one','unused',new Date('2027-01-01T00:00:00Z'));
 assert.equal(openLibraryDraft(store,'one').seed,9);assert.deepEqual(loadDraftLibrary(store)[1],second);
 const before=loadDraftLibrary(store)[0];renameLibraryDraft(store,'one','New label');
 const after=loadDraftLibrary(store)[0];assert.equal(after.name,'New label');assert.equal(after.backup,before.backup);assert.equal(after.savedAt,before.savedAt);
 assert.equal(JSON.parse(after.backup).format,'false-belief-editor-draft');
});
test('duplicate names, missing update targets and full libraries leave storage unchanged',()=>{
 const store=storage();saveLibraryDraft(store,draft(),'One',undefined,'one');const before=store.getItem(DRAFT_LIBRARY_KEY);
 assert.throws(()=>saveLibraryDraft(store,draft(),'one',undefined,'two'),/already uses/);
 assert.throws(()=>saveLibraryDraft(store,draft(),'Gone','missing'),/no longer exists/);
 assert.throws(()=>renameLibraryDraft(store,'missing','Name'),/no longer exists/);
 assert.equal(store.getItem(DRAFT_LIBRARY_KEY),before);
 for(let i=1;i<MAX_SAVED_DRAFTS;i++)saveLibraryDraft(store,draft(),`Copy ${i}`,undefined,`id-${i}`);
 assert.throws(()=>saveLibraryDraft(store,draft(),'Overflow'),/at most/);
 assert.doesNotThrow(()=>saveLibraryDraft(store,draft(),'One','one'));
});
test('delete preserves current scenario and other saves; commands read fresh storage',()=>{
 const store=storage(),current=draft();saveLibraryDraft(store,current,'One',undefined,'one');
 const staleList=loadDraftLibrary(store);saveLibraryDraft(store,current,'Two',undefined,'two');
 deleteLibraryDraft(store,staleList[0].id);assert.deepEqual(loadDraftLibrary(store).map(e=>e.id),['two']);assert.deepEqual(current,draft());
 assert.throws(()=>openLibraryDraft(store,'one'),/no longer exists/);
});
test('unreadable data and quota errors never silently replace the library',()=>{
 const store=storage();store.setItem(DRAFT_LIBRARY_KEY,'broken');assert.throws(()=>saveLibraryDraft(store,draft(),'New'));assert.equal(store.getItem(DRAFT_LIBRARY_KEY),'broken');
 const full=storage();saveLibraryDraft(full,draft(),'Original',undefined,'one');const before=full.getItem(DRAFT_LIBRARY_KEY);
 assert.throws(()=>saveLibraryDraft({...full,setItem:()=>{throw new Error('Quota exceeded');}},draft(),'New'),/Quota/);assert.equal(full.getItem(DRAFT_LIBRARY_KEY),before);
 const data=JSON.parse(before!);data.entries[0].backup='broken';full.setItem(DRAFT_LIBRARY_KEY,JSON.stringify(data));
 assert.equal(loadDraftLibrary(full)[0].name,'Original');assert.throws(()=>openLibraryDraft(full,'one'));
});
