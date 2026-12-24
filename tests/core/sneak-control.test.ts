import test from 'node:test';
import assert from 'node:assert/strict';
import { SneakControl } from '../../src/gameplay/controls/sneak-control.ts';

test('toggle survives key release and ignores repeat or overlapping Shift keys',()=>{
  const control=new SneakControl();
  control.down('ShiftLeft');assert.equal(control.active,true);
  control.down('ShiftLeft',true);control.down('ShiftLeft');control.down('ShiftRight');
  assert.equal(control.active,true);
  control.up('ShiftLeft');control.up('ShiftRight');assert.equal(control.active,true);
  control.down('ShiftRight');assert.equal(control.active,false);
});

test('hold stays active until both Shift keys are released and clears on blur',()=>{
  const control=new SneakControl();control.setMode('hold');
  control.down('ShiftLeft');control.down('ShiftRight');control.up('ShiftLeft');
  assert.equal(control.active,true);
  control.up('ShiftRight');assert.equal(control.active,false);
  control.down('ShiftLeft');control.blur();assert.equal(control.active,false);
});

test('mode changes and restart clear sneak without changing the selected mode',()=>{
  const control=new SneakControl();control.down('ShiftLeft');control.setMode('hold');
  assert.equal(control.active,false);
  control.down('ShiftLeft',true);assert.equal(control.active,false);
  control.down('ShiftRight');assert.equal(control.active,true);
  control.reset();assert.equal(control.active,false);assert.equal(control.mode,'hold');
  control.setMode('toggle');assert.equal(control.active,false);
});

test('toggle persists across focus loss but not restart',()=>{
  const control=new SneakControl();control.down('ShiftLeft');control.blur();
  assert.equal(control.active,true);
  control.down('ShiftLeft');assert.equal(control.active,false);
  control.up('ShiftLeft');control.down('ShiftLeft');control.reset();
  assert.equal(control.active,false);
});
