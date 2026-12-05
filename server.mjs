import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { interpret, optimise } from './drawing/engine.mjs';
import { createWorker } from 'tesseract.js';

const require = createRequire(import.meta.url);
const trained = require('@tesseract.js-data/eng');
let recognition = Promise.resolve();
function ocr(buffer) {
  const task = recognition.then(async () => {
    const worker = await createWorker('eng',1,{langPath:trained.langPath,cacheMethod:'none'});
    try { return (await worker.recognize(buffer)).data.text; }
    finally { await worker.terminate(); }
  });
  recognition = task.catch(()=>{});
  return task;
}
async function body(request, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('Input exceeds the allowed size.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const files = new Map([
  ['/', ['shared/index.html','text/html']],
  ['/style.css',['shared/style.css','text/css']], ['/app.js',['shared/app.js','text/javascript']],
  ['/drawing/sample.png',['drawing/sample.png','image/png']],
]);
const json = (response, data, status=200) => {
  response.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  response.end(JSON.stringify(data));
};
createServer(async (request,response) => {
  const url = new URL(request.url,'http://localhost');
  try {
    const asset = files.get(url.pathname);
    if (request.method==='GET' && asset) {
      const contents = await readFile(new URL(asset[0],import.meta.url));
      response.writeHead(200,{'content-type':asset[1]});
      return response.end(contents);
    }
    const route = request.method+' '+url.pathname;
    if (route==='POST /api/drawing') {
      const count=Number(url.searchParams.get('count')), budget=Number(url.searchParams.get('budget'));
      if (!Number.isInteger(count) || count<1 || count>8 || !Number.isFinite(budget) || budget<1) throw new Error('Enter 1–8 components and a positive budget.');
      const buffer = await body(request,4_000_000);
      if (buffer.length<24 || buffer.subarray(0,8).toString('hex')!=='89504e470d0a1a0a' || buffer.readUInt32BE(16)*buffer.readUInt32BE(20)>4_000_000) throw new Error('Upload a PNG of up to 4 million pixels.');
      const text = await ocr(buffer);
      const drawing = interpret(buffer,text);
      return json(response,{drawing,text,ranked:optimise(drawing,count,budget)});
    }
    return json(response,{error:'Route not found.'},404);
  } catch (error) { return json(response,{error:error.message},400); }
}).listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('Local server ready'));
