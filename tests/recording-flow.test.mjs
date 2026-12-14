import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {canStartCapture,captureTiming,exampleProgress,PREPARE_MS,RECORD_MS} from '../web/capture.mjs';
import {isFresh,TAKE_SIZE,CLASS_NAMES} from '../web/core.mjs';
const source=readFileSync(new URL('../web/app.mjs',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function captureMessage('),source.indexOf('function updateLoss('));
function harness(){
 let time=0,tick=null,sequence=0;
 const nodes=new Map(),state={mode:'camera',stream:{},detector:{},selected:0,takes:[],frame:null,busy:false,recording:null,cameraStarting:false};
 const $=id=>{if(!nodes.has(id))nodes.set(id,{hidden:true,textContent:''});return nodes.get(id);};
 const ctx={state,$,canStartCapture,captureTiming,exampleProgress,PREPARE_MS,RECORD_MS,isFresh,TAKE_SIZE,CLASS_NAMES,performance:{now:()=>time},crypto:{randomUUID:()=>`take-${++sequence}`},setInterval:fn=>(tick=fn,1),clearInterval:()=>{tick=null;},render:()=>{},clearModel:()=>{},clearResults:()=>{},notify:()=>{},recordTimer:null};
 ctx.cancelRecording=message=>{state.recording=null;tick=null;$('capture-countdown').hidden=true;$('capture-status').textContent=message;};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {state,$,start:()=>ctx.recordTake('train'),advance:(at,face=true)=>{time=at;if(face)state.frame={at,features:Array(48).fill(0)};tick?.();}};
}
test('real recording function prepares, counts down, saves exactly one complete set, and advances to 2/2',()=>{
 const h=harness();
 for(let take=0;take<2;take++){
  const base=take*9000;h.advance(base);h.start();
  assert.match(h.$('capture-status').textContent,/Get ready.*3 seconds/);
  h.advance(base+2000);assert.match(h.$('capture-status').textContent,/1 second/);assert.equal(h.state.recording.samples.length,0);
  for(let t=3000;t<=7900;t+=100)h.advance(base+t);
  assert.equal(h.state.takes.length,take);assert.match(h.$('capture-status').textContent,/1 second left/);
  h.advance(base+8000);assert.equal(h.state.takes.length,take+1);assert.equal(h.state.takes.at(-1).samples.length,TAKE_SIZE);assert.equal(h.$('capture-countdown').hidden,true);
 }
 assert.equal(exampleProgress(h.state.takes,0).text,'2/2 ✓');
});
test('missing face does not save or advance progress at countdown completion',()=>{
 const h=harness();h.start();for(let t=100;t<=8000;t+=100)h.advance(t,false);
 assert.equal(h.state.takes.length,0);assert.equal(exampleProgress(h.state.takes,0).text,'0/2');assert.match(h.$('capture-status').textContent,/Nothing was saved/);
});
test('cancelled preparation ignores subsequent timer callbacks',()=>{
 const h=harness();h.start();h.state.recording=null;for(let t=100;t<=8000;t+=100)h.advance(t);
 assert.equal(h.state.takes.length,0);
});
