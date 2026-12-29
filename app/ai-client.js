;(()=>{
 const api=window.desktop
 if(!api?.recognize)return
 // Decode only the audio track. Hold at most two minutes in PCM.
 async function transcribe(media,duration,signal,update,segments=[],levels=[]){
  const {Input,BlobSource,AudioBufferSink,WEBM,MP4,WAVE}=MeetingMedia
  const input=new Input({source:new BlobSource(media),formats:[WEBM,MP4,WAVE]})
  const lines=[]
  let data=new Float32Array(16000*20),used=0,quiet=0,seen=0
  const pcm=new Float32Array(16000*120)
  let filled=0,speaker,onset=0
  async function block(){
   if(!filled)return
   signal.throwIfAborted()
   update('本机区分发言人 · '+Math.round((seen+filled)/16000)+' 秒')
   const {turns=[]}=await api.diarize(pcm.slice(0,filled)).catch(()=>({}))
   signal.throwIfAborted()
   // Split mixed audio only once at a change of speaker, even when voices overlap.
   const cuts=[]
   const base=seen
   speaker=turns[0]?.speaker
   onset=base+16000*((turns[0]?.start||0)-.18)
   for(let i=1;i<turns.length;i++){
    const prev=turns[i-1],next=turns[i]
    if(prev.speaker!==next.speaker){
     cuts.push({at:Math.round(8000*(prev.end+next.start)),onset:base+16000*(next.start-.18),speaker:next.speaker})
    }
   }
   let cut=0
   for(let i=0;i<filled;i++){
    if(cut<cuts.length&&i>=cuts[cut].at){
     await flush()
     onset=cuts[cut].onset
     speaker=cuts[cut++].speaker
    }
    const value=pcm[i]
    data[used++]=value;seen++
    if(levels.length&&duration&&seen%8===0){
     const bucket=Math.min(59,Math.floor(seen*60/(16*duration)))
     levels[bucket]=Math.max(levels[bucket],Math.abs(value))
    }
    quiet=Math.abs(value)<.005?quiet+1:0
    if(used===data.length||(used>12000&&quiet>=7200)||(used>224000&&quiet>1600))await flush()
   }
   await flush()
   filled=0
  }
  const abort=()=>api.stopAI()
  signal.addEventListener('abort',abort,{once:true})
  async function flush(){
   signal.throwIfAborted()
   if(used>3200&&quiet<used){
    update('本机转写 · '+Math.round(seen/16000)+' 秒',duration?Math.min(98,seen/16000*100000/duration):undefined)
    const result=await api.recognize(data.slice(0,used))
    signal.throwIfAborted()
    if(result.error)throw Error(result.error)
    const text=result.text?.trim()
    if(text){
     const start=onset<seen?Math.max(seen-used,onset):seen-used
     lines.push(text)
     segments.push({ms:Math.round(start/16),text,speaker})
    }
   }
   used=quiet=0
  }
  try{
   update('正在读取音轨…',0)
   const track=await input.getPrimaryAudioTrack()
   if(!track)throw Error('无音轨，请开启麦克风或系统声音')
   const sink=new AudioBufferSink(track)
   for await(const {buffer:b} of sink.buffers()){
    signal.throwIfAborted()
    const channels=Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i))
    const stride=b.sampleRate/16000
    for(let i=0;i<b.length;i+=stride){
     const end=Math.min(b.length,Math.max(Math.floor(i)+1,Math.floor(i+stride)))
     let value=0
     for(const ch of channels)for(let j=Math.floor(i);j<end;j++)value+=ch[j]
     value/=channels.length*(end-Math.floor(i))
     pcm[filled++]=value
     if(filled===pcm.length)await block()
    }
   }
   await block()
   if(!lines.length)throw Error('未识别到清晰语音')
   return lines.join('\n')
  }finally{
   signal.removeEventListener('abort',abort)
   api.stopAI()
   input.dispose?.()
  }
 }
 function candidates(text){
  return [...new Set(text.split(/[。！？；\n]/).map(t=>t.trim()).filter(t=>t.length<=500&&
   /负责|请|记得|需要|务必|安排|明天|后天|下周|月底|提交|跟进|整理|交付|截止|发给|准备|确认|完成/.test(t)&&
   !/不用|不需要|无需|暂缓|取消|已经|已完成|完成了/.test(t)))]
 }
 function savedModel(){
  try{
   const {provider,base,model}=JSON.parse(localStorage.getItem('meeting-model-v1'))
   if(provider&&model&&base)return {provider,base,model}
  }catch{}
  return null
 }
 async function organize(config,transcript,signal,update){
  const auth=await api.meetingKey('status',config)
  signal.throwIfAborted()
  if(auth.error)throw Error(auth.error)
  if(!auth.saved&&['DeepSeek','OpenAI','阿里云百炼','OpenRouter'].includes(config.provider))throw Error('请在会议 AI 设置中记住密钥')
  const chunks=[]
  let rest=transcript
  while(rest.length>12000){
   const at=rest.lastIndexOf('\n',11999)
   const end=at>6000?at+1:12000
   chunks.push(rest.slice(0,end));rest=rest.slice(end)
  }
  chunks.push(rest)
  const summaries=[],tasks=new Set(),reports=[]
  const stop=()=>api.stopAI()
  signal.addEventListener('abort',stop,{once:true})
  try{
   for(const [i,text] of chunks.entries()){
    signal.throwIfAborted()
    update('AI 正在整理会议'+(chunks.length>1?' · '+(i+1)+'/'+chunks.length:'…'))
    const result=await api.summarize({...config,key:'',saved:auth.saved},text)
    signal.throwIfAborted()
    if(result.error)throw Error(result.error)
    if(result.report)reports.push(result.report)
    if(result.summary.trim())summaries.push(result.summary.trim())
    for(const task of result.tasks){
     const t=task.replace(/[\r\n]+/g,' ').trim()
     if(t)tasks.add(t)
    }
   }
   const report={title:reports.find(r=>r.title)?.title||'',conclusions:[...new Set(reports.flatMap(r=>r.conclusions))],topics:reports.flatMap(r=>r.topics),table:reports.find(r=>r.table.length)?.table||[]}
   return {report,summary:summaries.join('\n\n'),draft:[...tasks].join('\n')}
  }finally{signal.removeEventListener('abort',stop)}
 }
 function withSpeakers(m){
  if(!m.segments?.some(t=>t.speaker))return m.transcript
  return m.segments.map(t=>t.speaker?'发言人'+t.speaker+'：'+t.text:t.text).join('\n')
 }
 window.meetingAI={withSpeakers,transcribe,candidates,savedModel,organize}

})()
