;window.petLife=(()=>{
 const pet=$('.pet'),api=window.desktop?.pets
 const modes={auto:['自动','sparkles'],work:['工作','briefcase-business'],focus:['专注','target'],rest:['摸鱼','coffee'],sleep:['睡觉','moon']}
 const box=el('div','life-box'),face=btn('heart','摸摸宠物',()=>interact('pat'),'life-face')
 const info=el('div','life-info'),name=el('strong'),level=el('span'),bar=el('progress'),hint=el('small')
 const actions=el('div','life-row'),choices=el('div','life-modes')
 const state=el('span','life-state')
 state.setAttribute('aria-hidden','true')
 pet.append(state)
 bar.max=50
 bar.title='完成待办 +5，投喂 +2，每 50 点升一级'
 hint.setAttribute('role','status')
 info.append(name,level,bar,hint)
 box.append(face,info,actions,choices)
 const snack=btn('cake','投喂',()=>interact('feed'),'',true)
 snack.draggable=true
 snack.title='点击投喂，或拖到宠物身上'
 actions.append(btn('heart','摸摸',()=>interact('pat'),'',true),snack)
 let feedback='',feedbackTimer,refresh,flash
 const today=()=>dayKey(new Date())
 const meals=()=>db.petMeal?.day===today()?db.petMeal.count:0
 for(const [key,[title,icon]] of Object.entries(modes)){
  const button=btn(icon,title,()=>{feedback="";db.petMode=key;save();sync()},'',true)
  button.dataset.mode=key
  choices.append(button)
 }
 function sync(){
  const mode=Object.hasOwn(modes,db.petMode)?db.petMode:'auto'
  const hour=new Date().getHours()
  const active=mode!=='auto'?mode:$('.focus-badge')?.dataset.running==='yes'?'focus':
   hour>=23||hour<7?'sleep':db.tasks.some(t=>t.s===0)?'work':'rest'
  if(pet.dataset.mood!==active){
   pet.dataset.mood=face.dataset.mood=active
   state.innerHTML=icons[modes[active][1]]
  }
  if(!box.isConnected||$('#pet-panel').hidden)return
  const xp=Math.max(0,Number(db.petPoints)||0)
  level.textContent='Lv.'+(1+Math.floor(xp/50))+' · '+xp%50+'/50'
  bar.value=xp%50
  bar.setAttribute('aria-label','成长值 '+xp)
  hint.textContent=feedback||modes[active][0]+'中 · 今日已投喂 '+meals()+'/3'
  for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
 }
 function preview(){
  name.textContent=petController.getActive().name
  const c=$('.pet-stage canvas')
  if(c){
   const copy=c.cloneNode()
   copy.getContext('2d').drawImage(c,0,0)
   face.replaceChildren(copy)
  }else face.innerHTML=petController.getDefaultSvg()
  sync()
 }
 function message(text){
  feedback=text;sync()
  clearTimeout(feedbackTimer)
  feedbackTimer=setTimeout(()=>{feedback='';sync()},3200)
 }
 function interact(kind){
  const fed=kind==='feed',count=meals(),full=fed&&count>=3
  if(fed&&!full){
   db.petMeal={day:today(),count:count+1}
   db.petPoints=(Number(db.petPoints)||0)+2
   if(!save()){db.petPoints-=2;db.petMeal.count=count;return message('保存失败，请检查可用空间')}
  }
  const text=full?'吃饱啦，明天再来吧':fed?'好吃！成长值 +2':'喵～喜欢你摸摸我'
  message(text)
  if(document.body.classList.contains('folded')){
   window.taskAssistant?.chat(text)
   petController.react()
   state.innerHTML=icons[full?'coffee':fed?'cake':'heart']
   clearTimeout(flash)
   flash=setTimeout(()=>{state.innerHTML=icons[modes[pet.dataset.mood][1]]},1500)
  }
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)
   for(const target of [face,state])target.animate([{scale:1},{scale:1.18,rotate:'-7deg',offset:.35},{scale:1}],{duration:550})
 }
 const mime='application/x-paperday-snack'
 snack.ondragstart=e=>{e.dataTransfer.setData(mime,'snack');e.dataTransfer.effectAllowed='copy';face.classList.add('hungry')}
 snack.ondragend=()=>face.classList.remove('hungry')
 face.ondragover=e=>{if(e.dataTransfer.types.includes(mime)){e.preventDefault();e.dataTransfer.dropEffect='copy'}}
 face.ondrop=e=>{if(e.dataTransfer.getData(mime)==='snack'){e.preventDefault();interact('feed')}}
 if(api){
  const input=el('input')
  input.type='file';input.accept='image/png,image/webp';input.hidden=true
  const add=btn('image-plus','导入图片',()=>input.click(),'',true)
  add.title='PNG / WebP，最大 12 MB，支持 1536 像素宽的八列精灵图'
  actions.append(add,input)
  input.onchange=async()=>{
   const file=input.files[0];input.value=''
   if(!file)return
   if(file.size>12*1024*1024||!['image/png','image/webp'].includes(file.type))return message('请选择 12 MB 内的 PNG 或 WebP')
   add.disabled=true
   let img
   try{
    img=await createImageBitmap(file)
    const {width:w,height:h}=img
    const sheet=w===1536&&h%208===0&&h<=1872
    const canvas=el('canvas')
    canvas.width=sheet?w:192;canvas.height=sheet?h:208
    const ratio=Math.min(canvas.width/w,canvas.height/h)
    canvas.getContext('2d').drawImage(img,(canvas.width-w*ratio)/2,(canvas.height-h*ratio)/2,w*ratio,h*ratio)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve))
    const result=await api.importImage(file.name.replace(/\.[^.]+$/,'')||'新伙伴',new Uint8Array(await blob.arrayBuffer()),!sheet)
    if(!result?.slug)return message(result?.error||'导入失败')
    const ok=await petController.setActive(result.slug)
    await refresh()
    message(ok?'已导入并启用':'已导入，启用失败')
   }catch{message('导入失败，请检查图片和磁盘空间')}
   finally{img?.close();add.disabled=false}
  }
 }
 window.addEventListener('paperday-pet-change',preview)
 setInterval(sync,30000)
 sync()
 return {sync,interact,mount(view,update){refresh=update;view.append(box);preview()}}
})()
