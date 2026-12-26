import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replyOptions} from './assistantVoice';
import {plan} from './assistantPlan';

test('notes keep the purchase, never the full command',()=>{
 for(const [command,note] of [
   ['add chicken 50','chicken'],
   ['I spent ₹50 on chicken today with cash','chicken'],
   ['आज मैंने चिकन पर पचास रुपये खर्च किए','चिकन'],
   ['ಇಂದು ನಾನು ಚಿಕನ್‌ಗೆ 50 ರೂಪಾಯಿ ಖರ್ಚು ಮಾಡಿದೆ','ಚಿಕನ್'],
   ['aaj mein pachas rupya kharch kiya',''],
   ['आज मैंने पचास रुपये खर्च किए',''],
   ['Add daily expense 50 for chicken','chicken'],
   ['Add 50 for chicken with a note Family dinner','Family dinner'],
 ]){
   const p=plan(command);
   assert.ok(p?.kind==='payment',command);
   assert.equal(p.note,note);
   assert.equal(p.amount,50);
 }
});

test('voice selection respects the language and prefers enhanced local speech',()=>{
 const voices=[
   {identifier:'kn-network',language:'kn-IN',quality:'Enhanced'},
   {identifier:'hi-local',language:'hi-IN',quality:'Default'},
   {identifier:'kn-local',language:'kn_IN',quality:'Default'},
   {identifier:'hi-best',language:'hi-IN',quality:'Enhanced'},
 ];
 assert.equal(replyOptions('hi-IN',voices).voice,'hi-best');
 assert.equal(replyOptions('kn-IN',voices).voice,'kn-local');
 assert.equal(replyOptions('kn-IN',[]).voice,undefined);
});
