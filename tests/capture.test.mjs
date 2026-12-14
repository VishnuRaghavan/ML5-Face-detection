import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canStartCapture,captureReadiness} from '../web/capture.mjs';
import {isFresh} from '../web/core.mjs';
test('slow or absent landmark frames do not disable the start button; invalid samples remain rejected',()=>{
 const ready={mode:'camera',stream:{},detector:{},cameraStarting:false,busy:false,recording:null,frame:null};
 assert.equal(canStartCapture(ready),true);assert.equal(isFresh(ready.frame,1000),false);
 assert.match(captureReadiness(ready,false),/waits for valid landmarks/);
 for(const change of [{cameraStarting:true},{busy:true},{recording:{}},{stream:null},{detector:null},{mode:'synthetic'}])assert.equal(canStartCapture({...ready,...change}),false);
 assert.match(captureReadiness({...ready,cameraStarting:true},false),/Loading/);
 assert.match(captureReadiness(ready,true),/Ready/);
});

test('expression badges use training examples only, cap at two, and reset to incomplete',async()=>{
 const {exampleProgress}=await import('../web/capture.mjs');
 assert.deepEqual(exampleProgress([],0),{count:0,complete:false,text:'0/2'});
 const takes=[{role:'train',label:0},{role:'test',label:0},{role:'train',label:1}];
 assert.equal(exampleProgress(takes,0).text,'1/2');takes.push({role:'train',label:0});assert.equal(exampleProgress(takes,0).text,'2/2 ✓');takes.push({role:'train',label:0});assert.equal(exampleProgress(takes,0).text,'2/2 ✓');
});
test('capture countdown has three preparation seconds, five recording seconds, and a fixed finish',async()=>{
 const {captureTiming}=await import('../web/capture.mjs');
 for(const [time,phase,seconds] of [[0,'prepare',3],[1000,'prepare',2],[2999,'prepare',1],[3000,'record',5],[4000,'record',4],[7999,'record',1],[8000,'done',0]])assert.deepEqual(captureTiming(time),{phase,seconds});
});
