import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MicWindow} from './micWindow';

function fixture(){
  const events:string[]=[];
  const mic=new MicWindow(()=>events.push('listen'),()=>events.push('abort'),
    failed=>events.push(failed?'failed':'finished'));
  mic.start();
  return {mic,events};
}

test('early Android silence errors share one 15 second deadline',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {mic,events}=fixture();
  for(const reason of ['speech-timeout','no-speech']){
    t.mock.timers.tick(3000);
    mic.error(reason);
    mic.end();
    t.mock.timers.tick(150);
  }
  t.mock.timers.tick(8699);
  assert.deepEqual(events,['listen','listen','listen']);
  t.mock.timers.tick(1);
  mic.end();
  t.mock.timers.tick(20000);
  assert.deepEqual(events.slice(3),['failed','abort']);
});

test('speech at 14 seconds can finish after the deadline',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {mic,events}=fixture();
  t.mock.timers.tick(14000);
  mic.heard();
  t.mock.timers.tick(6000);
  mic.finish();
  mic.end();
  assert.deepEqual(events,['listen','finished']);
});

test('stop, leaving the screen and permission errors prevent retry',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const a=fixture(),b=fixture(),c=fixture();
  a.mic.end();
  a.mic.stop(()=>assert.fail());
  b.mic.finish(false,true);
  c.mic.error('not-allowed');
  t.mock.timers.tick(20000);
  assert.deepEqual(a.events,['listen','finished']);
  assert.deepEqual(b.events,['listen','finished','abort']);
  assert.deepEqual(c.events,['listen','failed']);
});
