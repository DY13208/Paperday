const $=s=>document.querySelector(s), el=(tag,cls='',txt='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e}
function btn(icon,label,fn,cls='icon',show=false){
 const b=el('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label)
 if(icon)b.innerHTML=icons[icon]
 if(show)b.append(label)
 b.onclick=fn;return b
}
const key='paperday-v1', labels=['待办','暂缓','已完成','便签','日历'],symbols=['list-checks','clock-3','circle-check','sticky-note','calendar-days'],papers=['#deebfe','#fceec9','#d8efe2','#f7dfe5']
const article=$('article'),bar=$('#bar'),footer=$('footer'),menu=$('#menu'),toast=$('#toast')
const sample={tasks:['整理本周的项目计划','给阳台的绿植浇水','读完手边的书，记两句摘抄','下班路上买牛奶和面包','整理桌面'].map((text,i)=>({demo:true,text,g:[0,1,2,1,0][i],s:i===4?2:0})),notes:[{demo:true,title:'周末去湖边',text:'带上相机和野餐垫，沿湖走走。\n如果天气好，就等一场日落。',color:0,star:true}]}
let db,readFailure=false
try{
 db=JSON.parse(privateData.storage.getItem(key)||'null')||sample
 if(!Array.isArray(db.tasks)||!Array.isArray(db.notes))throw Error()
}catch{
 db={tasks:[],notes:[]};readFailure=true
}
db.categories??=baseCategories()
let taskFilter=-1
let tab=0,editing=null,note=null,group=0,draft='',query='',searching=false,timer,pinned=false
function say(text,undo){
 clearTimeout(timer);toast.hidden=false;toast.replaceChildren(text)
 if(undo)toast.append(btn(null,'撤销',()=>{undo();toast.hidden=true;save();render()},'',true))
 timer=setTimeout(()=>toast.hidden=true,4500)
}
function save(source,point){
 for(const n of db.notes)if(!n.id)n.id=crypto.randomUUID()
 syncPapers(source,point)
 try{
  if(readFailure){
   const previous=privateData.storage.getItem(key)
   if(previous)privateData.storage.setItem(key+'-unreadable-'+Date.now(),previous)
   readFailure=false
  }
  privateData.storage.setItem(key,JSON.stringify(db))
 }catch{say('保存失败，请导出备份');return false}
 window.workday?.sync();window.petController?.refresh()
 library.snapshot()
 queueMicrotask(()=>window.taskAssistant?.check())
 return true
}

let categoryOwner
function hideMenu(){
 if(menu.classList.contains('tool-menu'))quick.setAttribute('aria-expanded','false')
 menu.hidden=true
 categoryOwner?.setAttribute('aria-expanded','false')
 categoryOwner=null
}
function popup(anchor,items){
 hideMenu()
 menu.className=''
 menu.removeAttribute('role')
 menu.removeAttribute('aria-label')
 menu.onkeydown=null
 menu.replaceChildren(...items.map(([icon,t,fn,c])=>btn(icon,t,()=>{menu.hidden=true;fn()},c||'',true)))
 menu.hidden=false
 const r=anchor.getBoundingClientRect(),p=$('main').getBoundingClientRect()
 menu.style.left=Math.max(6,Math.min(r.right-p.left-menu.offsetWidth,p.width-menu.offsetWidth-8))+'px'
 menu.style.top=Math.max(6,(r.bottom+menu.offsetHeight>p.bottom-8?r.top-menu.offsetHeight-4:r.bottom+4)-p.top)+'px'
}
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!categoryOwner?.contains(e.target)&&!quick.contains(e.target))hideMenu()})
article.onscroll=hideMenu
window.onresize=hideMenu
async function backup(){
 if(window.desktop&&!confirm('导出的 JSON 包含明文待办、便签和图片。确定导出到本机吗？'))return
 let raw;try{raw=await library.exportCopy()}catch{return say('无法读取便签图片，请检查存储')}
 const a=el('a');a.download='Paperday-'+new Date().toISOString().slice(0,10)+'.json'
 a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('#file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 try{
 if(file.size>128*1024*1024)return say('备份超过 128 MB')
 const raw=await file.text(),data=JSON.parse(raw)
 if(data?.format==='paperday-backup-encrypted-v1'||/\.paperday$/i.test(file.name)){
  if(!window.desktop)return say('请使用桌面版打开加密备份')
  return portableBackup(raw)
 }
 await mergeBackup(data)
 }catch{say('无法读取这份备份')}
}
async function mergeBackup(data){
 if(!library.valid(data))throw Error('备份格式错误')
 const old=db
 mergeCategories(data)
 await RichNote.importImages(data)
 if(old!==db)throw Error('本机内容发生变化，请重新导入')
 db={...db,...mergeCategories(data),notes:old.notes.concat(data.notes.map(n=>({...n,id:crypto.randomUUID(),desk:false})))}
 if(!save()){db=old;syncPapers();throw Error('本机保存失败，请检查可用空间')}
 go(0);say('已合并导入',()=>{db=old;editing=note=null})
}
function clearDemo(){
 const old=db
 db={...db,tasks:db.tasks.filter(t=>!t.demo),notes:db.notes.filter(n=>!n.demo)}
 save();go(0);say('已清除示例',()=>{db=old;note=editing=null})
}
const tools=$('#tools')
const quick=btn('settings','工具菜单',()=>showTools(quick.getAttribute('aria-expanded')!=='true'))
quick.setAttribute('aria-controls','menu')
quick.setAttribute('aria-expanded','false')
quick.setAttribute('aria-haspopup','menu')
tools.append(quick)
const toolItems=[]
function showTools(open,data=false){
 if(!open){hideMenu();return}
 const back=()=>showTools(true)
 const entries=data?[
  btn('arrow-left','返回工具菜单',back,'tool-back',true),
  btn('trash-2','回收站',library.trash,'',true),
  ...(window.desktop?[btn('cloud','WebDAV 同步',paperDav.open,'',true),btn('history','自动备份',library.backups,'',true)]:[]),
  ...(window.desktop?[btn('lock-keyhole','导出加密备份',()=>portableBackup(),'',true)]:[]),
  btn('download',window.desktop?'导出明文 JSON':'导出备份',backup,'',true),
  btn('upload','合并导入',()=>$('#file').click(),'',true),
  ...([...db.tasks,...db.notes].some(t=>t.demo)?[btn('trash-2','清除示例',clearDemo,'danger',true)]:[])
 ]:toolItems
 hideMenu()
 menu.className='tool-menu'
 menu.setAttribute('role','menu')
 menu.setAttribute('aria-label',data?'数据管理':'工具选项')
 for(const item of entries){
  item.setAttribute('role','menuitem')
  if(!item.dataset.wired){
   const run=item.onclick
   item.onclick=e=>{hideMenu();quick.focus({preventScroll:true});run(e)}
   item.dataset.wired='true'
  }
 }
 menu.replaceChildren(...entries)
 quick.setAttribute('aria-expanded','true')
 menu.hidden=false
 const r=quick.getBoundingClientRect(),p=$('main').getBoundingClientRect()
 menu.style.transformOrigin='top right'
 menu.style.left=Math.max(12,Math.min(r.right-p.left-menu.offsetWidth+24,p.width-menu.offsetWidth-16))+'px'
 menu.style.top=r.bottom-p.top+6+'px'
 entries[0].focus({preventScroll:true})
 menu.onkeydown=e=>{
  const i=entries.indexOf(document.activeElement)
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault()
   entries[(i+(e.key==='ArrowDown'?1:-1)+entries.length)%entries.length].focus()
  }
  if(e.key==='Escape'||e.key==='Tab'){
   e.stopPropagation()
   if(data&&e.key==='Escape')back()
   else {hideMenu();quick.focus({preventScroll:true})}
  }
 }
}
const manage=btn('settings-2','数据管理',()=>showTools(true,true),'manage-data',true)
toolItems.push(manage)
if(window.desktop){
 document.body.className='native'
 desktop.onPin(value=>{
  if(value===pinned)return
  pinned=value
  const b=tools.querySelector('.lucide-pin').parentNode
  b.classList.toggle('on',pinned)
  b.title=pinned?'取消置顶':'窗口置顶'
  b.setAttribute('aria-label',b.title)
  say('系统未能切换置顶状态，请重试')
 })
 tools.append(btn('pin','窗口置顶',e=>{pinned=!pinned;desktop.control(pinned?'pin':'free');e.currentTarget.classList.toggle('on',pinned);e.currentTarget.setAttribute('aria-label',pinned?'取消置顶':'窗口置顶');e.currentTarget.title=pinned?'取消置顶':'窗口置顶'}),btn('minus','最小化到托盘',()=>desktop.control('min')),btn('x','收起为桌面宠物',()=>desktop.control('close')))
}
function go(i){if(i===4&&tab!==4)calendarMonth=startMonth(new Date());toast.hidden=true;tab=i;editing=note=null;query='';searching=false;render();article.scrollTop=0}
function remove(item,list){library.recycle(item,list)}
function move(t,s){
 const undo=changeStatus(t,s);editing=null;save();render()
 say(['已移回待办','已暂缓','已完成'][s],undo)
}
function category(g,change){
 const c=db.categories[g]
 const b=btn(c.icon,c.name,e=>pickCategory(e.currentTarget,g,change),'tag category-tone tone-'+c.tone)
 b.append(el('span','',c.name));return b
}
function taskRow(t){
 const row=el('div','row'+(t.s===2?' done':''))
 const edit=()=>{editing=t;editLanguage.reset();editBuffer=t.text;editDay=t.day;editAlarmData={...t};editGroup=t.g;compose()}
 row.append(btn(t.s===2?'check':null,t.s===2?'恢复待办':'标记完成',()=>move(t,t.s===2?0:2),'box'),
 btn(null,t.text,edit,'grow',true),
 category(t.g,g=>{t.g=g;save();listing();if(editing===t){editGroup=g;compose()}}),
 btn('ellipsis','更多操作',e=>popup(e.currentTarget,[['pencil','编辑',edit],...(t.s===0?[['target','番茄专注',()=>workday.open(t)],...(window.desktop?[['sparkles','AI 拆解任务',()=>paperAI.split(t)]]:[])]:[]),t.s===0?['clock-3','暂缓',()=>move(t,1)]:['rotate-ccw','恢复待办',()=>move(t,0)],['calendar-days',t.day?'更改日期':'安排日期',()=>scheduleTask(t)],['list-checks','优先级与子任务',()=>taskBoard.details(t)],...(t.s===2?[]:[['alarm-clock','提醒与重复',()=>editAlarm(t)]]),['trash-2','删除',()=>remove(t,db.tasks),'danger']])))
 if(t.recording){
  const attachment=btn('headphones','回放会议记录',()=>meeting.open(t.recording),'icon replay-task')
  row.insertBefore(attachment,row.querySelector('.tag'))
 }
 if(t.day){
  const meta=[formatDay(t.day),alarmSummary(t),t.snooze&&!t.alerted&&t.s===0?'稍后提醒':''].filter(Boolean)
  row.querySelector('.grow').append(el('small','task-date',meta.join(' · ')))
 }
 return row
}
function noteToTask(n,remote=false){
 const lines=n.text.split('\n').map(s=>s.trim()).filter(s=>s&&s!=='[图片]'&&!/^[☑☐]$/.test(s))
 const text=n.title.trim()||(lines[0]?.match(/^[☑☐]/)?'便签清单':lines.shift())
 const notify=msg=>{
  if(remote&&window.desktop)desktop.paperFeedback(n.id,msg)
  else if(remote)floats.get(n.id)?.feedback(msg)
  else if(note===n)article.querySelector('.edit')?.editor.feedback(msg)
  else say(msg)
 }
 if(!text)return notify('请添加便签标题或文字内容')
 const subtasks=lines.map(line=>({text:line.replace(/^[☑☐]\s*/,''),done:line.startsWith('☑')}))
 if(text.length>500||subtasks.some(c=>c.text.length>240))return notify('内容过长，请拆分较长的段落')
 const t={text:text.replace(/^[☑☐]\s*/,''),subtasks,g:taskFilter>=0?taskFilter:group,s:0}
 if(!t.text)return notify('请添加便签标题')
 db.tasks.unshift(t)
 if(!save()){db.tasks.shift();return notify('未能保存待办')}
 taskBoard.reveal(t)
 if(tab===0)listing()
 notify('已添加待办 · '+db.categories[t.g].name)
}
function createNote(){
 const n={title:'',text:'',color:0,star:false}
 db.notes.unshift(n);save();openNote(n)
}
function openNote(n){toast.hidden=true;note=n;editing=null;render();article.scrollTop=0;if(!n.title)article.querySelector('input').focus()}
function noteRow(n){
 const card=el('div','note'+(note?' edit':'')),line=el('div','line')
 paintPaper(card,n)
 const star=btn('star',n.star?'取消收藏':'收藏',()=>{n.star=!n.star;save();if(note)star.classList.toggle('on',n.star);else listing()},'icon'+(n.star?' on':''))
 if(note){
 const title=el('input','grow')
 title.placeholder='便签标题';title.setAttribute('aria-label','便签标题');title.value=n.title;title.maxLength=120
 title.oninput=()=>{delete n.demo;n.title=title.value;n.updatedAt=Date.now();save()}
 title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)card.editor.focus()}
 line.append(title,star,btn('palette','更换纸色',()=>{n.color=(n.color+1)%papers.length;n.look={...n.look,bg:null};paintPaper(card,n);save()}),btn('trash-2','删除便签',()=>remove(n,db.notes)))
 card.append(line)
 card.editor=RichNote.mount(card,n,patch=>{
  Object.assign(n,patch);n.updatedAt=Date.now();delete n.demo
  if(!save())card.editor.feedback('存储空间不足，修改未保存')
 },()=>noteToTask(n))
 }else{
 line.append(btn(null,n.title||'无标题',()=>openNote(n),'grow',true),star)
 card.append(line,btn(null,n.text||'点击编辑…',()=>openNote(n),'copy',true))
 }
 const label=n.desk?'收回便签':window.desktop?'贴到桌面':'浮出便签'
 const toggle=()=>{n.desk=!n.desk;save();listing();if(n.desk)say('拖动胶带移动，双击胶带收回')}
 const symbol=n.desk?'picture-in-picture-2':'external-link'
 const pop=btn(symbol,label,toggle,'icon'+(n.desk?' on':''))
 line.insertBefore(pop,star)
 card.oncontextmenu=e=>{
  e.preventDefault()
  const anchor={getBoundingClientRect:()=>({right:e.clientX+menu.offsetWidth,top:e.clientY,bottom:e.clientY})}
  popup(anchor,[[symbol,label,toggle],['circle-plus','转为待办',()=>noteToTask(n)]])
 }
 attachPaperDrag(card,n)
 return card
}
function filterControl(){
 const c=db.categories[taskFilter]
 const trigger=btn(null,'筛选分类：'+(c?.name||'全部'),e=>pickCategory(e.currentTarget,taskFilter,i=>{
  taskFilter=i
  if(i>=0&&!draft)group=i
  render();article.scrollTop=0
 },true),'filter-trigger')
 trigger.setAttribute('aria-expanded','false')
 const chip=el('span','filter-chip category-tone tone-'+(c?.tone??0))
 chip.innerHTML=icons[c?.icon||'list-checks']
 chip.append(el('span','',c?.name||'全部'))
 trigger.append(el('span','','我的待办'),el('small','filter-count'),chip)
 return trigger
}
function listing(){
 article.replaceChildren()
 const list=tab===3?(note?[note]:db.notes.slice().sort((a,b)=>Number(!!b.star)-Number(!!a.star))):db.tasks.filter(t=>t.s===tab&&(tab!==0||taskFilter===-1||t.g===taskFilter))
 const filtered=list.filter(t=>note||!query||[t.title||'',t.text,...(t.subtasks||[]).map(c=>c.text)].some(s=>s.toLowerCase().includes(query.toLowerCase())))
 if(tab===3)article.append(...filtered.map(t=>noteRow(t)))
 else {taskBoard.renderTasks(filtered);taskBatch.sync()}
 if($('.filter-count'))$('.filter-count').textContent=filtered.length
 window.paperGuide?.()
 if(!article.children.length){const empty=el('div','empty');empty.innerHTML=icons[query?'search':symbols[tab]];empty.append(query?'没有匹配的内容':tab===0&&taskFilter!==-1?'这个分类还没有待办':['待办清空啦，休息一下吧','没有暂缓的事项','还没有完成的事项','写下第一张便签吧'][tab]);article.append(empty)}
}
const draftLanguage=TaskLanguage.draft(),editLanguage=TaskLanguage.draft()
let draftAlarm={},editAlarmData={}
let unmountComposer,editBuffer,draftDay,editDay,editGroup
function compose(){
 unmountComposer?.();unmountComposer=null
 footer.replaceChildren()
 if(tab===3){
 if(!note)footer.append(btn('square-pen','新建便签',createNote,'primary',true))
 return
 }
 if(tab!==0&&!editing)return
 const form=el('form')
 form.id='composer'
 form.onsubmit=e=>e.preventDefault()
 footer.append(form)
 if(!editing)window.meeting?.attach(footer)
 const language=editing?editLanguage:draftLanguage
 function schedule(){
  const values=editing?editAlarmData:draftAlarm
  return {day:editing?editDay:draftDay,time:values.time,repeat:values.repeat,lead:values.lead,monthDay:values.monthDay}
 }
 const current=()=>language.value(schedule())
 const preview=()=>({day:current().day,alarm:alarmSummary(current()),label:language.preview(schedule())})
 unmountComposer=PaperCompose.mount(form,{
  editing:!!editing,text:editing?editBuffer:draft,groups:db.categories.map(c=>c.name),group:editing?editGroup:group,
  preview,ignore:()=>language.ignore(),
  pickAlarm:select=>alarmForm(current(),v=>{
   language.override()
   if(editing){editAlarmData=v;editDay=v.day}else{draftAlarm=v;draftDay=v.day}
   select()
  }),
  pickDay:select=>chooseDay(current().day,'',day=>{
   const v=day?{...current(),day,monthDay:undefined}:{}
   language.override()
   if(editing){editDay=day;editAlarmData=v}else{draftDay=day;draftAlarm=v}
   select()
  }),
  onChange:v=>{if(editing)editBuffer=v;else draft=v;language.input(v)},
  categoryIcons:db.categories.map(c=>icons[c.icon]),tones:db.categories.map(c=>c.tone),
  selectGroup:(anchor,current,select)=>pickCategory(anchor,current,i=>{if(editing)editGroup=i;else group=i;select(i)}),
  cancel:()=>{editing=null;compose()},
  submit:text=>{
   if(!text)return
   const v=current()
   text=language.title(text)
   if(v.repeat==='weekday'&&[0,6].includes(localDay(v.day).getDay()))return say('工作日任务请选择周一至周五')
   language.reset()
   const outsideFilter=!editing&&taskFilter!==-1&&group!==taskFilter
   if(editing){delete editing.demo;editing.text=text;applyAlarm(editing,v);editing.g=editGroup;editing=null}
   else{db.tasks.unshift({...v,text,g:group,s:0});draftAlarm={};draftDay=undefined;draft='';searching=false;query='';article.scrollTop=0}
   taskBoard.reveal(v)
   save();render()
   if(outsideFilter)say('已添加至「'+db.categories[group].name+'」')
  }
 })
}

