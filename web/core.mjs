import {expressionGeometry} from './mesh.mjs';
export const FIXTURE_VERSION = 'canonical-expression-v2';
export const SCHEMA = 'normalized-face-geometry-v1';
export const LANDMARKS = [33,263,159,145,386,374,70,105,300,334,61,291,13,14,78,308,82,312,87,317,1,4,10,152];
export const FEATURE_COUNT = LANDMARKS.length * 2;
export const CLASS_NAMES = ['Neutral','Smile','Mouth open'];
export const TAKE_SIZE = 12;
export const TRAIN_TAKES = 2;
export function featuresFromLandmarks(points) {
  if(!Array.isArray(points)||!LANDMARKS.every(i=>points[i]&&Number.isFinite(points[i].x)&&Number.isFinite(points[i].y))) return null;
  const left=points[33],right=points[263],dx=right.x-left.x,dy=right.y-left.y,scale=Math.hypot(dx,dy);
  if(scale<12) return null;
  const cx=(left.x+right.x)/2,cy=(left.y+right.y)/2,cos=dx/scale,sin=dy/scale;
  const values=LANDMARKS.flatMap(i=>{const x=points[i].x-cx,y=points[i].y-cy;return [(x*cos+y*sin)/scale,(-x*sin+y*cos)/scale];});
  return values.every(v=>Number.isFinite(v)&&Math.abs(v)<8)?values:null;
}
export function validFeatures(values) { return Array.isArray(values)&&values.length===FEATURE_COUNT&&values.every(v=>Number.isFinite(v)&&Math.abs(v)<8); }
export function validateTakes(takes,{evaluation=false}={}) {
  if(!Array.isArray(takes)||!takes.length) throw new Error('Record training takes for all three expressions first.');
  const ids=new Set();
  for(const take of takes){
    if(!take.id||ids.has(take.id))throw new Error('Every take must have a unique ID.');ids.add(take.id);
    if(![0,1,2].includes(take.label)||!['train','test'].includes(take.role)||!Array.isArray(take.samples)||take.samples.length<TAKE_SIZE||!take.samples.every(validFeatures))throw new Error('A take contains incomplete or invalid samples.');
  }
  for(let label=0;label<3;label++){
    if(takes.filter(t=>t.label===label&&t.role==='train').length<TRAIN_TAKES)throw new Error(`Record at least ${TRAIN_TAKES} training takes for ${CLASS_NAMES[label]}.`);
    if(evaluation&&!takes.some(t=>t.label===label&&t.role==='test'))throw new Error(`Record a separate test take for ${CLASS_NAMES[label]}.`);
  }
  const sources=new Set(takes.map(t=>t.source));
  if(sources.size!==1||![...sources].every(s=>['synthetic','camera'].includes(s)))throw new Error('Keep sample and camera experiments separate.');
  return true;
}
export function splitTakes(takes,evaluation=false){
  validateTakes(takes,{evaluation});
  return {train:takes.filter(t=>t.role==='train').flatMap(t=>t.samples.map(features=>({features,label:t.label,takeId:t.id}))),test:takes.filter(t=>t.role==='test').flatMap(t=>t.samples.map(features=>({features,label:t.label,takeId:t.id})))};
}
export function summarizePredictions(expected,predicted){
  if(!expected.length||expected.length!==predicted.length||![...expected,...predicted].every(x=>Number.isInteger(x)&&x>=0&&x<3))throw new Error('Invalid evaluation predictions.');
  const matrix=Array.from({length:3},()=>[0,0,0]);expected.forEach((x,i)=>matrix[x][predicted[i]]++);
  const correct=matrix.reduce((s,row,i)=>s+row[i],0);
  const perClass=matrix.map((row,i)=>{const support=row.reduce((a,b)=>a+b,0),guessed=matrix.reduce((s,r)=>s+r[i],0),precision=guessed?row[i]/guessed:0,recall=support?row[i]/support:0;return {label:CLASS_NAMES[i],support,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0};});
  return {accuracy:correct/expected.length,correct,total:expected.length,matrix,perClass,macroF1:perClass.reduce((s,x)=>s+x.f1,0)/3};
}
export function majorityBaseline(train,test){const counts=[0,0,0];train.forEach(x=>counts[x.label]++);const label=counts.indexOf(Math.max(...counts));return test.filter(x=>x.label===label).length/test.length;}
export function percentile(values,p){if(!values.length)return null;const a=[...values].sort((x,y)=>x-y);return a[Math.ceil(p*a.length)-1];}
export function cameraMessage(error){return ({NotFoundError:'No camera detected. Use the sample lab here, or open this app on your Mac.',NotAllowedError:'Camera access was not granted. Allow it in your browser settings, then try again.',NotReadableError:'The camera is busy or unavailable. Close other camera apps and retry.',SecurityError:'Use localhost or HTTPS to enable camera access.'})[error?.name]||'The camera or face model could not start. Check your connection and retry, or use sample mode.';}
export function isFresh(frame,now){return !!frame&&validFeatures(frame.features)&&Number.isFinite(frame.at)&&now-frame.at>=0&&now-frame.at<650;}
export function makeRng(seed=73){let n=seed>>>0;return()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};}
export function syntheticLandmarks(label,rng=makeRng()){
  const reference=expressionGeometry(label),shiftX=(rng()-.5)*14,shiftY=(rng()-.5)*10,scale=.96+rng()*.08,angle=(rng()-.5)*.05;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  return reference.map(p=>{
    const x=(p.x-320)*scale,y=(p.y-240)*scale;
    return {x:320+x*cos-y*sin+shiftX+(rng()-.5)*.6,y:240+x*sin+y*cos+shiftY+(rng()-.5)*.6,z:p.z};
  });
}
export function syntheticTakes(){const rng=makeRng(2026),takes=[];for(let label=0;label<3;label++)for(let k=0;k<4;k++)takes.push({id:`fixture-${label}-${k}`,label,role:k===3?'test':'train',source:'synthetic',samples:Array.from({length:TAKE_SIZE},()=>featuresFromLandmarks(syntheticLandmarks(label,rng)))});return takes;}
