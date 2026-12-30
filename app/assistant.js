// All model requests start from a user action. Model output stays editable until confirmed.
window.paperAI=(()=>{
 const api=window.desktop
 if(!api)return
 const names={split:'AI 拆解任务',note:'AI 便签助手',ask:'会议问答',screenshot:'截图转待办'}
 const modes={polish:'润色',digest:'总结',translate:'翻译',extract:'提取待办'}
 function open(kind,item,file){
  if($('dialog[open]'))return
  hideMenu()
  const dialog=el('dialog','helper-panel'),head=el('div','helper-head'),body=el('div','helper-body')
  const foot=el('div','helper-foot'),actions=el('div','helper-actions'),status=el('div','helper-status')
  const config=meetingAI.savedModel()
  let mode=kind==='note'?'polish':kind,image='',request=null,previous='',previousQuestion=''
  const close=()=>dialog.close()
  const heading=el('strong','grow',names[kind])
  head.innerHTML=icons.sparkles
  head.append(heading,btn('x','关闭助手',close))
  status.setAttribute('role','status')
  dialog.setAttribute('aria-label',names[kind])
  dialog.append(head,body,foot);foot.append(status,actions)
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=()=>{if(request)api.cancelAssistant(request);dialog.remove()}
  $('main').append(dialog);dialog.showModal()
  const primary=(label,fn,icon='sparkles')=>btn(icon,label,fn,'helper-main',true)
  const input=el('textarea','helper-source')
  input.setAttribute('aria-label','发送内容')
  const language=el('input','helper-lang')
  language.value='英语';language.placeholder='目标语言';language.maxLength=32
  language.setAttribute('aria-label','目标语言')
  const instruction=el('div','helper-caption')
  const controls=el('div','helper-modes')
  const question=el('textarea','helper-question')
  question.placeholder='例如，最终确定的交付时间是什么时候？'
  question.setAttribute('aria-label','会议问题');question.maxLength=600
  const run=primary('开始生成',send)
  const info=el('div','helper-info')
  const source=kind==='note'?[item.title,item.text].filter(Boolean).join('\n'):kind==='split'?item.text:kind==='ask'?meetingAI.withSpeakers(item):''
  input.value=source
  const preview=el('div','helper-preview'),picture=el('img')
  picture.alt='待识别截图'
  const picker=el('input')
  picker.type='file';picker.accept='image/png,image/jpeg,image/webp';picker.hidden=true
  let sequence=0
  async function read(f){
   if(!f||request)return
   const token=++sequence
   image='';preview.replaceChildren()
   if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8*1024*1024){
    status.textContent='请选择 8 MB 以内的 PNG、JPEG 或 WebP 图片';return
   }
   const reader=new FileReader()
   reader.onload=async()=>{
    if(token!==sequence)return
    picture.src=reader.result
    try{
     await picture.decode()
     if(token!==sequence)return
     image=reader.result;preview.replaceChildren(picture)
     status.textContent='请核对截图，注意遮挡隐私信息。'
    }catch{status.textContent='无法打开这张图片，请重新选择'}
   }
   reader.onerror=()=>{status.textContent='读取图片失败'}
   reader.readAsDataURL(f)
  }
  picker.onchange=()=>{read(picker.files[0]);picker.value=''}
  if(kind==='screenshot'){
   dialog.onpaste=e=>{
    const f=e.clipboardData.files[0]
    if(f&&body.contains(preview)){e.preventDefault();read(f)}
   }
   preview.ondragover=e=>e.preventDefault()
   preview.ondrop=e=>{e.preventDefault();read(e.dataTransfer.files[0])}
   preview.innerHTML=icons['image-plus']
   preview.append(el('span','','粘贴或拖入一张截图'))
   if(file)read(file)
  }
  function update(){
   for(const b of controls.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
   language.hidden=mode!=='translate'
   const label=({screenshot:'识别截图',ask:'发送问题',split:'生成子任务'})[kind]||modes[mode]
   run.lastChild.textContent=label;run.title=label;run.setAttribute('aria-label',label)
   const what=kind==='screenshot'?'截图和本机日期':kind==='ask'?'当前原文和问题':kind==='split'?'任务文字和已有子任务':'文字和本机日期'
   info.textContent=config?'将'+what+'发送至 '+config.provider+' · '+config.model+'，可能计费。':'请先选择供应商和模型，保存后重新打开助手。'
   if(config)info.title=config.base
   if(kind==='ask'&&input.value.length>16000)info.textContent+='长会议将分段请求。'
   if(kind==='ask'&&previous)info.textContent+='追问附上上一轮问答。'
  }
  if(kind==='note')for(const [id,label] of Object.entries(modes)){
   const b=btn(null,label,()=>{mode=id;update()},'',true);b.dataset.mode=id;controls.append(b)
  }
  function setup(){
   body.replaceChildren()
   actions.replaceChildren()
   status.textContent=''
   if(kind==='note')body.append(controls,language)
   if(kind==='screenshot'){
    body.append(preview,picker,btn('image-plus','选择图片',()=>picker.click(),'helper-pick',true))
    instruction.textContent='需要支持图片输入的模型。识别后可逐条修改任务和提醒。'
    body.append(instruction)
   }else{
    instruction.textContent=kind==='split'?'任务目标 · 新步骤将追加到已有子任务':kind==='ask'?'本次会议原文 · 可删减后再提问':'便签文字 · 结果可另存，不覆盖原文'
    body.append(instruction,input)
    if(kind==='split'&&item.subtasks?.length)body.append(el('small','helper-info','已有步骤：'+item.subtasks.map(t=>t.text).join('、')))
    if(kind==='ask')body.append(question)
   }
   body.append(info)
   actions.append(btn('settings-2','模型设置',()=>{close();configureMeeting()},'helper-secondary',true))
   if(config)actions.append(run)
   update()
   if(kind==='ask')question.focus()
  }
  function busy(on){
   for(const e of body.querySelectorAll('button,textarea,input'))e.disabled=on
   if(on)actions.replaceChildren(btn('square','停止生成',()=>{
    if(request)api.cancelAssistant(request)
    request=null;setup();status.textContent='已停止，已发出的请求仍可能计费。'
   },'helper-secondary',true))
  }
  async function send(){
   if(request)return
   const raw=input.value.trim(),q=question.value.trim()
   if(meeting.busy()){status.textContent='请等待录制或会议处理完成';return}
   if(kind==='screenshot'?!image:!raw){status.textContent=kind==='screenshot'?'请先选择截图':'请先填写素材';return}
   if(mode==='translate'&&!language.value.trim()){language.focus();return}
   if(kind==='ask'&&!q){question.focus();return}
   const id=request=crypto.randomUUID()
   busy(true);status.textContent='正在处理…'
   try{
    const auth=await api.meetingKey('status',config)
    if(auth.error)throw Error(auth.error)
    if(!auth.saved&&['DeepSeek','OpenAI','阿里云百炼','OpenRouter'].includes(config.provider))throw Error('请在模型设置中保存密钥')
    async function call(text){
     if(request!==id||!dialog.open)throw Error('已取消')
     if(text.length>40000)throw Error('素材过长，请分段处理')
     const response=await api.summarize({...config,action:mode,key:'',saved:auth.saved,workId:id,image},text)
     if(request!==id||!dialog.open)throw Error('已取消')
     if(response.error)throw Error(response.error)
     return response
    }
    let result
    if(kind==='ask'){
     const chunks=[]
     for(let i=0;i<raw.length;i+=15800){
      chunks.push(raw.slice(i,i+16000))
      if(i+16000>=raw.length)break
     }
     const context=previous?'\n上一轮问题：'+previousQuestion+'\n上一轮回答（仅作上下文）：'+previous.slice(0,1200):''
     const results=[]
     for(const [i,part] of chunks.entries()){
      status.textContent='正在核对原文 '+(i+1)+' / '+chunks.length
      results.push(await call('会议原文：\n'+part+context+'\n问题：'+q))
     }
     result=results[0]
     if(results.length>1){
      status.textContent='正在合并回答…'
      const evidence=results.map(r=>r.quotes.filter(s=>raw.includes(s)).join('\n')||r.text.slice(0,600)).join('\n')
      result=await call('会议分段摘录：\n'+evidence+context+'\n问题：'+q)
     }
     result.quotes=[...new Set([result,...results].flatMap(r=>r.quotes).filter(s=>raw.includes(s)))].slice(0,3)
     previous=result.text;previousQuestion=q
    }else{
     const text=kind==='split'?JSON.stringify({任务:raw,已有步骤:item.subtasks?.map(c=>c.text)}):JSON.stringify({今天:dayKey(new Date()),目标语言:mode==='translate'?language.value:undefined,素材:raw})
     result=await call(text)
    }
    request=null;busy(false)
    if(result.tasks)review(result.tasks)
    else output(result)
   }catch(e){
    if(request!==id||!dialog.open)return
    request=null;busy(false);setup();status.textContent=e.message
   }
  }
  function output(result){
   const field=el('textarea','helper-source')
   field.value=result.text;field.setAttribute('aria-label','生成结果')
   const title=kind==='ask'?previousQuestion:modes[mode]+' · '+(item.title||'便签')
   body.replaceChildren(el('strong','helper-caption',title),field)
   if(kind==='ask'){
    body.append(el('small','helper-info',result.quotes.length?'原文依据':'未核对到逐字引用，请对照原文确认。'))
    for(const line of result.quotes)body.append(el('blockquote','',line))
   }
   status.textContent='请核对模型生成的内容。'
   actions.replaceChildren(btn('arrow-left',kind==='ask'?'追问':'返回',()=>{
    if(kind==='ask')question.value=''
    setup()
   },'helper-secondary',true),btn('copy','复制',async()=>{
    try{await navigator.clipboard.writeText(field.value);status.textContent='已复制'}catch{field.select()}
   },'helper-secondary',true),primary('另存便签',()=>{
    if(!field.value.trim())return
    const n={title:title.slice(0,120),text:field.value.trim(),color:item.color??0,star:false,updatedAt:Date.now()}
    db.notes.unshift(n)
    if(!save()){db.notes.shift();status.textContent='便签保存失败';return}
    close();if(kind==='ask')meeting.closePanel()
    go(3);openNote(n)
   },'sticky-note'))
  }
  function review(tasks){
   const split=kind==='split'
   const existing=new Set(split?item.subtasks?.map(c=>c.text):[])
   const rows=tasks.filter(t=>!existing.has(t.text))
   if(!rows.length){setup();status.textContent='没有识别到新的任务，可调整素材后重试。';return}
   const list=el('div','helper-list')
   body.replaceChildren(el('strong','helper-caption',split?'确认要追加的子任务':'核对任务、日期和提醒时间'),list)
   let category=taskFilter>=0?taskFilter:group
   if(!split){
    const groupLine=el('div','helper-categories')
    for(const [i,c] of db.categories.entries()){
     const pick=btn(c.icon,c.name,()=>{
      category=i
      for(const b of groupLine.children)b.setAttribute('aria-pressed',String(b===pick))
     },'category-tone tone-'+c.tone,true)
     pick.setAttribute('aria-pressed',String(i===category))
     groupLine.append(pick)
    }
    body.insertBefore(groupLine,list)
   }
   const fields=rows.map(t=>{
    const row=el('div','helper-task'),line=el('div','helper-line')
    const check=el('input'),text=el('textarea')
    check.type='checkbox';check.checked=true;check.setAttribute('aria-label','选择 '+t.text)
    text.maxLength=split?240:500;text.value=t.text;text.rows=1;text.setAttribute('aria-label','候选任务')
    line.append(check,text);row.append(line);list.append(row)
    const date=el('input'),time=el('input')
    if(!split){
     date.type='date';time.type='time'
     date.setAttribute('aria-label','任务日期');time.setAttribute('aria-label','提醒时间')
     date.value=validDay(t.day)?t.day:''
     time.value=date.value?t.time:''
     const plan=el('div','helper-plan');plan.append(date,time);row.append(plan)
    }
    check.onchange=()=>{for(const e of [date,time,text])e.disabled=!check.checked}
    return {check,text,date,time}
   })
   status.textContent=split?'保留所有已有步骤和完成状态。':'所选分类应用于全部勾选项。不填时间则不提醒。'
   actions.replaceChildren(btn('arrow-left','返回',setup,'helper-secondary',true),primary(split?'确认追加':'确认添加',()=>{
    const values=[]
    for(const {check,text,date,time} of fields){
     if(!check.checked)continue
     const name=text.value.trim()
     if(!name){text.focus();return}
     if((time.value||date.value)&&!validDay(date.value)){status.textContent='设置提醒时间时需要有效的日期';date.focus();return}
     values.push({text:name,...date.value?{day:date.value}:{},...time.value?{time:time.value}:{}})
    }
    if(!values.length){status.textContent='请至少选择一条任务';return}
    let undo
    if(split){
     if(!db.tasks.includes(item)){status.textContent='原任务已移除';return}
     const before=item.subtasks,demo=item.demo
     const unique=[...new Set(values.map(v=>v.text))].filter(v=>!before?.some(c=>c.text===v))
     if(!unique.length){status.textContent='这些子任务已经存在';return}
     item.subtasks=[...(before||[]),...unique.map(text=>({text,done:false}))]
     delete item.demo
     undo=()=>{item.subtasks=before;if(demo)item.demo=demo}
     taskBoard.reveal(item)
    }else{
     const added=values.map(v=>({...v,s:0,g:category}))
     for(const t of added)taskBoard.reveal(t)
     db.tasks.unshift(...added)
     undo=()=>{db.tasks=db.tasks.filter(t=>!added.includes(t))}
    }
    if(!save()){undo();status.textContent='保存失败，请检查存储空间';return}
    close();if(split)listing();else {if(taskFilter>=0)taskFilter=category;go(0)}
    say(split?'已追加子任务':'已添加 '+values.length+' 项待办',undo)
   },'check'))
  }
  setup()
 }
 toolItems.push(btn('image-plus','截图转待办',()=>open('screenshot'),'',true))
 document.addEventListener('paste',e=>{
  if(!e.target.closest('#composer')||editing||$('dialog[open]'))return
  const file=e.clipboardData.files[0]
  if(!file?.type.startsWith('image/'))return
  e.preventDefault();e.stopPropagation();open('screenshot',null,file)
 },true)
 return {split:t=>open('split',t),note:n=>open('note',n),ask:m=>open('ask',m)}
})()
