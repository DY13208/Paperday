const periods={once:'不重复',daily:'每天',weekday:'工作日',weekly:'每周',monthly:'每月'}
function nextDay(t,now=new Date()){
 const d=localDay(t.day),today=dayKey(now),anchor=t.monthDay||d.getDate()
 do{
  if(t.repeat==='monthly'){
   d.setDate(1);d.setMonth(d.getMonth()+1)
   d.setDate(Math.min(anchor,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
  }else{
   d.setDate(d.getDate()+(t.repeat==='weekly'?7:1))
   if(t.repeat==='weekday')while([0,6].includes(d.getDay()))d.setDate(d.getDate()+1)
  }
 }while(dayKey(d)<today||(dayKey(d)===today&&(!t.time||new Date(today+'T'+t.time)<=now)))
 return dayKey(d)
}
function changeStatus(t,status){
 const before={...t}
 let next
 if(status===2&&t.s!==2&&validDay(t.day)&&['daily','weekly','monthly','weekday'].includes(t.repeat)){
  next={...t,s:0,day:nextDay(t),monthDay:t.monthDay||localDay(t.day).getDate()}
  delete next.snooze;delete next.alerted;delete next.preAlerted;delete next.demo;delete next.syncId;delete next.petRewarded;delete next.completedAt
  if(t.subtasks)next.subtasks=t.subtasks.map(c=>({text:c.text,done:false}))
  taskBoard.reveal(next)
  db.tasks.unshift(next)
  delete t.repeat;delete t.monthDay
 }
 if(status===0)taskBoard.reveal(t)
 const award=status===2&&t.s!==2&&!t.petRewarded
 if(award){t.petRewarded=true;db.petPoints=(Number(db.petPoints)||0)+5}
 if(status===2&&t.s!==2)t.completedAt=Date.now()
 if(status!==2)delete t.completedAt
 t.s=status
 delete t.demo
 if(status===2){delete t.snooze;window.petController?.react()}
 return ()=>{
  if(next&&db.tasks.includes(next))db.tasks.splice(db.tasks.indexOf(next),1)
  if(db.tasks.includes(t)){if(award){db.petPoints=Math.max(0,db.petPoints-5);delete t.petRewarded}delete t.completedAt;Object.assign(t,before)}
 }
}
function alarmSummary(t){
 return [t.time,t.time&&t.lead?'提前 '+t.lead+' 分钟':'',t.repeat&&periods[t.repeat]].filter(Boolean).join(' · ')
}
function alarmForm(value,done){
 const {body,actions,close,card}=calendarCard(null,'提醒与重复','alarm-clock')
 card.classList.add('assist-card')
 body.innerHTML='<label>开始日期<input type="date" aria-label="开始日期" required></label><label>定时提醒<input type="checkbox" aria-label="定时提醒"></label><label>提醒时间<input type="time" aria-label="提醒时间"></label><label>提前提醒<select aria-label="提前提醒"></select></label><label>重复<select aria-label="重复周期"></select></label><div class="hint"></div>'
 const [date,enabled,time,lead,repeat]=body.querySelectorAll('input,select')
 const hint=body.querySelector('.hint')
 date.value=value.day||dayKey(new Date())
 enabled.checked=!!value.time||(!value.repeat&&!value.day)
 const future=new Date(Date.now()+3600000)
 time.value=value.time||future.toTimeString().slice(0,5)
 if(!value.day&&enabled.checked)date.value=dayKey(future)
 for(const n of [0,5,10,15,30,60,120,1440])lead.add(new Option(n===0?'仅准时提醒':n===1440?'提前 1 天':'提前 '+n+' 分钟',String(n)))
 lead.value=String(value.lead||0)
 for(const [id,name] of Object.entries(periods))repeat.add(new Option(name,id))
 repeat.value=value.repeat||'once'
 function update(){
  time.parentElement.hidden=lead.parentElement.hidden=!enabled.checked
  hint.textContent=(repeat.value==='once'?'':'完成后生成下一次，跳过已错过的日期。')+(repeat.value==='weekday'?'工作日为周一至周五。':'')+(enabled.checked?lead.value==='0'?'软件运行时提醒，退出后下次打开补提醒。':'提前和准时各提醒一次。':'')
 }
 body.onchange=update;update()
 actions.append(btn(null,'清除设置',()=>close(()=>done({day:value.day})),'',true),btn('check','确定',()=>{
  if(!validDay(date.value)||enabled.checked&&!time.value){hint.textContent='请选择有效日期和时间';return}
  if(repeat.value==='weekday'&&[0,6].includes(localDay(date.value).getDay())){hint.textContent='请将开始日期改为周一至周五';return}
  const v={day:date.value}
  if(enabled.checked){v.time=time.value;if(Number(lead.value))v.lead=Number(lead.value)}
  if(repeat.value!=='once')v.repeat=repeat.value
  close(()=>done(v))
 },'apply',true))
}
function applyAlarm(t,v){
 if(t.day!==v.day||t.time!==v.time||t.repeat!==v.repeat||t.lead!==v.lead){
  delete t.preAlerted
  delete t.alerted;delete t.snooze;delete t.monthDay
 }
 if(v.repeat==='monthly'&&v.monthDay)t.monthDay=v.monthDay
 t.lead=v.day&&v.time?v.lead:undefined
 t.day=v.day;t.time=v.day?v.time:undefined;t.repeat=v.day?v.repeat:undefined
}
function editAlarm(t){
 alarmForm(t,v=>{applyAlarm(t,v);taskBoard.reveal(t);delete t.demo;save();if(tab!==4)listing()})
}
function assistSetup(){
 const api=window.desktop
 let active=null,token='',chatTimer
 const target=t=>new Date(t.day+'T'+t.time).getTime()
 const due=t=>t.s===0&&t.day&&t.time&&!t.alerted?(t.snooze||target(t)-(t.preAlerted?0:(t.lead||0)*60000)):Infinity
 const delay=()=>Number(localStorage.getItem('alarm-delay'))||10
 function bubble(data){
  if(api)return api.panel('bubble',data)
  document.querySelector('.web-alert')?.remove()
  if(!data)return
  const box=el('div','web-alert')
  box.append(el('strong','',data.title),el('div','',data.text),btn('x','关闭',()=>action('dismiss',data.id)))
  if(data.task)box.append(btn(null,delay()+' 分钟后',()=>action('later',data.id),'',true),btn('check','完成',()=>action('done',data.id),'',true))
  document.body.append(box)
 }
 function check(){
  const now=Date.now(),t=db.tasks.filter(v=>due(v)<=now).sort((a,b)=>due(a)-due(b))[0]||null
  const early=t&&target(t)>now
  const signature=t&&[t.text,t.day,t.time,t.snooze,early,delay(),appDark].join('|')
  if(active===t&&(!t||signature===activeSignature))return
  active=t;activeSignature=signature;token=crypto.randomUUID()
  clearTimeout(chatTimer)
  if(!t)return bubble(null)
  window.petController?.react()
  if(api&&localStorage.getItem('alarm-sound')==='on')api.storage('sound').catch(()=>{})
  bubble({id:token,task:true,delay:delay(),title:early?'提前提醒':'待办提醒',text:t.text,dark:appDark,meta:t.snooze&&!early?'稍后提醒':t.day.slice(5)+'  '+t.time})
 }
 let activeSignature
 function chat(text){
  if(active||localStorage.getItem('pet-chat')==='off')return
  clearTimeout(chatTimer)
  token=crypto.randomUUID()
  bubble({id:token,title:'Paperday',text,dark:appDark})
  chatTimer=setTimeout(()=>{if(!active)bubble(null)},4200)
 }
 function refresh(){
  window.petController?.refresh()
  if(tab===4){if(!$('.calendar-modal'))showCalendar()}
  else if(!note)listing()
 }
 function action(type,data){
  if(type==='quick')return api.panel('quick',{dark:appDark,periods,groups:db.categories.map(({name,icon,tone})=>({name,icon,tone}))})
  if(type==='save'){
   const text=data?.text?.trim()
   if(!text||text.length>500)return api.panel('saved',false)
   const task={text,g:Math.max(0,db.categories.findIndex(c=>c.name===data.category)),s:0}
   if(!data.note){
    const {day,time,repeat}=data
    if((day&&!validDay(day))||(time&&(!day||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))||
       (repeat&&(!day||!Object.hasOwn(periods,repeat)||repeat==='once'))||
       (repeat==='weekday'&&[0,6].includes(localDay(day).getDay())))return api.panel('saved',false)
    applyAlarm(task,{day,time,repeat,lead:time&&[5,10,15,30,60,120,1440].includes(data.lead)?data.lead:undefined,monthDay:Number.isInteger(data.monthDay)&&data.monthDay>0&&data.monthDay<=31?data.monthDay:undefined})
   }
   const list=data.note?db.notes:db.tasks
   const [title,...lines]=text.split('\n')
   list.unshift(data.note?{id:crypto.randomUUID(),title,text:lines.join('\n'),star:false,color:0,updatedAt:Date.now()}:task)
   if(!save()){list.shift();api.panel('saved',false);return}
   if(!data.note)taskBoard.reveal(task)
   api.panel('saved',true);refresh()
   if(document.body.classList.contains('folded')){window.petController?.react();chat(data.note?'便签写好啦。':'记下啦，已加入待办。')}
   return
  }
  if(data!==token)return
  if(!active){clearTimeout(chatTimer);bubble(null);return}
  const t=active
  if(!db.tasks.includes(t)||due(t)>Date.now())return check()
  if(type==='later'){
   const later=Date.now()+delay()*60000
   t.snooze=target(t)>Date.now()?Math.min(later,target(t)):later
  }
  else if(type==='done')changeStatus(t,2)
  else {if(target(t)>Date.now())t.preAlerted=true;else t.alerted=true;delete t.snooze}
  save();refresh();check()
  if(type==='done'&&!active&&document.body.classList.contains('folded'))chat(db.tasks.some(t=>t.s===0)?'完成一件啦，继续加油！':'待办清空啦，休息一下吧！')
 }
 api?.onAssist(action)
 window.taskAssistant={check,chat,dismissChat(){if(!active&&chatTimer){clearTimeout(chatTimer);chatTimer=null;bubble(null)}}}
 setInterval(check,4000)
 check()
 if(api){
  toolItems.splice(1,0,btn('settings-2','快捷键与互动',shortcutSettings,'',true))
  api.captureKey().then(v=>{if(v.error)say(v.error)})
 }
}
async function shortcutSettings(){
 const {key,mac,error}=await desktop.captureKey()
 const {body,actions,close,card}=calendarCard(null,'快捷键与互动','settings-2')
 card.classList.add('assist-card')
 let next=key
 const label=()=>next.replace('CommandOrControl',mac?'⌘':'Ctrl').replace('Alt',mac?'Option':'Alt').replace('Space','空格').replaceAll('+',' + ')||'已停用'
 const input=btn(null,'录入全局快捷键',()=>{input.textContent='请按下组合键…'},'key-capture')
 input.textContent=label()
 const hint=el('div','hint',error||'点击上方按键，按下新组合。支持字母、数字、空格或 F1–F12。')
 input.onkeydown=e=>{
  if(['Tab','Escape'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(['Control','Meta','Shift','Alt'].includes(e.key))return
  const k=e.code.replace(/^(Key|Digit)/,'')
  if(!/^(Space|[A-Z0-9]|F([1-9]|1[0-2]))$/.test(k)||!(mac?e.metaKey:e.ctrlKey)&&!e.altKey&&!/^F\d+$/.test(k)){hint.textContent='请加上 '+(mac?'⌘ 或 Option':'Ctrl 或 Alt');return}
  next=[(mac?e.metaKey:e.ctrlKey)&&'CommandOrControl',e.altKey&&'Alt',e.shiftKey&&'Shift',k].filter(Boolean).join('+')
  input.textContent=label();hint.textContent='保存后生效'
 }
 input.onblur=()=>input.textContent=label()
 const reset=el('div','key-links')
 reset.append(btn(null,'恢复默认',()=>{next='CommandOrControl+Shift+Space';input.textContent=label()},'',true),btn(null,'停用快捷键',()=>{next='';input.textContent=label()},'',true))
 const chat=el('label','','桌宠互动气泡'),check=el('input')
 check.type='checkbox';check.checked=localStorage.getItem('pet-chat')!=='off';chat.append(check)
 body.append(el('strong','','全局快速记录'),input,hint,reset,chat,el('div','hint','关闭互动仍会收到待办提醒。'))
 actions.append(btn('check','保存设置',async()=>{
  const reply=await desktop.captureKey(next)
  if(reply.error){hint.textContent=reply.error;return}
  localStorage.setItem('pet-chat',check.checked?'on':'off')
  close(()=>say('设置已保存'))
 },'apply',true))
}
assistSetup()
render()
library.init()
