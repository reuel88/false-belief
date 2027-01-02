import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {draftPreview} from '../src/editor/draft-preview.ts';
import {IsometricPieces} from '../src/rendering/isometric-pieces.tsx';
import {GameBoard} from '../src/rendering/game-board.tsx';
import {DEFAULT_SCENARIO} from '../src/scenarios/scenario.ts';

for(const rotation of [0,90,180,270] as const){
 const {level,state}=draftPreview({...DEFAULT_SCENARIO,rows:Array(12).fill('............'),boundaries:[],spawn:130,exit:130,objective:11,civilians:[],searchAreas:undefined,guards:[{id:'A',name:'Guard',spawn:61,patrol:[61],facing:{x:1,y:0}}],fixtures:[{id:'car',name:'Car',kind:'furniture',style:'car',cover:'low',cell:65,rotation}]});
 for(const [origin,behind] of [[rotation%180===0?64:53,true],[rotation%180===0?102:90,false]] as const){
  const snapshot={...state,guards:state.guards.map(g=>({...g,mode:'investigate' as const,investigationTrail:{origin,cells:[origin,origin+12]}}))};
  const props={level,state:snapshot,playerFacing:{x:0,y:1}};
  const html=renderToStaticMarkup(<IsometricPieces {...props} investigationGhosts/>);
  const ghost=html.indexOf('Guard A: suspected player location'),car=html.indexOf('Car: in place');
  assert.ok(ghost>=0&&car>=0);
  assert.equal(ghost<car,behind,`Wrong depth for ${rotation}° car`);
  assert.ok(!html.includes('<ellipse'),'Footsteps must be on the ground layer');
  const hidden=renderToStaticMarkup(<IsometricPieces {...props}/>);
  assert.ok(!hidden.includes('suspected player location'));
  const board=renderToStaticMarkup(<GameBoard {...props} view="isometric" aiming={false} heatmap={false} showVision={false} overlays={{investigationGhosts:true}} onThrow={()=>{}}/>);
  assert.ok(board.indexOf('<ellipse')<board.indexOf('Car: in place'),'Ground footprints must precede raised objects');
 }
}
console.log('Passed: four car rotations, ghosts behind/in front, ground footsteps, overlay toggle.');
