const paperTints=['#deebfe','#fceec9','#d8efe2','#f7dfe5']
function paperLook(value){
 const valid=(v,lo,hi,fallback)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:fallback
 return {bg:typeof value?.bg==='string'&&/^#[0-9a-f]{6}$/i.test(value.bg)?value.bg:null,alpha:valid(value?.alpha,0,100,0),size:valid(value?.size,12,32,15)}
}
function paintPaper(card,n){
 const look=paperLook(n.look),bg=look.bg||paperTints[n.color]
 const [r,g,b]=bg.slice(1).match(/../g).map(v=>parseInt(v,16))
 card.classList.toggle('ink-white',.299*r+.587*g+.114*b<145)
 card.classList.toggle('tinted',!!look.bg)
 card.style.setProperty('--paper',bg)
 if(card.classList.contains('sheet')){
  card.style.setProperty('--paper-opacity',1-look.alpha/100)
  card.style.setProperty('--font',look.size+'px')
  card.style.setProperty('--step',Math.round(look.size*1.65+5)+'px')
 }
}
function makePaper(onEdit,index=0){
 const host=window.paperHost
 const root=document.createElement('section')
 root.className='floating'
 root.innerHTML=`<div class="note sheet">
 <div class="grip" title="拖动便签 · 双击收回"></div>
 <div class="line"><input class="grow" maxlength="120" placeholder="便签标题" aria-label="便签标题"></div>
 <div class="paper-menu" hidden></div>
 </div>`
 const find=s=>root.querySelector(s),sheet=find('.sheet'),title=find('input'),grip=find('.grip'),context=find('.paper-menu')
 let color=0,drag,look=paperLook(),folded=false,oldSize
 const editor=RichNote.mount(sheet,{text:''},patch=>host?host.send('content',patch):onEdit(patch),()=>host?host.send('convert'):onEdit({convert:true}))
 const panel=document.createElement('div')
 panel.className='paper-look';panel.hidden=true
 panel.innerHTML=`<div class="swatches"><span>底色</span><input type="color" aria-label="自定义背景色" title="自定义背景色"></div>
 <label>透明度<input type="range" min="0" max="100" aria-label="背景透明度"><output></output></label>
 <label>字号<input type="range" min="12" max="32" aria-label="字号"><output></output></label>
 <div class="paper-actions"><button>恢复默认</button><button>完成</button></div>`
 sheet.append(panel)
 const [bg,alpha,size]=panel.querySelectorAll('input')
 const swatches=panel.querySelector('.swatches')
 for(const [i,c] of [...paperTints,'#fffdfa','#29384e'].entries()){
  const b=document.createElement('button')
  b.title=['雾蓝','奶黄','薄荷','樱粉','白色','深蓝'][i]
  b.setAttribute('aria-label',b.title);b.style.background=c;b.dataset.tint=c
  b.onclick=()=>setLook({bg:c});swatches.insertBefore(b,bg)
 }
 function redraw(){
  paintPaper(sheet,{color,look})
  bg.value=look.bg||paperTints[color]
  alpha.value=look.alpha;size.value=look.size
  alpha.nextElementSibling.value=look.alpha+'%'
  size.nextElementSibling.value=look.size+' px'
  for(const b of swatches.querySelectorAll('button'))b.classList.toggle('chosen',b.dataset.tint===bg.value)
 }
 function setLook(values){
  look={...look,bg:bg.value,...values}
  redraw();change('look',look)
 }
 bg.oninput=()=>setLook({bg:bg.value})
 alpha.oninput=()=>setLook({alpha:Number(alpha.value)})
 size.oninput=()=>setLook({size:Number(size.value)})
 panel.querySelector('.paper-actions button').onclick=()=>setLook({bg:paperTints[color],alpha:0,size:15})
 panel.querySelector('.paper-actions button:last-child').onclick=()=>panel.hidden=true
 function appearance(){panel.hidden=!panel.hidden;redraw()}
 function change(key,value){
  if(host)host.send(key,value)
  else onEdit({[key]:value})
 }
 function update(n){
  if(host&&'night' in n)document.body.classList.toggle('night',n.night)
  if('title' in n){
   if(title.value!==n.title)title.value=n.title
   if(host)document.title=(n.title||'无标题')+' · Paperday'
  }
  if('text' in n)editor.update(n)
  if(n.feedback)editor.feedback(n.feedback)
  if('folded' in n)setFold(n.folded)
  if('color' in n)color=n.color
  if('look' in n)look=paperLook(n.look)
  redraw()
  if('top' in n){
   pin.classList.toggle('on',n.top)
   pin.title=n.top?'取消置顶':'便签置顶'
   pin.setAttribute('aria-label',pin.title)
  }
 }
 const back=()=>host?host.send('return'):onEdit({desk:false})

 function action(symbol,label,fn,menu=false){
  const button=document.createElement('button')
  button.title=label;button.setAttribute('aria-label',label)
  button.innerHTML=icons[symbol]
  if(menu)button.append(label)
  else button.className='icon'
  button.onclick=()=>{context.hidden=true;fn()}
  return button
 }
 const pin=action('pin','便签置顶',()=>host.send('top'))
 const line=find('.line')
 const palette=action('palette','便签外观',appearance)
 const foldButton=action('chevron-up','折叠便签',()=>{
  if(host)host.send('fold')
  else setFold(!folded)
 })
 function setFold(value){
  if(value===folded)return
  folded=value;root.classList.toggle('rolled',folded)
  panel.hidden=context.hidden=true
  foldButton.innerHTML=icons[folded?'chevron-down':'chevron-up']
  foldButton.title=folded?'展开便签':'折叠便签'
  foldButton.setAttribute('aria-label',foldButton.title)
  if(!host){
   if(folded)oldSize=root.style.height
   root.style.height=folded?'110px':oldSize
   root.style.top=Math.max(0,Math.min(root.offsetTop,innerHeight-root.offsetHeight))+'px'
  }
 }
 line.append(palette,foldButton)
 if(host)line.append(pin)
 line.append(action('picture-in-picture-2','收回便签',back))
 title.oninput=()=>change('title',title.value)

 title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)editor.focus()}
 grip.ondblclick=back
 root.oncontextmenu=e=>{
  e.preventDefault();if(folded)return;panel.hidden=true
  context.replaceChildren(action('picture-in-picture-2','收回便签',back,true),action('search','查找便签正文',()=>{context.hidden=true;pageFind.open(find('.rich-body'))},true),action('palette','便签外观',appearance,true))
  if(host)context.append(action('pin',pin.title,()=>host.send('top'),true))
  context.hidden=false
  const b=sheet.getBoundingClientRect()
  context.style.left=Math.max(4,Math.min(e.clientX-b.x,b.width-context.offsetWidth-4))+'px'
  context.style.top=Math.max(4,Math.min(e.clientY-b.y,b.height-context.offsetHeight-5))+'px'
 }
 root.onpointerdown=e=>{
  if(!panel.contains(e.target)&&!palette.contains(e.target))panel.hidden=true
  if(!context.contains(e.target))context.hidden=true
  if(!host)root.style.zIndex=String(++makePaper.layer)
 }
 root.onkeydown=e=>{if(e.key==='Escape'){context.hidden=true;panel.hidden=true}}
 if(host)window.addEventListener('blur',()=>context.hidden=true)
 function begin(e,d){
  if(e.button!==0||!e.isPrimary)return
  drag={id:e.pointerId,d,x:e.screenX,y:e.screenY,b:root.getBoundingClientRect()}
  e.currentTarget.setPointerCapture(e.pointerId)
  host?.send('gesture',[d,e.screenX,e.screenY])
 }
 grip.onpointerdown=e=>begin(e,'move')
 for(const d of ['n','s','w','e','nw','ne','sw','se']){
  const h=document.createElement('div')
  h.className='handle '+d;h.style.cursor=d+'-resize'
  h.onpointerdown=e=>begin(e,d);sheet.append(h)
 }
 root.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(host){host.send('gesture',['update',e.screenX,e.screenY]);return}
  const {b,d,x,y}=drag,dx=e.screenX-x,dy=e.screenY-y
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
  let l=b.left,r=b.right,t=b.top,f=b.bottom
  if(d==='move'){
   previewPaperReturn(Math.hypot(dx,dy)>24&&paperDropInside(e.clientX,e.clientY))
   l=clamp(l+dx,0,innerWidth-b.width);t=clamp(t+dy,0,innerHeight-b.height)
   r=l+b.width;f=t+b.height
  }else{
   if(d.includes('w'))l=clamp(l+dx,0,r-264)
   if(d.includes('e'))r=clamp(r+dx,l+264,innerWidth)
   if(d.includes('n'))t=clamp(t+dy,0,f-215)
   if(d.includes('s'))f=clamp(f+dy,t+215,innerHeight)
  }
  Object.assign(root.style,{left:l+'px',top:t+'px',width:r-l+'px',height:f-t+'px'})
 }
 root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  const moved=drag.d==='move'&&Math.hypot(e.screenX-drag.x,e.screenY-drag.y)>24
  const drop=e.type==='pointerup'&&moved
  drag=null
  if(host)host.send('gesture',['end',e.screenX,e.screenY,drop])
  else{
   previewPaperReturn(false)
   if(drop&&paperDropInside(e.clientX,e.clientY))back()
  }
 }
 if(!host){
  root.style.left=Math.max(0,innerWidth-350-index%6*24)+'px'
  root.style.top=Math.max(0,Math.min(innerHeight-338,30+index%6*24))+'px'
  root.style.zIndex=String(++makePaper.layer)
 }
 document.body.append(root)
 return {root,update,feedback:editor.feedback}
}
makePaper.layer=20
if(window.paperHost)paperHost.listen(makePaper().update)
