import test from 'node:test';
import assert from 'node:assert/strict';
import {ReactionSequence,validateResponses} from '../../src/game/people/behaviours/reaction-sequence.ts';
const steps=[{kind:'yell'},{kind:'cry',seconds:1},{kind:'retreat'}] as const;
test('reactions advance in simulation time and wait for movement completion',()=>{
 const sequence=new ReactionSequence();sequence.start();
 assert.equal(sequence.advance(steps,.1)?.kind,'yell');
 assert.equal(sequence.advance(steps,.5)?.kind,'cry');
 assert.equal(sequence.advance(steps,.5)?.kind,'cry');
 assert.equal(sequence.advance(steps,10)?.kind,'retreat');
 assert.equal(sequence.advance(steps,10,true)?.kind,'retreat');
 assert.equal(sequence.advance(steps,.1),undefined);
 assert.equal(sequence.snapshot().active,false);
});
test('cancel resets timed action progress and validates terminal responses',()=>{
 const sequence=new ReactionSequence();sequence.start();sequence.advance(steps,.1);sequence.advance(steps,.5);sequence.cancel();
 assert.deepEqual(sequence.snapshot(),{index:0,elapsed:0,active:false});
 validateResponses({onDisturbance:'investigate',onDanger:steps});
 assert.throws(()=>validateResponses({onDisturbance:'look',onDanger:[{kind:'cry',seconds:1}]}));
 assert.throws(()=>validateResponses({onDisturbance:'look',onDanger:[{kind:'cry',seconds:NaN},{kind:'retreat'}]}));
});
