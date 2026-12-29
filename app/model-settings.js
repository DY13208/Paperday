;(()=>{
 const api=window.desktop
 if(!api?.summarize)return
 const custom='自定义 · OpenAI 兼容'
 const services=[
  ['DeepSeek','https://api.deepseek.com','audio-lines',true],
  ['阿里云百炼','https://dashscope.aliyuncs.com/compatible-mode/v1','cloud',true],
  ['OpenAI','https://api.openai.com/v1','sparkles',true],
  ['OpenRouter','https://openrouter.ai/api/v1','network',true],
  ['Ollama','http://127.0.0.1:11434/v1','server'],
  ['llama.cpp','http://127.0.0.1:8080/v1','cpu'],
  ['LM Studio','http://127.0.0.1:1234/v1','blocks'],
  [custom,'','cable']
 ]
 const storage='meeting-model-v1'
 function configure(submit){
  if(window.meeting?.busy()){say('请先结束当前录制或处理');return}
  hideMenu()
  let config={}
  try{config=JSON.parse(localStorage.getItem(storage))||{}}catch{}
  let selected=services.find(s=>s[0]===config.provider)||services[4]
  if(config.base&&selected[3]&&config.base!==selected[1])selected=services.at(-1)
  const dialog=el('dialog','model-settings')
  const top=el('div','record-tools')
  const badge=el('span','ai-badge');badge.innerHTML=icons.sparkles
  top.append(badge,el('strong','grow',submit?'AI 整理会议':'会议 AI 设置'),btn('x','关闭设置',()=>dialog.close()))
  const providers=el('div','provider-field'),symbol=el('span','provider-symbol')
  const base=el('input'),model=el('input'),key=el('input'),search=el('input')
  const note=el('small'),status=el('small'),secret=el('div','model-secret')
  const summary=el('div','key-heading'),memory=el('label','session-key'),remember=el('input')
  remember.type='checkbox';memory.append(remember,'在此设备记住密钥')
  const identities=new Map()
  let timer,revision=0,list=[],loading=false
  function field(label,c){
   c.setAttribute('aria-label',label)
   const row=el('label');row.append(label,c);return row
  }
  const address=field('接口地址',base)
  base.placeholder='https://example.com/v1'
  model.setAttribute('aria-label','模型名');model.placeholder='可直接输入模型名'
  search.type='search';search.placeholder='搜索模型名称';search.setAttribute('aria-label','搜索模型')
  key.type='password';key.autocomplete='off';key.setAttribute('aria-label','API Key')
  const picker=btn(null,'供应商',()=>isOpen()?dismiss():showList(),'provider-trigger')
  const caption=el('span','grow'),arrow=el('span','provider-arrow')
  arrow.innerHTML=icons['chevron-down']
  picker.append(symbol,caption,arrow)
  picker.setAttribute('aria-haspopup','listbox')
  picker.setAttribute('aria-expanded','false')
  picker.setAttribute('aria-controls','provider-list')
  const popup=el('div','provider-list')
  popup.id='provider-list';popup.popover='manual'
  popup.setAttribute('role','listbox');popup.setAttribute('aria-label','选择供应商')
  providers.append(el('span','','供应商'),picker,popup)
  const items=[]
  const isOpen=()=>popup.matches(':popover-open')
  function position(){
   if(!isOpen())return
   const box=picker.getBoundingClientRect()
   const bottom=innerHeight-box.bottom-26,above=box.top-26
   const up=above>bottom&&bottom<popup.scrollHeight
   Object.assign(popup.style,{left:box.left+'px',width:box.width+'px',maxHeight:Math.max(90,up?above:bottom)+'px'})
   popup.style.top=(up?box.top-popup.offsetHeight-6:box.bottom+6)+'px'
  }
  function dismiss(focus=true){
   if(isOpen())popup.hidePopover()
   picker.setAttribute('aria-expanded','false')
   if(focus)picker.focus({preventScroll:true})
  }
  function highlight(index){
   const item=items[index]
   item.focus({preventScroll:true})
   if(item.offsetTop<popup.scrollTop)popup.scrollTop=item.offsetTop-24
   if(item.offsetTop+item.offsetHeight>popup.scrollTop+popup.clientHeight)popup.scrollTop=item.offsetTop+item.offsetHeight-popup.clientHeight+6
  }
  function showList(){
   popup.showPopover();picker.setAttribute('aria-expanded','true')
   position();popup.scrollTop=0;highlight(services.indexOf(selected))
  }
  for(const [title,entries] of [['云端服务',services.slice(0,4)],['本地服务',services.slice(4,7)],['其他',services.slice(7)]]){
   const group=el('div','provider-group')
   group.setAttribute('role','group');group.setAttribute('aria-label',title)
   group.append(el('div','provider-title',title))
   for(const service of entries){
    const [name,,glyph]=service
    const item=btn(null,name,()=>{dismiss();if(service!==selected)choose(service)},'provider-item')
    const mark=el('span','provider-symbol'),check=el('span','provider-check')
    mark.innerHTML=icons[glyph];check.innerHTML=icons.check
    item.tabIndex=-1;item.setAttribute('role','option')
    item.dataset.tone=items.length
    item.append(mark,el('span','grow',name),check)
    group.append(item);items.push(item)
   }
   popup.append(group)
  }
  providers.onkeydown=e=>{
   if(!isOpen()){
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();showList()}
    return
   }
   if(e.key==='Tab'){dismiss();return}
   if(e.key==='Escape'){e.preventDefault();dismiss();return}
   const i=items.indexOf(document.activeElement),n=items.length
   const index={ArrowUp:(i+n-1)%n,ArrowDown:(i+1)%n,Home:0,End:n-1}[e.key]
   if(Number.isInteger(index)){e.preventDefault();highlight(index)}
  }
  dialog.addEventListener('pointerdown',e=>{if(isOpen()&&!popup.contains(e.target)&&!picker.contains(e.target))dismiss(false)},true)
  dialog.addEventListener('scroll',position)
  const observer=new ResizeObserver(position)
  observer.observe(dialog)
  dialog.addEventListener('close',()=>observer.disconnect(),{once:true})
  function values(){return {base:base.value.trim(),model:model.value.trim(),provider:selected[0]}}
  function valid(){
   try{
    const u=new URL(base.value.trim())
    return !u.username&&!u.password&&!u.search&&!u.hash&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))
   }catch{return false}
  }
  function reset(){
   clearTimeout(timer);revision++
   if(loading)api.stopAI()
   loading=test.disabled=models.disabled=model.disabled=load.disabled=go.disabled=false
   closeModels(false);list=[];back.hidden=models.hidden=search.hidden=true;model.hidden=false
   search.value='';status.textContent=''
  }
  function describe(){
   let local=false
   try{local=['localhost','127.0.0.1','[::1]'].includes(new URL(base.value).hostname)}catch{}
   const hint=selected[0]==='阿里云百炼'?'北京地域 · ':''
   note.textContent=hint+(local?'':'远程调用可能计费。')+(submit?'仅发送这条转写稿，音视频留在本机。':'勾选后保存设置，密钥将加密存储在本机。')
   summary.innerHTML=icons['key-round']+'API Key <small>'+(selected[3]?'推理需要':'可选')+'</small>'
  }
  function choose(service,initial=false){
   if(!initial)identities.set(selected[0],values())
   reset()
   selected=service
   const previous=initial?config:identities.get(service[0])
   caption.textContent=service[0];symbol.innerHTML=icons[service[2]]
   picker.dataset.tone=services.indexOf(service)
   items.forEach((item,i)=>item.setAttribute('aria-selected',String(services[i]===service)))
   address.hidden=!!service[3]
   base.value=service[3]?service[1]:previous?.base||service[1]
   model.value=previous?.model||''
   saved=false;key.value='';remember.checked=false
   drawKey();describe()
   if(base.value)restore()
  }
  const row=el('div','model-row')
  const models=btn(null,'可用模型',()=>listOpen()?closeModels():showModels(),'provider-trigger model-trigger')
  const chosen=el('span','grow'),glyph=el('span','provider-symbol'),caret=el('span','provider-arrow')
  glyph.innerHTML=icons.cpu;caret.innerHTML=icons['chevron-down']
  models.append(glyph,chosen,caret)
  models.setAttribute('aria-haspopup','listbox')
  models.setAttribute('aria-expanded','false')
  models.setAttribute('aria-controls','model-options')
  const menu=el('div','provider-list model-popup'),options=el('div','model-options')
  menu.popover='manual';options.id='model-options';options.setAttribute('role','listbox')
  options.setAttribute('aria-label','选择模型')
  const listOpen=()=>menu.matches(':popover-open')
  function closeModels(focus=true){
   if(listOpen())menu.hidePopover()
   models.setAttribute('aria-expanded','false')
   caret.style.transform=''
   if(focus)models.focus({preventScroll:true})
  }
  function paint(){
   chosen.textContent=model.value||'选择模型'
   models.title=model.value||'选择模型'
   models.setAttribute('aria-description',model.value)
  }
  function pick(name){
   model.value=name;paint();closeModels()
  }
  function filter(){
   const query=search.value.trim().toLowerCase()
   const matches=list.filter(name=>name.toLowerCase().includes(query))
   options.replaceChildren()
   for(const name of matches){
    const b=btn(null,name,()=>pick(name),'provider-item')
    b.setAttribute('role','option');b.setAttribute('aria-selected',String(name===model.value))
    b.tabIndex=-1
    const mark=el('span','provider-symbol'),check=el('span','provider-check')
    mark.innerHTML=icons.cpu;check.innerHTML=icons.check
    b.append(mark,el('span','grow',name),check);options.append(b)
   }
   if(!matches.length)options.append(el('div','provider-title','没有匹配项，可手动输入'))
   options.scrollTop=0
   placeModels()
  }
  function placeModels(){
   if(!listOpen())return
   const r=models.getBoundingClientRect(),above=r.top-24,below=innerHeight-r.bottom-24
   const up=above>below&&below<Math.min(330,options.scrollHeight+100)
   menu.style.width=r.width+'px';menu.style.left=r.left+'px'
   menu.style.maxHeight=Math.min(330,Math.max(above,below,140))+'px'
   menu.style.top=(up?r.top-menu.offsetHeight-6:r.bottom+6)+'px'
   caret.style.transform=up?'none':'rotate(180deg)'
  }
  function showModels(){
   if(!list.length)return
   search.value='';search.hidden=list.length<10
   models.setAttribute('aria-expanded','true')
   row.scrollIntoView({block:'nearest'});menu.showPopover();filter()
   const current=options.querySelector('[aria-selected=true]')||options.firstElementChild
   options.scrollTop=Math.max(0,current.offsetTop-options.clientHeight/2)
   ;(search.hidden?current:search).focus({preventScroll:true})
  }
  search.oninput=filter
  const manual=btn('pencil','手动输入模型',()=>{
   closeModels(false);models.hidden=true;model.hidden=false;back.hidden=false
   if(search.value.trim())model.value=search.value.trim()
   model.focus();model.select()
  },'manual-model',true)
  const back=btn('chevron-down','返回模型列表',()=>{
   model.hidden=back.hidden=true;models.hidden=false;paint();showModels()
  },'model-back')
  menu.append(search,options,manual)
  row.append(model,models,back,menu)
  models.onkeydown=e=>{
   if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();showModels()}
  }
  menu.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Escape'){e.preventDefault();closeModels();return}
   if(e.key==='Tab'){closeModels();return}
   const choices=[...options.querySelectorAll('button'),manual],i=choices.indexOf(document.activeElement)
   if(e.target===search&&e.key==='Enter'){e.preventDefault();choices[0].click();return}
   if(!['ArrowDown','ArrowUp'].includes(e.key))return
   e.preventDefault()
   const n=choices.length
   choices[e.key==='ArrowDown'?(i+1)%n:i<=0?n-1:i-1].focus()
  }
  dialog.addEventListener('pointerdown',e=>{if(listOpen()&&!row.contains(e.target))closeModels(false)},true)
  dialog.addEventListener('scroll',placeModels)
  const modelObserver=new ResizeObserver(placeModels)
  modelObserver.observe(dialog)
  dialog.addEventListener('close',()=>modelObserver.disconnect(),{once:true})

  let saved=false
  const keyTools=el('div','key-tools'),savedLabel=el('span','','已加密保存')
  const forget=btn(null,'忘记密钥',async()=>{
   const seq=revision
   const result=await api.meetingKey('forget',values())
   if(seq!==revision||!dialog.open)return
   if(result.error){status.textContent=result.error;return}
   saved=false;remember.checked=false;key.value='';reset();drawKey()
   status.textContent='已移除本机密钥';key.focus()
  },'forget-key',true)
  function drawKey(){
   key.placeholder=saved?'已记住 · 输入新密钥可替换':selected[3]?'粘贴密钥后自动读取模型':'无需认证时留空'
   memory.hidden=saved&&!key.value
   savedLabel.hidden=!memory.hidden
   forget.hidden=!saved
  }
  async function restore(){
   const seq=revision
   const result=await api.meetingKey('status',values())
   if(seq!==revision||!dialog.open)return
   saved=!!result.saved;remember.checked=saved;drawKey()
   if(result.error){status.textContent=result.error;return}
   lookup()
  }
  const test=btn('cable','测试连接',async()=>{
   if(!valid()){status.textContent='请先填写有效的接口地址';return}
   if(!model.value.trim()){status.textContent='请先选择或输入模型名';model.focus();return}
   if(selected[3]&&!key.value.trim()&&!saved){key.focus();status.textContent='请先填写供应商密钥';return}
   clearTimeout(timer)
   const seq=++revision,start=performance.now()
   loading=test.disabled=load.disabled=go.disabled=models.disabled=model.disabled=true
   status.textContent='等待模型回复…'
   try{
    const result=await api.summarize({...values(),key:key.value.trim(),saved,probe:true},'OK')
    if(seq!==revision||!dialog.open)return
    status.textContent=result.ok?'连接成功 · 模型已回复 · '+Math.round(performance.now()-start)+' ms':result.error||'连接失败'
   }catch{if(seq===revision)status.textContent='测试失败，请检查服务地址'}
   finally{if(seq===revision)loading=test.disabled=load.disabled=go.disabled=models.disabled=model.disabled=false}
  },'key-test',true)
  test.title='发送一条简短的测试消息，不包含会议内容，远程服务可能计费'
  keyTools.append(memory,savedLabel,forget,test)
  async function lookup(){
   reset()
   if(!valid()){status.textContent='请填写本机 HTTP 或远程 HTTPS 地址，不要包含密钥';return}
   const seq=revision,secretValue=key.value.trim()
   loading=test.disabled=models.disabled=model.disabled=load.disabled=go.disabled=true
   status.textContent='正在读取模型…'
   try{
    const result=await api.summarize({...values(),key:secretValue,saved},null)
    if(seq!==revision||!dialog.open)return
    if(result.error||!result.models?.length){
     if(result.auth){status.textContent=(secretValue||saved)?'请检查当前供应商的密钥':'请填写 API Key，填好后会自动读取'}
     else status.textContent=result.error||'未找到模型，可手动输入'
     return
    }
    list=[...new Set(result.models)]
    if(!model.value)model.value=list[0]
    models.hidden=false;model.hidden=true;paint()
    status.textContent='已读取 '+list.length+' 个模型'+(!saved&&!secretValue&&selected[3]?' · 仅浏览':'')
   }catch{if(seq===revision)status.textContent='连接失败，请检查服务地址'}
   finally{if(seq===revision)loading=test.disabled=models.disabled=model.disabled=load.disabled=go.disabled=false}
  }
  base.oninput=()=>{
   reset();saved=false;key.value='';remember.checked=false;model.value='';drawKey();describe()
   if(valid())timer=setTimeout(restore,650)
  }
  key.oninput=()=>{
   reset();drawKey()
   if(valid())timer=setTimeout(lookup,650)
  }
  const load=btn('refresh-cw','读取模型',lookup,'rec-secondary',true)
  const go=btn(submit?'sparkles':'check',submit?'发送转写稿并整理':'保存设置',async()=>{
   const opts=values()
   if(!valid()){status.textContent='请填写本机 HTTP 或远程 HTTPS 地址，不要包含密钥';return}
   if(submit&&selected[3]&&!key.value.trim()&&!saved){key.focus();status.textContent='请先填写供应商密钥';return}
   if(!opts.model){if(model.hidden)showModels();else model.focus();return}
   clearTimeout(timer)
   const token=key.value.trim(),seq=++revision
   if(token&&(remember.checked||saved)){
    go.disabled=true
    const result=await api.meetingKey(remember.checked?'save':'forget',opts,token)
    go.disabled=false
    if(seq!==revision||!dialog.open)return
    if(result.error){status.textContent=result.error;return}
    saved=result.saved
   }
   localStorage.setItem(storage,JSON.stringify(opts))
   key.value='';dialog.close()
   if(submit)submit({...opts,key:token,saved})
   else{document.querySelector('#studio .studio-pane')?.refreshPlan?.();say('已保存模型设置')}
  },'rec-primary',true)
  const head=el('div','model-head');head.append('模型',load)
  secret.append(summary,key,keyTools)
  const message=el('div','model-notice');message.innerHTML=icons['shield-check'];message.append(note)
  status.setAttribute('role','status')
  dialog.append(top,providers,address,secret,head,row,status,message,go)
  dialog.onclose=()=>{reset();key.value='';dialog.remove()}
  dialog.onkeydown=e=>e.stopPropagation()
  document.body.append(dialog);dialog.showModal();choose(selected,true)
 }
 window.configureMeeting=configure
 toolItems.push(btn('settings-2','会议 AI 设置',()=>configure(),'',true))
})()




