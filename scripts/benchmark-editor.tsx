import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DEFAULT_SCENARIO} from '../src/scenarios/scenario.ts';
import {draftPreview} from '../src/editor/draft-preview.ts';
import {GameBoard} from '../src/rendering/game-board.tsx';
import {visionShape} from '../src/rendering/vision-shape.ts';
import {coverBlockers} from '../src/game/world/cover.ts';
const {level,state}=draftPreview(DEFAULT_SCENARIO);
function geometry(){for(const g of state.guards)for(const [range,angle,crouch] of [[10,30,false],[7,90,false],[7,90,true]] as const)visionShape(level.grid,g.position,g.facing,range,coverBlockers(state.closedDoors,state.fixtures,crouch),angle);}
function render(){return renderToStaticMarkup(<GameBoard level={level} state={state} view="isometric" aiming={false} heatmap={false} showVision={true} overlays={{patrol:true}} onThrow={()=>{}}/>);}
for(const [name,fn] of [['geometry',geometry],['board-render',render]] as const){for(let i=0;i<10;i++)fn();const timings=[];for(let batch=0;batch<5;batch++){const start=performance.now();for(let i=0;i<30;i++)fn();timings.push((performance.now()-start)/30);}timings.sort((a,b)=>a-b);console.log(name, timings[2].toFixed(3),'ms/update');}
