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
