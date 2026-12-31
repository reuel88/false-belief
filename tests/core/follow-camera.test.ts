import test from 'node:test';
import assert from 'node:assert/strict';
import { clampZoom, DEFAULT_CAMERA_ZOOM, followCamera } from '../../src/rendering/follow-camera.ts';
import { isometricBounds, projectIsometric, unprojectIsometric } from '../../src/rendering/isometric-projection.ts';
const bounds = {width:1200,height:700};
const near = (actual:number,expected:number) => assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('initial follow frame centres on the player at 1.75x', () => {
  const frame=followCamera(bounds,{x:600,y:350},DEFAULT_CAMERA_ZOOM);
  near(frame.width,1200/1.75);near(frame.height,700/1.75);
  near(frame.x+frame.width/2,600);near(frame.y+frame.height/2,350);
});

test('small movement stays inside the buffer without camera motion', () => {
  const frame=followCamera(bounds,{x:600,y:350},2);
  assert.deepEqual(followCamera(bounds,{x:640,y:370},2,frame,.04),frame);
});

test('following eases instead of snapping and is independent of frame rate', () => {
  const start=followCamera(bounds,{x:600,y:350},2),target={x:850,y:500};
  const first=followCamera(bounds,target,2,start,1/60);
  assert.ok(first.x>start.x && first.x<target.x-start.width/2);
  let a=start,b=start;
  for(let i=0;i<60;i++)a=followCamera(bounds,target,2,a,1/60);
  for(let i=0;i<30;i++)b=followCamera(bounds,target,2,b,1/30);
  near(a.x,b.x);near(a.y,b.y);
});

test('the camera remains within map bounds at all four corners', () => {
  for(const target of [{x:0,y:0},{x:1200,y:0},{x:0,y:700},{x:1200,y:700}]) {
    let frame=followCamera(bounds,target,3);
    for(let i=0;i<120;i++)frame=followCamera(bounds,target,3,frame,1/60);
    assert.ok(frame.x>=0 && frame.y>=0);
    assert.ok(frame.x+frame.width<=bounds.width && frame.y+frame.height<=bounds.height);
    assert.ok(target.x>=frame.x && target.x<=frame.x+frame.width);
    assert.ok(target.y>=frame.y && target.y<=frame.y+frame.height);
  }
});

test('aiming freezes the exact frame even with a moving player or requested zoom change', () => {
  const frame=followCamera(bounds,{x:600,y:350},1.75);
  const locked=followCamera(bounds,{x:900,y:600},3,frame,1,true);
  assert.strictEqual(locked,frame);
  const released=followCamera(bounds,{x:900,y:600},1.75,locked,.04);
  assert.ok(released.x>frame.x);
});

test('Fit map restores the full board and remains stationary', () => {
  const close=followCamera(bounds,{x:900,y:600},3);
  const fit=followCamera(bounds,{x:900,y:600},1,close,.04);
  assert.deepEqual(fit,{x:0,y:0,...bounds});
  assert.deepEqual(followCamera(bounds,{x:50,y:50},1,fit,.04),fit);
});

test('zoom values stay finite and within supported limits', () => {
  assert.equal(clampZoom(0),1);assert.equal(clampZoom(50),3);
  assert.equal(clampZoom(NaN),DEFAULT_CAMERA_ZOOM);assert.equal(clampZoom(Infinity),DEFAULT_CAMERA_ZOOM);
});

test('zoomed viewBox coordinates still resolve to the same projected distraction tile', () => {
  const rows=15,columns=23,bounds=isometricBounds(columns,rows);
  for(const zoom of [1,1.75,3])for(const cell of [{x:2,y:12},{x:10,y:7},{x:20,y:2}]) {
    const world={x:(cell.x+.5)*32,y:(cell.y+.5)*32},point=projectIsometric(world,rows);
    const frame=followCamera(bounds,point,zoom);
    // SVG screen mapping and its inverse at two responsive display sizes.
    for(const displayWidth of [394,873]) {
      const scale=displayWidth/frame.width;
      const client={x:(point.x-frame.x)*scale,y:(point.y-frame.y)*scale};
      const back=unprojectIsometric({x:client.x/scale+frame.x,y:client.y/scale+frame.y},rows);
      near(back.x,world.x);near(back.y,world.y);
    }
  }
});
