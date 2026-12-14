import {canStartCapture,captureReadiness,captureTiming,exampleProgress,PREPARE_MS,RECORD_MS} from './capture.mjs';
import {EDGES} from './topology.mjs';
import {FACE_LOOPS} from './mesh.mjs';
import {FIXTURE_VERSION} from './core.mjs';
import {CLASS_NAMES,LANDMARKS,TAKE_SIZE,SCHEMA,featuresFromLandmarks,splitTakes,summarizePredictions,majorityBaseline,percentile,cameraMessage,isFresh,syntheticTakes,syntheticLandmarks,makeRng} from './core.mjs';
import {trainNetwork,classify} from './model.mjs';

const $=id=>document.getElementById(id);
const canvas=$('face-canvas'),ctx=canvas.getContext('2d'),video=$('camera');
const state={trainingError:null,mode:null,takes:[],selected:0,frame:null,model:null,report:null,busy:false,recording:null,stream:null,detector:null,cameraStarting:false,token:0,losses:[],trainMs:null,live:false};
let backendPromise=null;
let ml5Promise=null,recordTimer=null,animation=null,lastDetect=0;
const rng=makeRng(9137);
const instructions=['Relax your face; keep your mouth gently closed.','Smile naturally, changing the intensity between takes.','Open your mouth; vary the opening between takes.'];
function notify(message,error=false){$('notice').textContent=message;$('notice').dataset.error=String(error);}
function clearResults(){state.report=null;$('report-inspector').hidden=true;$('report-json').textContent='';for(const id of ['accuracy','f1','baseline','latency'])$(id).textContent='—';$('result-origin').textContent='No evaluation yet';$('evaluation-status').textContent='Train a model and add separate test takes first.';$('evaluation-caveat').textContent='No result has been measured. Sample-mode scores will always be labeled synthetic.';drawMatrix();}
let livePending=null;
function clearModel(){state.live=false;state.trainingError=null;state.model?.dispose?.();state.model=null;state.losses=[];$('model-status').textContent='Untrained';$('prediction-label').textContent='No model. No guesses.';$('prediction-note').textContent='Collect training takes, then train. The classifier learns only your three expression labels.';$('training-progress').value=0;$('loss-value').textContent='Not trained';$('loss-line').setAttribute('points','');setScores([]);clearResults();}
function canTrain(evaluation=false){try{splitTakes(state.takes,evaluation);return true;}catch{return false;}}
function render(){
  const locked=state.busy||!!state.recording||state.cameraStarting;
  const train=state.takes.filter(t=>t.role==='train'),test=state.takes.filter(t=>t.role==='test');
  $('train-count').textContent=String(train.reduce((n,t)=>n+t.samples.length,0));$('test-count').textContent=String(test.reduce((n,t)=>n+t.samples.length,0));
  $('mode-label').textContent=state.mode==='synthetic'?'SYNTHETIC SAMPLE LAB':state.mode==='camera'?'CAMERA EXPERIMENT':'NO INPUT YET';$('mode-label').dataset.mode=state.mode||'';
  $('mode-description').textContent=state.mode==='synthetic'?'Generated landmarks—not a real-face benchmark. Select an expression to try it.':state.mode==='camera'?'Recording starts only when you choose a take. Switching sources clears the experiment.':'Start with a camera, or explore a labeled sample experiment.';
  $('sample-mode').disabled=locked;$('camera-mode').disabled=locked||!!state.stream;$('stop-camera').disabled=!state.stream&&!state.cameraStarting;
  const fresh=state.mode==='camera'&&isFresh(state.frame,performance.now());
  $('record-train').disabled=!canStartCapture(state);$('record-test').disabled=!canStartCapture(state);
  const readiness=captureReadiness(state,fresh);if($('capture-readiness').textContent!==readiness)$('capture-readiness').textContent=readiness;
  $('selected-expression').textContent=CLASS_NAMES[state.selected];$('cancel-recording').disabled=!state.recording;
  $('train').disabled=locked||!canTrain();$('evaluate').disabled=locked||!state.model||!canTrain(true);$('predict').disabled=locked||!state.model;$('predict').textContent=state.live?'Pause live':'Try live';$('export').disabled=locked||!state.report;$('reset').disabled=locked;
  for(let i=0;i<3;i++){const card=$(`class-${i}`);card.setAttribute('aria-pressed',String(state.selected===i));card.disabled=locked;const progress=exampleProgress(state.takes,i);card.querySelector('.class-count').textContent=progress.text;card.dataset.complete=String(progress.complete);card.querySelector('.class-count').setAttribute('aria-label',`${Math.min(progress.count,2)} of 2 example sets${progress.complete?', complete':''}`);}
  if(!state.busy&&!state.model)$('training-status').textContent=state.trainingError|| (canTrain()?'Training set ready. Test takes stay separate.':'Collect examples twice for each expression to enable training.');
  $('dataset-note').textContent=state.mode==='synthetic'?'Synthetic fixtures are in memory. These are not participant recordings.':'Camera samples stay in this tab. Reloading or resetting clears them.';
}
function makeClasses(){
  $('class-cards').replaceChildren();$('confidence-bars').replaceChildren();
  CLASS_NAMES.forEach((name,i)=>{
    const card=document.createElement('button');card.type='button';card.className='class-card';card.id=`class-${i}`;
    const head=document.createElement('span');head.className='class-head';const title=document.createElement('strong');title.textContent=name;const index=document.createElement('span');index.className='class-index';index.textContent=`CLASS 0${i+1}`;head.append(title,index);
    const count=document.createElement('span');count.className='class-count';const hint=document.createElement('span');hint.className='class-instruction';hint.textContent=instructions[i];head.append(count);card.append(head,hint);
    card.addEventListener('click',()=>{state.selected=i;if(state.mode==='synthetic'){sampleFrame();setScores([]);if(state.model){$('prediction-label').textContent='Ready to predict.';$('prediction-note').textContent=`Selected ${CLASS_NAMES[i]}. Run prediction for this new sample.`;}}render();});$('class-cards').append(card);
    const row=document.createElement('div');row.className='confidence-row';const line=document.createElement('div');const label=document.createElement('span');label.textContent=name;const score=document.createElement('span');score.id=`score-${i}`;score.textContent='—';line.append(label,score);const track=document.createElement('div');track.className='confidence-track';const fill=document.createElement('div');fill.className='confidence-fill';fill.id=`bar-${i}`;track.append(fill);row.append(line,track);$('confidence-bars').append(row);
  });
}
function drawMatrix(matrix=null){$('confusion-body').replaceChildren();CLASS_NAMES.forEach((name,i)=>{const row=document.createElement('tr');const heading=document.createElement('th');heading.scope='row';heading.textContent=name;row.append(heading);for(let j=0;j<3;j++){const cell=document.createElement('td');cell.textContent=matrix?String(matrix[i][j]):'—';if(matrix&&i===j)cell.className='hit';row.append(cell);}$('confusion-body').append(row);});}
function setScores(scores){
  const top=scores[0];
  $('live-preview-label').textContent=top?`${top.confidence<.65?'Uncertain':CLASS_NAMES[top.label]} · ${Math.round(top.confidence*100)}% confidence`:!state.model?'Train your model first':!state.live?'Live paused':'Waiting for a face';
for(let i=0;i<3;i++){const value=scores.find(x=>x.label===i)?.confidence;$(`score-${i}`).textContent=value===undefined?'—':`${Math.round(value*100)}%`;$(`bar-${i}`).style.width=value===undefined?'0%':`${value*100}%`;}}
function background(){ctx.fillStyle='#142c2c';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#294442';for(let x=20;x<canvas.width;x+=28)for(let y=20;y<canvas.height;y+=28)ctx.fillRect(x,y,1,1);}
function draw(points=null){
  background();
  ctx.save();
  // Mirror only the mesh; camera pixels are never drawn into the preview.
  if(state.mode==='camera'){ctx.translate(canvas.width,0);ctx.scale(-1,1);}
  if(points){
    // The sample diagram has its own presentation transform; camera coordinates
    // stay aligned with the actual video pixels.
    const shown=points;
    const usable=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
    ctx.strokeStyle='rgba(163,198,179,.14)';ctx.lineWidth=.65;ctx.beginPath();
    for(const [a,b] of EDGES){const p=shown[a],q=shown[b];if(usable(p)&&usable(q)){ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);}}
    ctx.stroke();
    ctx.strokeStyle='rgba(210,233,198,.82)';ctx.lineWidth=1.2;
    for(const ids of FACE_LOOPS){
      ctx.beginPath();let started=false;
      for(const id of ids){const p=shown[id];if(!usable(p))continue;if(started)ctx.lineTo(p.x,p.y);else{ctx.moveTo(p.x,p.y);started=true;}}
      ctx.stroke();
    }
    const selected=new Set(LANDMARKS);
    for(let id=0;id<Math.min(shown.length,468);id++){
      const p=shown[id];if(!usable(p))continue;
      ctx.beginPath();ctx.arc(p.x,p.y,selected.has(id)?2:1.15,0,Math.PI*2);
      ctx.fillStyle=selected.has(id)?'#e6f3d6':'rgba(181,215,194,.82)';ctx.fill();
    }
  }else if(state.mode!=='camera'){
    ctx.strokeStyle='#69877b';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(320,220,98,130,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(284,195,7,0,Math.PI*2);ctx.arc(356,195,7,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(320,205);ctx.lineTo(313,245);ctx.lineTo(327,245);ctx.stroke();ctx.beginPath();ctx.moveTo(286,275);ctx.quadraticCurveTo(320,290,354,275);ctx.stroke();
  }
  ctx.restore();
}
function sampleFrame(){
  canvas.width=640;canvas.height=480;document.querySelector('.canvas-shell').style.aspectRatio='4/3';
  const points=syntheticLandmarks(state.selected,rng);state.frame={features:featuresFromLandmarks(points),at:performance.now()};
  draw(points);$('signal-status').textContent='468 illustrative points · 24 model anchors';$('preview-label').textContent='SYNTHETIC / NOT A CAMERA FEED';$('frame-timing').textContent=CLASS_NAMES[state.selected];canvas.setAttribute('aria-label',`Synthetic landmark illustration: ${CLASS_NAMES[state.selected]}. Not a real face.`);
}
function cancelRecording(message='Take canceled. No partial take was added.'){
  if(recordTimer)clearInterval(recordTimer);recordTimer=null;state.recording=null;$('capture-countdown').hidden=true;$('capture-status').textContent=message;render();
}
function stopCamera(){
  state.token++;state.cameraStarting=false;if(animation)cancelAnimationFrame(animation);animation=null;
  if(state.recording)cancelRecording();
  state.stream?.getTracks().forEach(track=>track.stop());state.stream=null;video.pause();video.srcObject=null;
  state.detector?.model?.dispose?.();state.detector=null;state.frame=null;
  if(state.mode==='camera'){$('signal-status').textContent='Camera stopped';$('preview-label').textContent='CAMERA OFF';$('frame-timing').textContent='No samples collected';draw();}
  render();
}
function loadSample(){stopCamera();state.mode='synthetic';state.takes=syntheticTakes();clearModel();sampleFrame();$('input-note').textContent='Generated landmark coordinates exercise the real training/evaluation pipeline. These are not photos, people, or measured face-recognition results.';$('capture-status').textContent='Sample examples loaded for all three expressions. Choose Train model next.';notify('Sample examples loaded. Train your model, then select expressions to see automatic predictions.');render();}
async function initializeBackend(ml5){
  if(!backendPromise)backendPromise=(async()=>{
    try{if(!await ml5.tf.setBackend('webgl'))throw new Error('WebGL unavailable');}
    catch{await ml5.tf.setBackend('cpu');}
    await ml5.tf.ready();return ml5;
  })().catch(error=>{backendPromise=null;throw error;});
  return backendPromise;
}
function loadML5(){
  if(window.ml5)return initializeBackend(window.ml5);
  if(ml5Promise)return ml5Promise;
  ml5Promise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('./vendor/ml5.min.js', import.meta.url).href;script.async=true;
    const timer=setTimeout(()=>{script.remove();reject(new Error('The local ML library took too long to load. Retry after checking npm ci completed.'));},60000);
    script.onload=()=>{clearTimeout(timer);window.ml5?resolve(window.ml5):reject(new Error('The ML library did not initialize.'));};script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('The ML library could not load. Run npm ci, restart the server, and retry.'));};document.head.append(script);
  }).then(initializeBackend).catch(error=>{ml5Promise=null;throw error;});return ml5Promise;
}
async function withTimeout(promise,ms,message){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]);}finally{clearTimeout(timer);}}
async function startCamera(){
  if(state.stream||state.busy)return;
  stopCamera();const token=state.token;state.cameraStarting=true;notify('Requesting camera access. No frames are stored or uploaded. You can stop at any time.');render();
  let stream,detector;
  try{
    if(!window.isSecureContext)throw Object.assign(new Error('Secure context required'),{name:'SecurityError'});
    if(!navigator.mediaDevices?.getUserMedia)throw Object.assign(new Error('No camera API'),{name:'NotFoundError'});
    const request=navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
    request.then(s=>{if(token!==state.token)s.getTracks().forEach(t=>t.stop());}).catch(()=>{});
    stream=await withTimeout(request,25000,'Camera request timed out. Allow access, then retry.');
    if(token!==state.token){stream.getTracks().forEach(t=>t.stop());return;}
    state.stream=stream;video.srcObject=stream;await video.play();
    const ml5=await loadML5();if(token!==state.token)return;
    notify('Loading the face landmark model. The first run downloads weights; camera processing stays in this browser.');
    const modelRequest=Promise.resolve(ml5.faceMesh({maxFaces:2,refineLandmarks:false,runtime:'tfjs'}));
    modelRequest.then(loaded=>{if(token!==state.token)loaded.model?.dispose?.();}).catch(()=>{});
    detector=await withTimeout(modelRequest,45000,'Face model loading timed out. Check the network and retry.');
    if(detector.ready)await withTimeout(detector.ready,45000,'Face model loading timed out. Retry when the model hosts are reachable.');
    if(token!==state.token){detector.model?.dispose?.();return;}
    if(state.mode!=='camera'){state.takes=[];clearModel();}state.mode='camera';state.detector=detector;state.cameraStarting=false;
    video.width=video.videoWidth||640;video.height=video.videoHeight||480;canvas.width=video.width;canvas.height=video.height;document.querySelector('.canvas-shell').style.aspectRatio=`${canvas.width}/${canvas.height}`;
    $('input-note').textContent='Mesh-only preview. Camera pixels stay hidden; collecting examples keeps only landmark coordinates in this tab.';$('preview-label').textContent='LIVE / LOCAL PROCESSING';
    notify('Camera ready. Select an expression and choose Collect examples twice for each expression.');render();lastDetect=0;
    for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(state.stream===stream){stopCamera();notify('Camera disconnected. Reconnect it and retry.',true);}});
    detectLoop(token);
  }catch(error){
    stream?.getTracks().forEach(t=>t.stop());detector?.model?.dispose?.();
    if(token!==state.token)return;
    stopCamera();if(state.mode==='synthetic'){sampleFrame();render();}notify(cameraMessage(error)+(error.message.includes('timed out')?' '+error.message:''),true);
  }
}
async function detectLoop(token){
  if(token!==state.token||!state.detector||!state.stream)return;
  try{
    const now=performance.now();
    if(now-lastDetect>=120){
      lastDetect=now;const faces=await withTimeout(state.detector.detect(video),10000,'Face detection timed out');if(token!==state.token)return;
      const points=faces.length===1?faces[0].keypoints:null,features=points?featuresFromLandmarks(points):null;
      state.frame=features?{features,at:performance.now()}:null;draw(features?points:null);
      $('signal-status').textContent=features?`${points.length} face points · ready`:faces.length>1?'Multiple faces · collection paused':'No usable face · collection paused';
      $('frame-timing').textContent=features?`${Math.round(performance.now()-now)} ms landmarks`:'Move into the frame';canvas.setAttribute('aria-label',features?'Mirrored facial landmark mesh. Camera image is hidden. One face is available.':'Mesh-only preview. No single valid face is available.');render();
    }
    animation=requestAnimationFrame(()=>detectLoop(token));
  }catch(error){if(token===state.token){stopCamera();notify('Face detection stopped after an error. Restart the camera to retry.',true);}}
}
function captureMessage(message){
  if($('capture-status').textContent!==message)$('capture-status').textContent=message;
  if($('capture-countdown').textContent!==message)$('capture-countdown').textContent=message;
}
function recordTake(role){
  if(!canStartCapture(state)){notify('Start the camera and wait for the face model to finish loading before collecting examples.',true);return;}
  const label=state.selected,record={label,role,samples:[],started:performance.now(),lastFrameAt:-1};state.recording=record;
  $('capture-countdown').hidden=false;captureMessage(`Get ready · ${CLASS_NAMES[label]} · 3 seconds`);render();
  recordTimer=setInterval(()=>{
    if(state.recording!==record)return;
    const now=performance.now(),elapsed=now-record.started,timing=captureTiming(elapsed);
    if(timing.phase==='prepare'){captureMessage(`Get ready · ${CLASS_NAMES[label]} · ${timing.seconds} second${timing.seconds===1?'':'s'}`);return;}
    if(timing.phase==='record'){
      const fresh=isFresh(state.frame,now);
      captureMessage(`${fresh?'Hold':'Keep one face visible for'} ${CLASS_NAMES[label]} · ${timing.seconds} second${timing.seconds===1?'':'s'} left`);
      if(fresh&&record.lastFrameAt!==state.frame.at&&record.samples.length<TAKE_SIZE&&elapsed-PREPARE_MS>=record.samples.length*RECORD_MS/TAKE_SIZE){
        record.lastFrameAt=state.frame.at;record.samples.push([...state.frame.features]);
      }
      return;
    }
    if(record.samples.length<TAKE_SIZE){cancelRecording('Not enough clear facial points were captured. Nothing was saved. Keep one face visible and try again.');return;}
    clearInterval(recordTimer);recordTimer=null;state.recording=null;$('capture-countdown').hidden=true;
    state.takes.push({id:crypto.randomUUID(),label,role,source:'camera',samples:record.samples});
    if(role==='train')clearModel();else clearResults();
    const progress=exampleProgress(state.takes,label);
    $('capture-status').textContent=role==='test'?`Test example saved for ${CLASS_NAMES[label]}. You can relax now.`:`${CLASS_NAMES[label]} saved · ${progress.text}. You can relax now.${progress.complete?' Choose another expression, or train when all three are complete.':' Collect once more to complete this expression.'}`;
    render();
  },100);
}
function updateLoss(epoch,loss){
  if(!Number.isFinite(loss))return;
  state.losses.push({epoch:epoch+1,loss});$('training-progress').value=epoch+1;$('training-status').textContent=`Epoch ${epoch+1}/60 · training loss ${loss.toFixed(4)}`;$('loss-value').textContent=loss.toFixed(4);
  const max=Math.max(...state.losses.map(x=>x.loss),.0001);$('loss-line').setAttribute('points',state.losses.map((x,i)=>`${i*600/59},${150-x.loss/max*140}`).join(' '));$('loss-chart').setAttribute('aria-label',`Training loss through epoch ${epoch+1}: ${loss.toFixed(4)}. This is not held-out accuracy.`);
}
async function train(){
  if(state.busy||state.recording)return;
  let split;try{split=splitTakes(state.takes);}catch(error){notify(error.message,true);return;}
  state.busy=true;state.live=false;if(livePending)await livePending;clearModel();render();$('model-status').textContent='Loading';$('training-status').textContent='Loading the local ml5 neural network library…';
  try{
    const ml5=await loadML5(),started=performance.now();$('model-status').textContent='Training';
    state.model=await trainNetwork(ml5,split.train,updateLoss);state.trainMs=performance.now()-started;
    $('model-status').textContent='Trained';$('training-status').textContent=`Trained on ${split.train.length} frames in ${(state.trainMs/1000).toFixed(1)}s. Held-out frames were not used.`;$('training-progress').value=60;
    $('prediction-label').textContent='Ready to try.';$('prediction-note').textContent='Live predictions are starting. Keep one face visible, or select an expression in sample mode.';state.live=true;notify('Training complete. Try live is running: change your expression and watch the prediction beside the camera.');
  }catch(error){clearModel();state.trainingError='Training failed. Your collected takes are intact; retry the run.';$('training-status').textContent=state.trainingError;notify(`Training failed: ${error.message}`,true);}
  finally{state.busy=false;if(state.mode==='synthetic')sampleFrame();render();}
}
function predict(){
  if(state.busy||!state.model)return;
  state.live=!state.live;
  if(!state.live){$('prediction-label').textContent='Live paused';$('prediction-note').textContent='Choose Try live to resume automatic predictions.';setScores([]);}
  render();
}
async function updateLive(){
  if(!state.live||state.busy||state.recording||!state.model||livePending)return;
  if(state.mode==='synthetic')sampleFrame();
  if(!isFresh(state.frame,performance.now())){
    $('prediction-label').textContent='Waiting for your face';$('prediction-note').textContent='Keep one face visible. Predictions resume automatically when landmarks are ready.';setScores([]);return;
  }
  const model=state.model,token=state.token;
  livePending=(async()=>{
    try{
      const scores=await classify(model,state.frame.features);
      if(!state.live||state.busy||state.recording||state.model!==model||state.token!==token)return;
      const top=scores[0];setScores(scores);
      $('prediction-label').textContent=top.confidence<.65?'Uncertain':CLASS_NAMES[top.label];
      $('prediction-note').textContent=`${state.mode==='synthetic'?'Synthetic sample · ':'Live · '}${(top.confidence*100).toFixed(1)}% model confidence. This is not measured accuracy.`;
    }catch(error){if(state.model===model&&state.live){state.live=false;$('prediction-label').textContent='Live prediction paused';notify('Prediction failed. Choose Try live to retry.',true);render();}}
  })();
  try{await livePending;}finally{livePending=null;}
}
// One classification at a time; no queue builds up on slower devices.
async function liveLoop(){await updateLive();setTimeout(liveLoop,300);}
liveLoop();
async function evaluate(){
  if(state.busy||!state.model)return;
  let split;try{split=splitTakes(state.takes,true);}catch(error){notify(error.message,true);return;}
  state.busy=true;if(livePending)await livePending;render();$('evaluation-status').textContent='Evaluating held-out frames…';
  try{
    const expected=[],predicted=[],times=[];
    // Warm-up is separate and not included in timing statistics.
    await classify(state.model,split.test[0].features);
    for(let i=0;i<split.test.length;i++){
      const sample=split.test[i],start=performance.now(),scores=await classify(state.model,sample.features);times.push(performance.now()-start);expected.push(sample.label);predicted.push(scores[0].label);
      if(i%8===0){$('evaluation-status').textContent=`Evaluating ${i+1}/${split.test.length} held-out frames…`;await new Promise(resolve=>setTimeout(resolve,0));}
    }
    const metrics=summarizePredictions(expected,predicted),baseline=majorityBaseline(split.train,split.test),median=percentile(times,.5),p95=percentile(times,.95);
    state.report={schema:SCHEMA,fixtureVersion:state.mode==='synthetic'?FIXTURE_VERSION:null,generatedAt:new Date().toISOString(),source:state.mode,synthetic:state.mode==='synthetic',classes:CLASS_NAMES,library:`ml5 ${window.ml5.version||'1.5.1'}`,architecture:{inputs:48,hiddenUnits:32,epochs:60,batchSize:16,validationSplit:0},trainingMs:state.trainMs,trainingFrames:split.train.length,testFrames:split.test.length,takes:state.takes.map(t=>({id:t.id,label:CLASS_NAMES[t.label],role:t.role,frames:t.samples.length})),metrics,majorityBaseline:baseline,inferenceMs:{median,p95,n:times.length},lastTrainingLoss:state.losses.at(-1)?.loss??null,limitations:['Whole-take split; not independent-person validation.','Synthetic data results are not real-camera accuracy.','Model confidence is not calibrated accuracy.','Expression classification is not identity or emotion recognition.'],environment:{userAgent:navigator.userAgent}};
    $('report-json').textContent=JSON.stringify(state.report,null,2);$('report-inspector').hidden=false;
    $('accuracy').textContent=`${(metrics.accuracy*100).toFixed(1)}%`;$('f1').textContent=metrics.macroF1.toFixed(3);$('baseline').textContent=`${(baseline*100).toFixed(1)}%`;$('latency').textContent=`${median.toFixed(1)} ms`;
    $('result-origin').textContent=state.mode==='synthetic'?'SYNTHETIC FIXTURES ONLY':`${metrics.correct}/${metrics.total} frames · camera takes`;drawMatrix(metrics.matrix);
    $('evaluation-status').textContent=`Evaluated ${metrics.total} frames from ${state.takes.filter(t=>t.role==='test').length} held-out takes.`;
    $('evaluation-caveat').textContent=state.mode==='synthetic'?'Synthetic fixture evaluation only. This validates the software pipeline, not real-world performance. Do not use this score as a portfolio accuracy claim.':'Within-session camera evaluation only. Test across new sessions and people before making a generalization claim.';
    notify('Evaluation complete. Inspect off-diagonal errors and download the report, including the experiment’s limitations.');
  }catch(error){clearResults();notify(`Evaluation failed: ${error.message}`,true);}finally{state.busy=false;if(state.mode==='synthetic')sampleFrame();render();}
}
function exportReport(){if(!state.report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(state.report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`face-signal-${state.mode}-report.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Report downloaded. It contains metrics and take counts, not camera frames or raw face features.');}
function reset(){if(state.busy)return;stopCamera();state.mode=null;state.takes=[];state.selected=0;clearModel();canvas.width=640;canvas.height=480;draw();$('signal-status').textContent='Waiting for input';$('preview-label').textContent='YOUR EXPERIMENT STARTS HERE';$('frame-timing').textContent='48 normalized inputs';$('capture-status').textContent='Each click gives you 3 seconds to prepare, then 5 seconds to hold your expression. Collect twice per expression.';$('input-note').textContent='Sample mode uses generated landmarks, not photos or people. Camera samples stay in this tab.';notify('Experiment cleared. No camera is running and no samples remain in this tab.');render();}
$('sample-mode').addEventListener('click',loadSample);$('camera-mode').addEventListener('click',startCamera);$('stop-camera').addEventListener('click',()=>{stopCamera();notify('Camera stopped. Your completed takes are still available.');});$('record-train').addEventListener('click',()=>recordTake('train'));$('record-test').addEventListener('click',()=>recordTake('test'));$('cancel-recording').addEventListener('click',()=>cancelRecording());$('train').addEventListener('click',train);$('predict').addEventListener('click',predict);$('evaluate').addEventListener('click',evaluate);$('export').addEventListener('click',exportReport);$('reset').addEventListener('click',reset);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(state.stream||state.cameraStarting)){stopCamera();notify('Camera stopped because this tab was hidden. Restart it when ready.');}});window.addEventListener('pagehide',stopCamera);
makeClasses();draw();render();
// Expire stale camera data even if an in-flight detector call stops returning.
setInterval(()=>{if(state.mode==='camera'&&state.frame&&!isFresh(state.frame,performance.now())){state.frame=null;draw();$('signal-status').textContent='No fresh face · collection paused';render();}},350);
