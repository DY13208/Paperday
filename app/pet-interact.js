var PetState=(function(){
 const STATES=['idle','work','focus','slack','sleep','happy','remind']
 const LABELS={idle:'待机',work:'工作',focus:'专注',slack:'摸鱼',sleep:'睡觉',happy:'开心',remind:'提醒'}
 const MIN=60000
 const NAMES={
  idle:['idle','stand','rest'],
  work:['work','working','typing','type','running','review-work'],
  focus:['focus','review','think','thinking','read','study'],
  slack:['slack','waiting','wait','chill','lazy','play'],
  sleep:['sleep','sleeping','nap','failed','tired','lying'],
  happy:['happy','jump','jumping','celebrate','cheer'],
  remind:['remind','alert','wave','waving','attention']
 }
 const PETDEX={
  idle:{name:'idle'},
  work:{name:'pd-work',row:7,frames:6,ms:150},
  focus:{name:'pd-focus',row:8,frames:6,ms:260},
  slack:{name:'pd-slack',row:6,frames:6,ms:280},
  sleep:{name:'pd-sleep',row:5,frames:8,ms:420},
  happy:{name:'jump'},
  remind:{name:'wave'}
 }
 function mapClip(state,info){
  if(!info)return {name:'idle'}
  const anims=info.animations||{}
  for(const n of NAMES[state]||[])if(anims[n]&&anims[n].row<(info.rows||1))return {name:n}
  if(info.custom)return {name:'idle'}
  const d=PETDEX[state]
  if(!d)return {name:'idle'}
  const need=d.row??({idle:0,wave:3,jump:4}[d.name])
  if(need>=(info.rows||1))return {name:state==='remind'||state==='happy'?(info.rows>3?'wave':'idle'):'idle'}
  return d.row==null?{name:d.name}:{name:d.name,def:{row:d.row,frames:Math.min(d.frames,info.cols||8),ms:d.ms}}
 }
 function isLateNight(t){const d=new Date(t),m=d.getHours()*60+d.getMinutes();return m>=23*60+30||m<6*60+30}
 function autoState({now,idleMs=0,workAt=0,pomodoro=false}){
  if(pomodoro)return 'focus'
  if(workAt&&now-workAt<60000)return 'work'
  if(isLateNight(now)||idleMs>15*MIN)return 'sleep'
  if(idleMs>=5*MIN)return 'slack'
  return 'idle'
 }
 function create({now=()=>Date.now(),onChange=()=>{}}={}){
  let override=null,transient=null,ctx={idleMs:0,workAt:0,pomodoro:false},current='idle',meta={}
  const resolve=()=>{
   const t=now()
   if(transient&&transient.until&&transient.until<=t)transient=null
   let next,m
   if(transient){next=transient.state;m=transient.meta}
   else if(override){next=override.state;m=override.meta}
   else{next=autoState({now:t,...ctx});m={}}
   const changed=next!==current||JSON.stringify(m)!==JSON.stringify(meta)
   current=next;meta=m
   if(changed)onChange(current,meta)
   return current
  }
  return {
   get state(){return current},
   get meta(){return meta},
   get override(){return override?.state||'auto'},
   set(state,opts={}){
    if(!STATES.includes(state))return false
    const {duration,ttl,...rest}=opts||{}
    const len=Number(duration||ttl)||0
    if(state==='happy'||(state==='remind'&&len)||len)transient={state,meta:rest,until:now()+(len||5500)}
    else{override={state,meta:rest};if(transient?.state!=='happy')transient=null}
    resolve();return true
   },
   flash(state,ms=5500,info={}){if(!STATES.includes(state))return false;transient={state,meta:info,until:now()+ms};resolve();return true},
   hold(state,info={}){transient={state,meta:info,until:0};resolve()},
   release(state){if(transient&&(!state||transient.state===state)){transient=null;resolve()}},
   clear(){override=null;transient=null;resolve()},
   update(patch){Object.assign(ctx,patch);return resolve()},
   tick:resolve
  }
 }
 return {STATES,LABELS,create,autoState,mapClip,isLateNight}
})()
if(typeof module==='object'&&module.exports)module.exports=PetState
else if(typeof window!=='undefined'&&window.petController)(()=>{
 const ctl=window.petController,pet=ctl.element,stage=pet.querySelector('.pet-stage')
 const native=window.desktop?.petBubble
 const growth=PetGrowth.create(localStorage)
 const folded=()=>document.body.classList.contains('folded')
 const dark=()=>document.body.classList.contains('night')
 const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches

 // ---------- Overlay cues on the pet ----------
 const fx=el('span','pi-fx'),cue=el('span','pi-cue')
 fx.setAttribute('aria-hidden','true')
 pet.append(cue,fx)
 const CUES={sleep:'<i>z</i><i>Z</i><i>z</i>',work:'<i></i><i></i><i></i>',happy:'<i>✦</i><i>✦</i><i>✧</i>',slack:'<i>♪</i>',remind:'<i>!</i>',focus:''}
 let focusEnd=0
 function clockText(sec){sec=Math.max(0,Math.ceil(sec));return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
 function paintCue(){
  const s=sm.state,m=sm.meta
  const legacy=pet.querySelector('.focus-badge:not([hidden])')
  if(s==='focus'){
   cue.replaceChildren()
   if(legacy&&!m.remainingSec)return
   const pill=el('span','pi-pill')
   pill.textContent=focusEnd?clockText((focusEnd-Date.now())/1000):(m.label||'专注')
   pill.title=m.label||'专注中'
   cue.append(pill);return
  }
  cue.innerHTML=CUES[s]||''
 }
 function applyClip(){
  const clip=PetState.mapClip(sm.state,ctl.info())
  ctl.playClip(clip.name,clip.def)
 }
 const sm=PetState.create({onChange:(state,meta)=>{
  pet.dataset.state=state
  focusEnd=state==='focus'&&Number(meta.remainingSec)>0?Date.now()+Number(meta.remainingSec)*1000:0
  paintCue();applyClip();syncMenu();refreshPanel()
 }})
 window.addEventListener('paperday-pet-change',()=>{applyClip();refreshPanel()})

 function particle(text,tone='',count=1){
  if(!folded())return
  for(let i=0;i<count;i++){
   const p=el('span','pi-particle '+tone,Array.isArray(text)?text[i%text.length]:text)
   p.style.left=(count>1?18+Math.random()*60:30+Math.random()*36)+'%'
   p.style.animationDelay=i*90+'ms'
   p.style.setProperty('--dx',(Math.random()*24-12)+'px')
   fx.append(p);setTimeout(()=>p.remove(),1500+i*90)
  }
 }
 function gain(text){
  if(!folded())return
  const g=el('span','pi-gain',text);fx.append(g);setTimeout(()=>g.remove(),1800)
 }
 function bounce(kind='bounce'){
  if(!folded()||reduced())return
  const frames=kind==='eat'
   ?[{transform:'none'},{transform:'scale(1.08,.9)'},{transform:'scale(.94,1.07)'},{transform:'scale(1.06,.93)'},{transform:'none'}]
   :kind==='combo'
   ?[{transform:'none'},{transform:'translateY(-7px) rotate(-8deg)'},{transform:'translateY(0) rotate(8deg)'},{transform:'translateY(-5px) rotate(-5deg)'},{transform:'none'}]
   :[{transform:'none'},{transform:'translateY(-6px) scale(1.04)'},{transform:'none'}]
  stage.animate(frames,{duration:kind==='eat'?700:kind==='combo'?760:480,easing:'ease-out'})
 }

 // ---------- Activity tracking ----------
 let lastInput=Date.now(),systemIdle=0
 const touch=()=>{lastInput=Date.now();systemIdle=0}
 for(const ev of ['pointerdown','keydown','wheel'])document.addEventListener(ev,touch,{capture:true,passive:true})
 document.addEventListener('input',e=>{if(e.target.closest?.('#composer,.note,article,form'))sm.update({workAt:Date.now()})},true)
 function pomodoroRunning(){
  try{return !!JSON.parse(localStorage.getItem('paperday-focus-v1')||'null')?.run?.since}catch{return false}
 }
 async function heartbeat(){
  if(native){try{systemIdle=(await native.idle())*1000}catch{}}
  const local=Date.now()-lastInput
  sm.update({idleMs:native?Math.min(local,systemIdle||0):local,pomodoro:pomodoroRunning()})
  if(focusEnd&&Date.now()>=focusEnd)sm.clear()
  syncMenu()
 }
 setInterval(heartbeat,5000)
 setInterval(()=>{sm.tick();if(focusEnd)paintCue()},500)
 // Watch the existing Pomodoro badge so the focus state follows right away.
 queueMicrotask(()=>setTimeout(()=>{
  const fb=pet.querySelector('.focus-badge')
  if(fb)new MutationObserver(()=>{sm.update({pomodoro:pomodoroRunning()});if(sm.state==='focus')paintCue()}).observe(fb,{attributes:true,attributeFilter:['hidden']})
 },0))

 // ---------- Bubble bridge ----------
 let shown=null,webBox=null,webTimer=null,alarm=null,legacy=null,pendingTask=null
 const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7)
 function showBubble(data){
  data={id:uid(),dark:dark(),...data}
  shown=data
  if(native)native.show(data);else showWeb(data)
  return data.id
 }
 function hideBubble(){
  if(!shown)return
  const old=shown;shown=null
  if(native)native.hide(old.id)
  clearTimeout(webTimer);webBox?.remove();webBox=null
 }
 function showWeb(d){
  clearTimeout(webTimer);webBox?.remove()
  const box=webBox=el('div','pi-web pi-web-'+d.mode)
  if(d.tone)box.dataset.tone=d.tone
  const act=a=>onEvent(a,{id:d.id,mode:d.mode})
  if(d.mode==='speech'){box.append(el('span','',(d.tag||'💬')+' '+d.text));box.onclick=()=>act('dismiss')}
  else if(d.mode==='reminder'){
   box.append(el('small','','🔔 '+(d.text||'待办提醒')),el('strong','',d.title),el('small',d.overdue?'late':'',[d.tag,d.meta].filter(Boolean).join(' · ')))
   const row=el('div','pi-row')
   row.append(mk('pet-btn on','✓ 完成',()=>act('done')),mk('pet-btn','⏰ 稍后 15 分钟',()=>act('later')),mk('pet-btn','× 关闭',()=>act('dismiss')))
   box.append(row)
  }else{
   box.append(el('strong','','投喂零食'),snackRow(),mk('pet-btn','关闭',()=>act('dismiss')))
  }
  document.body.append(box)
  const r=pet.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight
  if(folded()){
   const x=r.right+w+8<=innerWidth?r.right+8:r.left-w-8
   box.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px';box.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top))+'px'
  }else{box.style.right='16px';box.style.bottom='16px'}
  if(d.ttl)webTimer=setTimeout(()=>act('closed'),d.ttl)
 }
 function say2(text,opts={}){
  if(shown?.mode==='reminder'&&!opts.force)return false
  if(shown?.mode==='dock'&&!opts.force)return false
  if(!folded()){if(opts.toast!==false)say(text);return false}
  showBubble({mode:'speech',text,title:opts.title||'',tag:opts.icon||'💬',tone:opts.tone||'',ttl:opts.ttl||3200})
  return true
 }
 const mk=(cls,txt,fn,label)=>{const b=el('button',cls,txt);b.type='button';b.onclick=fn;if(label){b.title=label;b.setAttribute('aria-label',label)}return b}

 // ---------- Reminders ----------
 const dueAt=t=>t.day&&t.time?new Date(t.day+'T'+t.time).getTime():Infinity
 const today=()=>dayKey(new Date())
 function candidates(){
  const now=Date.now(),d=today()
  return db.tasks.filter(t=>t.s===0&&(dueAt(t)<=now+60*60000||(t.day&&t.day<d)||(t.day===d)))
   .sort((a,b)=>(a.snooze||dueAt(a))-(b.snooze||dueAt(b))||String(a.day).localeCompare(String(b.day)))
 }
 const hasDue=()=>candidates().length>0
 function describe(t){
  const now=Date.now(),at=dueAt(t),d=today()
  const overdue=(t.day&&t.day<d)||(at<now-60000)
  const tag=overdue?'已逾期':at>now?(at-now<=3600000?'即将开始':'待处理'):t.day===d?'今天':'待处理'
  const meta=t.day?(t.day===d?'今天':t.day.slice(5))+(t.time?' '+t.time:''):'未设置时间'
  return {overdue,tag,meta}
 }
 function showReminder(task,opts={}){
  let t=task
  if(typeof task==='string')t=db.tasks.find(x=>x.text===task&&x.s===0)||db.tasks.find(x=>x.id===task)
  const list=candidates()
  if(!t)t=list[0]
  if(!t){say2('现在没有到期待办，安心休息一下～',{icon:'🌿',force:true});return false}
  const info=describe(t)
  pendingTask={task:t,fromAlarm:!!opts.fromAlarm}
  showBubble({mode:'reminder',title:t.text,text:opts.heading||ctl.getActive().name+'提醒你',...info,more:opts.fromAlarm?0:Math.max(0,list.length-1)})
  sm.hold('remind')
  return true
 }
 function refreshStore(){
  ctl.refresh()
  if(typeof tab!=='undefined'&&tab===4){if(!$('.calendar-modal'))showCalendar()}
  else if(typeof listing==='function'&&!note)listing()
 }
 function route(data,active,sendLegacy){
  legacy=sendLegacy
  alarm=data&&data.task&&active?{data,task:active}:null
  if(!folded()){
   if(shown&&(shown.mode==='reminder'&&pendingTask?.fromAlarm)){hideBubble();pendingTask=null;sm.release('remind')}
   return false
  }
  if(!data){
   if(shown?.mode==='reminder'&&pendingTask?.fromAlarm){hideBubble();pendingTask=null;sm.release('remind')}
   sendLegacy(null);return true
  }
  sendLegacy(null)
  if(data.task&&active){showReminder(active,{fromAlarm:true,heading:data.title});return true}
  if(data.task)return false
  if(shown?.mode==='reminder'||shown?.mode==='dock'||Date.now()<speechLock)return true
  say2(data.text,{icon:'🐾',ttl:4200})
  return true
 }
 let speechLock=0
 function reminderAction(kind){
  const p=pendingTask;pendingTask=null;shown=null
  clearTimeout(webTimer);webBox?.remove();webBox=null
  sm.release('remind')
  const t=p?.task
  if(!t||!db.tasks.includes(t))return
  if(kind==='done'){
   if(t.s!==2){speechLock=Date.now()+4000;changeStatus(t,2);save();refreshStore()}
   window.taskAssistant?.check()
   return
  }
  if(kind==='later'){
   const when=Date.now()+15*60000
   if(t.day&&t.time){t.snooze=when;delete t.alerted;save();refreshStore();window.taskAssistant?.check()}
   else setTimeout(()=>{if(db.tasks.includes(t)&&t.s===0)showReminder(t)},15*60000)
   if(!shown)say2('好的，15 分钟后（'+new Date(when).toTimeString().slice(0,5)+'）再提醒你～',{icon:'⏰',force:true})
   return
  }
  if(p.fromAlarm){
   if(dueAt(t)>Date.now())t.preAlerted=true;else t.alerted=true
   delete t.snooze;save();refreshStore();window.taskAssistant?.check()
  }
 }
 let wasFolded=folded()
 new MutationObserver(()=>{
  if(folded()===wasFolded){if(shown&&shown.dark!==dark()){shown.dark=dark();native?.show(shown)}return}
  wasFolded=folded()
  if(folded()){
   if(alarm&&db.tasks.includes(alarm.task)){legacy?.(null);showReminder(alarm.task,{fromAlarm:true,heading:alarm.data.title})}
   applyClip();sm.tick()
  }else{
   const wasAlarm=pendingTask?.fromAlarm
   hideBubble();pendingTask=null;sm.release('remind')
   pet.classList.remove('pi-drop','pi-dragging')
   if(wasAlarm&&alarm)legacy?.(alarm.data)
  }
 }).observe(document.body,{attributeFilter:['class']})

 // ---------- Growth feedback ----------
 function celebrate(r,message){
  if(!r||r.duplicate)return
  if(r.leveledUp){
   speechLock=Date.now()+5000
   sm.flash('happy',6500);bounce('combo');particle(['✦','★','✧'],'gold',8)
   say2('升到 Lv.'+r.level+' 啦！现在是「'+r.title+'」',{icon:'🎉',title:'升级啦',tone:'level',ttl:4800,force:true})
   return
  }
  sm.flash('happy',5500);bounce();particle(['♥','✦'],'pink',3)
  if(r.xp||r.mood)gain([r.xp?'+'+r.xp+' 成长值':'',r.mood?'+'+r.mood+' 心情':''].filter(Boolean).join(' '))
  if(r.milestones?.length)say2('解锁成就「'+r.milestones[0]+'」！',{icon:'🏅'})
  else if(message)say2(message.text,{icon:message.icon,title:message.title||'',force:message.force})
 }
 function notifyTaskDone(task){
  if(task?.demo)return null
  const r=growth.completeTask(task)
  celebrate(r,{text:'又完成一件！今天已完成 '+r.state.todayCompleted+' 件','icon':'✨'})
  return r
 }
 // Detect completions and edits through save(), covering every todo entry point.
 let statuses=new WeakMap(),demos=new WeakSet(),lastDb=db,sig=''
 const signature=()=>JSON.stringify([db.tasks.map(t=>[t.text,t.g,t.day,t.time,t.priority,t.subtasks]),db.notes.map(n=>[n.title,n.text,n.updatedAt])])
 function baseline(){lastDb=db;statuses=new WeakMap();for(const t of db.tasks){statuses.set(t,t.s);if(t.demo)demos.add(t)}}
 let lastCount=db.tasks.length
 baseline();sig=signature()
 const baseSave=save
 window.save=function(...args){
  const ok=baseSave.apply(this,args)
  if(ok)try{
   if(db!==lastDb||db.tasks.length&&db.tasks.every(t=>!statuses.has(t))&&lastCount){baseline();lastCount=db.tasks.length;sig=signature();return ok}
   const done=[]
   for(const t of db.tasks){
    const prev=statuses.get(t)
    if(t.demo)demos.add(t)
    else if(t.s===2&&prev!==undefined&&prev!==2){if(!demos.has(t))done.push(t)}
    if(!t.demo&&t.s!==2)demos.delete(t)
    statuses.set(t,t.s)
   }
   lastCount=db.tasks.length
   const next=signature()
   if(next!==sig){sig=next;if(!done.length)sm.update({workAt:Date.now()})}
   if(done.length){
    if(done.length>1){for(const t of done.slice(0,-1))growth.completeTask(t)}
    setTimeout(()=>notifyTaskDone(done[done.length-1]),0)
   }
  }catch(err){console.warn(err)}
  return ok
 }

 // ---------- Click & petting ----------
 const LINES=['嘿嘿，摸头最舒服了～','我在这儿陪着你呢。','记得喝口水哦！','嗯？找我有事吗？','今天也要元气满满！','咚咚～我随时待命。']
 let clicks=[],clickTimer=null
 function pickLine(){
  const g=growth.snapshot(),left=db.tasks.filter(t=>t.s===0).length
  if(sm.state==='sleep')return '唔…我刚醒，有什么事吗？'
  if(g.satiety<30)return '肚子咕咕叫了，右键我可以投喂零食～'
  const r=Math.random()
  if(g.todayCompleted&&r<.4)return '今天已经完成 '+g.todayCompleted+' 件啦，超棒！'
  if(left&&r<.7)return '还有 '+left+' 项待办，我们一起慢慢搞定！'
  if(!left&&r<.6)return '待办都清空啦，给你比个心！'
  return LINES[Math.floor(Math.random()*LINES.length)]
 }
 function petOnce(){
  touch()
  const now=Date.now()
  clicks=clicks.filter(t=>now-t<5000);clicks.push(now)
  const line=pickLine()
  if(clicks.length>=3){
   clicks=[]
   const r=growth.pet()
   sm.flash('happy',5500);bounce('combo');particle(['♥','★','♥'],'pink',5)
   if(!r.limited&&r.mood)gain('+'+r.mood+' 心情')
   say2(r.limited?'哈哈，好痒好痒～':'被你摸得好开心呀！',{icon:'💞'})
   return
  }
  bounce();particle(['♥','✦'],'pink',2)
  if(sm.state==='sleep')sm.flash('idle',8000)
  say2(line,{icon:'🐾'})
 }
 function click(e,expand){
  clearTimeout(clickTimer);clickTimer=null
  if(e.ctrlKey||e.metaKey||e.shiftKey){petOnce();return}
  if(e.detail>=2){expand();return}
  clickTimer=setTimeout(()=>{clickTimer=null;if(folded())petOnce()},300)
 }
 // Rubbing the pointer back and forth over the pet counts as petting.
 let rub={dir:0,x:0,turns:0,at:0}
 pet.addEventListener('pointermove',e=>{
  if(e.buttons)return
  const dx=e.clientX-rub.x
  if(Math.abs(dx)<6)return
  const dir=Math.sign(dx);rub.x=e.clientX
  if(rub.dir&&dir!==rub.dir){
   const now=Date.now()
   if(now-rub.at>900)rub.turns=0
   rub.at=now
   if(++rub.turns>=6){rub.turns=0;petOnce();petOnce();petOnce()}
  }
  rub.dir=dir
 })

 // ---------- Feeding ----------
 function avatar(){
  const c=stage.querySelector('canvas')
  if(c)try{return c.toDataURL('image/png')}catch{return ''}
  const img=stage.querySelector('img')
  if(img)try{const cv=document.createElement('canvas');cv.width=120;cv.height=130;const k=Math.min(120/img.naturalWidth,130/img.naturalHeight);const w=img.naturalWidth*k,h=img.naturalHeight*k;cv.getContext('2d').drawImage(img,(120-w)/2,130-h,w,h);return cv.toDataURL('image/png')}catch{return ''}
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(ctl.getDefaultSvg())
 }
 function feed(id){
  const r=growth.feed(id)
  if(!r)return null
  touch()
  if(shown?.mode==='dock')hideBubble()
  pet.classList.remove('pi-drop','pi-dragging')
  if(r.full){say2('吃得好饱啦，晚点再喂我吧～',{icon:'😋',force:true});panelNote('吃得好饱啦，晚点再喂我吧～');return r}
  const line=r.snack.thanks+(r.xp?'':'（今日零食成长值已领完）')
  if(folded()){
   sm.flash('happy',6000);bounce('eat');particle([r.snack.icon,'♥','✦'],'pink',4)
   gain([r.mood?'+'+r.mood+' 心情':'+'+(r.satiety||r.snack.satiety)+' 饱腹',r.xp?'+'+r.xp+' 成长值':''].filter(Boolean).join(' '))
   speechLock=Date.now()+3500
   say2(line,{icon:r.snack.icon,force:true,ttl:3400})
   if(r.leveledUp)setTimeout(()=>celebrate(r),1600)
  }else{
   panelNote(r.snack.icon+' '+line+(r.mood?' +'+r.mood+' 心情':'')+(r.xp?' +'+r.xp+' 成长值':''))
   if(r.leveledUp)say('🎉 桌宠升到 Lv.'+r.level+'「'+r.title+'」')
  }
  return r
 }
 function openDock(){
  if(shown?.mode==='reminder')return
  if(!folded())return
  const g=growth.snapshot()
  showBubble({mode:'dock',name:ctl.getActive().name,avatar:avatar(),mood:g.mood,satiety:g.satiety,snacks:PetGrowth.SNACKS.map(({id,icon,name})=>({id,icon,name}))})
 }

 // ---------- Events ----------
 function menuAction(action){
  if(action==='feed'){openDock();return true}
  if(action==='remind'){showReminder();return true}
  if(typeof action==='string'&&action.startsWith('state-')){
   const s=action.slice(6)
   if(s==='auto')sm.clear();else sm.set(s)
   say2(s==='auto'?'好哒，我自己安排状态～':'进入「'+PetState.LABELS[s]+'」状态！',{icon:'✨',ttl:1800})
   refreshPanel();return true
  }
  return false
 }
 function onEvent(action,d={}){
  if(action==='menu')return menuAction(d.action)
  if(action==='drag'){pet.classList.toggle('pi-dragging',!!d.active);if(!d.active)pet.classList.remove('pi-drop');return}
  if(action==='dragover'){pet.classList.toggle('pi-drop',!!d.over);return}
  if(action==='feed')return feed(d.snack)
  if(action==='pet'){hideBubble();petOnce();return}
  if(!shown||(d.id&&d.id!==shown.id))return
  if(shown.mode==='reminder'&&['done','later','dismiss'].includes(action))return reminderAction(action)
  if(action==='closed'||action==='dismiss'){shown=null;clearTimeout(webTimer);webBox?.remove();webBox=null}
 }
 native?.onEvent(onEvent)
 let menuSig=''
 function syncMenu(){
  if(!native)return
  const s={hasDue:hasDue(),state:sm.override},k=s.hasDue+s.state
  if(k!==menuSig){menuSig=k;native.menu(s)}
 }

 // ---------- Panel card ----------
 let panelHost=null,noteText='',noteTimer=null
 function panelNote(t){noteText=t;clearTimeout(noteTimer);noteTimer=setTimeout(()=>{noteText='';refreshPanel()},3500);refreshPanel()}
 function snackRow(target){
  const row=el('div','pi-snacks')
  for(const s of PetGrowth.SNACKS){
   const b=mk('pi-snack','',e=>{if(e.detail===0||!target)feed(s.id)},'投喂'+s.name)
   b.append(el('span','pi-snack-ico',s.icon),el('small','',s.name))
   if(target)bindDrag(b,s,target)
   row.append(b)
  }
  return row
 }
 function bindDrag(b,s,target){
  b.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   e.preventDefault()
   const x0=e.clientX,y0=e.clientY;let ghost=null
   const over=ev=>{const r=target.getBoundingClientRect();return ev.clientX>=r.left-6&&ev.clientX<=r.right+6&&ev.clientY>=r.top-6&&ev.clientY<=r.bottom+6}
   const move=ev=>{
    if(!ghost&&Math.hypot(ev.clientX-x0,ev.clientY-y0)<5)return
    if(!ghost){ghost=el('div','pi-ghost',s.icon);document.body.append(ghost);target.classList.add('pi-ready')}
    ghost.style.left=ev.clientX+'px';ghost.style.top=ev.clientY+'px'
    target.classList.toggle('pi-over',over(ev))
   }
   const up=ev=>{
    removeEventListener('pointermove',move,true);removeEventListener('pointerup',up,true);removeEventListener('pointercancel',up,true)
    const dragged=!!ghost;ghost?.remove();target.classList.remove('pi-ready','pi-over')
    if(ev.type==='pointerup'&&(!dragged||over(ev)))feed(s.id)
   }
   addEventListener('pointermove',move,true);addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true)
  })
 }
 function bar(label,value,tone,text){
  const w=el('div','pi-bar '+tone),top=el('div','pi-bar-top'),track=el('div','pi-track'),fill=el('i')
  top.append(el('span','',label),el('span','',text??Math.round(value)+'%'))
  fill.style.width=Math.max(0,Math.min(100,value))+'%';track.append(fill);w.append(top,track)
  return w
 }
 function renderCard(){
  const g=growth.snapshot(),active=ctl.getActive()
  const card=el('section','pi-card')
  card.setAttribute('aria-label','成长与互动')
  const head=el('div','pi-head'),face=el('div','pi-face'),img=el('img')
  img.src=avatar();img.alt='';img.draggable=false;face.append(img);face.title='把零食拖到这里'
  face.onclick=()=>{face.classList.remove('pi-hop');void face.offsetWidth;face.classList.add('pi-hop')}
  const info=el('div','pi-info')
  const line=el('div','pi-line')
  line.append(el('strong','',active.name),el('span','pi-lvl','Lv.'+g.level),el('span','pi-title',g.title))
  info.append(line,bar('成长',g.progress*100,'xp',g.levelXp+' / '+g.levelSpan))
  const bars=el('div','pi-bars');bars.append(bar('心情',g.mood,'mood'),bar('饱腹',g.satiety,'food'));info.append(bars)
  head.append(face,info)
  const stats=el('div','pi-stats','成长与互动 · 今日完成 '+g.todayCompleted+' 件 · 连续 '+g.streakDays+' 天 · 当前'+PetState.LABELS[sm.state])
  const states=el('div','pi-state-row')
  states.append(el('span','','状态'))
  for(const s of ['auto','focus','work','slack','sleep']){
   const b=mk('pi-chip',s==='auto'?'自动':PetState.LABELS[s],()=>{s==='auto'?sm.clear():sm.set(s);refreshPanel()})
   b.setAttribute('aria-pressed',String(sm.override===s));states.append(b)
  }
  card.append(head,stats,snackRow(face),el('div','pi-note',noteText||'点击零食直接投喂，或拖到头像上'),states)
  return card
 }
 function refreshPanel(){if(panelHost?.isConnected)panelHost.replaceChildren(renderCard())}
 growth.onChange(()=>setTimeout(refreshPanel,0))

 window.petInteract={
  click,route,menuAction,hasDue,override:()=>sm.override,
  mountPanel:host=>{panelHost=host;host.replaceChildren(renderCard())}
 }
 window.PaperdayPet={
  setState:(state,opts)=>sm.set(state,opts||{}),
  clearState:()=>{sm.clear();return sm.state},
  notifyTaskDone,
  showReminder:(task,opts)=>showReminder(task,opts),
  getGrowth:()=>growth.snapshot(),
  feed,
  getState:()=>sm.state
 }
 pet.dataset.state=sm.state
 sm.update({pomodoro:pomodoroRunning()})
 syncMenu()
})()
