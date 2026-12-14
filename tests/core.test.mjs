import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LANDMARKS,FEATURE_COUNT,featuresFromLandmarks,validFeatures,syntheticLandmarks,syntheticTakes,splitTakes,summarizePredictions,majorityBaseline,isFresh,cameraMessage,percentile} from '../web/core.mjs';
import {trainNetwork,classify} from '../web/model.mjs';

test('geometry is translation, scale and roll invariant while expression differences survive',()=>{
  const p=syntheticLandmarks(0),a=featuresFromLandmarks(p),theta=.4;
  const moved=p.map(q=>({x:2*(q.x*Math.cos(theta)-q.y*Math.sin(theta))+150,y:2*(q.x*Math.sin(theta)+q.y*Math.cos(theta))-70}));
  const b=featuresFromLandmarks(moved);assert.equal(a.length,FEATURE_COUNT);assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-10));
  const smile=featuresFromLandmarks(syntheticLandmarks(1));assert.ok(a.some((v,i)=>Math.abs(v-smile[i])>.05));
});
test('missing, nonfinite and degenerate landmarks cannot become training inputs',()=>{
  assert.equal(featuresFromLandmarks([]),null);const p=syntheticLandmarks(0);p[33]=p[263];assert.equal(featuresFromLandmarks(p),null);
  const q=syntheticLandmarks(0);q[13].x=NaN;assert.equal(featuresFromLandmarks(q),null);assert.equal(validFeatures(Array(48).fill(Infinity)),false);
});
test('whole-take train/test partition is disjoint and fixture reproducible',()=>{
  const takes=syntheticTakes();assert.deepEqual(takes,syntheticTakes());const {train,test}=splitTakes(takes,true);
  assert.equal(train.length,108);assert.equal(test.length,36);assert.ok(test.every(row=>!train.some(t=>t.takeId===row.takeId)));
  assert.ok(train.every(row=>row.features.length===48));
});
test('incomplete datasets, duplicate takes, mixed sources and absent test classes are rejected',()=>{
  assert.throws(()=>splitTakes([]),/Record/);
  assert.throws(()=>splitTakes(syntheticTakes().filter(t=>t.label!==2)),/Mouth open/);
  const duplicate=syntheticTakes();duplicate[1].id=duplicate[0].id;assert.throws(()=>splitTakes(duplicate),/unique/);
  const mixed=syntheticTakes();mixed[0].source='camera';assert.throws(()=>splitTakes(mixed),/separate/);
  const noTest=syntheticTakes().filter(t=>t.role==='train');assert.doesNotThrow(()=>splitTakes(noTest));assert.throws(()=>splitTakes(noTest,true),/separate test/);
  const bad=syntheticTakes();bad[0].samples[0]=[];assert.throws(()=>splitTakes(bad),/invalid/);
});
test('confusion matrix, macro F1 and majority baseline reflect actual held-out errors',()=>{
  const report=summarizePredictions([0,0,1,1,2,2],[0,1,1,1,2,0]);assert.deepEqual(report.matrix,[[1,1,0],[0,2,0],[1,0,1]]);assert.equal(report.correct,4);assert.equal(report.total,6);assert.equal(report.accuracy,2/3);assert.ok(report.macroF1>0&&report.macroF1<1);
  assert.throws(()=>summarizePredictions([],[]));assert.throws(()=>summarizePredictions([0],[8]));
  const {train,test}=splitTakes(syntheticTakes(),true);assert.equal(majorityBaseline(train,test),1/3);assert.equal(percentile([9,1,3,2],.5),2);
});
test('stale frames and unavailable camera produce recoverable decisions',()=>{
  const features=featuresFromLandmarks(syntheticLandmarks(0));assert.equal(isFresh({features,at:100},500),true);assert.equal(isFresh({features,at:100},900),false);assert.equal(isFresh({features,at:100},50),false);assert.equal(isFresh(null,500),false);
  assert.match(cameraMessage({name:'NotFoundError'}),/sample lab/);assert.match(cameraMessage({name:'NotAllowedError'}),/not granted/);assert.match(cameraMessage({name:'NotReadableError'}),/busy/);
});
test('training adapter receives only training rows and uses no frame validation split',async()=>{
  let trainedOptions,normalized=false,added=[];
  const model={ready:Promise.resolve(),addData:(x,y)=>added.push({x,y}),normalizeData:()=>{normalized=true;},train:async(options,onEpoch,done)=>{trainedOptions=options;onEpoch(0,{loss:.8});done();},dispose(){}};
  const {train,test:heldout}=splitTakes(syntheticTakes(),true);const events=[];
  const result=await trainNetwork({neuralNetwork:()=>model},train,(...args)=>events.push(args));
  assert.equal(result,model);assert.equal(added.length,108);assert.ok(normalized);assert.equal(trainedOptions.validationSplit,0);assert.equal(trainedOptions.epochs,60);assert.deepEqual(events,[[0,.8]]);assert.ok(heldout.every(row=>!added.some(x=>x.x===row.features)));
});
test('training failure disposes resources; prediction rejects missing input and corrupt scores',async()=>{
  let disposed=false;const model={ready:Promise.resolve(),addData(){},normalizeData(){},train:async()=>{throw new Error('failure');},dispose(){disposed=true;}};
  await assert.rejects(trainNetwork({neuralNetwork:()=>model},splitTakes(syntheticTakes()).train),/failure/);assert.ok(disposed);
  const features=featuresFromLandmarks(syntheticLandmarks(0));await assert.rejects(classify(null,features),/Train/);
  await assert.rejects(classify({classify:async()=>[{label:'class-0',confidence:.9},{label:'class-0',confidence:.1}]},features),/invalid/);
  const scores=await classify({classify:async()=>[{label:'class-1',confidence:.2},{label:'class-2',confidence:.7},{label:'class-0',confidence:.1}]},features);assert.equal(scores[0].label,2);
});

test('dense sample illustration contains 468 finite, spatially distinct facial points',()=>{
  for(let label=0;label<3;label++){
    const points=syntheticLandmarks(label);assert.equal(points.length,468);
    assert.ok(points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    assert.ok(new Set(points.map(p=>p.x.toFixed(2)+','+p.y.toFixed(2))).size>460);
    assert.equal(featuresFromLandmarks(points).length,48);
  }
});
