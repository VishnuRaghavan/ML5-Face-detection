import {FEATURE_COUNT,validFeatures,CLASS_NAMES} from './core.mjs';
export async function trainNetwork(ml5,samples,onEpoch=()=>{}){
  if(!samples.length||!samples.every(s=>validFeatures(s.features)))throw new Error('Training samples are invalid.');
  const model=ml5.neuralNetwork({inputs:FEATURE_COUNT,outputs:['label'],task:'classification',hiddenUnits:32,learningRate:0.15,debug:false});
  try{
    await model.ready;
    for(const sample of samples)model.addData(sample.features,{label:`class-${sample.label}`});
    model.normalizeData();
    await model.train({epochs:60,batchSize:16,validationSplit:0},(epoch,logs)=>onEpoch(epoch,Number(logs?.loss)),()=>{});
    return model;
  }catch(error){model.dispose?.();throw error;}
}
export async function classify(model,features){
  if(!model||!validFeatures(features))throw new Error('Train a model and provide a fresh valid face first.');
  const rows=await model.classify(features);
  const scores=rows.map(row=>({label:Number(String(row.label).replace('class-','')),confidence:Number(row.confidence)}));
  if(new Set(scores.map(s=>s.label)).size!==CLASS_NAMES.length||scores.length!==CLASS_NAMES.length||!scores.every(x=>[0,1,2].includes(x.label)&&Number.isFinite(x.confidence)&&x.confidence>=0&&x.confidence<=1))throw new Error('The model returned invalid class scores.');
  return scores.sort((a,b)=>b.confidence-a.confidence);
}
