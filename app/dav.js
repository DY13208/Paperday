;window.paperDav=(()=>{
 const api=window.desktop
 if(!api)return
 const keys={
  tasks:['text','g','s','day','time','repeat','lead','monthDay','priority','subtasks','completedAt'],
  notes:['title','text','color','star','rich','look','updatedAt']
 }
 const kinds=Object.keys(keys)
 const check=ok=>{if(!ok)throw Error('同步文件格式错误，已停止合并')}
 const item=(kind,t,id)=>{
  const r={syncId:id}
  for(const k of keys[kind])if(t[k]!==undefined)r[k]=t[k]
  if(kind==='tasks'){
   check(!r.time||typeof r.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))
   check(!r.repeat||['monthly','weekly','daily','weekday'].includes(r.repeat))
   for(const k of ['lead','monthDay','completedAt'])check(!r[k]||Number.isFinite(r[k]))
   if(r.subtasks)r.subtasks=r.subtasks.map(c=>({text:c.text,done:c.done}))
  }else{
   if(r.look)r.look=paperLook(r.look)
   check(!r.updatedAt||Number.isFinite(r.updatedAt))
   r.star=!!r.star
  }
  return r
 }
 const digest=async value=>{
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
 }
 async function plan(res){
  if(readFailure)throw Error('请先恢复本机数据')
  const ids=new Set()
  let changed=false
  for(const t of [...db.tasks,...db.notes]){
   if(t.demo)continue
   if(!/^[0-9a-f-]{36}$/.test(t.syncId)||ids.has(t.syncId)){
    t.syncId=crypto.randomUUID();changed=true
   }
   ids.add(t.syncId)
  }
  if(changed&&!save())throw Error('无法保存同步标识')
  const snapshot=library.copy()
  let remote={tasks:[],notes:[],categories:[]}
  if(res.raw!==null){
   try{
    remote=JSON.parse(res.raw)
    check(remote?.format==='paperday-sync-v1'&&Array.isArray(remote.categories)&&library.valid(remote))
   }catch{check(false)}
  }
  let mapped
  try{mapped=mergeCategories(remote)}catch{check(false)}
  const {categories}=mapped
  remote.tasks=mapped.tasks.slice(db.tasks.length)
  const out={format:'paperday-sync-v1',categories,tasks:[],notes:[]}
  const refs=new Map(),base=db.dav?.id===res.id?db.dav.hashes:{},hashes={}
  let up=0,down=0,conflict=0
  const hash=t=>digest(t.g===undefined?t:{...t,g:categories[t.g].name})
  for(const kind of kinds){
   const incoming=new Map()
   for(const t of remote[kind]){
    check(typeof t.syncId==='string'&&/^[0-9a-f-]{36}$/.test(t.syncId)&&!incoming.has(t.syncId))
    incoming.set(t.syncId,item(kind,t,t.syncId))
   }
   for(const t of db[kind]){
    if(t.demo)continue
    const id=t.syncId
    refs.set(id,t)
    const local=item(kind,t,id),other=incoming.get(id)
    incoming.delete(id)
    if(!other){out[kind].push(local);up++;continue}
    const a=await hash(local),b=await hash(other)
    if(a===b){out[kind].push(local);continue}
    if(base?.[id]===a){out[kind].push(other);down++}
    else if(base?.[id]===b){out[kind].push(local);up++}
    else{
     conflict++;up++;down++
     out[kind].push(local,{...other,syncId:crypto.randomUUID()})
    }
   }
   for(const t of incoming.values()){out[kind].push(t);down++}
   for(const t of out[kind]){check(!hashes[t.syncId]);hashes[t.syncId]=await hash(t)}
  }
  const localIds=RichNote.imageIds(db.notes.filter(n=>!n.demo))
  const images=await RichNote.exportImages(localIds)
  for(const id of RichNote.imageIds(remote.notes)){
   const value=remote.images?.[id]
   check(typeof value==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/]+=*$/.test(value))
   check(!images[id]||images[id]===value)
   images[id]=value
  }
  out.images=images
  check(library.valid(out))
  const raw=JSON.stringify(out)
  const ensure=()=>{if(snapshot!==library.copy())throw Error('本机内容发生变化，请重新预览')}
  const write=res.upgrade||res.raw===null||up>0||categories.length>remote.categories.length
  return {up,down,conflict,write,async apply(config){
   ensure()
   if(write){
    const result=await api.dav('put',{...config,etag:res.etag,raw})
    if(result.error)throw Error(result.error)
   }
   await RichNote.importImages(out)
   ensure()
   const old=db,updated={...db,categories,dav:{id:res.id,hashes,at:Date.now()}}
   for(const kind of kinds){
    updated[kind]=out[kind].map(t=>{
     const source=refs.get(t.syncId)
     const row={...source}
     for(const k of keys[kind])delete row[k]
     Object.assign(row,t)
     if(kind==='notes')row.id??=crypto.randomUUID()
     else if(source?.day!==row.day||source?.time!==row.time||source?.lead!==row.lead){
      delete row.snooze;delete row.alerted;delete row.preAlerted
     }
     return row
    }).concat(db[kind].filter(t=>t.demo))
   }
   db=updated
   if(!save()){db=old;syncPapers();throw Error('本机保存失败，请检查可用空间')}
   go(tab)
  }}
 }
 async function open(){
  if(note||editing){say('请先退出编辑再同步');return}
  const {body,actions,card,close}=calendarCard(null,'WebDAV 同步','cloud')
  card.classList.add('assist-card','library-card','dav-card')
  const config=await api.dav('config')
  const field=(title,placeholder,type='text')=>{
   const label=el('label','',title),input=el('input')
   input.placeholder=placeholder;input.type=type;input.autocomplete='off'
   label.append(input);body.append(label);return input
  }
  const address=field('目录地址','https://…/dav/Paperday/','url')
  const user=field('账号','WebDAV 账号')
  const password=field('应用密码',config.address?'已保存，留空沿用':'服务商提供的应用密码','password')
  address.value=config.address||'';user.value=config.user||''
  const remember=field('记住网盘登录信息','','checkbox')
  remember.checked=!!config.address;remember.disabled=!config.available
  const security=el('div','dav-security')
  security.innerHTML=icons['lock-keyhole']
  security.append('端到端加密')
  body.append(security)
  const passphrase=field('同步密码','独立密码，至少 8 位','password')
  const repeat=field('确认密码','再次输入同步密码','password')
  repeat.parentElement.hidden=true
  const info=el('div','dav-info')
  info.setAttribute('role','status')
  const explain='同步待办、分类与便签（含图片）。各设备使用同一同步密码，仅在本机加解密，不保存同步密码。单端删除会被补回。'
  const initial=()=>{info.textContent=explain+(db.dav?.at?' 上次同步 '+new Date(db.dav.at).toLocaleString():'')}
  initial();body.append(info)
  const forget=btn(null,'清除登录信息',async()=>{
   const res=await api.dav('forget')
   if(res.error){info.textContent=res.error;return}
   remember.checked=false;password.value='';password.placeholder='应用密码';forget.hidden=true;reset()
  },'',true)
  forget.hidden=!config.address
  let pending,busy=false
  function reset(){pending=null;repeat.value='';repeat.parentElement.hidden=true;passphrase.disabled=false;submit.textContent='预览同步';initial()}
  body.oninput=e=>{if(e.target!==repeat)reset()}
  const submit=btn(null,'预览同步',async()=>{
   if(busy)return
   if(pending?.confirm&&repeat.value!==pending.passphrase){
    info.textContent='两次输入的同步密码不同，请检查后再确认。'
    repeat.focus();return
   }
   busy=true
   const applying=!!pending
   const data={address:address.value.trim(),user:user.value.trim(),password:password.value,remember:remember.checked,passphrase:pending?.passphrase??passphrase.value}
   const controls=[address,user,password,remember,passphrase,repeat,forget,submit]
   for(const c of controls)c.disabled=true
   const block=e=>{if(applying&&(e.key==='Escape'||e.type==='click')){e.preventDefault();e.stopPropagation()}}
   const shell=card.closest('.calendar-modal')
   shell.addEventListener('keydown',block,true)
   shell.addEventListener('click',block,true)
   info.textContent=pending?'正在同步…':'正在读取云端…'
   try{
    if(pending){
     await pending.apply(data)
     close(()=>say('同步完成，上传 '+pending.up+' 项，接收 '+pending.down+' 项'))
     return
    }
    if(config.address&&!data.remember){
     const deleted=await api.dav('forget')
     if(deleted.error)throw Error(deleted.error)
     forget.hidden=true
    }
    const result=await api.dav('get',data)
    if(result.error)throw Error(result.error)
    if(data.remember){forget.hidden=false;config.address=data.address}
    if(!card.isConnected)return
    pending=await plan(result)
    pending.passphrase=data.passphrase
    pending.confirm=result.raw===null||result.upgrade
    repeat.parentElement.hidden=!pending.confirm
    info.textContent='上传 '+pending.up+' 项 · 接收 '+pending.down+' 项'+(pending.conflict?' · '+pending.conflict+' 处冲突会保留两份':'')+(result.upgrade?'。确认后将旧明文文件替换为密文，网盘历史版本可能仍有明文。请牢记密码。':result.raw===null?'。确认后新建加密文件。密码遗忘后无法找回。':'。已在本机解密，确认后合并。')
    submit.textContent='确认同步'
   }catch(err){reset();info.textContent=err.message||'同步失败，请重试'}
   finally{
    shell.removeEventListener('keydown',block,true)
    shell.removeEventListener('click',block,true)
    busy=false
    for(const c of controls)c.disabled=false
    remember.disabled=!config.available
    if(pending?.confirm)repeat.focus({preventScroll:true})
    body.scrollTop=body.scrollHeight
   }
  },'apply',true)
  actions.append(forget,submit)
 }
 return {open}
})()
