;(()=>{
 const studio=$('#studio'),status=$('#record-status'),main=$('main')
 const native=window.desktop
 const noteDrafts=new Map()
 native?.onRecordingBusy(()=>say('请先结束录制或等待保存完成'))
 const modes=[['message-circle','文字'],['audio-lines','录音'],['video','视频'],['history','记录']]
 const labels={voice:'录音',screen:'录屏',camera:'摄像头视频'}
 let active=null,lastURL=null,version=0,mode=0,picker=null,dbPromise
 const pad=v=>String(v).padStart(2,'0')
 const clock=ms=>[...(ms>=3600000?[Math.floor(ms/3600000)]:[]),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(pad).join(':')
 const bytes=n=>n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB'
 function icon(name,cls=''){
  const i=el('span',cls);i.innerHTML=icons[name];return i
 }
 function store(){
  return dbPromise??=new Promise((resolve,reject)=>{
   const req=indexedDB.open('paperday-meetings',1)
   req.onupgradeneeded=()=>{for(const s of ['sessions','chunks'])req.result.createObjectStore(s)}
   req.onerror=()=>{dbPromise=null;reject(req.error)}
   req.onsuccess=()=>resolve(req.result)
  })
 }
 async function transaction(write,perform){
  const storage=await store()
  return new Promise((resolve,reject)=>{
   const t=storage.transaction(['sessions','chunks'],write?'readwrite':'readonly')
   const result=perform(t.objectStore('sessions'),t.objectStore('chunks'))
   t.oncomplete=()=>resolve(result?.result)
   t.onabort=()=>reject(t.error||Error('无法写入'))
  })
 }
 const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
 const erase=id=>transaction(true,(s,c)=>{s.delete(id);c.delete(range(id))})
 const meta=m=>privateData.encode('sessions',m.id,m)
 const readMeta=m=>m&&privateData.decode('sessions',m.id,m)
 const fetchRecord=async id=>readMeta(await transaction(false,s=>s.get(id)))
 const refreshMeta=m=>transaction(true,s=>s.put(meta(m),m.id))
 async function trashed(){
  return (await transaction(false,s=>s.getAll())).map(readMeta).filter(m=>m.deletedAt)
 }
 async function trashAction(id,restore){
  const m=await fetchRecord(id)
  if(!m?.deletedAt)return
  if(restore){delete m.deletedAt;await refreshMeta(m);return}
  await erase(id)
  for(const t of [...db.tasks,...(db.bin||[]).filter(x=>x.kind==='tasks').map(x=>x.item)])if(t.recording===id)delete t.recording
  save()
 }
 function tabs(which){
  const strip=el('div','mode-tabs')
  modes.forEach(([symbol,label],i)=>{
   const b=btn(symbol,label,()=>switchMode(i),which===i?'chosen':'',which===i)
   b.setAttribute('aria-pressed',String(which===i))
   strip.append(b)
  })
  return strip
 }
 function attach(footer){
  footer.prepend(tabs(0))
  footer.append(btn('mic','打开会议录音',()=>switchMode(1),'record-shortcut'))
 }
 function releasePlayer(){
  for(const player of studio.querySelectorAll('audio,video'))player.pause()
  if(lastURL){URL.revokeObjectURL(lastURL);lastURL=null}
 }
 function message(text){
  const box=studio.querySelector('.record-error')
  if(box)box.textContent=text
  else say(text)
 }
 function switchMode(next,focus=true){
  if(active?.compact&&!active.stopping){expand(active);return}
  if(active){say('请先结束录制或等待保存完成');return}
  $('main > .finder-route')?.remove()
  version++;mode=next;releasePlayer();hideMenu();toast.hidden=true
  studio.replaceChildren()
  main.classList.toggle('studio-open',!!mode);studio.hidden=!mode
  if(!mode){
   if(focus)$('#composer textarea')?.focus()
   return
  }
  const center=el('div','studio-pane')
  studio.append(tabs(mode),center,el('div','record-error'))
  if(mode===3)historyList(center,version)
  else ready(center,mode===2)
 }
 function ready(pane,video){
  const card=el('div','capture-card')
  const hint=el('div','privacy','仅保存在本机 · 录制前请征得参会人同意')
  if(!video){
   const start=btn('mic','开始录音',()=>begin('voice',true,false),'mic-start')
   card.append(start,el('div','duration','00:00'),wave(),el('div','start-label','点击麦克风开始录音'))
  }else{
   let screen=true
   const selector=el('div','video-choice'),preview=el('div','video-cover')
   const mic=el('input'),system=el('input')
   mic.type=system.type='checkbox';mic.checked=true
   const micLabel=el('label'),sysLabel=el('label')
   micLabel.append(mic,'麦克风')
   sysLabel.append(system,native?'系统声音（全局）':'共享声音')
   function select(value){
    screen=value
    display.classList.toggle('selected',value);camera.classList.toggle('selected',!value)
    sysLabel.hidden=!value||!!(native&&native.capturePlatform!=='win32')
    preview.replaceChildren(icon(value?'monitor':'video'),el('span','',value?'选择屏幕或窗口后开始':'点击开始后启用摄像头'))
    start.textContent=value?'选择录屏范围':'开始录像'
   }
   const display=btn('monitor','录屏',()=>select(true),'',true),camera=btn('video','摄像头',()=>select(false),'',true)
   const start=btn(null,'开始视频录制',()=>begin(screen?'screen':'camera',mic.checked,!sysLabel.hidden&&system.checked),'rec-primary')
   selector.append(display,camera)
   const options=el('div','rec-options');options.append(micLabel,sysLabel)
   select(true)
   card.append(selector,preview,options,start)
  }
  pane.append(card)
  function processing(){
   const config=meetingAI.savedModel()
   pane.querySelector('.ai-auto')?.remove()
   const opt=el('div','ai-auto')
   pane.insertBefore(opt,hint)
   if(!config){
    const check=el('input'),label=el('label','rec-options')
    check.type='checkbox';check.checked=localStorage.getItem('meeting-auto')==='yes'
    check.onchange=()=>localStorage.setItem('meeting-auto',check.checked?'yes':'no')
    label.append(check,'结束后在本机区分发言人、转写并筛选待办')
    opt.append(label)
    pane.plan=()=>({transcribe:check.checked})
    return
   }
   const choice=localStorage.getItem('meeting-after')
   let current=['save','local','ai'].includes(choice)?choice:'ai'
   const actions=el('div','after-choices')
   const note=el('span','after-model')
   const choices=[['save','仅保存'],['local','本机转写'],['ai','AI 整理']]
   function paint(){
    choices.forEach(([value],i)=>actions.children[i].setAttribute('aria-pressed',String(current===value)))
    note.textContent=current==='ai'?config.provider+' · '+config.model:current==='local'?'本机区分发言人、转写并筛选待办':'仅保留原始录制'
    note.title=note.textContent
    hint.textContent=current==='ai'?'结束后自动发送转写稿，音视频留在本机。请先征得参会人同意。':'仅保存在本机 · 录制前请征得参会人同意'
   }
   for(const [value,name] of choices)actions.append(btn(value==='ai'?'sparkles':null,name,()=>{
    current=value;localStorage.setItem('meeting-after',value);paint()
   },'after-choice',true))
   opt.append(actions,note);paint()
   pane.plan=()=>({transcribe:current!=='save',config:current==='ai'?config:null})
  }
  pane.append(hint)
  if(window.meetingAI){pane.refreshPlan=processing;processing()}

 }
 function wave(){
  const box=el('div','wave')
  for(let i=0;i<46;i++)box.append(el('i'))
  return box
 }
 function lock(busy){
  native?.control(busy?'record-start':'record-end')
  for(const b of studio.querySelectorAll('.mode-tabs button'))b.disabled=busy
 }
 function clean(r){
  clearInterval(r.tick)
  for(const stream of r.inputs)for(const track of stream.getTracks())track.stop()
  r.ctx?.close().catch(()=>{})
  if(picker){native.answerScreen(null);picker.reject(Error('cancel'));picker=null}
 }
 function abortSetup(){
  if(!active||active.recorder)return
  const r=active
  active=null;clean(r);lock(false);switchMode(mode)
 }
 async function chooseDisplay(r,options){
  const sources=await native.screenList()
  if(active!==r||!sources.length)throw Error('no-source')
  return new Promise((resolve,reject)=>{
   picker={reject}
   const grid=el('div','source-grid')
   for(const source of sources){
    const b=btn(null,source.name,()=>{
     if(active!==r||!picker)return
     r.singleWindow=source.id.startsWith('window:');picker=null;native.answerScreen(source.id)
     resolve(navigator.mediaDevices.getDisplayMedia(options))
     r.pane.replaceChildren(el('p','privacy','正在连接录屏设备…'),btn(null,'取消',abortSetup,'rec-secondary',true))
    },'source')
    if(source.displayId)b.dataset.displayId=source.displayId
    const img=el('img');img.src=source.thumb;img.alt=''
    b.append(img,el('span','',source.name));grid.append(b)
   }
   r.pane.replaceChildren(el('strong','','选择要录制的屏幕或窗口'),grid,btn(null,'取消',abortSetup,'rec-secondary',true))
  })
 }
 async function begin(kind,mic,system){
  if(active)return
  const pane=studio.querySelector('.studio-pane')
  const r=active={kind,pane,plan:pane.plan?.(),inputs:[],writes:Promise.resolve(),count:0,saved:0,elapsed:0}
  status.hidden=true;lock(true);message('')
  pane.replaceChildren(el('p','privacy','等待设备授权…'),btn(null,'取消',abortSetup,'rec-secondary',true))
  async function acquire(request){
   const stream=await request
   if(active!==r){stream.getTracks().forEach(t=>t.stop());throw Error('cancel')}
   r.inputs.push(stream);return stream
  }
  try{
   const devices=navigator.mediaDevices
   if(!devices||!window.MediaRecorder)throw Error('unsupported')
   if(kind==='screen'){
    const options={video:{frameRate:{ideal:20,max:30},width:{ideal:1920},height:{ideal:1080}},audio:system}
    const display=await acquire(native?chooseDisplay(r,options):devices.getDisplayMedia(options))
    if(system&&!display.getAudioTracks().length)throw Error('no-system')
   }
   if(mic||kind==='camera')await acquire(devices.getUserMedia({audio:mic?{echoCancellation:true,noiseSuppression:true}:false,video:kind==='camera'?{width:{ideal:1280},height:{ideal:720}}:false}))
   await store()
   if(active!==r)return
   const tracks=r.inputs.flatMap(s=>s.getTracks())
   if(tracks.some(t=>t.readyState!=='live'))throw Error('ended')
   const audio=tracks.filter(t=>t.kind==='audio')
   const stream=new MediaStream(tracks.filter(t=>t.kind==='video'))
   if(audio.length){
    const ctx=r.ctx=new AudioContext()
    await ctx.resume()
    if(active!==r)return
    const mixer=ctx.createMediaStreamDestination()
    r.analyser=ctx.createAnalyser();r.analyser.fftSize=256
    for(const t of audio){
     const input=ctx.createMediaStreamSource(new MediaStream([t]))
     input.connect(r.analyser)
     if(audio.length>1)input.connect(mixer)
    }
    stream.addTrack(audio.length>1?mixer.stream.getAudioTracks()[0]:audio[0])
   }
   const video=kind!=='voice'
   const mime=(video?['video/webm;codecs=vp8,opus','video/webm','video/mp4']:['audio/webm;codecs=opus','audio/webm','audio/mp4']).find(t=>MediaRecorder.isTypeSupported(t))
   const rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:2400000,audioBitsPerSecond:96000})
   const now=new Date()
   r.meta={id:crypto.randomUUID(),kind,created:now.getTime(),name:labels[kind]+' · '+(now.getMonth()+1)+'月'+now.getDate()+'日 '+pad(now.getHours())+':'+pad(now.getMinutes()),size:0,duration:0,mic,system}
   rec.ondataavailable=e=>appendChunk(r,e.data)
   rec.onerror=()=>{r.interrupted=true;stop(r)}
   rec.onstop=()=>finish(r)
   for(const t of tracks)t.onended=()=>stop(r)
   rec.start(2000)
   r.recorder=rec;r.since=performance.now()
   live(r,stream)
  }catch(e){
   if(active!==r)return
   clean(r);active=null;lock(false);switchMode(mode)
   message(e.message==='no-system'?'没有共享声音，请勾选共享音频或关闭声音选项':e.name==='NotAllowedError'?'已取消或未授权，请检查系统录制权限':e.name==='NotFoundError'?'没有找到所需设备，请检查麦克风或摄像头':'无法开始录制，请检查设备、权限和本地存储')
  }
 }
 const elapsed=r=>r.elapsed+(r.since==null?0:performance.now()-r.since)
 function updateMini(r){
  const data={time:clock(elapsed(r)),paused:r.since==null,dark:document.body.classList.contains('night'),label:'正在'+labels[r.kind]}
  const key=JSON.stringify(data)
  if(r.lastMini===key)return
  r.lastMini=key
  if(!r.inline){native.mini(data);return}
  const caption=(data.paused?'已暂停':data.label)+' · '+data.time
  if(r.caption?.isConnected&&r.inlinePaused===data.paused){r.caption.textContent=caption;return}
  r.inlinePaused=data.paused
  const pause=btn(data.paused?'play':'pause',data.paused?'继续录制':'暂停录制',()=>r.pause.click())
  status.hidden=false
  status.replaceChildren(btn('picture-in-picture-2','展开录制',()=>expand(r)),r.caption=el('span','grow',caption),pause,btn('square','结束录制',()=>stop(r),'rec-stop'))
 }
 function compact(){
  const r=active
  if(!r?.recorder||r.stopping)return false
  hideMenu()
  if(r.compact){expand(r);return true}
  r.compact=true
  studio.hidden=true;main.classList.remove('studio-open')
  r.inline=!native||(native.capturePlatform==='darwin'&&r.kind==='screen'&&!r.singleWindow)
  updateMini(r)
  return true
 }
 function expand(r){
  hideMenu()
  if(r.inline)status.hidden=true
  native?.mini(null)
  r.compact=false;r.lastMini=null
  studio.hidden=false;main.classList.add('studio-open')
 }
 native?.onMini(action=>{
  const r=active
  if(action==='minimized'){if(!r?.compact)compact();return}
  if(!r?.compact||r.stopping)return
  if(action==='toggle')r.pause.click()
  if(action==='stop')stop(r)
  if(action==='expand')expand(r)
  if(action==='fallback'){r.inline=true;r.lastMini=null;updateMini(r)}
 })
 function live(r,stream){
  const panel=el('div','capture-card live-card')
  const clockText=el('div','duration','00:00'),bars=wave()
  const label=el('div','rec-live','正在'+labels[r.kind])
  const preview=el('video','live-preview')
  if(r.kind!=='voice'){
   preview.muted=true;preview.playsInline=true;preview.autoplay=true;preview.srcObject=stream
   panel.append(preview)
  }else panel.append(icon('mic','mic-live'))
  const controls=el('div','rec-controls')
  const pause=r.pause=btn('pause','暂停录制',()=>{
   const running=r.recorder.state==='recording'
   if(running){r.recorder.pause();r.elapsed=elapsed(r);r.since=null}
   else{r.recorder.resume();r.since=performance.now()}
   pause.innerHTML=icons[running?'play':'pause']
   pause.title=running?'继续录制':'暂停录制';pause.setAttribute('aria-label',pause.title)
   label.textContent=running?'已暂停':'正在'+labels[r.kind]
   panel.classList.toggle('paused',running)
   if(r.compact)updateMini(r)
  },'rec-round')
  const discard=btn('trash-2','放弃录制',()=>{
   if(!r.confirm){r.confirm=true;discard.classList.add('armed');label.textContent='再次点删除以放弃';setTimeout(()=>{r.confirm=false;discard.classList.remove('armed');label.textContent=r.since==null?'已暂停':'正在'+labels[r.kind]},3000);return}
   r.drop=true;stop(r)
  },'rec-round')
  controls.append(discard,pause,btn('square','结束录制',()=>stop(r),'rec-stop',true),btn('picture-in-picture-2','收起录制',compact,'rec-round'))
  panel.append(label,clockText)
  if(r.analyser)panel.append(bars)
  panel.append(controls)
  r.pane.replaceChildren(panel,el('div','privacy',[r.meta.mic?'麦克风':null,r.meta.system?'共享声音':null].filter(Boolean).join(' + ')||'无声视频'))
  const samples=new Uint8Array(256)
  r.tick=setInterval(()=>{
   clockText.textContent=clock(elapsed(r))
   if(r.compact){updateMini(r);return}
   if(!r.analyser)return
   r.analyser.getByteTimeDomainData(samples)
   for(let i=0;i<bars.children.length;i++){
    const peak=Math.max(...samples.subarray(i*5,i*5+5).map(x=>Math.abs(x-128)))
    bars.children[i].style.height=(r.since==null?3:Math.min(37,3+peak*1.6))+'px'
   }
  },90)
 }
 function stop(r){
  if(active!==r||r.stopping)return
  native?.mini(null);r.stopping=true;r.elapsed=elapsed(r);r.since=null
  if(r.recorder.state!=='inactive')r.recorder.stop()
  clean(r)
  studio.hidden=true;main.classList.remove('studio-open')
  studio.replaceChildren()
  if(r.plan?.config&&!r.compact&&!r.drop){
   r.review=true;r.watch=new AbortController()
   const defer=()=>{r.review=false;r.watch.abort()}
   for(const type of ['pointerdown','keydown','wheel','input'])document.addEventListener(type,defer,{capture:true,signal:r.watch.signal})
  }
  progress(r)
 }
 function appendChunk(r,blob){
  if(!blob.size||r.drop)return
  const index=r.count++,duration=Math.round(elapsed(r))
  r.writes=r.writes.then(async()=>{
   if(r.failed||r.drop)return
   const m={...r.meta,type:blob.type||r.recorder.mimeType,size:r.meta.size+blob.size,duration}
   const payload=await privateData.media(true,[m.id,index],blob)
   await transaction(true,(s,c)=>{c.put(payload,[m.id,index]);s.put(meta(m),m.id)})
   r.meta=m;r.saved++
   if(r.stopping)progress(r)
  }).catch(()=>{r.failed=true;stop(r)})
 }
 function progress(r){
  status.hidden=false
  const bar=el('progress')
  bar.max=r.count+1;bar.value=r.saved
  status.replaceChildren(icon('audio-lines'),el('span','grow',r.drop?'正在移除录制…':'正在保存'+labels[r.kind]+' · '+bytes(r.meta.size)),bar)
 }
 async function finish(r){
  if(!r.stopping)stop(r)
  try{
   await r.writes
   if(r.drop){await erase(r.meta.id);status.hidden=true;return}
   if(!r.saved)throw Error('empty')
   const stored=await transaction(false,(_,c)=>c.count(range(r.meta.id)))
   if(stored!==r.saved)throw Error('missing segments')
   r.meta.complete=!r.failed&&!r.interrupted
   if(r.meta.complete)r.meta.duration=Math.round(r.elapsed)
   await refreshMeta(r.meta)
   const m=r.meta
   let next='回放并整理待办'
   // Transcribe every saved recording that has audio, even if the pre-recording choice was 仅保存.
   const hooked=typeof window.processMeeting==='function'
   const audible=!!(m.mic||m.system)
   const auto=hooked?r.plan?.transcribe:(window.meetingAI&&audible&&!m.transcript?true:r.plan?.transcribe)
   if(m.complete&&(auto||typeof window.processMeeting==='function')){
    const abort=new AbortController()
    const progress=el('progress');progress.max=100
    const text=el('span','grow','正在整理会议…')
    const cancel=btn('x','取消整理',()=>abort.abort())
    status.replaceChildren(icon('audio-lines'),text,progress,cancel)
    const update=(label,percent)=>{
     if(abort.signal.aborted)return
     text.textContent=label
     if(Number.isFinite(percent))progress.value=Math.max(0,Math.min(100,percent))
     else progress.removeAttribute('value')
    }
    try{
     const chunks=await privateData.chunks(m.id,await transaction(false,(_,c)=>c.getAll(range(m.id))))
     abort.signal.throwIfAborted()
     const media=new Blob(chunks,{type:m.type})
     let tasks
     if(auto){
      m.segments=[];m.levels=Array(60).fill(0);m.transcript=await meetingAI.transcribe(media,m.duration,abort.signal,update,m.segments,m.levels)
      tasks=meetingAI.candidates(m.transcript)
      next='查看转写稿'
     }else tasks=await Promise.race([
      new Promise((_,reject)=>abort.signal.addEventListener('abort',()=>reject(Error('cancel')),{once:true})),
      window.processMeeting({media,kind:m.kind,signal:abort.signal,update})
     ])
     if(!Array.isArray(tasks)||!tasks.every(t=>typeof t==='string'))throw Error()
     m.draft=m.generated=tasks.join('\n')
     await refreshMeta(m)
     if(m.draft)next='查看待办草稿'
     if(r.plan?.config){
      try{
       abort.signal.throwIfAborted()
       update('正在连接模型…')
       const {summary,draft,report}=await meetingAI.organize(r.plan.config,meetingAI.withSpeakers(m),abort.signal,update)
       abort.signal.throwIfAborted()
       const result={...m,report,summary,draft,generated:draft,organized:true}
       await refreshMeta(result)
       Object.assign(m,result)
       next=draft?'确认待办':'查看会议摘要'
      }catch(err){
       m.aiIssue=abort.signal.aborted?'整理已取消':err.message
       next='已转写 · '+m.aiIssue.slice(0,25)
       await refreshMeta(m)
      }
     }
    }catch(e){next=abort.signal.aborted?'已取消整理':'转写失败，点击重试';if(!abort.signal.aborted&&auto)next=e.message.slice(0,24)}
   }
   status.replaceChildren(btn(m.kind==='voice'?'file-audio':'file-video',(m.complete?'已保存':'仅部分保存')+' · '+clock(m.duration)+'　'+next,()=>open(m.id),'grow',true),btn('x','隐藏记录提示',()=>status.hidden=true))
  }catch{
   status.replaceChildren(el('span','grow','录制未完整保存，请检查空间和记录列表'),btn('x','隐藏记录提示',()=>status.hidden=true))
  }finally{
   r.watch?.abort()
   lock(false);active=null;mode=0
   if(r.review&&r.meta.organized&&!document.querySelector('dialog[open]')&&$('#appearance').hidden){
    status.hidden=true;open(r.meta.id,true)
   }
  }
 }
 async function historyList(pane,token){
  pane.append(el('strong','','本机会议记录'))
  try{
   const records=(await transaction(false,s=>s.getAll())).map(readMeta).filter(m=>!m.deletedAt)
   if(token!==version)return
   for(const m of records.sort((a,b)=>b.created-a.created)){
    const item=btn(m.kind==='voice'?'file-audio':'file-video',m.name,()=>open(m.id),'record-row')
    const text=el('span','grow');text.append(el('strong','',m.report?.title||m.name),el('small','',(m.report?.title?m.name+' · ':'')+(m.complete?'':'未完整保存 · ')+clock(m.duration)+' · '+bytes(m.size)))
    item.append(text,icon('chevron-right'));pane.append(item)
   }
   if(!records.length)pane.append(el('div','privacy','还没有录制内容，选择上方的录音或视频开始。'))
   else pane.append(el('div','privacy','音视频保存在本机，不包含在 JSON 备份中。'))
  }catch{if(token===version)message('无法读取本机记录')}
 }
 function voicePlayer(player,blob,m){
  player.controls=false
  const wrap=el('div','voice-review'),bars=el('div','voice-bars'),track=el('div','voice-track')
  const action=btn('play','播放录音',()=>player.paused?player.play().catch(()=>message('无法播放，请重试')):player.pause(),'voice-play')
  const slider=el('input')
  slider.type='range';slider.min=0;slider.max=m.duration;slider.step=100;slider.value=0;slider.setAttribute('aria-label','播放进度')
  const time=el('div','voice-time')
  const speed=btn(null,'播放速度',()=>{player.playbackRate=({1:1.25,1.25:1.5,1.5:2,2:1})[player.playbackRate]||1;speed.textContent=player.playbackRate+'×'},'voice-speed')
  speed.textContent='1×'
  time.append(el('span','','00:00'),el('span','',clock(m.duration)))
  for(let i=0;i<60;i++)bars.append(el('i'))
  track.append(bars,slider);wrap.append(time,track,speed,action)
  function sync(){
   action.innerHTML=icons[player.paused?'play':'pause']
   action.title=player.paused?'播放录音':'暂停播放'
   action.setAttribute('aria-label',action.title)
   const ms=player.currentTime*1000
   wrap.style.setProperty('--played',Math.min(100,ms/m.duration*100)+'%');slider.value=ms;time.firstChild.textContent=clock(ms)
   for(let i=0;i<60;i++)bars.children[i].classList.toggle('played',i<ms/m.duration*60)
  }
  slider.oninput=()=>{player.currentTime=Number(slider.value)/1000;sync()}
  player.ontimeupdate=player.onplay=player.onpause=sync
  if(m.duration>=600000&&m.levels?.length){
   const peak=Math.max(.01,...m.levels)
   m.levels.forEach((n,i)=>bars.children[i].style.height=(4+29*Math.pow(n/peak,.6))+'px')
  }else if(window.MeetingMedia&&m.duration<600000){
   ;(async()=>{
    const {Input,BlobSource,AudioBufferSink,WEBM,MP4}=MeetingMedia
    const source=new Input({source:new BlobSource(blob),formats:[WEBM,MP4]})
    try{
     const levels=new Float32Array(60)
     const sink=new AudioBufferSink(await source.getPrimaryAudioTrack())
     for await(const {timestamp,buffer} of sink.buffers()){
      if(!wrap.isConnected)return
      const data=buffer.getChannelData(0)
      for(let i=0;i<data.length;i+=8){
       const index=Math.min(59,Math.max(0,Math.floor((timestamp+i/buffer.sampleRate)*60000/m.duration)))
       levels[index]=Math.max(levels[index],Math.abs(data[i]))
      }
     }
     const peak=Math.max(.01,...levels)
     levels.forEach((n,i)=>bars.children[i].style.height=(4+29*Math.pow(n/peak,.6))+'px')
    }finally{source.dispose?.()}
   })().catch(()=>{})
  }
  return wrap
 }
 function aiPanel(m,blob,editor,options,player,fresh,view){
  const box=el('section','ai-box')
  const line=el('div','record-tools')
  const feedback=el('div','ai-feedback')
  const content=el('div','ai-transcript minutes-body'),summary=el('div','ai-summary minutes-body')
  const tabs=el('div','review-tabs')
  const brief=el('div','meeting-brief')
  const digest=el('span')
  brief.append(el('strong','','会议摘要'),digest)
  const views=[editor,content,summary]
  const names=['待办草稿','转写原文','AI 总结']
  const buttons=names.map((name,i)=>btn(null,name,()=>select(i),'',true))
  tabs.append(buttons[1],buttons[2],buttons[0])
  const poster=btn('picture-in-picture-2','总结图',()=>minutes.preview(m,editor.value),'poster-btn',true)
  const top=el('div','minutes-meta')
  const heading=el('strong','grow')
  const ask=btn('message-circle','会议问答',()=>paperAI.ask(m),'poster-btn',true)
  top.append(heading,ask,poster)
  const transcriptView=minutes.timeline(content,player,clock,refreshMeta)
  function select(n){
   if(n===2)minutes.render(summary,m,editor.value)
   views.forEach((v,i)=>{v.hidden=i!==n;buttons[i].setAttribute('aria-pressed',String(i===n))})
   options.hidden=n!==0;brief.hidden=n!==0||!m.summary
   local.hidden=!!m.transcript&&n!==1
   cloud.hidden=!m.transcript||(m.organized&&n===1)
   feedback.textContent=''
  }
  function show(view=0){
   transcriptView(m)
   minutes.render(summary,m,editor.value)
   heading.textContent=m.report?.title||({voice:'录音记录',screen:'录屏记录',camera:'录像记录'}[m.kind]||m.name)
   heading.title=heading.textContent
   ask.hidden=!m.transcript
   poster.hidden=!m.summary
   digest.textContent=m.summary||''
   
   buttons[1].hidden=!m.transcript
   buttons[2].hidden=!m.summary
   if(m.transcript){local.title='重新转写';local.setAttribute('aria-label',local.title);local.innerHTML=icons['audio-lines']}
   select(view)
  }
  async function run(remote){
   if(active)return
   const abort=new AbortController()
   const cancel=btn('x','取消处理',()=>{abort.abort();native.stopAI()})
   const label=el('span','grow',remote?'模型正在整理…':'本机转写中…')
   const bar=el('progress');bar.max=100
   feedback.replaceChildren(label,bar,cancel)
   active={stopping:true};lock(true)
   const disabled=[...studio.querySelectorAll('.studio-pane button:not(:disabled)')].filter(b=>b!==cancel)
   disabled.forEach(b=>b.disabled=true)
   editor.disabled=true
   try{
    let tasks,patch
    if(remote){
     const result=await native.summarize(remote,meetingAI.withSpeakers(m))
     abort.signal.throwIfAborted()
     if(result.error)throw Error(result.error)
     patch={report:result.report,summary:result.summary,organized:true,aiIssue:''};tasks=result.tasks
    }else{
     const segments=[],levels=Array(60).fill(0)
     const text=await meetingAI.transcribe(blob,m.duration,abort.signal,(t,v)=>{label.textContent=t;bar.value=v||0},segments,levels)
     patch={speakerNames:{},segments,levels,report:null,transcript:text,summary:'',organized:false,aiIssue:''};tasks=meetingAI.candidates(text)
    }
    const original=editor.value.trim()===m.generated?.trim()?'':editor.value.trim()
    patch.generated=tasks.join('\n')
    patch.draft=[...new Set([original,...tasks].filter(Boolean))].join('\n')
    await refreshMeta({...m,...patch})
    Object.assign(m,patch)
    editor.value=m.draft;editor.dispatchEvent(new Event('draftchange'));noteDrafts.set(m.id,m.draft)
    show(remote&&m.summary?2:0)
    feedback.textContent=tasks.length?'已提取 '+tasks.length+' 条候选，请核对后添加':'已整理，未找到明确待办'
   }catch(err){feedback.textContent=abort.signal.aborted?'已取消，原记录保留':err.message||'处理失败，请重试'}
   finally{disabled.forEach(b=>b.disabled=false);editor.disabled=false;active=null;lock(false)}
  }
  const local=btn('audio-lines','本机转写',()=>run(false),'rec-secondary',true)
  async function requestOrganize(){
   if(active)return
   const config=meetingAI.savedModel?.()
   if(!config||!config.model){configureMeeting(run);return}
   const needsKey=['DeepSeek','OpenAI','阿里云百炼','OpenRouter'].includes(config.provider)
   let auth
   try{auth=await native.meetingKey('status',config)}catch{auth={error:'无法读取已保存密钥'}}
   if(auth?.error||(needsKey&&!auth?.saved)){configureMeeting(run);return}
   await run({...config,key:'',saved:!!auth?.saved})
   const issue=feedback.textContent||''
   if(/密钥|授权|401|403|请检查密钥|请在会议 AI 设置中记住密钥|无法读取已保存密钥/.test(issue))configureMeeting(run)
  }
  const cloud=btn('sparkles','AI 整理',()=>requestOrganize(),'rec-secondary',true)
  if(m.organized){cloud.innerHTML=icons['refresh-cw'];cloud.title='重新整理';cloud.setAttribute('aria-label',cloud.title)}
  line.append(tabs,local,cloud)
  box.append(line,top,feedback,content,summary,brief)
  show(view??(m.summary&&(!m.draft||!fresh)?2:0))
  if(m.aiIssue)feedback.textContent=m.aiIssue+'。已保留本机候选，可点击 AI 整理重试。'
  if(m.organized){

   if(!m.draft)feedback.textContent=m.generated?'待办草稿已清空':'未提取到明确待办，可手动补充。'
  }
  return box
 }
 async function open(id,fresh=false,view){
  if(active)return
  switchMode(3)
  const token=++version
  const pane=studio.querySelector('.studio-pane')
  pane.replaceChildren(el('div','privacy','读取本机记录…'))
  try{
   const m=await fetchRecord(id)
   if(token!==version)return
   if(m?.deletedAt){pane.replaceChildren(el('div','privacy','录制已移入回收站，可在数据管理中恢复。'));return}
   if(!m){pane.replaceChildren(el('div','privacy','本机未找到该录制，可能已经删除或来自其他设备。'));return}
   const chunks=await privateData.chunks(id,await transaction(false,(_,c)=>c.getAll(range(id))))
   if(token!==version)return
   if(!chunks.length)throw Error()
   const blob=new Blob(chunks,{type:m.type})
   lastURL=URL.createObjectURL(blob)
   const controls=el('div','record-tools')
   const download=btn('download','导出录制',()=>{
    const a=el('a');a.href=lastURL
    a.download=m.name.replace(/[\\/:*?"<>|]/g,'-')+(m.type.includes('mp4')?'.mp4':'.webm');a.click()
   })
   const remove=btn('trash-2','删除录制',async()=>{
    if(!remove.classList.contains('armed')){
     message('再次点击移入回收站，30 天内可恢复。')
     remove.classList.add('armed');return
    }
    try{
     remove.disabled=true;pane.querySelector('textarea').disabled=true
     m.deletedAt=Date.now();await refreshMeta(m);noteDrafts.delete(id)
     save();render();status.hidden=true;switchMode(3)
    }catch{remove.disabled=false;pane.querySelector('textarea').disabled=false;message('删除失败，请重试')}
   })
   controls.append(btn('arrow-left','返回记录',()=>switchMode(3)),el('strong','grow',minutes.date(m)),download,remove)
   const player=el(m.kind==='voice'?'audio':'video','playback')
   player.src=lastURL;player.controls=true;player.preload='metadata';player.playsInline=true
   player.onerror=()=>message('无法回放，请尝试导出文件。')
   const details=el('div','record-meta',clock(m.duration)+' · '+bytes(m.size)+(m.complete?'':' · 未完整保存'))
   const editor=el('textarea','meeting-tasks')
   editor.spellcheck=false
   editor.value=noteDrafts.get(id)??m.draft??''
   editor.oninput=()=>{
    m.draft=editor.value;noteDrafts.set(id,m.draft)
    refreshMeta({...m}).catch(()=>message('草稿未保存，请检查空间'))
   }
   editor.placeholder='边听边记，每行一条待办…';editor.setAttribute('aria-label','会议待办')
   const options=el('div','record-tools')
   const select=el('select');select.setAttribute('aria-label','会议待办分类')
   db.categories.forEach((c,i)=>select.add(new Option(c.name,i)))
   select.value=String(group)
   const add=btn('plus','添加到待办',()=>{
    const lines=editor.value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
    if(!lines.length)return editor.focus()
    if(lines.some(l=>l.length>500))return message('每条待办最多 500 字，请拆分长句。')
    const items=lines.map(text=>({text,g:Number(select.value),s:0,recording:id}))
    db.tasks.unshift(...items)
    try{privateData.storage.setItem(key,JSON.stringify(db))}catch{db.tasks.splice(0,items.length);return message('本机空间不足，待办未保存')}
    library.snapshot();noteDrafts.delete(id);m.confirmedTasks=lines.join('\n');m.draft='';refreshMeta(m).catch(()=>say('待办已保存，会议草稿未清空'))
    taskBoard.reveal(items[0]);taskFilter=-1;status.hidden=true;switchMode(0,false);go(0);say('已添加 '+items.length+' 条会议待办')
   },'rec-primary',true)
   if(m.organized){add.innerHTML=icons.check;add.append('确认添加');add.title='确认添加';add.setAttribute('aria-label',add.title)}
   const count=el('span','draft-count')
   function updateCount(){const n=editor.value.split(/\r?\n/).filter(t=>t.trim()).length;count.textContent=n?n+' 条':'每行一条'}
   updateCount();editor.addEventListener('input',updateCount);editor.addEventListener('draftchange',updateCount)
   options.classList.add('draft-actions')
   options.append(select,count,add)
   pane.classList.add('review')
   if(m.kind==='voice'&&m.duration>0&&window.MeetingMedia){
    const audio=voicePlayer(player,blob,m);details.replaceChildren(audio)
   }
   pane.replaceChildren(controls,player,details,window.meetingAI?aiPanel(m,blob,editor,options,player,fresh,view):el('small','privacy','桌面版支持本机中文转写'),editor,options)
  }catch{if(token===version)message('读取录制失败，请重试')}
 }
 window.meeting={searchRecords:async()=> (await transaction(false,s=>s.getAll())).map(readMeta).filter(m=>!m.deletedAt).sort((a,b)=>b.created-a.created),trashed,trashAction,open,attach,compact,busy:()=>!!active,closePanel:()=>switchMode(0,false)}
 if($('#composer'))attach(footer)
 toolItems.push(btn('history','会议记录',()=>switchMode(3),'',true))
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||studio.hidden||e.isComposing||document.querySelector('dialog[open]'))return
  if(active){if(!active.recorder&&!active.stopping)abortSetup();return}
  switchMode(0,false)
 })
 window.addEventListener('beforeunload',e=>{
  if(!active)return
  e.preventDefault();e.returnValue=true
 })
})()








