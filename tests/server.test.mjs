import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
test('portable server serves only the lab and one vendor asset, with safe failure responses',async()=>{
  const reserved=net.createServer();await new Promise(r=>reserved.listen(0,'127.0.0.1',r));const port=reserved.address().port;await new Promise(r=>reserved.close(r));
  const child=spawn(process.execPath,['index.js'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server startup timed out')),5000);child.stdout.on('data',()=>{clearTimeout(timer);resolve();});child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code));});});
    const base=`http://127.0.0.1:${port}`,response=await fetch(base),html=await response.text();assert.equal(response.status,200);assert.match(html,/Face Signal Lab/);assert.match(html,/Sample mode/);
    for(const asset of ['/style.css','/core.mjs','/model.mjs','/app.mjs'])assert.equal((await fetch(base+asset)).status,200,asset);
    const vendor=await fetch(base+'/vendor/ml5.min.js',{method:'HEAD'});assert.equal(vendor.status,200);assert.ok(Number(vendor.headers.get('content-length'))>1000);
    for(const privatePath of ['/package.json','/public/js/data.json','/node_modules/ml5/package.json','/.git/config','/%2e%2e%5cpackage.json'])assert.ok([400,404].includes((await fetch(base+privatePath)).status));
    assert.equal((await fetch(base+'/%00')).status,400);assert.equal((await fetch(base,{method:'POST'})).status,405);assert.equal((await fetch(base,{method:'HEAD'})).status,200);
    assert.equal((await(await fetch(base+'/healthz')).json()).status,'ok');assert.match(response.headers.get('permissions-policy'),/microphone=\(\)/);
  }finally{child.kill();await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});}
});
