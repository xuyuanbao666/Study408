const paths=/*PRECACHE*/
const revision=/*REVISION*/
const prefix='study408-v1:'+self.registration.scope+':'
const key=prefix+revision
const scoped=path=>new URL(path,self.registration.scope).href
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key)
 // Fetch in small groups so installing a new version never stalls a reader's answer.
 for(let i=0;i<paths.length;i+=6){
  await Promise.all(paths.slice(i,i+6).map(async path=>{
   const url=scoped(path)
   const response=await fetch(url,{cache:'reload'})
   if(!response.ok||response.type==='opaque'||path!=='index.html'&&response.headers.get('Content-Type')?.includes('text/html'))throw Error('bad static response '+path)
   await cache.put(url,response)
  }))
 }
 if(!self.registration.active)await self.skipWaiting()
})()))
self.addEventListener('message',e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())})
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==key)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const r=event.request
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope)||r.headers.has('Range'))return
 const url=new URL(r.url)
 const path=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 const item=path===''?'index.html':path
 if(!paths.includes(item))return
 event.respondWith((async()=>{
  const cache=await caches.open(key)
  const cached=await cache.match(scoped(item))
  if(cached)return cached
  return fetch(r)
 })())
})
