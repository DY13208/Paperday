;(()=>{
 const main=$('main'),surface=$('#surface'),wall=$('#wall'),panel=$('#appearance')
 const defaults={color:'#f5f8ff',alpha:7,strength:55,blur:0,art:true,ink:'auto',image:null,brightness:0}
 let settings={...defaults},storage,url,revision=0,loading=false
 const toggle=btn('palette','外观设置',()=>show(panel.hidden),'',true)
 toolItems.unshift(toggle)
 function show(open){
  panel.hidden=!open
  toggle.classList.toggle('selected',open)
  toggle.setAttribute('aria-expanded',String(open))
  if(open){hideMenu();toast.hidden=true;panel.scrollTop=0}
 }
 document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&!toggle.contains(e.target))show(false)})
 document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){e.stopImmediatePropagation();show(false)}},true)
 $('#finish').onclick=()=>show(false)
 const presets={'雾蓝':'#f5f8ff','奶油':'#fff0cd','樱粉':'#ffdfeb','薄荷':'#cdece0','薰衣草':'#e3dcfa','深海':'#243653'}
 for(const [name,c] of Object.entries(presets)){
  const b=btn(null,name,()=>{settings.color=c;apply(true)},'')
  b.style.background=c;b.dataset.color=c;$('#colors').insertBefore(b,$('#color'))
 }
 const warn=()=>$('#warning').textContent='外观未能保存，请检查可用存储空间。'
 function persist(){
  revision++
  if(!storage){warn();return}
  try{
   const tx=storage.transaction('preferences','readwrite')
   tx.onabort=warn
   tx.objectStore('preferences').put(settings,'appearance')
  }catch{warn()}
 }
 const lightness=(r,g,b)=>.299*r+.587*g+.114*b
 function apply(save=false){
  const s=settings,photo=!!s.image
  const lum=lightness(...s.color.slice(1).match(/../g).map(c=>parseInt(c,16)))
  const blend=photo?s.strength/100:0
  document.body.classList.toggle('night',appDark)
  $('#nightMode').checked=appDark
  main.classList.toggle('light',appDark||s.ink==='light'||(s.ink==='auto'&&lum*(1-blend)+s.brightness*blend<147))
  $('footer').classList.toggle('dark',main.classList.contains('light'))
  main.classList.toggle('photo',photo)
  surface.style.background=s.color===defaults.color&&!photo?'linear-gradient(155deg,#fffefa,#f3f7ff 76%,#fcfbf6)':s.color
  surface.style.opacity=1-s.alpha/100
  wall.style.opacity=blend
  wall.style.filter='blur('+s.blur+'px)'
  wall.style.transform='scale('+(1+s.blur/125)+')'
  wall.hidden=$('#adjust').hidden=$('#removePic').hidden=!photo
  $('#choose').textContent=photo?'更换图片':'选择图片'
  $('#color').value=s.color;$('#ink').value=s.ink
  for(const b of panel.querySelectorAll('[data-color]'))b.classList.toggle('selected',b.dataset.color===s.color)
  for(const k of ['alpha','strength','blur']){
   const slider=$('#'+k);slider.value=s[k];slider.nextElementSibling.value=s[k]+(k==='blur'?' px':'%')
  }
  if(save)persist()
 }
 function updateImage(){
  if(url)URL.revokeObjectURL(url)
  if(settings.image){url=URL.createObjectURL(settings.image);wall.src=url}
  else{url=null;wall.removeAttribute('src')}
 }
 for(const k of ['alpha','strength','blur','color','ink']){
  const input=$('#'+k)
  input.oninput=()=>{
   settings[k]=input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value
   apply(true)
  }
 }
 $('#nightMode').onchange=e=>setTheme(e.target.checked)
 document.addEventListener('paperday-theme',()=>apply())
 $('#reset').onclick=()=>{settings={...defaults};updateImage();apply(true)}
 $('#removePic').onclick=()=>{settings.image=null;updateImage();apply(true)}
 $('#choose').onclick=()=>$('#photo').click()
 $('#photo').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||loading)return
  loading=true;$('#choose').disabled=true;$('#warning').textContent=''
  let bitmap
  try{
   if(!/^image\/(png|jpeg|webp|avif)$/.test(file.type))throw Error()
   bitmap=await createImageBitmap(file)
   const c=document.createElement('canvas'),ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height))
   c.width=Math.max(1,Math.round(bitmap.width*ratio));c.height=Math.max(1,Math.round(bitmap.height*ratio))
   c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height)
   const image=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.92))
   if(!image)throw Error()
   const sample=document.createElement('canvas'),ctx=sample.getContext('2d')
   ctx.drawImage(c,0,0,1,1)
   settings.brightness=lightness(...ctx.getImageData(0,0,1,1).data)
   settings.image=image;settings.art=false
   if(settings.strength===0)settings.strength=defaults.strength
   if(settings.alpha===100)settings.alpha=defaults.alpha
   updateImage();apply(true)
  }catch{$('#warning').textContent='图片读取失败，请尝试 JPG、PNG、WebP 或 AVIF。'}
  finally{bitmap?.close();loading=false;$('#choose').disabled=false}
 }
 apply()
 try{
  const request=indexedDB.open('paperday-style',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('preferences')
  request.onerror=warn
  request.onsuccess=()=>{
   storage=request.result
   if(revision){persist();return}
   const read=storage.transaction('preferences').objectStore('preferences').get('appearance')
   read.onsuccess=()=>{if(!revision&&read.result){settings={...defaults,...read.result};updateImage();apply()}}
   read.onerror=warn
  }
 }catch{warn()}
})()
