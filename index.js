const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream');
const root = path.join(__dirname, 'web');
const vendor = path.join(__dirname, 'node_modules/ml5/dist/ml5.min.js');
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml' };
const server = http.createServer((req,res) => {
  if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405,{'Allow':'GET, HEAD'});return res.end(); }
  let name;
  try { name = decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400);return res.end('Invalid URL'); }
  if (name.includes('\0') || name.includes('\\')) { res.writeHead(400);return res.end('Invalid URL'); }
  if (name === '/healthz') { res.writeHead(200,{'Content-Type':'application/json'});return res.end(req.method === 'HEAD' ? '' : JSON.stringify({status:'ok',app:'face-signal-lab'})); }
  const file = name === '/vendor/ml5.min.js' ? vendor : path.resolve(root,'.'+(name === '/' ? '/index.html' : name));
  if (file !== vendor && !file.startsWith(root + path.sep)) { res.writeHead(404);return res.end('Not found'); }
  fs.stat(file,(error,stat) => {
    if (error || !stat.isFile()) { res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Not found'); }
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':stat.size,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-cache','Permissions-Policy':'camera=(self), microphone=()'});
    if (req.method === 'HEAD') return res.end();
    pipeline(fs.createReadStream(file),res,()=>{});
  });
});
const port=Number(process.env.PORT||3020);
if (!Number.isInteger(port)||port<1||port>65535) throw new Error('PORT must be between 1 and 65535');
server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`Face Signal Lab: http://localhost:${port}`));
for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close(()=>process.exit(0)));
