// Starting a take and accepting a sample are separate decisions.
// A slow detector must not make the record button flicker or become unclickable.
// The recorder still accepts only fresh, distinct, single-face samples.
export function canStartCapture(state) {
  return state.mode==='camera' && !!state.stream && !!state.detector && !state.cameraStarting && !state.busy && !state.recording;
}
export function captureReadiness(state,fresh) {
  if(state.cameraStarting)return 'Loading camera and face model. Recording becomes available when loading finishes.';
  if(state.recording)return 'Recording the selected expression. Keep one face visible; only fresh landmark samples count.';
  if(state.busy)return 'The model is busy. Recording will be available when it finishes.';
  if(state.mode==='synthetic')return 'Sample takes are already loaded. Train the model below, or switch to your camera to record your own.';
  if(!state.stream||!state.detector)return 'Start your camera to record your own expressions.';
  return fresh?'Ready. Hold the selected expression and record a take.':'Camera is on. Keep one face in view. You can start a take; collection waits for valid landmarks.';
}
