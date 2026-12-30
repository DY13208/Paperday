const $=q=>document.querySelector(q),api=vaultBridge.privacy
const input=$('input'),submit=$('#unlock'),msg=$('#msg')
$('#hide').onclick=()=>api('hide')
$('#quit').onclick=async()=>{const result=await api('quit');if(result?.error)msg.textContent=result.error}
$('#mark').innerHTML=icons['lock-keyhole']
let moving
async function migrate(mode){
 moving=mode
 $('h1').textContent=mode==='encrypt'?'正在加密':'正在解除加密'
 input.hidden=true;input.required=false
 submit.disabled=true;submit.textContent='请勿退出'
 $('#quit').disabled=true
 msg.textContent='正在迁移本机数据…'
 try{
  await privateData.migrate(mode,value=>msg.textContent=value)
  msg.textContent='正在处理本地备份…'
  const result=await api('finish')
  if(result?.error)throw Error()
 }catch{
  msg.textContent='迁移未完成，请检查存储空间后重试。重启可继续。'
  submit.textContent='重试';submit.disabled=false;$('#quit').disabled=false
 }
}
$('form').onsubmit=async e=>{
 e.preventDefault()
 if(moving)return migrate(moving)
 submit.disabled=true
 const result=await api('unlock',{password:input.value})
 input.value=''
 if(result?.move)return migrate(result.move)
 if(result?.error){msg.textContent=result.error;submit.disabled=false;input.focus()}
}
api('status').then(s=>{
 if(s.broken){msg.textContent='加密配置损坏，请恢复原始配置文件。';submit.disabled=true;return}
 if(s.move)migrate(s.move)
})
