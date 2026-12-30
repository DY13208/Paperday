;(()=>{
 if(!window.desktop)return
 const api=desktop.update
 const entry=btn('refresh-cw','检查更新',open,'',true)
 toolItems.push(entry)
 const startup='paperday-check-update'
 async function open(){
  const {body,card,actions,close}=calendarCard(null,'检查更新','refresh-cw')
  card.classList.add('assist-card','library-card','update-card')
  const info=await api('info')
  const panel=el('div','update-brand'),logo=el('img')
  logo.src='brand-mark.png'
  const detail=el('div')
  detail.append(el('strong','','Paperday · 纸间'),el('div','','v'+info.version+'  ·  '+(info.platform==='darwin'?'macOS':'Windows')+' '+info.arch))
  panel.append(logo,detail)
  const status=el('div','dav-info'),notes=el('div','update-notes')
  status.setAttribute('role','status')
  const label=el('label','','启动时检查更新'),toggle=el('input')
  toggle.type='checkbox';toggle.checked=localStorage.getItem(startup)==='yes'
  toggle.onchange=()=>localStorage.setItem(startup,toggle.checked?'yes':'no')
  label.append(toggle)
  body.append(panel,status,notes,label,el('div','hint','从 GitHub 获取正式版本。下载后请退出 Paperday，再打开安装包。'))
  const visit=async type=>{if(!await api(type))status.textContent='无法打开浏览器，请稍后再试'}
  const primary=btn(null,'检查中…',()=>primary.dataset.new?visit('download'):refresh(),'apply',true)
  actions.append(btn(null,'版本历史',()=>visit('releases'),'',true),primary)
  async function refresh(){
   primary.disabled=true
   status.textContent='正在检查新版本…'
   const result=await api('check')
   if(!card.isConnected)return
   const states={empty:'暂未发布正式版本',current:'已是最新版本',limited:'请求较多，请稍后重试',error:'无法连接更新服务，请检查网络后重试',new:'发现新版本 v'+result.latest+(result.download?'':'，请在版本历史中查看安装文件。')}
   status.textContent=states[result.state]
   notes.textContent=result.state==='new'?result.notes:''
   primary.disabled=false
   primary.textContent=result.download?'下载新版本':'重新检查'
   if(result.download)primary.dataset.new='yes'
  }
  refresh()
 }
 if(localStorage.getItem(startup)==='yes')api('check').then(result=>{
  if(result?.state==='new'){
   entry.append(el('small','update-dot','v'+result.latest))
   if(!document.body.classList.contains('folded')&&toast.hidden)say('有新版本 v'+result.latest+'，请在工具菜单查看')
  }
 })
})()
