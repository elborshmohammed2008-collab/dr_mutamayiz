/* المتميزون — Service Worker

   • Silent precache of the app shell, PDF.js and Google Fonts on the first visit (no prompts, no UI).
   • Tesseract.js (script, worker, WASM core, eng.traineddata) is NOT precached: it is cached the first
     time the user runs image OCR, so the first page load stays fast.
   • Hugging Face and other jsDelivr files are cached on first use (offline translator).
   • /api/* is never cached (subscription + Gemini need the live server). */
const V='v7',CORE=`mz-core-${V}`,OCRC='mz-ocr-v1',LIBC='mz-lib-v1';
const AIC='mz-ai-v1'; /* translation model + runtime: never deleted on update */
const KEEP=[CORE,OCRC,LIBC,AIC,'transformers-cache'];
const SHELL=['index.html','v2.js','manifest.json','icon-192.png','icon-512.png','icon.svg','./bg-medical.png'];
const LIBS=['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js','https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'];
const FONTS='https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&family=Inter:wght@400;600&display=swap';
const isOcr=u=>(u.hostname==='cdn.jsdelivr.net'&&/^\/npm\/(@tesseract\.js-data|tesseract\.js)/.test(u.pathname))||u.hostname==='tessdata.projectnaptha.com';
const isLib=u=>u.hostname==='cdnjs.cloudflare.com'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
const isAi=u=>u.hostname==='huggingface.co'||u.hostname.endsWith('.huggingface.co')||u.hostname.endsWith('.hf.co')||u.hostname==='cdn.jsdelivr.net';
const ok=r=>r&&(r.ok||r.type==='opaque');

/* Prefer a CORS fetch for third-party hosts (all of ours allow it): cached copies stay small and readable */
const netFetch=req=>req.mode==='no-cors'&&new URL(req.url).origin!==location.origin
  ?fetch(req.url,{mode:'cors',credentials:'omit'}).catch(()=>fetch(req)):fetch(req);

async function cacheFirst(req,name){
  const c=await caches.open(name),hit=await c.match(req);if(hit)return hit;
  const res=await netFetch(req);if(ok(res)&&res.status!==206)c.put(req,res.clone()).catch(()=>{});return res}

async function swr(req,nav){
  const c=await caches.open(CORE),hit=await c.match(req,{ignoreSearch:true});
  const upd=netFetch(req).then(res=>{if(ok(res)&&res.status!==206)c.put(req.url.split('?')[0],res.clone()).catch(()=>{});return res}).catch(()=>null);
  if(hit){upd.catch(()=>{});return hit}
  const res=await upd;if(res)return res;
  if(nav){const home=await c.match('index.html',{ignoreSearch:true});if(home)return home}
  return new Response('Offline',{status:503,headers:{'Content-Type':'text/plain'}})}

self.addEventListener('install',e=>{self.skipWaiting();
  e.waitUntil((async()=>{
    const c=await caches.open(CORE);
    await c.add(new Request('index.html',{cache:'reload'})); /* must succeed */
    await Promise.allSettled(['./',...SHELL.slice(1)].map(f=>c.add(new Request(f,{cache:'reload'}))));
    const lib=await caches.open(LIBC);
    await Promise.allSettled(LIBS.map(u=>fetch(u,{mode:'cors',credentials:'omit'}).then(r=>ok(r)&&lib.put(u,r))));
    try{ /* Google Fonts: store the stylesheet plus every font file it references */
      const css=await fetch(FONTS,{mode:'cors',credentials:'omit'}),text=await css.clone().text();
      if(css.ok){await lib.put(FONTS,css);
        await Promise.allSettled([...text.matchAll(/url\((https:\/\/[^)]+)\)/g)].map(m=>fetch(m[1],{mode:'cors',credentials:'omit'}).then(r=>ok(r)&&lib.put(m[1],r))))}
    }catch{}
  })())});

self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(!KEEP.includes(k))await caches.delete(k);
  await self.clients.claim()})()));

self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin===location.origin){
    if(u.pathname.startsWith('/api/')||u.pathname==='/sw.js')return;
    e.respondWith(swr(req,req.mode==='navigate'));return}
  if(isOcr(u))return e.respondWith(cacheFirst(req,OCRC));
  if(isAi(u)&&!req.headers.has('range'))return e.respondWith(cacheFirst(req,AIC));
  if(isLib(u))return e.respondWith(cacheFirst(req,LIBC))});

self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});
