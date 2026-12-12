import { defineConfig, type Plugin } from 'vite';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { inspectLayout } from './src/three/shop-layout-rules';

function shopEditor(): Plugin {
  return {
    name: 'local-shop-editor',
    apply: 'serve',
    handleHotUpdate({ file, modules, server }) {
      if (!file.endsWith('/src/three/shop-layout.json')) return;
      // Flush the saved JSON for the new preview without reloading the editor draft.
      for (const module of modules) server.moduleGraph.invalidateModule(module);
      return [];
    },
    configureServer(server) {
      const file = resolve(server.config.root, 'src/three/shop-layout.json');
      const endpoint = '/__dev/shop-layout';
      const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
      const digest = (text: string) => `"${createHash('sha256').update(text).digest('hex')}"`;
      let writes = Promise.resolve();
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path !== endpoint && path !== '/editor.html' && path !== '/src/editor.ts') return next();
        const send = (status: number, data: object) => {
          res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(data));
        };
        const host = req.headers.host ?? '';
        try {
          if (!loopback.has(new URL(`http://${host}`).hostname) || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return send(403,{error:'Local editor only.'});
          if (path !== endpoint) return next();
          if (req.method === 'GET') {
            const existing = await readFile(file,'utf8');
            return send(200,{layout:JSON.parse(existing),revision:digest(existing)});
          }
          if (req.method !== 'POST') return send(405,{error:'Use GET or POST.'});
          if (req.headers.origin !== `http://${host}` || req.headers['content-type']?.split(';')[0] !== 'application/json') return send(403,{error:'Same-origin JSON is required.'});
          if (!req.headers['if-match']) return send(428,{error:'Reload the editor before saving.'});
          const max = 128 * 1024;
          if (Number(req.headers['content-length']) > max) return send(413,{error:'Layout is too large.'});
          const chunks: Buffer[]=[]; let length=0;
          for await (const chunk of req) { length+=chunk.length; if(length>max)return send(413,{error:'Layout is too large.'}); chunks.push(chunk); }
          let input:unknown;
          try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{error:'Invalid JSON.'});}
          const checked=inspectLayout(input), invalid=checked.issues.find(i=>!i.warning);
          if(!checked.layout||invalid)return send(422,{error:invalid?.text ?? 'Invalid layout.'});
          const run=writes.then(async()=>{
            const previous=await readFile(file,'utf8');
            if(req.headers['if-match']!==digest(previous))return send(409,{error:'The file changed. Export your draft, then reload before saving.'});
            const text=JSON.stringify(checked.layout,null,2)+'\n';
            if (text!==previous) {
              const tmp=`${file}.${randomUUID()}.tmp`;
              try{await writeFile(tmp,text,{flag:'wx'});await rename(tmp,file);}
              finally{await unlink(tmp).catch(()=>{});}
            }
            send(200,{revision:digest(text)});
          });
          writes=run.catch(()=>{}); await run;
        } catch {
          if(!res.headersSent)send(500,{error:'The layout file could not be read or saved.'});
        }
      });
    },
  };
}

export default defineConfig(({command})=>({
  plugins: command==='serve' ? [shopEditor()] : [],
  server: { port: 3100, strictPort: true },
  build: { target: 'es2022' },
}));
