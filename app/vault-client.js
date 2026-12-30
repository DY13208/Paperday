;window.privateData=(()=>{
 const bridge=window.vaultBridge,enabled=bridge?bridge.record('active'):false
 if(typeof enabled!=='boolean')throw Error('无法确认加密状态')
 function call(action,name,value){
  const reply=bridge.record(action,name,value)
  if(!reply||reply.error)throw Error('无法读写加密数据')
  return reply.result
 }
 const label=(store,id)=>store+':'+JSON.stringify(id)
 const storage=enabled?{
  getItem:name=>call('read',name),
  setItem:(name,value)=>call('write',name,value)
 }:window.localStorage
 function encode(store,id,value){
  return enabled?{pd1:call('seal',label(store,id),JSON.stringify(value)),id}:value
 }
 function decode(store,id,value){
  if(!enabled||value===undefined)return value
  return JSON.parse(call('open',label(store,id),value.pd1))
 }
 async function media(encode,id,blob){
  if(!enabled)return blob
  const bytes=await bridge.media(encode,JSON.stringify(id),new Uint8Array(await blob.arrayBuffer()))
  return new Blob([bytes],{type:encode?'application/x-paperday-v1':''})
 }
 async function chunks(id,parts){
  if(!enabled)return parts
  const items=[]
  for(const [i,part] of parts.entries())items.push(await media(false,[id,i],part))
  return items
 }
 function request(db,store,write,run){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(store,write?'readwrite':'readonly')
   const req=run(tx.objectStore(store))
   tx.oncomplete=()=>resolve(req.result)
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function migrate(mode,progress){
  const encrypt=mode==='encrypt'
  if(encrypt){
   for(const name of Object.keys(localStorage).filter(n=>/^paperday-(focus-v1|v1(-unreadable-\d+)?)$/.test(n))){
    const raw=localStorage.getItem(name)
    call('write',name,raw)
    if(call('read',name)!==raw)throw Error()
    localStorage.removeItem(name)
   }
  }else{
   for(const name of call('names')){
    const raw=call('read',name)
    localStorage.setItem(name,raw)
    if(localStorage.getItem(name)!==raw)throw Error()
   }
  }
  const names=await indexedDB.databases()
  for(const [name,stores] of [['paperday-images',['images']],['paperday-meetings',['sessions','chunks']]]){
   if(!names.some(d=>d.name===name))continue
   const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open(name)
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
   })
   try{
    for(const store of stores){
     const keys=await request(db,store,false,s=>s.getAllKeys())
     for(const [index,id] of keys.entries()){
      progress(({images:'便签图片',sessions:'会议记录',chunks:'录制分片'})[store]+' '+(index+1)+' / '+keys.length)
      const old=await request(db,store,false,s=>s.get(id))
      const binary=store==='chunks'
      const sealed=binary?old.type==='application/x-paperday-v1':typeof old?.pd1==='string'
      if(sealed===encrypt)continue
      const next=binary?await media(encrypt,id,old):encrypt?encode(store,id,old):decode(store,id,old)
      await request(db,store,true,s=>s.put(next,id))
     }
    }
   }finally{db.close()}
  }
 }
 return {enabled,storage,encode,decode,media,chunks,migrate}
})()
