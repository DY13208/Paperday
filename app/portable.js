;window.portableBackup=source=>{
 const importing=typeof source==='string'
 const {body,actions,card,close}=calendarCard(null,importing?'导入加密备份':'导出加密备份','lock-keyhole')
 card.classList.add('assist-card','library-card','privacy-card','portable-card')
 const summary=el('div','privacy-status')
 const icon=el('span');icon.innerHTML=icons[importing?'upload':'shield-check']
 summary.append(icon,el('strong','',importing?'解密后预览，再合并到本机':'凭备份密码即可在另一台电脑恢复'))
 body.append(summary)
 function field(title){
  const input=el('input')
  input.type='password';input.placeholder=title;input.setAttribute('aria-label',title)
  input.autocomplete='off';input.maxLength=256
  body.append(input)
  return input
 }
 const password=field(importing?'备份密码':'设置备份密码（至少 8 位）')
 const repeat=importing?null:field('再次输入备份密码')
 const hint=el('div','hint',importing?'使用导出这份文件时设置的密码。合并会保留本机条目，重复导入会产生副本。':'包含待办、分类、便签及图片，不含回收站、录音录像和密钥。请单独保管密码，遗忘后无法找回。')
 const status=el('div','hint');status.setAttribute('role','status')
 body.append(hint,status)
 let preview
 const submit=btn(null,importing?'解密预览':'加密并保存',run,'apply',true)
 actions.append(submit)
 body.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit.click()}}
 async function run(){
  if(submit.disabled)return
  if(!preview&&password.value.trim().length<8){status.textContent='密码至少需要 8 位';password.focus();return}
  if(repeat&&password.value!==repeat.value){status.textContent='两次输入的密码不同';repeat.focus();return}
  submit.disabled=password.disabled=true
  if(repeat)repeat.disabled=true
  status.textContent=preview?'正在合并…':importing?'正在解密…':'正在生成加密备份…'
  try{
   if(preview){await mergeBackup(preview);close();return}
   const raw=importing?source:await library.exportCopy()
   if(!card.isConnected)return
   const reply=await desktop.portable(importing?'open':'save',{password:password.value,raw})
   if(!card.isConnected)return
   if(reply.error){status.textContent=reply.error;return}
   if(reply.canceled){status.textContent='已取消保存';return}
   if(!importing){close(()=>say('加密备份已保存'));return}
   const data=JSON.parse(reply.raw)
   if(!library.valid(data))throw Error()
   mergeCategories(data)
   preview=data
   password.value='';password.hidden=true
   summary.lastChild.textContent=data.tasks.length+' 项待办 · '+data.notes.length+' 张便签 · '+RichNote.imageIds(data.notes).length+' 张图片'
   submit.textContent='确认合并';status.textContent=''
  }catch{status.textContent=importing?'无法合并，请检查备份或本机可用空间':'无法读取本机资料，请检查便签图片'}
  finally{submit.disabled=password.disabled=false;if(repeat)repeat.disabled=false}
 }
}
