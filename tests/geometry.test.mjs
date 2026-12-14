import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expressionGeometry,FACE_LOOPS} from '../web/mesh.mjs';
import {syntheticLandmarks,makeRng,featuresFromLandmarks} from '../web/core.mjs';
test('canonical face has balanced proportions and ordered eyes, nose and lips',()=>{
  for(let label=0;label<3;label++){
    const p=expressionGeometry(label),eyeY=(p[33].y+p[263].y)/2;
    assert.equal(p.length,468);assert.ok(eyeY<p[1].y&&p[1].y<p[13].y&&p[13].y<p[14].y);
    const height=p[152].y-p[10].y,width=p[454].x-p[234].x;
    assert.ok(height/width>1.05&&height/width<1.65);
    assert.ok(Math.abs((p[33].x+p[263].x)/2-320)<1e-6);
    assert.ok(Math.abs(p[33].y-p[263].y)<1e-6);
    assert.ok(FACE_LOOPS.every(loop=>loop.every(i=>i>=0&&i<468)));
  }
});
test('smile widens and lifts corners; open mouth has a distinct lip gap',()=>{
  const n=expressionGeometry(0),s=expressionGeometry(1),o=expressionGeometry(2);
  assert.ok(s[291].x-s[61].x>n[291].x-n[61].x);assert.ok(s[61].y<n[61].y&&s[291].y<n[291].y);
  assert.ok(o[14].y-o[13].y>3*(n[14].y-n[13].y));
});
test('all expression fixtures remain inside the preview across many samples',()=>{
  const rng=makeRng(9182);
  for(let label=0;label<3;label++)for(let trial=0;trial<100;trial++){
    const points=syntheticLandmarks(label,rng);assert.ok(points.every(p=>p.x>15&&p.x<625&&p.y>15&&p.y<455));
    assert.equal(featuresFromLandmarks(points).length,48);
  }
});
