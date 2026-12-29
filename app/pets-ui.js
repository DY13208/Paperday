;(()=>{
 const panel=$('#pet-panel'),api=window.desktop?.pets
 if(!panel)return
 const toggle=btn('paw-print','桌面宠物',()=>show(panel.hidden),'',true)
 const appearanceIdx=toolItems.findIndex(b=>b.title==='外观设置')
 if(appearanceIdx>=0)toolItems.splice(appearanceIdx+1,0,toggle)
 else toolItems.unshift(toggle)

 let tab='local',query='',kind='all',page=1,pages=1,total=0,busyDownload=null
 let localPets=[],remoteState={items:[],loading:false,error:null,stale:false}
 const thumbCache=new Map()
 let searchTimer=null,remoteSeq=0

 panel.innerHTML=`
  <div class="options pet-head">
   <strong class="grow">桌面宠物</strong>
   <button id="petPreviewFold" title="收起查看宠物效果">收起预览</button>
   <button id="petFinish">完成</button>
  </div>
  <div class="pet-tabs" role="tablist">
   <button type="button" role="tab" data-tab="local" aria-selected="true">我的宠物</button>
   <button type="button" role="tab" data-tab="remote" aria-selected="false">Petdex 图库</button>
  </div>
  <div id="petGrowthHost"></div>
  <div id="petLocalView"></div>
  <div id="petRemoteView" hidden>
   <div class="pet-search-row">
    <input id="petSearch" type="search" placeholder="搜索 5,400+ 只宠物（如 boba / cat / capybara）" autocomplete="off">
   </div>
   <div class="pet-kinds">
    <button type="button" data-kind="all" aria-pressed="true">精选全部</button>
    <button type="button" data-kind="creature" aria-pressed="false">生物</button>
    <button type="button" data-kind="character" aria-pressed="false">角色</button>
    <button type="button" data-kind="object" aria-pressed="false">物品</button>
   </div>
   <div id="petRemoteMeta" class="pet-meta"></div>
   <div id="petRemoteGrid" class="pet-grid"></div>
   <div id="petPager" class="pet-pager" hidden>
    <button type="button" id="petPrev">上一页</button>
    <span id="petPageInfo"></span>
    <button type="button" id="petNext">下一页</button>
   </div>
  </div>
 `

 const localView=$('#petLocalView'),remoteView=$('#petRemoteView')
 const remoteGrid=$('#petRemoteGrid'),remoteMeta=$('#petRemoteMeta')
 const pager=$('#petPager'),pageInfo=$('#petPageInfo')
 const searchInput=$('#petSearch')

 function show(open){
  panel.hidden=!open
  toggle.classList.toggle('selected',open)
  toggle.setAttribute('aria-expanded',String(open))
  if(open){
   const ap=$('#appearance')
   if(ap&&!ap.hidden)ap.hidden=true
   hideMenu();toast.hidden=true;panel.scrollTop=0
   mountGrowth()
   refreshLocal()
   if(tab==='remote'&&!remoteState.items.length&&!remoteState.loading)loadRemote()
  }
 }

 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))show(false)})
 document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){e.stopImmediatePropagation();if(importing)closeImport();else show(false)}},true)
 $('#petFinish').onclick=()=>show(false)
 $('#petPreviewFold').onclick=()=>{show(false);window.petController?.foldPreview()}

 panel.querySelectorAll('.pet-tabs button').forEach(b=>{
  b.onclick=()=>{
   tab=b.dataset.tab
   panel.querySelectorAll('.pet-tabs button').forEach(x=>x.setAttribute('aria-selected',String(x===b)))
   localView.hidden=tab!=='local'
   remoteView.hidden=tab!=='remote'
   $('#petGrowthHost').hidden=tab!=='local'
   importing=false
   if(tab==='local')refreshLocal()
   else if(!remoteState.items.length&&!remoteState.loading)loadRemote()
  }
 })

 panel.querySelectorAll('.pet-kinds button').forEach(b=>{
  b.onclick=()=>{
   kind=b.dataset.kind;page=1
   panel.querySelectorAll('.pet-kinds button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))
   loadRemote()
  }
 })

 searchInput.oninput=()=>{
  clearTimeout(searchTimer)
  searchTimer=setTimeout(()=>{query=searchInput.value.trim();page=1;loadRemote()},260)
 }
 $('#petPrev').onclick=()=>{if(page>1){page--;loadRemote()}}
 $('#petNext').onclick=()=>{if(page<pages){page++;loadRemote()}}

 function drawFirstFrame(dataUrl,box){
  const img=new Image()
  img.onload=()=>{
   const c=el('canvas','pet-thumb-canvas')
   c.width=96;c.height=104
   const cx=c.getContext('2d')
   const isStrip=img.naturalWidth>img.naturalHeight*2
   const cols=isStrip?Math.max(1,Math.round(img.naturalWidth/(img.naturalHeight*192/208))):8
   const cellW=Math.max(1,Math.round(img.naturalWidth/cols))
   const rows=isStrip?1:Math.max(1,Math.round(img.naturalHeight/(cellW*208/192)))
   const cellH=Math.max(1,Math.round(img.naturalHeight/rows))
   cx.drawImage(img,0,0,cellW,cellH,0,0,96,104)
   box.replaceChildren(c)
  }
  img.src=dataUrl
 }

 function sourceLabel(src){
  if(src==='paperday')return 'Paperday'
  if(src==='petdex')return 'Petdex 本地'
  if(src==='codex')return 'Codex 本地'
  return '内置'
 }

 function mountGrowth(){
  const host=$('#petGrowthHost');host.hidden=tab!=='local'
  if(window.petInteract)window.petInteract.mountPanel(host)
 }
 let importing=false
 function closeImport(){importing=false;$('#petGrowthHost').hidden=false;renderLocal()}
 async function refreshLocal(){
  if(api){
   try{localPets=await api.listLocal()||[]}catch{localPets=[]}
  }else localPets=[]
  renderLocal()
 }

 function renderLocal(){
  if(importing)return
  const active=window.petController?.getActive().slug||'default'
  const grid=el('div','pet-grid')

  const defCard=el('div','pet-card'+(active==='default'?' active':''))
  const defThumb=el('div','pet-thumb')
  defThumb.innerHTML=window.petController?.getDefaultSvg()||''
  const defName=el('div','pet-name');defName.textContent='默认纸猫'
  const defSub=el('div','pet-sub');defSub.textContent='内置 · 离线可用'
  const defAct=el('div','pet-actions')
  const defUse=el('button','pet-btn'+(active==='default'?' on':''))
  defUse.textContent=active==='default'?'使用中':'使用'
  defUse.onclick=async()=>{
   await window.petController?.setActive('default')
   renderLocal()
   say('已切换为默认纸猫')
  }
  defAct.append(defUse)
  defCard.append(defThumb,defName,defSub,defAct)
  grid.append(defCard)

  for(const p of localPets){
   const isOn=active.toLowerCase()===p.slug.toLowerCase()
   const card=el('div','pet-card'+(isOn?' active':''))
   const thumb=el('div','pet-thumb')
   thumb.textContent='…'
   if(p.custom&&(p.previewDataUrl||p.layout)){
    if(p.previewDataUrl)PetImport.drawThumb(p.previewDataUrl,thumb,null,'preview')
    else api.loadSprite(p.slug).then(r=>r?.dataUrl?PetImport.drawThumb(r.dataUrl,thumb,r.layout):thumb.textContent='🐾')
   }else if(p.previewDataUrl){
    drawFirstFrame(p.previewDataUrl,thumb)
   }else if(thumbCache.has(p.slug)){
    drawFirstFrame(thumbCache.get(p.slug),thumb)
   }else if(api){
    api.loadSprite(p.slug).then(r=>{
     if(r?.dataUrl){thumbCache.set(p.slug,r.dataUrl);drawFirstFrame(r.dataUrl,thumb)}
     else thumb.textContent='🐾'
    })
   }
   const name=el('div','pet-name');name.textContent=p.displayName;name.title=p.displayName
   const sub=el('div','pet-sub');sub.textContent=p.custom?'自定义导入':sourceLabel(p.source)
   const act=el('div','pet-actions')
   const useBtn=el('button','pet-btn'+(isOn?' on':''))
   useBtn.textContent=isOn?'使用中':'使用'
   useBtn.onclick=async()=>{
    const ok=await window.petController?.setActive(p.slug)
    if(ok){renderLocal();say('已切换宠物：'+p.displayName)}
    else say('宠物加载失败，已回退默认纸猫')
   }
   act.append(useBtn)
   if(p.removable&&api){
    const del=btn('trash-2',p.custom?'删除自定义宠物':'移除缓存宠物',async()=>{
     if(p.custom&&!del.classList.contains('armed')){del.classList.add('armed');say('再次点击删除「'+p.displayName+'」');setTimeout(()=>del.classList.remove('armed'),3500);return}
     const r=await (p.custom?api.deleteCustom(p.slug):api.removeLocal(p.slug))
     if(r?.error){say(r.error);return}
     if(isOn)await window.petController?.setActive('default')
     await refreshLocal()
     if(remoteState.items.length)loadRemote()
     say('已移除 '+p.displayName)
    },'pet-del')
    act.append(del)
   }
   card.append(thumb,name,sub,act)
   grid.append(card)
  }

  localView.replaceChildren()
  if(!api){
   const note=el('div','pet-meta')
   note.textContent='当前为网页单文件版，仅支持内置纸猫；在桌面版中可一键下载 5,400+ 只 Petdex 动画宠物（无需 Codex）。'
   localView.append(note)
  }else{
   const tip=el('div','pet-meta')
   tip.textContent='已发现 '+(localPets.length+1)+' 只本地宠物 · 无需安装 Codex，点「Petdex 图库」可在线下载更多'
   localView.append(tip)
   if(api.importCustom){
    const add=el('button','pet-btn pim-add','+ 导入自定义宠物');add.type='button'
    add.onclick=()=>{
     importing=true;$('#petGrowthHost').hidden=true
     PetImport.open(localView,{onCancel:closeImport,onDone:async pet=>{
      importing=false;$('#petGrowthHost').hidden=false
      await window.petController?.setActive(pet.slug)
      await refreshLocal()
      say('已导入并启用：'+pet.displayName)
     }})
    }
    localView.append(add)
   }
  }
  localView.append(grid)
 }

 async function loadRemote(forceRefresh=false){
  if(!api){
   remoteMeta.textContent='在线 Petdex 图库仅在 Paperday 桌面版可用。'
   remoteGrid.replaceChildren()
   pager.hidden=true
   return
  }
  const seq=++remoteSeq
  remoteState.loading=true;remoteState.error=null
  remoteMeta.textContent='正在加载 Petdex 宠物图库…'
  const res=await api.browseRemote({query,kind,page,limit:12,refresh:forceRefresh})
  if(seq!==remoteSeq)return
  remoteState.loading=false
  if(!res||res.error){
   remoteState.error=res?.error||'无法连接 Petdex 图库'
   remoteState.items=[]
   remoteMeta.textContent=remoteState.error
   const retry=el('button','pet-btn')
   retry.textContent='重试连接'
   retry.onclick=()=>loadRemote(true)
   remoteGrid.replaceChildren(retry)
   pager.hidden=true
   return
  }
  total=res.total||0;pages=res.pages||1;page=res.page||1
  remoteState.items=res.items||[]
  remoteState.stale=!!res.stale
  renderRemote(res.filtered||0)
 }

 function renderRemote(filtered){
  const active=window.petController?.getActive().slug||'default'
  const localSet=new Set(localPets.map(p=>p.slug.toLowerCase()))
  remoteMeta.textContent=(query?'匹配 '+filtered+' 只':'共 '+total.toLocaleString()+' 只开源宠物')+(remoteState.stale?'（离线清单缓存）':' · 无需 Codex')
  remoteGrid.replaceChildren()
  if(!remoteState.items.length){
   const empty=el('div','pet-meta');empty.textContent='没有找到匹配的宠物，换个关键词试试'
   remoteGrid.append(empty)
   pager.hidden=true
   return
  }
  for(const item of remoteState.items){
   const installed=item.installed||localSet.has(item.slug.toLowerCase())
   const isOn=active.toLowerCase()===item.slug.toLowerCase()
   const card=el('div','pet-card'+(isOn?' active':''))
   const thumb=el('div','pet-thumb')
   thumb.textContent='…'
   if(thumbCache.has(item.slug)){
    drawFirstFrame(thumbCache.get(item.slug),thumb)
   }else{
    api.fetchPreview(item.slug).then(r=>{
     if(r?.dataUrl){thumbCache.set(item.slug,r.dataUrl);drawFirstFrame(r.dataUrl,thumb)}
     else thumb.textContent='🐾'
    })
   }
   const name=el('div','pet-name');name.textContent=item.displayName;name.title=item.displayName
   const sub=el('div','pet-sub');sub.textContent=item.submittedBy?'by '+item.submittedBy:item.kind
   const act=el('div','pet-actions')
   const btnAct=el('button','pet-btn'+(isOn?' on':''))
   if(busyDownload===item.slug){
    btnAct.textContent='下载中…';btnAct.disabled=true
   }else if(isOn){
    btnAct.textContent='使用中'
   }else if(installed){
    btnAct.textContent='使用'
   }else{
    btnAct.textContent='下载并使用'
   }
   btnAct.onclick=async()=>{
    if(busyDownload)return
    if(installed){
     const ok=await window.petController?.setActive(item.slug)
     if(ok){renderRemote(filtered);say('已切换宠物：'+item.displayName)}
     return
    }
    busyDownload=item.slug
    btnAct.textContent='下载中…';btnAct.disabled=true
    const res=await api.downloadRemote(item.slug)
    busyDownload=null
    if(!res||res.error){
     btnAct.textContent='下载并使用';btnAct.disabled=false
     say(res?.error||'下载失败，请稍后重试')
     return
    }
    await refreshLocal()
    const ok=await window.petController?.setActive(item.slug)
    if(ok)say('已下载并启用：'+item.displayName)
    else say('下载完成但加载失败')
    renderRemote(filtered)
   }
   act.append(btnAct)
   card.append(thumb,name,sub,act)
   remoteGrid.append(card)
  }
  pager.hidden=pages<=1
  pageInfo.textContent=page+' / '+pages
  $('#petPrev').disabled=page<=1
  $('#petNext').disabled=page>=pages
 }

 window.addEventListener('paperday-pet-change',()=>{
  if(!panel.hidden){
   if(tab==='local')renderLocal()
   else if(remoteState.items.length)renderRemote(remoteState.items.length)
  }
 })
})()
