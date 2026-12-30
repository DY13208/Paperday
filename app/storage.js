const library=(()=>{
 const api=window.desktop,retention=30*86400000
 const flag=name=>localStorage.getItem(name)==='on'
 const auto=()=>localStorage.getItem('paperday-auto-copy')!=='off'
 const valid=data=>Array.isArray(data.tasks)&&Array.isArray(data.notes)&&
  data.tasks.every(t=>(t.priority===undefined||[0,1,2,3].includes(t.priority))&&(t.subtasks===undefined||Array.isArray(t.subtasks)&&t.subtasks.every(c=>typeof c.text==='string'&&typeof c.done==='boolean'))&&(!t.day||validDay(t.day))&&typeof t.text==='string'&&[0,1,2].includes(t.s)&&Number.isInteger(t.g)&&t.g>=0)&&
  data.notes.every(n=>RichNote.valid(n)&&typeof n.title==='string'&&typeof n.text==='string'&&[0,1,2,3].includes(n.color))
 const stamp=ts=>new Date(ts).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
 const copy=()=>JSON.stringify({tasks:db.tasks,notes:db.notes,categories:db.categories})
 async function exportCopy(){
  const raw=copy(),ids=RichNote.imageIds(db.notes)
  if(!ids.length)return raw
  return JSON.stringify({...JSON.parse(raw),images:await RichNote.exportImages(ids)})
 }
 let revision=0
 let lastDay=''
 function snapshot(){
  if(api&&!readFailure&&auto()){
   const version=++revision
   lastDay=dayKey(new Date())
   exportCopy().then(raw=>{if(version===revision&&auto())api.dailyCopy(raw)}).catch(()=>say('备份失败，无法读取便签图片'))
  }
 }
 function recycle(item,list){
  const index=list.indexOf(item)
  if(index<0)return
  const entry={kind:list===db.notes?'notes':'tasks',at:Date.now(),item,category:db.categories[item.g],index}
  db.bin??=[]
  db.bin.unshift(entry);list.splice(index,1)
  if(!save()){db.bin.shift();list.splice(index,0,item);return}
  editing=note=null;render()
  say('已移入回收站',()=>{
   if(!db.bin?.includes(entry))return
   db.bin.splice(db.bin.indexOf(entry),1)
   db[entry.kind].splice(index,0,item)
  })
 }
 async function cleanup(){
  const cutoff=Date.now()-retention
  if(db.bin?.some(x=>x.at<=cutoff)){db.bin=db.bin.filter(x=>x.at>cutoff);save()}
  try{
   for(const m of await meeting.trashed())if(m.deletedAt<=cutoff)await meeting.trashAction(m.id,false)
  }catch{console.warn('回收站清理未完成')}
 }
 function shell(title,icon){
  const box=calendarCard(null,title,icon)
  box.card.classList.add('assist-card','library-card')
  return box
 }
 function row(title,meta){
  const line=el('div','library-row'),text=el('div','grow')
  text.append(el('div','',title),el('small','',meta));line.append(text)
  return line
 }
 function restore(entry){
  const old=db
  const {kind,item,index,category}=entry
  const restored={...item}
  if(kind==='tasks'&&category){
   const g=db.categories.findIndex(c=>c.name===category.name)
   if(g<0){restored.g=db.categories.length;db={...db,categories:[...db.categories,category]}}
   else restored.g=g
  }
  const list=[...db[kind]]
  list.splice(index,0,restored)
  db={...db,[kind]:list,bin:db.bin.filter(x=>x!==entry)}
  if(!save()){db=old;throw Error()}
  if(kind==='tasks')taskBoard.reveal(restored)
 }
 function redraw(){
  if(tab===4)showCalendar()
  else if(!note)listing()
 }
 async function trash(){
  const {body,actions,close}=shell('回收站','trash-2')
  const info=el('div','hint','删除后保留 30 天。录音、录像在彻底删除前仍占用本机空间。')
  const list=el('div')
  body.append(info,list)
  actions.append(btn(null,'完成',()=>close(redraw),'apply',true))
  async function draw(){
   const entries=[...(db.bin||[])]
   try{
    for(const m of await meeting.trashed())entries.push({kind:'media',at:m.deletedAt,item:m})
   }catch{info.textContent='暂时无法读取会议记录'}
   entries.sort((a,b)=>b.at-a.at)
   list.replaceChildren()
   if(!entries.length)list.append(el('div','library-empty','回收站是空的'))
   for(const entry of entries){
    const {kind,at,item}=entry
    const label=({tasks:'待办',notes:'便签',media:'会议'})[kind]
    const line=row(item.title||item.text||item.name||'未命名',label+' · '+stamp(at)+' · 剩 '+Math.max(1,Math.ceil((at+retention-Date.now())/86400000))+' 天')
    const act=async recover=>{
     if(!recover&&!del.classList.contains('armed')){
      del.classList.add('armed');del.textContent='确认删除';del.title='再次点击将彻底删除'
      return
     }
     del.disabled=back.disabled=true
     try{
      if(kind==='media')await meeting.trashAction(item.id,recover)
      else if(recover)restore(entry)
      else{
       const old=db.bin
       db.bin=old.filter(x=>x!==entry)
       if(!save()){db.bin=old;throw Error()}
      }
      redraw();await draw()
     }catch{info.textContent='操作失败，请重试';del.disabled=back.disabled=false}
    }
    const back=btn('rotate-ccw','恢复',()=>act(true),'lib-button')
    const del=btn('trash-2','彻底删除',()=>act(false),'lib-button')
    line.append(back,del);list.append(line)
   }
  }
  await draw()
 }
 function toggle(label,on){
  const node=el('label','',label),input=el('input')
  input.type='checkbox';input.checked=on;node.append(input)
  return {node,input}
 }
 function merge(data){
  if(!valid(data))throw Error()
  const old=db
  const merged=mergeCategories(data)
  const tasks=merged.tasks.slice(db.tasks.length),notes=data.notes
  const unique=(items,existing,signature)=>{
   const known=new Map()
   for(const t of existing)known.set(signature(t),(known.get(signature(t))||0)+1)
   return items.filter(t=>{
    const k=signature(t),n=known.get(k)||0
    if(!n)return true
    known.set(k,n-1);return false
   })
  }
  const extra=unique(tasks,db.tasks,t=>JSON.stringify([t.text,t.g,t.day,t.time,t.repeat,t.subtasks?.map(c=>c.text)]))
  const more=unique(notes,db.notes,n=>JSON.stringify([n.title,n.text,n.rich])).map(n=>({...n,id:crypto.randomUUID(),desk:false}))
  db={...db,categories:merged.categories,tasks:db.tasks.concat(extra),notes:db.notes.concat(more)}
  if(!save()){db=old;throw Error()}
  redraw()
  return '已补回 '+extra.length+' 项待办、'+more.length+' 张便签'
 }
 async function backups(){
  const {body,actions,close}=shell('自动备份','history')
  const enabled=toggle('每天自动备份',auto())
  const info=el('div','hint','本地保留最近 30 个备份日及最新副本。包含待办、便签（含图片）和分类，不含回收站、密钥和录音录像。恢复时仅合并缺少的内容。')
  const list=el('div')
  body.append(enabled.node,info,list)
  actions.append(btn(null,'打开文件夹',async()=>{if(await api.storage('folder'))info.textContent='无法打开备份目录'},'',true),btn(null,'完成',()=>close(redraw),'apply',true))
  enabled.input.onchange=()=>{
   localStorage.setItem('paperday-auto-copy',enabled.input.checked?'on':'off')
   if(auto()){snapshot();setTimeout(draw,1550)}
  }
  async function draw(){
   try{
    const files=await api.storage('list')
    list.replaceChildren()
    if(!files.length)list.append(el('div','library-empty','暂无备份'))
    for(const entry of files){
     const line=row(entry.name==='latest.json'?'最新副本':entry.name.slice(0,10),stamp(entry.time))
     const recover=btn(null,'合并恢复',async()=>{
      if(!recover.classList.contains('armed')){recover.textContent='确认合并';recover.classList.add('armed');return}
      try{
       const data=JSON.parse(await api.storage('read',entry.name))
       if(!valid(data))throw Error()
       await RichNote.importImages(data)
       info.textContent=merge(data);body.scrollTop=0
      }
      catch{info.textContent='恢复失败，请检查备份文件或剩余空间'}
      recover.classList.remove('armed');recover.textContent='合并恢复'
     },'lib-button',true)
     line.append(recover);list.append(line)
    }
   }catch{info.textContent='无法读取本地备份'}
  }
  await draw()
 }
 async function settings(){
  const {body,actions,close}=shell('启动与提醒','alarm-clock')
  const start=toggle('登录系统时启动',false),pet=toggle('启动时收起为桌宠',flag('boot-pet')),sound=toggle('提醒时播放系统提示音',flag('alarm-sound'))
  const label=el('label','','稍后提醒（分钟）'),delay=el('input')
  delay.type='number';delay.min='1';delay.max='1440';delay.value=localStorage.getItem('alarm-delay')||'10';label.append(delay)
  const info=el('div','hint','稍后提醒可设为 1 至 1440 分钟。软件完全退出后，下次启动时补提醒。')
  body.append(start.node,pet.node,sound.node,label,info)
  start.input.disabled=true
  let enabled
  try{enabled=(await api.storage('login')).enabled;start.input.checked=enabled;start.input.disabled=false}
  catch{info.textContent='系统暂不支持自动启动'}
  actions.append(btn('check','保存设置',async()=>{
   if(!delay.value||!delay.checkValidity())return delay.reportValidity()
   try{
    if(enabled!==undefined&&start.input.checked!==enabled){
     const state=await api.storage('login',start.input.checked)
     if(state.enabled!==start.input.checked)throw Error()
    }
    localStorage.setItem('boot-pet',pet.input.checked?'on':'off')
    localStorage.setItem('alarm-sound',sound.input.checked?'on':'off')
    localStorage.setItem('alarm-delay',delay.value)
    close(()=>say('设置已保存'))
   }catch{info.textContent='系统未允许更改启动项，请检查登录项设置'}
  },'apply',true))
 }
 function init(){
  if(api){
   toolItems.splice(2,0,btn('alarm-clock','启动与提醒',settings,'',true))
   api.onBackupError(()=>say('自动备份失败，请检查磁盘空间'))
   if(readFailure)say('本机数据读取失败，请从数据管理中恢复备份')
   else if(flag('boot-pet'))window.petController.foldPreview()
   if(privateData.storage.getItem(key))snapshot()
  }
  cleanup()
  setInterval(()=>{cleanup();if(api&&auto()&&lastDay!==dayKey(new Date())&&privateData.storage.getItem(key))snapshot()},600000)
 }
 return {recycle,trash,backups,copy,exportCopy,snapshot,init,valid}
})()
