;(()=>{
 if(!window.vaultBridge)return
 const api=vaultBridge.privacy
 const lock=()=>api('lock')
 vaultBridge.onPause(()=>document.querySelectorAll('audio,video').forEach(p=>{if(!p.srcObject)p.pause()}))
 if(privateData.enabled){
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='KeyL'){e.preventDefault();lock()}},true)
  toolItems.push(btn('lock-keyhole','立即锁定',lock,'',true))
 }
 toolItems.push(btn('shield-check','隐私与加密',open,'',true))
 async function open(){
  const {enabled,idle}=await api('status')
  const {card,body,actions,close}=calendarCard(null,'隐私与加密','shield-check')
  card.classList.add('assist-card','library-card','privacy-card')
  const summary=el('div','privacy-status')
  const icon=el('span');icon.innerHTML=icons[enabled?'lock-keyhole':'shield-check']
  summary.append(icon,el('strong','',enabled?'隐私锁已开启':'保护本机资料'))
  const warning=el('div','hint',enabled?'启动、系统锁屏及休眠时锁定。按 Ctrl / ⌘ + Shift + L 立即锁定，录制会继续。修改密码时请填写下方三栏。':'加密待办、便签及图片、专注记录、会议录音录像与本地自动备份。启用后会重新载入，请先保存草稿。')
  const info=el('div','hint','云同步与加密备份使用独立密码。明文导出和外观素材不受保护。忘记密码将无法恢复加密资料。')
  const label=el('label','','电脑空闲时锁定'),delay=el('select')
  for(const n of [1,5,10,15,30,0])delay.append(new Option(n?n+' 分钟后':'不自动锁定',n))
  delay.value=idle;label.append(delay)
  const field=placeholder=>{
   const input=el('input')
   input.type='password';input.placeholder=placeholder;input.maxLength=256
   input.setAttribute('aria-label',placeholder);input.autocomplete='off'
   return input
  }
  const current=field('当前密码'),next=field('新密码（至少 8 位）'),again=field('再次输入新密码')
  current.hidden=!enabled
  const status=el('div','hint');status.setAttribute('role','status')
  body.append(summary,warning,label,current,next,again,info,status)
  const confirm=btn(null,enabled?'保存设置':'开启并加密',()=>run(enabled?(next.value||again.value?'change':'idle'):'enable'),'apply',true)
  const disable=btn(null,'关闭并解密',()=>run('disable'),'danger',true)
  if(enabled)actions.append(disable,btn(null,'立即锁定',()=>close(lock),'',true))
  actions.append(confirm)
  async function run(action){
   if(action==='idle'&&current.value){status.textContent='修改密码请填写新密码和确认栏';return}
   if(['change','disable'].includes(action)&&!current.value){current.focus();status.textContent='请输入当前密码';return}
   if(['enable','change'].includes(action)){
    if(next.value.trim().length<8){next.focus();status.textContent='请至少输入 8 位有效字符';return}
    if(next.value!==again.value){again.focus();status.textContent='两次输入的密码不同';return}
   }
   if(['enable','disable'].includes(action)){
    if(readFailure){status.textContent='请先恢复本机数据';return}
    if(window.meeting?.busy()){status.textContent='请先结束录制';return}
    if(!window.confirm(action==='enable'?'请牢记密码，忘记后无法找回。已保存的资料将加密，窗口会重新载入。继续吗？':'关闭隐私锁后，本机资料和自动备份会恢复为明文。继续吗？'))return
    if(!save()){status.textContent='请先确认本机存储空间';return}
    desktop.syncNotes([])
   }
   const buttons=card.querySelectorAll('button')
   buttons.forEach(b=>b.disabled=true)
   status.textContent='正在处理…'
   const result=await api(action,{password:current.value,next:next.value,idle:Number(delay.value)})
   if(result?.error){status.textContent=result.error;syncPapers();buttons.forEach(b=>b.disabled=false);return}
   if(result?.ok)close(()=>say(action==='change'?'密码已修改':'自动锁定已更新'))
  }
 }
})()