/* NB-11: Activity Ribbon inspired tab indicator.
   render() used to rebuild <nav> on every call, which would kill any transition,
   so the buttons and the indicator are created once and then only updated. */
const ribbonReduce=matchMedia('(prefers-reduced-motion: reduce)')
const ribbon={ready:false,tab:-1,raf:0,last:0,l:0,r:0,vl:0,vr:0,tl:0,tr:0,top:4,h:35,dir:1,trailO:0}
function navButtons(){return [...$('nav').children].filter(n=>n.tagName==='BUTTON')}
function measureTab(i){
 const nav=$('nav'),b=navButtons()[i]
 if(!b)return null
 const nr=nav.getBoundingClientRect(),br=b.getBoundingClientRect()
 return {l:br.left-nr.left-nav.clientLeft,r:br.right-nr.left-nav.clientLeft,top:br.top-nr.top-nav.clientTop,h:br.height}
}
function paintRibbon(){
 const nav=$('nav'),pill=nav.querySelector('.nav-ribbon-pill'),trail=nav.querySelector('.nav-ribbon-trail')
 if(!pill)return
 const {l,r,top,h}=ribbon
 pill.style.height=h+'px'
 pill.style.width=Math.max(0,r-l)+'px'
 pill.style.transform='translate3d('+l+'px,'+top+'px,0)'
 const m=measureTab(ribbon.tab)
 let tl=l,tr=r
 if(m){
  if(ribbon.dir>0){tl=Math.min(l,m.l);tr=r}
  else {tl=l;tr=Math.max(r,m.r)}
 }
 trail.style.height=h+'px'
 trail.style.width=Math.max(0,tr-tl)+'px'
 trail.style.transform='translate3d('+tl+'px,'+top+'px,0)'
 trail.style.opacity=ribbon.trailO.toFixed(3)
}
function ribbonFrame(now){
 const dt=Math.min(.032,Math.max(.001,(now-ribbon.last)/1000))
 ribbon.last=now
 const leadK=340,leadD=27,trailK=150,trailD=19
 const kL=ribbon.dir>0?trailK:leadK, dL=ribbon.dir>0?trailD:leadD
 const kR=ribbon.dir>0?leadK:trailK, dR=ribbon.dir>0?leadD:trailD
 ribbon.vl+=(-(ribbon.l-ribbon.tl)*kL-ribbon.vl*dL)*dt
 ribbon.l+=ribbon.vl*dt
 ribbon.vr+=(-(ribbon.r-ribbon.tr)*kR-ribbon.vr*dR)*dt
 ribbon.r+=ribbon.vr*dt
 const speed=Math.abs(ribbon.vl)+Math.abs(ribbon.vr)
 ribbon.trailO=Math.min(.85,speed/900)
 const settled=Math.abs(ribbon.l-ribbon.tl)<.25&&Math.abs(ribbon.r-ribbon.tr)<.25&&speed<6
 if(settled){
  ribbon.l=ribbon.tl;ribbon.r=ribbon.tr;ribbon.vl=ribbon.vr=0;ribbon.trailO=0;ribbon.raf=0
  paintRibbon()
  $('nav').classList.remove('ribbon-moving')
  return
 }
 paintRibbon()
 ribbon.raf=requestAnimationFrame(ribbonFrame)
}
function placeRibbon(animate){
 const m=measureTab(tab)
 if(!m||m.r-m.l<1)return
 const nav=$('nav')
 ribbon.top=m.top;ribbon.h=m.h
 const changed=ribbon.tab!==tab
 if(changed&&ribbon.tab>=0)ribbon.dir=tab>ribbon.tab?1:-1
 ribbon.tl=m.l;ribbon.tr=m.r
 if(!changed&&ribbon.raf&&animate){ribbon.tl=m.l;ribbon.tr=m.r;return}
 const snap=!ribbon.ready||!animate||!changed||ribbonReduce.matches
 ribbon.tab=tab
 if(snap){
  if(ribbon.raf)cancelAnimationFrame(ribbon.raf)
  ribbon.raf=0
  ribbon.l=m.l;ribbon.r=m.r;ribbon.vl=ribbon.vr=0;ribbon.trailO=0
  ribbon.ready=true
  nav.classList.remove('ribbon-moving')
  nav.classList.add('ribbon-ready')
  paintRibbon()
  return
 }
 nav.classList.add('ribbon-moving')
 if(!ribbon.raf){ribbon.last=performance.now();ribbon.raf=requestAnimationFrame(ribbonFrame)}
}
function syncNav(){
 const nav=$('nav')
 let ind=nav.querySelector(':scope > .nav-ribbon')
 if(!ind){
  ind=document.createElement('span')
  ind.className='nav-ribbon'
  ind.setAttribute('aria-hidden','true')
  ind.innerHTML='<i class="nav-ribbon-trail"></i><i class="nav-ribbon-pill"></i>'
  nav.prepend(ind)
  new ResizeObserver(()=>placeRibbon(false)).observe(nav)
  document.fonts?.ready.then(()=>placeRibbon(false))
  addEventListener('resize',()=>placeRibbon(false))
 }
 let buttons=navButtons()
 if(buttons.length!==labels.length){
  for(const b of buttons)b.remove()
  labels.forEach((label,i)=>{
   const b=btn(symbols[i],label,()=>go(i),'',true)
   b.dataset.tab=String(i)
   nav.append(b)
  })
  buttons=navButtons()
  for(const b of buttons)new ResizeObserver(()=>placeRibbon(false)).observe(b)
 }
 const changed=ribbon.tab!==-1&&ribbon.tab!==tab
 buttons.forEach((b,i)=>{
  const on=i===tab
  b.classList.toggle('active',on)
  if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
  if(changed&&on&&!ribbonReduce.matches){
   b.classList.remove('pop')
   void b.offsetWidth
   b.classList.add('pop')
  }
 })
 placeRibbon(true)
 if(changed&&!ribbonReduce.matches){
  for(const node of [article,bar]){
   node.classList.remove('tab-swap')
   void node.offsetWidth
   node.classList.add('tab-swap')
  }
 }
}
function render(){
 taskBatch.reset()
 $('main > .finder-route')?.remove()
 if(!db.categories[taskFilter])taskFilter=-1
 if(!db.categories[group])group=0
 hideMenu()
 syncNav()
 bar.replaceChildren()
 window.workday?.sync()
 $('main').classList.toggle('calendar-page',tab===4)
 if(tab===4){compose();showCalendar();return}
 if(note)bar.append(btn('arrow-left','全部便签',()=>{note=null;render()},'notes-back',true),el('small','save-status','自动保存'),...(window.desktop?[btn('sparkles','AI 便签助手',()=>paperAI.note(note))]:[]),btn('search','查找便签正文',()=>pageFind.open(article.querySelector('.rich-body'))))
 else if(searching){
 const input=el('input','grow');input.placeholder='搜索'+(tab===0&&taskFilter!==-1?db.categories[taskFilter].name+'分类的':'')+labels[tab];input.value=query;input.oninput=()=>{query=input.value;listing()}
 bar.append(input,btn(null,'搜全部',()=>openFinder(input.value),'find-all',true),btn('x','退出搜索',()=>go(tab)));input.focus()
 }else{
 if(tab===0)bar.append(filterControl(),el('span','grow'),taskBoard.control(),btn('search','搜索',()=>{searching=true;render()}))
 else bar.append(el('span','', ['我的待办','已暂缓','已完成','我的便签'][tab]),el('small','grow',String(tab===3?db.notes.length:db.tasks.filter(t=>t.s===tab).length)),btn('search','搜索',()=>{searching=true;render()}))
 }
 if(tab<3)bar.insertBefore(taskBatch.control(),bar.lastElementChild)
 listing();compose()
}
document.addEventListener('keydown',e=>{
 if($('dialog[open]')||!$('#studio').hidden||e.isComposing||$('.category-editor')||!$('#appearance').hidden||$('.calendar-modal'))return
 if(tab===4)return
 if(taskBatch.keys(e))return
 if(e.key==='Escape'){if(!menu.hidden)hideMenu();else if(editing){editing=null;compose()}else go(tab)}
 if((e.ctrlKey||e.metaKey)&&e.key==='f'&&!note){e.preventDefault();searching=true;render()}
})
// Capture only after crossing the drag threshold so title and body clicks still open notes.
function attachPaperDrag(card,n){
 const tape=el('span','pull-tape')
 tape.title='按住胶带拖出窗口，贴到桌面'
 card.append(tape)
 const main=$('main')
 let drag,ghost,block=false
 function escape(e){
  if(e.key!=='Escape'||!drag)return
  e.preventDefault();e.stopImmediatePropagation()
  end({pointerId:drag.id,type:'cancel'})
 }
 card.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||n.desk)return
  if(e.target!==tape&&(card.classList.contains('edit')||e.target.closest('button:not(.copy,.grow),input,textarea')))return
  block=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  e.target.setPointerCapture(e.pointerId)
  document.addEventListener('keydown',escape,true)
 })
 card.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  if(!ghost){
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return
   block=true
   ghost=el('div','paper-ghost',n.title||n.text.slice(0,32)||'无标题')
   document.body.append(ghost)
   card.classList.add('pulling')
   main.classList.add('pulling-paper')
  }
  ghost.style.left=Math.max(0,Math.min(innerWidth-166,e.clientX-80))+'px'
  ghost.style.top=Math.max(0,Math.min(innerHeight-54,e.clientY-18))+'px'
 })
 function end(e){
  if(drag?.id!==e.pointerId)return
  drag=null
  document.removeEventListener('keydown',escape,true)
  if(!ghost)return
  ghost.remove();ghost=null
  main.classList.remove('pulling-paper')
  card.classList.remove('pulling')
  const b=main.getBoundingClientRect()
  if(e.type!=='pointerup'||!card.isConnected||n.desk||!db.notes.includes(n))return
  if(e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom)return
  n.id??=crypto.randomUUID()
  n.desk=true
  const point={id:n.id,x:window.desktop?e.screenX:e.clientX,y:window.desktop?e.screenY:e.clientY}
  if(!save(undefined,point)){n.desk=false;syncPapers();return}
  listing()
  say('已贴出 · 拖动胶带回到主窗口可收回')
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])card.addEventListener(type,end)
 card.addEventListener('click',e=>{if(block){e.stopPropagation();block=false}},true)
}
function paperDropInside(x,y){
 const b=$('main').getBoundingClientRect()
 return x>b.left+20&&x<b.right-20&&y>b.top+20&&y<b.bottom-20
}
function previewPaperReturn(on){
 if(on)toast.hidden=true
 $('main').classList.toggle('return-paper',on)
}
window.desktop?.onPaperReturn(previewPaperReturn)

