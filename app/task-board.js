// The date view and the flat list share the same tasks and manual ordering.
const taskBoard=(()=>{
 const groups={
  today:['今天','sun','#4778c2'],late:['已逾期','alarm-clock','#cb5e58'],
  tomorrow:['明天','sunrise','#bd8035'],week:['未来七天','calendar-range','#488d83'],
  later:['更晚','calendar-days','#8374ba'],none:['未安排','inbox','#70829e']
 }
 const defaults=Object.keys(groups),prefs='paperday-task-view'
 let settings={}
 try{settings=JSON.parse(localStorage.getItem(prefs))||{}}catch{}
 const order=[...new Set([...(Array.isArray(settings.order)?settings.order:[]),...defaults])].filter(id=>defaults.includes(id))
 const folded=new Set(Array.isArray(settings.folded)?settings.folded:[])
 let grouped=settings.grouped!==false,sort=['priority','date'].includes(settings.sort)?settings.sort:'manual'
 const collapsed=new WeakSet(),searchFolded=new Set()
 let searchCollapsed=new WeakSet(),previousQuery=''
 let today=dayKey(new Date())
 const persist=()=>localStorage.setItem(prefs,JSON.stringify({grouped,order,sort,folded:[...folded]}))
 function bucket(t){
  if(!t.day)return 'none'
  if(t.day<today)return 'late'
  if(t.day===today)return 'today'
  const d=localDay(today)
  d.setDate(d.getDate()+1)
  if(t.day===dayKey(d))return 'tomorrow'
  d.setDate(d.getDate()+6)
  return t.day<=dayKey(d)?'week':'later'
 }
 function reveal(t){
  collapsed.delete(t)
  if(grouped&&folded.delete(bucket(t)))persist()
 }
 setInterval(()=>{
  const now=dayKey(new Date())
  if(today===now)return
  today=now
  if(tab===0)listing()
 },15000)
 function options(anchor){
  const items=[
   ['layers','日期分组',grouped,()=>grouped=true],['list','普通列表',!grouped,()=>grouped=false],
   ['grip-vertical','手动排序',sort==='manual',()=>sort='manual'],
   ['flag','优先级从高到低',sort==='priority',()=>sort='priority'],
   ['clock-3','日期从早到晚',sort==='date',()=>sort='date']
  ]
  popup(anchor,items.map(([icon,name,on,set])=>[icon,name,()=>{set();persist();listing();article.scrollTop=0;anchor.setAttribute('aria-pressed',String(grouped))}]))
  menu.className='board-options'
  Array.from(menu.children).forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(items[i][2]))
   if(items[i][2])b.insertAdjacentHTML('beforeend',icons.check)
  })
  menu.style.top=Math.min(parseFloat(menu.style.top),$('main').clientHeight-menu.offsetHeight-6)+'px'
  menu.style.left=Math.max(6,anchor.getBoundingClientRect().right-$('main').getBoundingClientRect().left-menu.offsetWidth)+'px'
 }
 function control(){
  const b=btn('sliders-horizontal','视图与排序',e=>options(e.currentTarget),'icon board-control')
  b.setAttribute('aria-pressed',String(grouped))
  return b
 }
 const ranks=['无','低','中','高']
 function details(t){
  const {body,actions,close,card}=calendarCard(null,'优先级与子任务','list-checks')
  card.classList.add('assist-card','task-details')
  let rank=t.priority||0
  const children=(t.subtasks||[]).map(item=>({...item}))
  const choices=el('div','rank-picker'),list=el('div','detail-list')
  function pick(n){
   rank=n
   for(const b of choices.children)b.setAttribute('aria-pressed',String(Number(b.dataset.rank)===rank))
  }
  for(const n of [3,2,1,0]){
   const b=btn(n?'flag':'minus',ranks[n],()=>pick(n),'',true)
   b.dataset.rank=n
   choices.append(b)
  }
  pick(rank)
  const title=el('strong','detail-label')
  function count(){title.textContent='子任务  '+children.filter(c=>c.done).length+' / '+children.length}
  function draw(){
   list.replaceChildren()
   count()
   children.forEach((item,i)=>{
    const line=el('div','detail-line'),input=el('input')
    input.value=item.text;input.maxLength=240;input.setAttribute('aria-label','子任务 '+(i+1))
    input.oninput=()=>item.text=input.value
    const check=btn(null,'切换子任务状态',()=>{item.done=!item.done;sync();count()},'box')
    function sync(){check.innerHTML=item.done?icons.check:'';check.setAttribute('aria-pressed',String(item.done))}
    sync()
    line.append(check,input,btn('x','移除子任务',()=>{children.splice(i,1);draw()},'icon'))
    list.append(line)
   })
  }
  const entry=el('div','detail-line new-sub'),input=el('input')
  input.maxLength=240;input.placeholder='添加子任务，回车继续';input.setAttribute('aria-label','新子任务')
  function add(){
   if(input.value.trim())children.push({text:input.value.trim(),done:false})
   input.value='';draw();input.focus();body.scrollTop=body.scrollHeight
  }
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add()}}
  entry.append(input,btn('plus','添加子任务',add,'icon'))
  body.append(el('div','detail-subject',t.text),choices,title,list,entry)
  draw()
  actions.append(btn(null,'取消',()=>close(),'',true),btn('check','保存详情',()=>{
   if(input.value.trim())add()
   if(!db.tasks.includes(t))return close()
   t.priority=rank
   t.subtasks=children.map(c=>({...c,text:c.text.trim()})).filter(c=>c.text)
   delete t.demo;collapsed.delete(t)
   save();close(()=>listing())
  },'apply',true))
 }
 // A drag can either reorder the source list or move to an explicit date.
 let picker,tip,over,monthTimer,monthButton
 function clearTarget(){
  over?.classList.remove('move-date-target')
  over=null
  clearTimeout(monthTimer);monthButton=null
 }
 function stopDates(){
  clearTarget();picker?.remove();tip?.remove();picker=tip=null
  $('main').classList.remove('date-drag')
 }
 function startDates(){
  const main=$('main')
  main.classList.add('date-drag')
  tip=el('div','move-tip','拖到日期组，或移到「日历」选日期')
  main.append(tip)
 }
 function moveDate(t,key){
  if(!db.tasks.includes(t)||t.day===key)return
  if(key&&t.repeat==='weekday'&&[0,6].includes(localDay(key).getDay()))return say('工作日重复任务只能安排在周一至周五')
  if(!key&&(t.time||t.repeat)){
   const {body,actions,close}=calendarCard(null,'移到未安排','calendar-days')
   body.append(el('div','batch-warning','取消日期也会移除这项任务的提醒和重复周期。'))
   actions.append(btn(null,'取消',()=>close(),'',true),btn(null,'确认移除',()=>close(apply),'apply',true))
  }else apply()
  function apply(){
   if(!db.tasks.includes(t))return
   const before={...t}
   const undo=()=>{
    for(const name of ['day','time','repeat','lead','monthDay','snooze','alerted','preAlerted','demo']){
     if(Object.hasOwn(before,name))t[name]=before[name];else delete t[name]
    }
    reveal(t)
   }
   applyAlarm(t,{...t,day:key,monthDay:undefined})
   delete t.demo
   if(!save()){undo();window.workday?.sync();return}
   reveal(t);listing()
   const target=[...article.querySelectorAll('.task-unit')].find(n=>n.task===t)
   target?.scrollIntoView({block:'nearest'})
   say(key?'已移至 '+formatDay(key):'已移至未安排',undo)
  }
 }
 function openMonth(month){
  if(!picker){
   picker=el('div','move-calendar')
   calTheme(picker)
   $('main').append(picker)
   const nav=$('nav')
   picker.style.top=nav.offsetTop+nav.offsetHeight+5+'px'
  }
  picker.month=month
  picker.replaceChildren(monthGrid(month,()=>{},moving.task.day,false))
 }
 function dateTarget(node){
  const task=moving?.task
  if(!task)return
  const nav=node.closest('nav button[data-tab="4"]')
  if(nav){
   if(!picker)openMonth(startMonth(new Date()))
   return {node:nav,pick:true,label:'拖到日期上松手 · 悬停箭头切换月份'}
  }
  if(picker){
   const button=node.closest('.cal-navbar button')
   if(button&&picker.contains(button)){
    if(monthButton!==button){
     clearTarget();monthButton=button
     monthTimer=setTimeout(()=>{
      if(!picker||monthButton!==button)return
      const m=picker.month
      const next=button.title==='今天'?startMonth(new Date()):new Date(m.getFullYear(),m.getMonth()+(button.title==='上个月'?-1:1),1)
      if(next.getFullYear()>=1000&&next.getFullYear()<=9999)openMonth(next)
     },650)
    }
    return {node:button,wait:true,label:'悬停切换月份'}
   }
   const cell=node.closest('.cal-cell[data-day]')
   if(cell&&picker.contains(cell))return {node:cell,key:cell.dataset.day}
   if(node.closest('nav')){picker.remove();picker=null}
   return
  }
  const section=node.closest('.task-bucket')
  if(!section||section.contains(moving.node))return
  const unit=node.closest('.task-unit')
  const key=unit?.task.day||section.querySelector('.task-unit')?.task.day
  return {node:unit||section.querySelector('.bucket-title'),key}
 }
 document.addEventListener('dragover',e=>{
  if(!moving?.task)return
  const target=dateTarget(e.target)
  if(!target){
   clearTarget()
   tip.textContent=picker?'拖到日期上松手 · 移回待办标签退出':'拖到日期组，或移到「日历」选日期'
   return
  }
  e.preventDefault();e.stopPropagation()
  e.dataTransfer.dropEffect=target.wait?'none':'move'
  if(!target.wait){
   if(over!==target.node){
    clearTarget();over=target.node;over.classList.add('move-date-target')
   }
   if(monthButton){clearTimeout(monthTimer);monthButton=null}
  }
  highlight?.classList.remove('drop-up','drop-down');highlight=null
  tip.textContent=target.label||(target.key?'移至 '+formatDay(target.key):'移到未安排')
 },true)
 document.addEventListener('drop',e=>{
  if(!moving?.task)return
  const target=dateTarget(e.target)
  if(!target)return
  const task=moving.task
  e.preventDefault();e.stopPropagation()
  resetDrag()
  if(target.pick)chooseDay(task.day,task.text,key=>moveDate(task,key))
  else if(!target.wait)moveDate(task,target.key)
 },true)
 document.addEventListener('dragend',()=>{if(moving)resetDrag()},true)

 let moving,highlight
 function resetDrag(){
  stopDates()
  moving?.node.classList.remove('moving')
  highlight?.classList.remove('drop-up','drop-down')
  moving=highlight=null
 }
 function reorder(items,from,to,section){
  const target=items.slice()
  target.splice(to,0,target.splice(from,1)[0])
  if(section){
   order.splice(0,order.length,...target)
   persist()
  }else{
   // Replace only visible slots so filtered-out tasks stay where they were.
   const visible=new Set(items)
   let i=0
   db.tasks=db.tasks.map(t=>visible.has(t)?target[i++]:t)
   save()
  }
  listing()
 }
 function draggable(node,handle,items,index,section=false,sortable=true){
  handle.draggable=true
  if(!section)handle.title=sortable?'拖到日期组或日历改期，组内拖动排序':'拖到日期组或日历改期'
  const start=e=>{
   if(section&&e.target!==handle)return
   e.stopPropagation()
   moving={node,items,index,task:section?null:items[index]}
   if(!section)startDates()
   e.dataTransfer.effectAllowed='move'
   e.dataTransfer.setData('text/plain','')
   node.classList.add('moving')
  }
  handle.ondragstart=start
  handle.ondragend=resetDrag
  handle.onkeydown=e=>{
   if(!sortable||!e.altKey||!['ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault()
   const before=items[index]
   let to=index+(e.key==='ArrowUp'?-1:1)
   if(section)while(to>=0&&to<items.length&&![...article.querySelectorAll('.bucket-title')].some(b=>b.itemRef===items[to]))to+=Math.sign(to-index)
   if(to<0||to>=items.length)return
   reorder(items,index,to,section)
   const targets=section?article.querySelectorAll('.bucket-title'):article.querySelectorAll('.drag-task')
   const found=[...targets].find(b=>b.itemRef===before)
   found?.focus()
  }
  handle.itemRef=items[index]
  node.ondragover=e=>{
   if(!sortable||!moving||moving.items!==items||moving.index===index)return
   e.preventDefault();e.stopPropagation()
   if(highlight!==node){
    highlight?.classList.remove('drop-up','drop-down')
    highlight=node
    node.classList.add(index<moving.index?'drop-up':'drop-down')
   }
  }
  node.ondrop=e=>{
   if(!sortable||!moving||moving.items!==items)return
   e.preventDefault();e.stopPropagation()
   const from=moving.index
   resetDrag()
   if(from!==index)reorder(items,from,index,section)
  }
 }
 function bundle(t,i,items){
  if(taskBatch.active)return taskBatch.row(t)
  const wrap=el('div','task-unit'),row=taskRow(t)
  wrap.task=t
  wrap.append(row)
  const text=row.querySelector('.grow')
  if(tab===0&&grouped&&['today','tomorrow'].includes(bucket(t))){
   const stamp=text.querySelector('.task-date')
   if(stamp){
    const meta=[alarmSummary(t),t.snooze&&!t.alerted?'稍后提醒':''].filter(Boolean).join(' · ')
    if(meta)stamp.textContent=meta
    else stamp.remove()
   }
  }
  if(t.priority){
   const flag=el('span','priority-flag')
   flag.innerHTML=icons.flag.trim();flag.dataset.rank=t.priority
   flag.title=ranks[t.priority]+'优先级'
   text.prepend(flag)
  }
  if(tab===0){
   const grip=btn('grip-vertical','拖动排序',()=>{},'drag-task')
   row.append(grip)
   draggable(wrap,grip,items,i,false,sort==='manual')
   text.draggable=true
   text.ondragstart=grip.ondragstart
  }
  if(!t.subtasks?.length)return wrap
  const panel=el('div','child-items'),hidden=query?searchCollapsed:collapsed
  const toggle=btn('chevron-down','展开或收起子任务',()=>{
   if(hidden.has(t))hidden.delete(t);else hidden.add(t)
   sync()
  },'child-toggle')
  const count=el('span'),meter=el('i')
  toggle.append(count,meter)
  function sync(){
   const n=t.subtasks.filter(c=>c.done).length
   count.textContent=n+' / '+t.subtasks.length
   meter.style.setProperty('--progress',100*n/t.subtasks.length+'%')
   panel.hidden=hidden.has(t)
   toggle.setAttribute('aria-expanded',String(!panel.hidden))
  }
  for(const c of t.subtasks){
   const b=btn(null,c.text,()=>{
    c.done=!c.done;delete t.demo
    update();sync();save()
   },'child-task')
   const box=el('span','box')
   b.append(box,el('span','',c.text))
   function update(){box.innerHTML=c.done?icons.check:'';b.setAttribute('aria-pressed',String(c.done))}
   update();panel.append(b)
  }
  sync()
  const strip=el('div','child-strip')
  strip.append(toggle,btn('square-pen','编辑子任务',()=>details(t),'child-edit'))
  wrap.append(strip,panel)
  return wrap
 }
 function renderTasks(tasks){
  today=dayKey(new Date())
  if(previousQuery!==query){previousQuery=query;searchFolded.clear();searchCollapsed=new WeakSet()}
  const hidden=query?searchFolded:folded
  const when=t=>(t.day||'9999-99-99')+(t.time||'99:99')
  if(tab===0){
   if(sort==='priority')tasks.sort((a,b)=>(b.priority||0)-(a.priority||0))
   if(sort==='date')tasks.sort((a,b)=>when(a).localeCompare(when(b)))
  }
  if(tab!==0||!grouped){article.append(...tasks.map(bundle));return}
  for(const id of order){
   const items=tasks.filter(t=>bucket(t)===id)
   if(!items.length)continue
   const [name,icon,color]=groups[id],section=el('div','task-bucket'),content=el('div','bucket-items')
   section.dataset.bucket=id
   section.style.setProperty('--bucket',color)
   const head=btn(icon,name,()=>{
    if(content.hidden)hidden.delete(id);else hidden.add(id)
    if(!query)persist()
    sync()
   },'bucket-title',true)
   head.append(el('small','',String(items.length)))
   head.insertAdjacentHTML('beforeend',icons['chevron-down'])
   function sync(){
    content.hidden=hidden.has(id)
    head.setAttribute('aria-expanded',String(!content.hidden))
   }
   if(taskBatch.active){
    head.onclick=()=>taskBatch.group(items)
    head.lastElementChild.remove()
    head.title='选择或取消整组'
   }else sync()
   content.append(...items.map(bundle))
   section.append(head,content)
   if(!taskBatch.active)draggable(section,head,order,order.indexOf(id),true)
   article.append(section)
  }
 }
 return {control,details,renderTasks,reveal}
})()

