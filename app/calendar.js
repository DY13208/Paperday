// Keep dates in local calendar time, including around midnight and DST transitions.
const dayKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const localDay=s=>new Date(s+'T12:00:00')
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&dayKey(localDay(s))===s
const startMonth=d=>new Date(d.getFullYear(),d.getMonth(),1,12)
const weekdays='一二三四五六日'
function formatDay(key){
 const d=localDay(key)
 return (d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'年')+(d.getMonth()+1)+'月'+d.getDate()+'日 周'+weekdays[(d.getDay()+6)%7]
}
let calendarMonth=startMonth(new Date()),weekFocus=null
let appDark=(localStorage.getItem('paperday-theme')??(localStorage.getItem('calendar-dark')==='true'?'dark':'light'))==='dark'
function setTheme(dark){
 appDark=dark
 localStorage.setItem('paperday-theme',dark?'dark':'light')
 document.dispatchEvent(new Event('paperday-theme'))
 syncPapers()
 if(tab===4)showCalendar()
}
function calTheme(node){
 node.classList.add('calendar-view')
 node.classList.toggle('light-theme',!appDark)
}
function monthGrid(date,onPick,selected,mainView){
 const wrapper=el('div','calendar-wrapper')
 const toolbar=el('div','cal-navbar')
 const year=date.getFullYear(),month=date.getMonth()
 const jump=next=>{
  if(next.getFullYear()<1000||next.getFullYear()>9999)return
  weekFocus=null
  if(mainView){calendarMonth=startMonth(next);showCalendar();article.scrollTop=0}
  else wrapper.replaceWith(monthGrid(startMonth(next),onPick,selected,false))
 }
 const today=dayKey(new Date())
 const heading=el('strong','grow',year+'年'+(month+1)+'月')
 toolbar.append(heading,btn('chevron-left','上个月',()=>jump(new Date(year,month-1,1))),btn(null,'今天',()=>jump(new Date()),'cal-today',true),btn('chevron-right','下个月',()=>jump(new Date(year,month+1,1))))
 if(mainView){
  const toggle=btn(null,'切换日历主题',()=>{
   setTheme(!appDark)
  },'theme-switch'+(appDark?' dark-active':''))
  toggle.setAttribute('aria-pressed',String(appDark));toggle.title=appDark?'切换全局浅色模式':'切换全局深色模式'
  toggle.innerHTML='<span class="switch-icons"><span class="icon-left"><div></div></span><span class="icon-right"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="8"/></svg></span></span><span class="switch-thumb"></span>'
  toolbar.append(toggle)
 }
 const head=el('div','cal-header-row'),grid=el('div','cal-grid')
 const offset=(date.getDay()+6)%7,days=new Date(year,month+1,0).getDate()
 const marked=selected||today
 const active=mainView&&weekFocus!==null?weekFocus:(localDay(marked).getDay()+6)%7
 for(let i=0;i<7;i++){
  const label=btn(null,'周'+weekdays[i],()=>{
   const candidate=[...grid.querySelectorAll('[data-day]')].find(c=>Number(c.dataset.week)===i&&c.dataset.day>=today)||grid.querySelector('[data-week="'+i+'"]')
   if(candidate){candidate.focus();candidate.click()}
  },'cal-header'+(i===active?' active':''),true)
  head.append(label)
 }
 const events=new Map()
 for(const t of db.tasks)if(t.day){
  if(!events.has(t.day))events.set(t.day,[])
  events.get(t.day).push(t)
 }
 for(let i=0;i<Math.max(35,Math.ceil((days+offset)/7)*7);i++){
  const day=i-offset+1
  if(day<1||day>days){grid.append(el('div','cal-cell blank'));continue}
  const key=dayKey(new Date(year,month,day,12))
  const tasks=events.get(key)||[]
  const cell=btn(null,formatDay(key)+(tasks.length?'，'+tasks.length+' 项':''),()=>{
   if(mainView){
    weekFocus=i%7
    ;[...head.children].forEach((h,k)=>h.classList.toggle('active',k===weekFocus))
   }
   onPick(key,cell)
  },'cal-cell'+(key===marked?' active-day':'')+(tasks.length?' has-event':''))
  cell.dataset.day=key;cell.dataset.week=String(i%7)
  cell.style.animationDelay=i*.009+'s'
  if(key===today)cell.setAttribute('aria-current','date')
  cell.append(el('span','day-num',String(day)))
  if(tasks.length){
   const done=tasks.every(t=>t.s===2)
   const strip=el('span','day-icons')
   const ordered=[...tasks].sort((a,b)=>a.s-b.s)
   for(const t of ordered.slice(0,2)){
    const c=db.categories[t.g]
    const mark=el('span','category-tone tone-'+c.tone)
    mark.innerHTML=icons[c.icon]
    strip.append(mark)
   }
   if(tasks.length>2)strip.append(el('span','more-events','+'))
   cell.append(strip,el('span','dot '+(done?'teal':'red')))
   cell.title+='\n'+ordered.slice(0,5).map(t=>t.text).join('\n')
  }
  grid.append(cell)
 }
 wrapper.append(toolbar,head,grid)
 return wrapper
}
function showCalendar(){
 const view=el('section','month-panel')
 calTheme(view)
 const grid=monthGrid(calendarMonth,openDay,null,true)
 const foot=el('div','cal-legend')
 const unscheduled=db.tasks.filter(t=>!t.day&&t.s!==2)
 foot.append(el('span','pending-label','未完成'),el('span','done-label','已完成'),btn(null,'未安排 '+unscheduled.length,e=>openDay(null,e.currentTarget),'no-date',true))
 view.append(grid,foot)
 article.replaceChildren(view)
}
function calendarCard(anchor,title,icon){
 const shell=el('section','calendar-modal')
 calTheme(shell)
 const overlay=el('div','expanded-overlay'),card=el('div','expanded-card active')
 const header=el('div','expand-header'),badge=el('div','expand-icon')
 badge.innerHTML=icons[icon]
 const body=el('div','expand-body'),actions=el('div','cal-actions')
 const closeBtn=btn('x','关闭卡片',()=>close(),'close-btn')
 header.append(badge,el('strong','expand-title',title),closeBtn)
 card.append(header,body,actions);shell.append(overlay,card)
 const parent=$('main')
 const prev=document.activeElement
 const rect=anchor?.getBoundingClientRect()
 parent.append(shell)
 for(const child of parent.children)if(child!==shell)child.inert=true
 card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label',title)
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
 let closing=false
 function transform(){
  if(!rect)return 'translateY(12px) scale(.94)'
  const r=card.getBoundingClientRect()
  return 'translate('+(rect.x+rect.width/2-r.x-r.width/2)+'px,'+(rect.y+rect.height/2-r.y-r.height/2)+'px) scale('+rect.width/r.width+','+rect.height/r.height+')'
 }
 function close(then){
  if(closing)return
  closing=true;overlay.classList.remove('active')
  function finish(){
   shell.remove()
   for(const child of parent.children)child.inert=false
   prev?.focus({preventScroll:true})
   if(tab===4)showCalendar()
   if(typeof then==='function')then()
  }
  if(reduced)return finish()
  card.animate([{opacity:1,transform:'none'},{opacity:0,transform:transform()}],{duration:260,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'}).onfinish=finish
 }
 overlay.onclick=()=>close()
 shell.onkeydown=e=>{
  if(e.key==='Escape'&&!e.isComposing){e.stopPropagation();close()}
  if(e.key==='Tab'){
   const inputs=[...card.querySelectorAll('button:not(:disabled),input,select')]
   const edge=e.shiftKey?inputs[0]:inputs.at(-1)
   if(document.activeElement===edge){e.preventDefault();(e.shiftKey?inputs.at(-1):inputs[0]).focus()}
  }
 }
 requestAnimationFrame(()=>{
  if(closing)return
  overlay.classList.add('active')
  if(!reduced)card.animate([{transform:transform(),opacity:.4},{transform:'none',opacity:1}],{duration:480,easing:'cubic-bezier(.22,1,.36,1)'})
  closeBtn.focus({preventScroll:true})
 })
 return {body,actions,close,card}
}
function scheduleTask(t){
 chooseDay(t.day,t.text,key=>{
  applyAlarm(t,{...t,day:key,monthDay:undefined});taskBoard.reveal(t)
  delete t.demo
  save()
  if(tab===4)showCalendar();else listing()
 })
}
function chooseDay(initial,subject,select){
 const {body,actions,close,card}=calendarCard(null,'安排日期','calendar-days')
 card.classList.add('pick-day')
 const assign=key=>close(()=>select(key))
 if(subject)body.append(el('div','cal-subject',subject))
 body.append(monthGrid(startMonth(initial?localDay(initial):new Date()),assign,initial,false))
 if(initial)actions.append(btn(null,'取消日期',()=>assign(undefined),'no-date',true))
}
function openDay(key,anchor){
 const {body,actions,close}=calendarCard(anchor,key?formatDay(key):'未安排日期','calendar-days')
 function draw(){
  const list=db.tasks.filter(t=>key?t.day===key:!t.day&&t.s!==2)
  body.replaceChildren()
  if(!list.length)body.append(el('div','cal-empty',key?'这一天还没有安排':'没有待安排的事项'))
  for(const t of list){
   const row=el('div','cal-task'+(t.s===2?' done':''))
   const state=t.s===1?'暂缓 · ':''
   row.append(btn(t.s===2?'check':null,t.s===2?'恢复待办':'标记完成',()=>{
    changeStatus(t,t.s===2?0:2);save();draw()
   },'box'),el('span','grow',state+t.text+(alarmSummary(t)?' · '+alarmSummary(t):'')),btn('calendar-days','安排日期',()=>close(()=>scheduleTask(t))))
   if(t.s!==2)row.append(btn('alarm-clock','提醒与重复',()=>close(()=>editAlarm(t))))
   const c=db.categories[t.g],symbol=el('span','calendar-kind category-tone tone-'+c.tone)
   symbol.innerHTML=icons[c.icon];symbol.title=c.name
   row.insertBefore(symbol,row.children[1])
   body.append(row)
  }
 }
 draw()
 if(!key)return
 const form=el('form','cal-new'),field=el('input','grow'),category=el('select')
 field.placeholder='添加当天待办…';field.maxLength=500;field.setAttribute('aria-label','当天待办')
 category.setAttribute('aria-label','待办分类')
 db.categories.forEach((g,i)=>category.add(new Option(g.name,String(i))))
 const submit=btn('plus','添加当天待办',null,'cal-add');submit.type='submit'
 form.append(field,category,submit)
 form.onsubmit=e=>{
  e.preventDefault();const text=field.value.trim()
  if(!text)return field.focus()
  db.tasks.unshift({text,g:Number(category.value),s:0,day:key});taskBoard.reveal(db.tasks[0])
  field.value='';save();draw();body.scrollTop=0;field.focus()
 }
 actions.append(form)
}