const floats=new Map()
function syncPapers(source,point){
 const current=db.notes.filter(n=>n.desk)
 if(window.desktop){
  desktop.syncNotes(current.map(({id,title,text,rich,color,look})=>({id,title,text,rich,color,look:paperLook(look),night:appDark})),source,point)
  return
 }
 for(const [id,p] of floats)if(!current.some(n=>n.id===id)){p.root.remove();floats.delete(id)}
 for(const n of current){
  if(!floats.has(n.id))floats.set(n.id,makePaper(patch=>applyPaper(n.id,patch),floats.size))
  if(point?.id===n.id){
   const {root}=floats.get(n.id)
   root.style.left=Math.max(0,Math.min(innerWidth-root.offsetWidth,point.x-root.offsetWidth/2))+'px'
   root.style.top=Math.max(0,Math.min(innerHeight-root.offsetHeight,point.y-20))+'px'
  }
  if(source!==n.id)floats.get(n.id).update(n)
 }
}
function applyPaper(id,patch){
 const n=db.notes.find(n=>n.id===id)
 if(!n||!n.desk)return
 if(patch.convert)return noteToTask(n,true)
 if(patch.desk===false)toast.hidden=true
 if('title' in patch||'text' in patch){delete n.demo;n.updatedAt=Date.now()}
 Object.assign(n,patch);save(id)
 if(tab!==3)return
 if(note===n&&n.desk){
  const card=article.querySelector('.edit')
  if('text' in patch)card.editor.update(n)
  if('title' in patch)card.querySelector('input').value=n.title
  paintPaper(card,n)
 }else if(!note||note===n)listing()
}
window.desktop?.onNote(applyPaper)
if(db.notes.some(n=>n.desk))syncPapers()

