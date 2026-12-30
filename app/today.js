// Today, Pomodoro and work reports use local calendar boundaries.
window.workday=(()=>{
 const key='paperday-focus-v1'
 let data={log:[]},duration=25
 try{
  const saved=JSON.parse(privateData.storage.getItem(key))
  if(Array.isArray(saved?.log))data=saved
 }catch{}
 const persist=()=>{try{privateData.storage.setItem(key,JSON.stringify(data))}catch{say('专注记录保存失败，请检查存储空间')}}
 const clock=ms=>[Math.floor(Math.ceil(ms/1000)/60),Math.ceil(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')
 const strip=btn('sun','今日工作台',()=>open(),'today-strip')
 const caption=el('strong'),stats=el('span','grow'),counter=el('b')
 strip.append(caption,stats,counter)
 strip.insertAdjacentHTML('beforeend',icons['chevron-right'])
 $('nav').after(strip)
 const badge=el('span','focus-badge')
 $('.pet')?.append(badge)
 const startOf=(week=false)=>{
  const d=new Date()
  d.setHours(0,0,0,0)
  if(week)d.setDate(d.getDate()-(d.getDay()+6)%7)
  return d.getTime()
 }
 function focusTotals(from,until=Date.now()){
  const totals=new Map()
  for(const s of data.log){
   const ms=Math.min(s.end,until)-Math.max(from,s.start)
   if(ms>0)totals.set(s.title,(totals.get(s.title)||0)+ms)
  }
  return [...totals].sort((a,b)=>b[1]-a[1])
 }
 const minutes=(from,until)=>Math.floor(focusTotals(from,until).reduce((sum,[,ms])=>sum+ms,0)/60000)
 const completed=(from,until=Date.now())=>db.tasks.filter(t=>t.s===2&&t.completedAt>=from&&t.completedAt<=until)
 const pending=()=>db.tasks.filter(t=>t.s===0&&t.day&&t.day<=dayKey(new Date())).sort((a,b)=>(a.day+(a.time||'99')).localeCompare(b.day+(b.time||'99')))
 let panel,body,selected,records=[],loading=false,failed=false,day,screen
 const left=()=>data.run?Math.max(0,data.run.rest-(data.run.since?Date.now()-data.run.since:0)):0
 function tick(){
  const run=data.run
  if(run&&run.since&&left()===0){finish(true);return}
  if(day!==dayKey(new Date())){sync();if(panel?.open&&screen==='today')dashboard()}
  if(!run)return
  const value=clock(left())
  counter.textContent=value
  badge.textContent=(run.since?'':'Ⅱ ')+value
  const face=panel?.querySelector('.focus-clock')
  if(face)face.textContent=value
 }
 function sync(){
  day=dayKey(new Date())
  const run=data.run
  strip.hidden=!run&&tab!==0
  badge.hidden=!run
  badge.dataset.running=run?.since?"yes":"no"
  window.petLife?.sync()
  caption.textContent=run?(run.since?'专注中':'已暂停'):'今日'
  stats.textContent=run?run.title:pending().length+' 项待处理 · 已完成 '+completed(startOf()).length
  counter.textContent=run?clock(left()):'专注 '+minutes(startOf())+' 分钟'
  if(run)badge.textContent=(run.since?'':'Ⅱ ')+counter.textContent
 }
 function pause(){
  const run=data.run
  if(!run?.since)return
  const elapsed=Math.max(0,Math.min(run.rest,Date.now()-run.since))
  if(elapsed)run.parts.push({start:run.since,end:run.since+elapsed})
  run.rest-=elapsed;run.since=0
 }
 function finish(auto){
  if(!data.run)return
  pause()
  const run=data.run
  data.log=data.log.concat(run.parts.map(part=>({...part,title:run.title}))).filter(s=>s.end>Date.now()-90*86400000)
  delete data.run
  persist();sync()
  if(panel?.open&&screen==='today')dashboard()
  const message=auto?'专注完成，休息一下吧':'已记录本次专注时间'
  if(auto){
   window.petController?.react()
   window.taskAssistant?.chat(message)
   if(localStorage.getItem('alarm-sound')==='on')window.desktop?.storage('sound').catch(()=>{})
  }
  if(panel?.open&&screen==='today')body.querySelector('.focus-tip').textContent=message
  else if(!document.body.classList.contains('folded'))say(message)
 }
 function start(){
  if(data.run)return
  data.run={title:selected?.text||'自由专注',since:Date.now(),rest:duration*60000,parts:[]}
  persist();sync();dashboard()
 }
 function close(){panel?.close()}
 function open(task){
  if($('dialog[open]'))return
  selected=task||null
  panel=el('dialog','work-panel')
  panel.setAttribute('aria-label','今日工作台')
  const head=el('div','work-head'),tabs=el('div','work-tabs')
  for(const [id,name] of [['today','今日'],['daily','日报'],['weekly','周报']]){
   const b=btn(null,name,()=>{if(id!==screen)id==='today'?dashboard():report(id)},'',true)
   b.dataset.id=id;tabs.append(b)
  }
  head.append(tabs,btn('x','关闭工作台',close))
  body=el('div','work-body')
  panel.append(head,body);$('main').append(panel)
  const own=panel
  panel.onclose=()=>own.remove()
  panel.onkeydown=e=>e.stopPropagation()
  panel.showModal()
  records=[];loading=true;failed=false
  dashboard()
  meeting.searchRecords().then(rows=>{if(panel===own)records=rows}).catch(()=>{if(panel===own)failed=true}).finally(()=>{
   if(panel!==own||!own.open)return
   loading=false
   if(screen==='today')drawMeetings()
   else if(body.querySelector('.waiting'))report(screen)
  })
 }
 function switchTo(id){
  screen=id
  for(const b of panel.querySelectorAll('.work-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.id===id))
  body.replaceChildren();body.scrollTop=0
 }
 function section(title,count){
  const heading=el('div','work-section',title)
  if(count!==undefined)heading.append(el('small','',String(count)))
  return heading
 }
 function drawMeetings(){
  const box=body.querySelector('.work-meetings')
  const list=records.filter(m=>m.created>=startOf()&&m.created<=Date.now())
  box.replaceChildren(section('今日会议',list.length))
  if(loading||failed||!list.length)box.append(el('small','',loading?'正在读取…':failed?'无法读取会议记录':'今天还没有会议记录'))
  for(const m of list){
   const b=btn('headphones',m.name,()=>{if(meeting.busy())return say('请先结束录制');close();meeting.open(m.id)},'work-record')
   b.append(el('span','grow',m.report?.title||m.name),el('small','',new Date(m.created).toTimeString().slice(0,5)))
   box.append(b)
  }
 }
 function dashboard(){
  switchTo('today')
  const run=data.run,list=pending(),done=completed(startOf()),late=list.filter(t=>t.day<day)
  const summary=el('div','work-summary')
  summary.append(el('strong','grow',formatDay(day)),el('small','',done.length+' 项完成 · 专注 '+minutes(startOf())+' 分钟'))
  const focus=el('div','focus-card'),line=el('div','focus-line')
  const title=run?.title||selected?.text||'自由专注'
  const text=el('div','grow')
  text.append(el('small','focus-tip',run?(run.since?'正在专注':'专注已暂停'):'番茄专注'),el('strong','',title))
  text.title=title
  line.append(text,el('strong','focus-clock',clock(run?left():duration*60000)))
  const actions=el('div','focus-actions')
  if(!run){
   for(const n of [15,25,45]){
    const b=btn(null,n+' 分钟',()=>{duration=n;dashboard()},'',true)
    b.setAttribute('aria-pressed',String(duration===n));actions.append(b)
   }
   actions.append(btn('play','开始专注',start,'work-primary',true))
  }else{
   actions.append(btn(run.since?'pause':'play',run.since?'暂停':'继续',()=>{
    if(run.since)pause();else run.since=Date.now()
    persist();sync();dashboard()
   },'work-primary',true),btn('square','结束专注',()=>finish(false),'',true))
   if(window.petController)actions.append(btn('paw-print','收起为桌宠',()=>{close();petController.foldPreview()},'',true))
  }
  focus.append(line,actions)
  body.append(summary,focus)
  const upcoming=db.tasks.filter(t=>t.s===0&&t.day&&t.time&&!t.alerted).map(t=>({t,at:t.snooze||new Date(t.day+'T'+t.time).getTime()-(t.preAlerted?0:(t.lead||0)*60000)})).filter(v=>v.at>Date.now()).sort((a,b)=>a.at-b.at)[0]
  if(upcoming){
   const next=el('div','work-next')
   next.innerHTML=icons['alarm-clock']
   const date=new Date(upcoming.at)
   next.append(el('span','grow','下一次提醒 · '+(dayKey(date)===day?'':formatDay(dayKey(date))+' ')+date.toTimeString().slice(0,5)+'  '+upcoming.t.text))
   body.append(next)
  }
  function tasks(name,items){
   body.append(section(name,items.length))
   if(!items.length)body.append(el('small','','今天没有待处理的任务'))
   for(const t of items){
    const row=el('div','work-row')
    const complete=btn(null,'完成 '+t.text,()=>{close();move(t,2)},'box')
    const jump=btn(null,t.text,()=>{close();taskFilter=-1;taskBoard.reveal(t);go(0);[...article.querySelectorAll('.task-unit')].find(n=>n.task===t)?.querySelector('.grow')?.focus()},'grow',true)
    row.append(complete,jump,el('small','',t.day<day?t.day.slice(5):t.time||'全天'))
    if(!run){
     const pick=btn('target','专注于'+t.text,()=>{selected=selected===t?null:t;dashboard()})
     pick.setAttribute('aria-pressed',String(selected===t));row.append(pick)
    }
    body.append(row)
   }
  }
  tasks('今日待办',list.filter(t=>t.day===day))
  if(late.length)tasks('已逾期',late)
  body.append(el('div','work-meetings'));drawMeetings()
  const totals=focusTotals(startOf())
  if(totals.length){
   body.append(section('今日专注明细'))
   for(const [name,ms] of totals){
    const row=el('div','work-row')
    row.append(el('span','grow',name),el('small','',ms<60000?'不足 1 分钟':Math.floor(ms/60000)+' 分钟'))
    row.title=name;body.append(row)
   }
  }
 }
 const drafts=new Map()
 let currentReport=''
 function report(id,prior=false){
  switchTo(id)
  if(loading){body.append(el('p','waiting','正在读取本机记录…'));return}
  const weekly=id==='weekly',name=weekly?'周报':'日报'
  const start=new Date(startOf(weekly)),now=prior?start.getTime()-1:Date.now()
  if(prior)start.setDate(start.getDate()-7)
  const from=start.getTime(),end=dayKey(new Date(now))
  const range=weekly?dayKey(start)+' 至 '+end:end
  const key=currentReport=id+range,config=window.meetingAI?.savedModel()
  const done=completed(from,now),todo=prior?[]:pending()
  const notes=db.notes.filter(n=>n.updatedAt>=from&&n.updatedAt<=now&&(n.text||n.title)&&!n.workReport)
  const meetings=records.filter(m=>m.created>=from&&m.created<=now&&m.summary)
  const title=range+' 工作'+name
  const draft=drafts.get(key)||{notes:false,meetings:false}
  drafts.set(key,draft)
  function source(){
   const lines=[title,'专注时间：'+minutes(from,now)+' 分钟']
   function block(label,items){
    if(items.length)lines.push('',label,...items.map(s=>'• '+s))
   }
   block('已完成（'+done.length+'）',done.map(t=>dayKey(new Date(t.completedAt)).slice(5)+'  '+t.text))
   block('专注明细',focusTotals(from,now).filter(([,ms])=>ms>=60000).map(([name,ms])=>name+' · '+Math.floor(ms/60000)+' 分钟'))
   block('截至今天仍待处理',todo.map(t=>t.day.slice(5)+'  '+t.text))
   if(draft.notes)block('本期编辑的便签',notes.map(n=>[n.title,n.text].filter(Boolean).join(' · ')))
   if(draft.meetings)block('会议摘要',meetings.map(m=>(m.report?.title||m.name)+' · '+m.summary))
   return lines.join('\n')
  }
  const summary=el('div','work-summary')
  if(weekly){
   const switcher=el('div','report-weeks')
   for(const [label,value] of [['上周',true],['本周',false]]){
    const b=btn(null,label,()=>report(id,value),'',true)
    b.setAttribute('aria-pressed',String(value===prior));switcher.append(b)
   }
   summary.append(switcher)
  }else summary.append(el('strong','grow','今日工作日报'))
  summary.append(el('small','',range))
  const editor=el('textarea','work-text')
  editor.setAttribute('aria-label','报告正文')
  const hint=el('div','work-hint'),info=el('div','work-info'),checks=el('div','work-checks'),actions=el('div','work-actions')
  const target=config?config.provider+' · '+config.model:''
  info.textContent=config?'点击 AI 整理将正文发送到 '+target+'，可能产生费用。':'本机草稿可直接编辑和保存。'+(window.desktop?'配置会议 AI 后可生成报告。':'桌面版支持 AI 整理。')
  if(config)info.title=config.base
  function toggle(field,label,count){
   const box=el('label'),c=el('input')
   c.type='checkbox';c.checked=draft[field];c.disabled=!count
   c.onchange=()=>{
    draft[field]=c.checked
    if(!draft.edited)editor.value=source()
    else {
     hint.textContent='点击「更新素材」重新生成正文后才能发送。'
     draft.stale=true;generate.disabled=true
    }
   }
   box.append(c,label+' '+count);checks.append(box)
  }
  toggle('notes','便签',notes.length);toggle('meetings','会议摘要',meetings.length)
  const refresh=btn('rotate-ccw','更新素材',()=>{
   if(draft.edited&&refresh.dataset.armed!=='yes'){
    refresh.dataset.armed='yes';hint.textContent='再次点击更新素材将替换当前正文。';return
   }
   delete refresh.dataset.armed;delete draft.edited;delete draft.text;delete draft.stale;delete draft.notice
   generate.disabled=false
   editor.value=source();hint.textContent='已更新本机素材'
  },'',true)
  checks.append(refresh)
  editor.value=draft.edited?draft.text:source()
  editor.oninput=()=>{draft.text=editor.value;draft.edited=true;delete refresh.dataset.armed}
  hint.textContent=failed?'会议记录读取失败，未包含会议摘要。':'仅统计有完成时间的任务。勾选素材后可在正文中核对。'
  const copy=btn('copy','复制报告',async()=>{
   try{await navigator.clipboard.writeText(editor.value);hint.textContent='已复制到剪贴板'}catch{editor.focus();editor.select();hint.textContent='请使用系统复制快捷键'}
  },'',true)
  const keep=btn('sticky-note','存为便签',()=>{
   if(!editor.value.trim()){hint.textContent='请先填写正文';return}
   const n={title,text:editor.value.trim(),color:0,star:false,workReport:true,updatedAt:Date.now()}
   db.notes.unshift(n)
   if(!save()){db.notes.shift();hint.textContent='保存失败，请检查存储空间';return}
   close();go(3);openNote(n)
  },'',true)
  const generate=btn('sparkles',config?'AI 整理':'配置 AI',async()=>{
   if(!config){close();window.configureMeeting?.();return}
   if(meeting.busy()){hint.textContent='请等待会议处理结束';return}
   const raw=editor.value.trim()
   if(!raw||raw.length>40000){hint.textContent='正文长度需在 1 到 40000 字之间';return}
   if(draft.busy)return
   draft.busy=true
   hint.textContent='正在生成'+name+'，可以切换页面…'
   generate.disabled=editor.readOnly=keep.disabled=refresh.disabled=true
   for(const c of checks.querySelectorAll('input'))c.disabled=true
   try{
    const auth=await desktop.meetingKey('status',config)
    if(auth.error)throw Error(auth.error)
    if(!auth.saved&&['OpenAI','DeepSeek','阿里云百炼','OpenRouter'].includes(config.provider))throw Error('请在会议 AI 设置中保存密钥')
    const result=await desktop.summarize({...config,key:'',saved:auth.saved,workReport:name},raw)
    if(result.error||!result.text)throw Error(result.error||'未返回有效报告')
    draft.edited=true;draft.text=result.text;draft.notice='已生成'+name+'，请核对后保存。'
   }catch(e){draft.notice=e.message||'生成失败，已保留草稿'}
   finally{
    draft.busy=false
    if(panel?.open&&screen===id&&key===currentReport)report(id,prior)
   }
  },'work-primary',true)
  if(draft.busy){
   hint.textContent='正在生成'+name+'…'
   generate.disabled=editor.readOnly=keep.disabled=refresh.disabled=true
   for(const c of checks.querySelectorAll('input'))c.disabled=true
  }else if(draft.stale){generate.disabled=true;hint.textContent='点击「更新素材」重新生成正文后才能发送。'}
  else if(draft.notice)hint.textContent=draft.notice
  actions.append(copy,keep)
  if(window.desktop)actions.append(generate)
  body.append(summary,checks,editor,hint,info,actions)
 }
 sync();tick()
 setInterval(tick,1000)
 toolItems.push(btn('sun','今日工作台',()=>open(),'',true))
 return {open,sync}
})()
