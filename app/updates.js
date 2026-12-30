;(()=>{
 if(!window.desktop)return
 const api=desktop.update
 const entry=btn('refresh-cw','检查更新',open,'',true)
 const badge=el('small','update-dot')
 entry.append(badge)
 toolItems.push(entry)
 const startup='paperday-check-update',auto='paperday-auto-download'
 const check=()=>api(localStorage.getItem(auto)==='no'?'check':'auto')
 const mb=n=>(n/1048576).toFixed(1)
 const percent=s=>Math.floor(100*s.received/s.size)+'%'
 let paint,dialog,last
 desktop.onUpdate(s=>{
  badge.textContent=s.state==='downloading'?percent(s):s.state==='ready'?'可升级':s.state==='new'?'v'+s.latest:''
  if(dialog?.isConnected)paint(s)
  else if(['ready','new','failed'].includes(s.state)&&!document.body.classList.contains('folded')&&toast.hidden){
   say(s.state==='ready'?'新版已下载，打开检查更新即可升级':s.state==='failed'?s.message:'发现新版本 v'+s.latest)
  }
 })
 function setting(title,key,active){
  const row=el('label','',title),toggle=el('input')
  toggle.type='checkbox';toggle.checked=active
  toggle.onchange=()=>localStorage.setItem(key,toggle.checked?'yes':'no')
  row.append(toggle)
  return row
 }
 async function open(){
  if(dialog?.isConnected)return
  const {body,card,actions}=calendarCard(null,'检查更新','refresh-cw')
  dialog=card
  card.classList.add('assist-card','library-card','update-card')
  const panel=el('div','update-brand'),logo=el('img')
  logo.src='brand-mark.png'
  const detail=el('div'),version=el('div')
  detail.append(el('strong','','Paperday · 纸间'),version)
  panel.append(logo,detail)
  const box=el('div','dav-info update-panel'),status=el('div'),notes=el('div','update-notes')
  const meter=el('progress'),counter=el('div','update-count')
  meter.setAttribute('aria-label','更新进度')
  status.setAttribute('role','status')
  box.append(status,meter,counter)
  const hint=el('div','hint')
  body.append(panel,box,notes,setting('启动时检查更新',startup,localStorage.getItem(startup)==='yes'),setting('发现新版时自动下载',auto,localStorage.getItem(auto)!=='no'),hint)
  const visit=async type=>{if(!await api(type))status.textContent='无法打开浏览器，请稍后再试'}
  const primary=btn(null,'检查中…',async()=>{
   if(!last)return
   switch(last.state){
    case 'downloading':return api('cancel')
    case 'cancelled':case 'failed':return api('start')
    case 'new':return last.manifest?api('start'):last.download?visit('download'):check()
    case 'ready':
     if(window.meeting?.busy()){status.textContent='请先结束录制或等待保存完成';return}
     if(editing||draft.trim()){status.textContent='请先保存或清空待办草稿再升级';return}
     if(readFailure){status.textContent='本机数据读取异常，请先恢复备份';return}
     if(!save()){status.textContent='资料未保存，请稍后重试';return}
     return api('restart')
    default:return check()
   }
  },'apply',true)
  primary.disabled=true
  const manual=btn(null,'手动下载',()=>visit('download'),'',true)
  actions.append(btn(null,'版本历史',()=>visit('releases'),'',true),manual,primary)
  paint=s=>{
   last=s
   const phase=s.state
   const states={idle:'正在检查…',checking:'正在检查新版本…',empty:'暂未发布正式版本',current:'已是最新版本',limited:'请求较多，请稍后重试',error:'无法连接更新服务，请检查网络后重试',new:'发现新版本 v'+s.latest,downloading:'正在下载 v'+s.latest,verifying:'正在校验安装包…',ready:'v'+s.latest+' 已下载并通过校验',cancelled:'已取消下载',failed:'更新失败',installing:'正在安装…'}
   status.textContent=s.message||states[phase]
   if(notes.textContent!==(s.notes||''))notes.textContent=s.notes||''
   meter.hidden=!['downloading','verifying','ready','installing'].includes(phase)
   counter.hidden=phase!=='downloading'
   if(phase==='downloading'){
    meter.max=s.size;meter.value=s.received
    counter.textContent=mb(s.received)+' / '+mb(s.size)+' MB · '+percent(s)
   }else if(phase==='ready'){meter.max=1;meter.value=1}
   else meter.removeAttribute('value')
   primary.disabled=['idle','checking','verifying','installing'].includes(phase)
   manual.hidden=!s.download||!s.manifest||!['failed','ready','cancelled','new'].includes(phase)
   primary.textContent=({idle:'检查中…',checking:'检查中…',new:s.manifest?'下载更新':s.download?'手动下载':'重新检查',downloading:'取消下载',verifying:'正在校验',ready:'重启升级',cancelled:'重新下载',failed:'重试',installing:'正在升级'})[phase]||'重新检查'
   hint.textContent=phase==='new'&&!s.manifest?'此版本缺少可验证的更新清单，仅支持手动安装。':phase==='installing'?'应用将自动重新打开，请勿退出或关机。':phase==='ready'?'请保存草稿。点击重启升级后会静默安装，并自动重新打开。':'关闭面板后仍可下载，完成后由你决定何时重启。'
  }
  const info=await api('info')
  version.textContent='v'+info.version+'  ·  '+(info.platform==='darwin'?'macOS':'Windows')+' '+info.arch
  const state=await api('status')
  if(!card.isConnected)return
  if(['idle','error','empty','limited','current'].includes(state.state))check()
  else paint(state)
 }
 if(localStorage.getItem(startup)==='yes')check()
})()
