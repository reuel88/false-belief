import test from 'node:test';
import assert from 'node:assert/strict';
import {searchObjects,objectDetails,parseFavorites} from '../../src/editor/palette-search.ts';
test('furnishing search supports synonyms and combined terms',()=>{
 assert.deepEqual(searchObjects('garage','All',[]),['car']);
 assert.deepEqual(searchObjects('table low','All',[]),['counter','desk']);
 assert.deepEqual(searchObjects('  CEILING  ','Lights',[]),['light']);
 assert.deepEqual(searchObjects('garage','Lights',[]),[]);
});
test('favorites intersect search and exclude boundary-door tools',()=>{
 assert.deepEqual(searchObjects('','Favorites',['desk','lamp']),['desk','lamp']);
 assert.deepEqual(searchObjects('table','Favorites',['desk','lamp']),['desk']);
 assert.ok(!searchObjects('','All',[]).includes('door'));
 assert.deepEqual(searchObjects('','Utility',[]),['case']);
});
test('favorites tolerate retired tools but reject malformed storage',()=>{
 assert.deepEqual(parseFavorites(null),[]);assert.deepEqual(parseFavorites('["chair","chair","retired","door"]'),['chair']);
 assert.throws(()=>parseFavorites('{}'));assert.throws(()=>parseFavorites('[null]'));
});
test('scale and cover details use authored furniture dimensions',()=>{
 assert.equal(objectDetails('chair').size,'0.5 × 0.5 m · 0.9 m high');
 assert.equal(objectDetails('car').size,'2 × 4 m · 1.3 m high');
 assert.equal(objectDetails('car').behavior,'Crouching cover');
 assert.equal(objectDetails('cabinet').behavior,'Tall cover');
 assert.equal(objectDetails('chair').behavior,'No hiding cover');
});
