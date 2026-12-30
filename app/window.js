;(()=>{
 const main=$('main'),native=window.desktop
 const STORE_KEY='paperday-pet'
 const DEFAULT_SVG=`<svg class="pet-svg" viewBox="0 0 112 118" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
   <linearGradient id="pdPaper" x1="0" y1="0" x2="0.85" y2="1">
    <stop offset="0%" stop-color="#fffdf8"/>
    <stop offset="100%" stop-color="#f3ece0"/>
   </linearGradient>
   <linearGradient id="pdFold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#ebe1d1"/>
    <stop offset="100%" stop-color="#e2d5c1"/>
   </linearGradient>
  </defs>
  <ellipse class="pet-shadow" cx="56" cy="108" rx="28" ry="5.5" fill="#2c415e22"/>
  <g class="pet-body-float">
   <path class="pet-tail" d="M84 86C99 84 103 69 95 62C91 58 88 64 90 69C92 74 88 79 81 79" fill="none" stroke="#4e5661" stroke-width="2.6" stroke-linecap="round"/>
   <path class="pet-shell" d="M27 46L22 18C21.5 14.5 25.5 13 28.5 15.5L43 28C47.5 26.5 64.5 26.5 69 28L83.5 15.5C86.5 13 90.5 14.5 90 18L85 46C92 57 93 74 86 87C79 99 68 103 56 103C44 103 33 99 26 87C19 74 20 57 27 46Z" fill="url(#pdPaper)" stroke="#4e5661" stroke-width="2.6" stroke-linejoin="round"/>
   <path class="pet-crease" d="M43 28L56 35L69 28" fill="none" stroke="#4e566130" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
   <path class="pet-ear-in" d="M28 40L26 23L38 33Z M84 40L86 23L74 33Z" fill="#f3c4b3" opacity=".82"/>
   <path class="pet-mark" d="M51 28L56 37L61 28" fill="url(#pdFold)"/>
   <g class="pet-blush" fill="#f2b6a6" opacity=".68"><ellipse cx="34" cy="64" rx="5.5" ry="2.8"/><ellipse cx="78" cy="64" rx="5.5" ry="2.8"/></g>
   <g class="pet-eyes" fill="#3f4650">
    <ellipse cx="42" cy="56" rx="3.1" ry="4.2"/>
    <ellipse cx="70" cy="56" rx="3.1" ry="4.2"/>
    <circle cx="43.1" cy="54.5" r="1.15" fill="#fff"/>
    <circle cx="71.1" cy="54.5" r="1.15" fill="#fff"/>
   </g>
   <g class="pet-face" stroke="#4e5661" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M53.5 61.5H58.5L56 64Z" fill="#e59d8d" stroke="none"/>
    <path d="M56 64Q52.5 68.5 49 65.5M56 64Q59.5 68.5 63 65.5"/>
    <path d="M25 58L16 56M25 63L17 65M87 58L96 56M87 63L95 65" opacity=".72"/>
   </g>
   <path class="pet-ribbon" d="M38 80Q56 87 74 80L72 86Q56 92 40 86Z" fill="#89a8d0" stroke="#4e5661" stroke-width="1.9" stroke-linejoin="round"/>
   <circle class="pet-bell" cx="56" cy="89" r="4.2" fill="#f6d486" stroke="#4e5661" stroke-width="1.8"/>
   <path class="pet-paws" d="M35 94C35 88 45 88 45 94C45 99 35 99 35 94ZM67 94C67 88 77 88 77 94C77 99 67 99 67 94Z" fill="url(#pdPaper)" stroke="#4e5661" stroke-width="2.1"/>
  </g>
 </svg>`

 const STATES={
  idle:{row:0,frames:6,times:[280,110,110,140,140,320]},
  'run-right':{row:1,frames:8,times:[120,120,120,120,120,120,120,220]},
  'run-left':{row:2,frames:8,times:[120,120,120,120,120,120,120,220]},
  wave:{row:3,frames:4,times:[140,140,140,280]},
  jump:{row:4,frames:5,times:[140,140,140,140,280]}
 }

 const pet=el('button','pet')
 const stage=el('span','pet-stage')
 const badge=el('b')
 pet.append(stage,badge)
 document.body.append(pet)

 let activeSlug='default',activeName='默认纸猫'
 try{activeSlug=localStorage.getItem(STORE_KEY)||'default'}catch{}

 let sprite=null,canvas=null,ctx=null
 let animState='idle',frame=0,timer=null,jumpReset=null,loadSeq=0
 let hovering=false

 function stopAnim(){
  clearTimeout(timer);timer=null
  clearTimeout(jumpReset);jumpReset=null
 }

 function drawFrame(){
  if(!sprite||!ctx)return
  const def=STATES[animState]||STATES.idle
  const row=Math.min(def.row,sprite.rows-1)
  const col=frame%Math.min(def.frames,sprite.cols)
  ctx.clearRect(0,0,192,208)
  ctx.drawImage(sprite.img,col*sprite.cellW,row*sprite.cellH,sprite.cellW,sprite.cellH,0,0,192,208)
 }

 function scheduleNext(){
  clearTimeout(timer);timer=null
  if(!sprite||!document.body.classList.contains('folded'))return
  drawFrame()
  if(sprite.cols===1)return
  const def=STATES[animState]||STATES.idle
  const delay=def.times[frame%def.times.length]||180
  timer=setTimeout(()=>{
   frame=(frame+1)%Math.min(def.frames,sprite.cols)
   scheduleNext()
  },delay)
 }

 function setAnimState(next){
  if(!sprite)return
  if(animState===next&&timer)return
  animState=next
  frame=0
  if(document.body.classList.contains('folded'))scheduleNext()
 }

 function renderDefault(){
  stopAnim()
  sprite=null;canvas=null;ctx=null
  activeName='默认纸猫'
  pet.classList.remove('pet-sprite')
  stage.innerHTML=DEFAULT_SVG
  refreshTitle()
 }

 function renderSprite(img,meta){
  stopAnim()
  const cols=meta.still?1:8
  const cellW=Math.max(1,Math.round(img.naturalWidth/cols))
  const rows=Math.max(1,Math.round(img.naturalHeight/(cellW*208/192)))
  const cellH=Math.max(1,Math.round(img.naturalHeight/rows))
  sprite={img,cols,rows,cellW,cellH}
  activeName=meta.displayName||meta.slug
  canvas=el('canvas','pet-canvas')
  canvas.width=192;canvas.height=208
  ctx=canvas.getContext('2d')
  stage.replaceChildren(canvas)
  pet.classList.add('pet-sprite')
  animState=hovering?'wave':'idle'
  frame=0
  drawFrame()
  if(document.body.classList.contains('folded'))scheduleNext()
  refreshTitle()
 }

 async function applyPet(slug,persist=false){
  const seq=++loadSeq
  const target=slug||'default'
  if(persist){try{localStorage.setItem(STORE_KEY,target)}catch{}}
  activeSlug=target
  if(target==='default'||!native?.pets){
   renderDefault()
   window.dispatchEvent(new CustomEvent('paperday-pet-change',{detail:{slug:activeSlug,name:activeName}}))
   return true
  }
  const res=await native.pets.loadSprite(target)
  if(seq!==loadSeq)return false
  if(!res||res.error||!res.dataUrl){
   activeSlug='default'
   if(persist){try{localStorage.setItem(STORE_KEY,'default')}catch{}}
   renderDefault()
   window.dispatchEvent(new CustomEvent('paperday-pet-change',{detail:{slug:activeSlug,name:activeName}}))
   return false
  }
  return new Promise(resolve=>{
   const img=new Image()
   img.onload=()=>{
    if(seq!==loadSeq)return resolve(false)
    renderSprite(img,res)
    window.dispatchEvent(new CustomEvent('paperday-pet-change',{detail:{slug:activeSlug,name:activeName}}))
    resolve(true)
   }
   img.onerror=()=>{
    if(seq!==loadSeq)return resolve(false)
    activeSlug='default'
    renderDefault()
    resolve(false)
   }
   img.src=res.dataUrl
  })
 }

 renderDefault()
 if(activeSlug&&activeSlug!=='default')applyPet(activeSlug,false)

 function refreshTitle(){
  const count=db.tasks.filter(t=>t.s===0).length
  badge.textContent=count>99?'99+':count||'✓'
  pet.title='展开 Paperday · '+activeName+' · '+count+' 项待办 · Shift + 单击摸摸 · 可拖动 · 右键菜单'
  pet.setAttribute('aria-label',pet.title)
 }

 const foldButton=btn('paw-print','收起为纸猫',()=>request(true),'',true)
 toolItems.push(foldButton)
 function foldLabel(){
  let name=activeSlug==='default'?'纸猫':String(activeName||'').trim()||'宠物'
  const chars=[...name]
  if(chars.length>12)name=chars.slice(0,11).join('')+'…'
  return '收起为'+(/^[\x00-\x7f]/.test(name)?' ':'')+name
 }
 function syncFoldLabel(){
  const label=foldLabel()
  foldButton.title=label
  foldButton.setAttribute('aria-label',label)
  const closeButton=$('#tools .lucide-x')?.parentNode
  if(closeButton){closeButton.title=label;closeButton.setAttribute('aria-label',label)}
  const texts=[...foldButton.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim())
  if(texts.length){texts[0].textContent=label;texts.slice(1).forEach(n=>n.remove())}else foldButton.append(label)
  $('header').title=(native?'拖动窗口 · 双击':'双击')+label
 }
 syncFoldLabel()
 window.addEventListener('paperday-pet-change',syncFoldLabel)
 let focused,gesture,blockClick=false

 function display(fold){
  document.body.classList.toggle('folded',fold)
  if(fold){
   refreshTitle()
   if(sprite){animState=hovering?'wave':'idle';frame=0;scheduleNext()}
   pet.focus({preventScroll:true})
  }else{
   stopAnim()
   if(focused?.isConnected)focused.focus({preventScroll:true})
  }
 }

 function request(fold){
  if(fold&&window.meeting?.busy()){if(window.meeting.compact())return;say('请先结束录制或等待保存完成');return}
  if(fold){focused=document.activeElement;hideMenu();toast.hidden=true}
  if(native)native.control(fold?'fold':'expand')
  else display(fold)
 }
 native?.onFold(display)
 function petAction(action){
  if(action==='feed'||action==='pat'){lastHello=Date.now();window.petLife?.interact(action);return}
  if(action==='pin'){tools.querySelector('.lucide-pin').parentNode.click();return}
  if(!native)display(false)
  if(action==='expand')return
  if(!$('#studio').hidden)window.meeting?.closePanel()
  if(!$('#appearance').hidden)$('#finish').click()
  const pets=toolItems.find(b=>b.title==='桌面宠物')
  if(action==='pets'){if($('#pet-panel').hidden)pets?.click();return}
  if(!$('#pet-panel').hidden)pets?.click()
  if(action==='calendar'){go(4);return}
  if(action==='note'){go(3);createNote();return}
  go(0)
  if(action==='voice')$('.record-shortcut')?.click()
  else requestAnimationFrame(()=>$('#composer textarea')?.focus())
 }
 if(native)native.onPetAction(petAction)
 pet.oncontextmenu=e=>{
  e.preventDefault()
  lastHello=Date.now()
  window.taskAssistant?.dismissChat()
  if(native)return native.openPetMenu(appDark)
  const pop=buildPetMenu({},id=>{pop.hidePopover();if(id)petAction(id)})
  pop.popover='auto'
  document.body.append(pop)
  pop.ontoggle=()=>{if(!pop.matches(':popover-open'))pop.remove()}
  pop.showPopover()
  pop.style.left=Math.max(4,Math.min(e.clientX,innerWidth-pop.offsetWidth-4))+'px'
  pop.style.top=Math.max(4,Math.min(e.clientY,innerHeight-pop.offsetHeight-4))+'px'
  pop.querySelector('button').focus()
 }

 pet.addEventListener('pointerenter',()=>{hovering=true;if(!gesture&&sprite)setAnimState('wave')})
 pet.addEventListener('pointerleave',()=>{hovering=false;if(!gesture&&sprite)setAnimState('idle')})

 main.addEventListener('dblclick',e=>{
  if(!e.target.closest('input,button,textarea,select,aside,#menu,#toast,.note,form,.row,nav,.handle,.calendar-view,#studio,#record-status,.mode-tabs'))request(true)
 })
 pet.onclick=e=>{if(!blockClick||!e.detail)e.shiftKey?petAction('pat'):request(false);blockClick=false}

 function begin(e,d){
  if(e.button!==0||gesture||!e.isPrimary)return
  const target=e.currentTarget
  if(e.target.closest('#tools')||(!native&&e.currentTarget===$('header')))return
  blockClick=false
  const box=main.getBoundingClientRect()
  gesture={target,d,x:e.screenX,y:e.screenY,lastX:e.screenX,box,id:e.pointerId,offsetX:pet.offsetLeft,offsetY:pet.offsetTop}
  target.setPointerCapture(e.pointerId)
  native?.gesture(d,e.screenX,e.screenY)
 }
 $('header').onpointerdown=e=>begin(e,'move')
 pet.onpointerdown=e=>{if(!e.ctrlKey)begin(e,'move')}
 for(const d of ['n','s','w','e','nw','ne','sw','se']){
  const h=el('div','handle '+d)
  h.style.cursor=d+'-resize'
  h.onpointerdown=e=>begin(e,d)
  main.append(h)
 }
 document.addEventListener('pointermove',e=>{
  if(!gesture||gesture.id!==e.pointerId)return
  const {x,y,d,box,offsetX,offsetY,target}=gesture,dx=e.screenX-x,dy=e.screenY-y
  if(Math.abs(dx)+Math.abs(dy)<4&&!blockClick)return
  blockClick=true
  if(target===pet&&sprite){
   const stepX=e.screenX-gesture.lastX
   gesture.lastX=e.screenX
   if(stepX>1)setAnimState('run-right')
   else if(stepX<-1)setAnimState('run-left')
  }
  if(native){native.gesture('update',e.screenX,e.screenY);return}
  if(d==='move'){
   if(target===pet){
    pet.style.left=Math.max(0,Math.min(innerWidth-96,offsetX+dx))+'px'
    pet.style.top=Math.max(0,Math.min(innerHeight-104,offsetY+dy))+'px'
   }
   return
  }
  if(/[we]/.test(d))main.style.width=Math.min(innerWidth*.96,Math.max(340,box.width+2*dx*(d.includes('e')?1:-1)))+'px'
  if(/[ns]/.test(d))main.style.height=Math.min(innerHeight*.96,Math.max(360,box.height+2*dy*(d.includes('s')?1:-1)))+'px'
 })
 function end(e){
  if(!gesture||gesture.id!==e.pointerId)return
  const wasPetDrag=gesture.target===pet&&blockClick
  gesture=null;native?.gesture('end')
  if(wasPetDrag&&sprite){
   setAnimState('jump')
   clearTimeout(jumpReset)
   jumpReset=setTimeout(()=>{setAnimState(hovering?'wave':'idle')},720)
  }
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,end)

 let lastHello=0
 pet.addEventListener('pointerenter',()=>{
  if(Date.now()-lastHello<90000||!document.body.classList.contains('folded'))return
  const wait=setTimeout(()=>{
   if(Date.now()-lastHello<90000||!hovering||gesture||!document.body.classList.contains('folded'))return
   lastHello=Date.now()
   const tasks=db.tasks.filter(t=>t.s===0)
   const next=tasks.map(t=>t.snooze||new Date(t.day+'T'+t.time).getTime()).filter((n,i)=>!tasks[i].alerted&&n>Date.now()).sort((a,b)=>a-b)[0]
   window.petController.react()
   window.taskAssistant?.chat(next?'下次提醒在 '+dayKey(new Date(next)).slice(5)+' '+new Date(next).toTimeString().slice(0,5)+'，我会记得叫你。':tasks.length?'还有 '+tasks.length+' 项待办，右键我可以快速记录。':'今天的待办清空啦，伸个懒腰吧！')
  },1500)
  pet.addEventListener('pointerleave',()=>clearTimeout(wait),{once:true})
 })
 window.petController={
  refresh:refreshTitle,
  react:()=>{
   if(!document.body.classList.contains('folded'))return
   if(sprite){setAnimState('jump');clearTimeout(jumpReset);jumpReset=setTimeout(()=>setAnimState('idle'),790)}
   else if(!matchMedia('(prefers-reduced-motion:reduce)').matches)stage.animate([{transform:'none'},{transform:'translateY(-6px) rotate(-7deg)'},{transform:'rotate(6deg)'},{transform:'none'}],{duration:620})
  },
  getActive:()=>({slug:activeSlug,name:activeName}),
  setActive:slug=>applyPet(slug,true),
  getDefaultSvg:()=>DEFAULT_SVG,
  foldPreview:()=>request(true)
 }
})()
