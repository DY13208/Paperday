// Selection refers to the current filtered task objects, never list indices.
const taskBatch=(()=>{
 let active=false,anchor=null,toolbar,dock,mark,count,origin
 const chosen=new Set()
 const rows=()=>Array.from(article.querySelectorAll('.batch-task'))
 const control=()=>btn(null,'多选',begin,'batch-start',true)
 function begin(e){
  if(!article.querySelector('.task-unit'))return say('当前没有可选任务')
  if(editing)return say('请先保存或取消正在编辑的任务')
  origin=e.currentTarget
  hideMenu();toast.hidden=true
  active=true
  $('main').classList.add('batch-mode')
  toolbar=el('div','batch-toolbar')
  dock=el('div','batch-dock')
  count=el('strong','grow')
  count.setAttribute('aria-live','polite')
  mark=btn(null,'全选',()=>group(rows().map(r=>r.task)),'',true)
  toolbar.append(mark,count,btn(null,'取消多选',cancel,'batch-cancel'))
  toolbar.lastChild.textContent='取消'
  const status=tab===2?0:2
  dock.append(btn(status?'circle-check':'rotate-ccw',status?'完成':'恢复',()=>commit('status',status),'',true),
   btn('layers','分类',category,'',true),
   btn('calendar-days','日期',date,'',true),
   btn('trash-2','删除',()=>confirm('批量删除','删除后可在回收站恢复，保留 30 天。','移入回收站',()=>commit('trash')),'danger',true))
  bar.before(toolbar);footer.before(dock)
  listing()
  mark.focus({preventScroll:true})
 }
 function reset(){
  if(!active)return
  active=false;anchor=null;chosen.clear()
  $('main').classList.remove('batch-mode')
  toolbar.remove();dock.remove()
 }
 function cancel(){
  hideMenu();reset();listing();origin?.focus({preventScroll:true})
 }
 function row(t){
  const b=btn(null,t.text,e=>{
   const all=rows().map(r=>r.task)
   const a=all.indexOf(anchor),z=all.indexOf(t),on=!chosen.has(t)
   for(const item of e.shiftKey&&a>=0?all.slice(Math.min(a,z),Math.max(a,z)+1):[t]){
    if(on)chosen.add(item);else chosen.delete(item)
   }
   anchor=t;sync()
  },'task-unit batch-task')
  b.task=t
  b.setAttribute('role','checkbox')
  const box=el('span','box'),text=el('span','grow',t.text)
  const sub=(t.subtasks||[]).find(c=>query&&c.text.toLowerCase().includes(query.toLowerCase()))
  const detail=[t.day&&formatDay(t.day),alarmSummary(t),sub?.text|| (t.subtasks?.length?t.subtasks.length+' 个子任务':'')].filter(Boolean).join(' · ')
  if(detail)text.append(el('small','',detail))
  const c=db.categories[t.g],tag=el('span','tag category-tone tone-'+c.tone)
  tag.innerHTML=icons[c.icon];tag.append(el('span','',c.name))
  b.append(box,text,tag)
  return b
 }
 function sync(){
  if(!active)return
  const all=rows(),available=new Set(all.map(b=>b.task))
  for(const t of chosen)if(!available.has(t))chosen.delete(t)
  for(const b of all){
   const checked=chosen.has(b.task)
   if(b.getAttribute('aria-checked')===String(checked))continue
   b.setAttribute('aria-checked',String(checked))
   b.firstChild.innerHTML=checked?icons.check:''
  }
  for(const bucket of article.querySelectorAll('.task-bucket')){
   const head=bucket.querySelector('.bucket-title')
   const checked=!bucket.querySelector('.batch-task[aria-checked=false]')
   head.dataset.action=checked?'取消整组':'选择整组'
   head.setAttribute('aria-pressed',String(checked))
   head.title=head.dataset.action
  }
  count.textContent='已选 '+chosen.size+' / '+all.length+' 项'
  mark.textContent=chosen.size&&chosen.size===all.length?'取消全选':'全选'
  mark.setAttribute('aria-label',mark.title=mark.textContent)
  for(const b of dock.children)b.disabled=!chosen.size
 }
 function group(items){
  const clear=items.every(t=>chosen.has(t))
  for(const t of items)if(clear)chosen.delete(t);else chosen.add(t)
  anchor=null;sync()
 }
 function keys(e){
  if(!active||!menu.hidden)return false
  if(e.key==='Escape'){e.preventDefault();cancel();return true}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='a'){
   e.preventDefault()
   for(const b of rows())chosen.add(b.task)
   sync();return true
  }
  return false
 }
 function category(e){
  const groups=new Set(Array.from(chosen,t=>t.g))
  pickCategory(e.currentTarget,groups.size===1?[...groups][0]:-1,g=>commit('category',g),false,true)
 }
 function confirm(title,message,action,run){
  const {body,actions,close}=calendarCard(null,title,'trash-2')
  body.append(el('div','batch-warning','已选择 '+chosen.size+' 项。'+message))
  actions.append(btn(null,'取消',()=>close(),'',true),btn(null,action,()=>close(run),'apply',true))
 }
 function date(){
  const current=[...chosen].find(t=>t.day)?.day
  chooseDay(current,'调整 '+chosen.size+' 项任务 · 保留提醒时间和重复周期',key=>{
   if(!active)return
   if(!key&&[...chosen].some(t=>t.time||t.repeat)){
    confirm('取消日期','关联的定时提醒和重复周期也会移除。','确认移除',()=>commit('date',key))
   }else commit('date',key)
  })
 }
 function commit(kind,value){
  if(!active)return
  const items=db.tasks.filter(t=>chosen.has(t)&&t.s===tab)
  if(!items.length||items.length!==chosen.size){listing();return say('任务已变化，请重新选择')}
  if(kind==='date'&&value&&[0,6].includes(localDay(value).getDay())&&items.some(t=>t.repeat==='weekday'))return say('包含工作日重复任务，请选择周一至周五')
  const undos=[]
  const undo=()=>{for(const restore of undos.slice().reverse())restore()}
  let label
  if(kind==='trash'){
   label='已移入回收站'
   const at=Date.now(),entries=[]
   db.tasks.forEach((item,index)=>{
    if(chosen.has(item))entries.push({kind:'tasks',at,item,index,category:db.categories[item.g]})
   })
   db.bin=[...entries,...(db.bin||[])]
   db.tasks=db.tasks.filter(t=>!chosen.has(t))
   undos.push(()=>{
    const remaining=new Set(db.bin)
    for(const entry of entries)if(remaining.delete(entry))db.tasks.splice(entry.index,0,entry.item)
    db.bin=[...remaining]
   })
  }else if(kind==='status'){
   label=value?'已完成':'已恢复'
   for(const t of items.slice().reverse())undos.push(changeStatus(t,value))
  }else{
   label=kind==='date'?(value?'已改期':'已取消日期'):'已更改分类'
   const keys=kind==='date'?['demo','day','time','repeat','lead','monthDay','preAlerted','alerted','snooze']:['demo','g']
   for(const t of items){
    const before={...t}
    undos.push(()=>{for(const k of keys)if(Object.hasOwn(before,k))t[k]=before[k];else delete t[k]})
    delete t.demo
    if(kind==='category')t.g=value
    else {applyAlarm(t,{...t,day:value,monthDay:undefined});taskBoard.reveal(t)}
   }
  }
  if(!save()){undo();window.workday?.sync();return}
  render();say(label+' '+items.length+' 项',undo)
 }
 return {get active(){return active},control,reset,row,sync,group,keys}
})()
