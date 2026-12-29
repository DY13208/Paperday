var PetImport=(function(){
 function loadImage(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(Error('图片无法解码'));i.src=src})}
 function isAnimatedPng(url){
  try{const i=url.indexOf(',')+1,head=url.slice(i,i+4000);return atob(head.slice(0,head.length-head.length%4)).includes('acTL')}catch{return false}
 }
 function detect(files){
  const imgs=files.filter(f=>f.kind==='image'),json=files.find(f=>f.kind==='json')
  if(!imgs.length)return null
  if(json&&imgs.length)return 'sheet'
  if(imgs.length>1)return 'sequence'
  const f=imgs[0]
  if(f.mime==='image/gif'||isAnimatedPng(f.dataUrl))return 'image'
  if(/sprite|sheet/i.test(f.name))return 'sheet'
  const rows=f.height/((f.width/8)*208/192)
  if(f.width>=1024&&rows>=2&&Math.abs(rows-Math.round(rows))<.02)return 'sheet'
  if(f.width>f.height*3)return 'sheet'
  return 'image'
 }
 function guessGrid(w,h){
  if(w>h*3)return {cols:Math.max(1,Math.round(w/h)),rows:1}
  const cw=w/8,rows=h/(cw*208/192)
  if(w>=768&&Math.abs(rows-Math.round(rows))<.05)return {cols:8,rows:Math.round(rows)}
  if(w%h===0)return {cols:w/h,rows:1}
  return {cols:4,rows:1}
 }
 const node=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}
 const button=(c,t,fn)=>{const b=node('button',c,t);b.type='button';b.onclick=fn;return b}
 function field(label,input){const l=node('label','pim-field');l.append(node('span','',label),input);return l}
 function numInput(v,min,max){const i=node('input');i.type='number';i.min=min;i.max=max;i.step=1;i.value=v;return i}
 function readLocal(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file)})}

 function drawThumb(dataUrl,box,layout,custom){
  loadImage(dataUrl).then(img=>{
   if(layout?.kind==='image'||(!layout&&custom==='preview')){
    img.alt='';img.className='pim-thumb-img';img.draggable=false;box.replaceChildren(img);return
   }
   const c=node('canvas','pet-thumb-canvas');c.width=96;c.height=104
   const cw=layout.frameWidth||img.naturalWidth/layout.cols,ch=layout.frameHeight||img.naturalHeight/layout.rows
   const k=Math.min(96/cw,104/ch),w=cw*k,h=ch*k
   c.getContext('2d').drawImage(img,0,0,cw,ch,(96-w)/2,104-h,w,h)
   box.replaceChildren(c)
  }).catch(()=>{box.textContent='🐾'})
 }

 function open(host,{onDone,onCancel}={}){
  const api=window.desktop?.pets
  const root=node('section','pim')
  root.setAttribute('aria-label','导入自定义宠物')
  host.replaceChildren(root)
  let files=[],format='image',meta=null,timer=null,seq=0,built=null
  const top=node('div','pim-top')
  top.append(node('strong','grow','导入自定义宠物'),button('pet-btn pim-close','取消',cancel))
  const intro=node('div','pet-meta','无需 Codex。支持 Petdex 精灵图包、单张 GIF / APNG / PNG，或多张 PNG / WebP 序列帧。')
  const pick=node('div','pim-pick')
  pick.append(button('pet-btn on','选择图片 / 文件',()=>choose('files')),button('pet-btn','选择文件夹',()=>choose('folder')))
  const status=node('div','pim-status')
  status.setAttribute('role','status')
  const form=node('div','pim-form');form.hidden=true
  root.append(top,intro,pick,status,form)
  function stop(){clearInterval(timer);timer=null;seq++}
  function cancel(){stop();onCancel?.()}

  async function choose(mode){
   status.textContent=''
   const r=await api.pickImportFiles(mode)
   if(!r||r.canceled)return
   if(r.error){status.textContent=r.error;return}
   await accept(r.files,r.folder)
  }
  root.addEventListener('dragover',e=>{e.preventDefault();root.classList.add('pim-over')})
  root.addEventListener('dragleave',()=>root.classList.remove('pim-over'))
  root.addEventListener('drop',async e=>{
   e.preventDefault();e.stopPropagation();root.classList.remove('pim-over')
   const list=[...(e.dataTransfer?.files||[])].slice(0,121)
   const out=[]
   for(const f of list){
    if(/\.json$/i.test(f.name)){if(f.size<65536)out.push({kind:'json',name:f.name,text:await f.text()});continue}
    if(f.size>12*1024*1024){status.textContent=f.name+' 超过 12MB';return}
    try{const dataUrl=await readLocal(f);const img=await loadImage(dataUrl);out.push({kind:'image',name:f.name,width:img.naturalWidth,height:img.naturalHeight,mime:f.type||'image/png',dataUrl})}catch{}
   }
   out.sort((a,b)=>a.kind===b.kind?a.name.localeCompare(b.name,undefined,{numeric:true}):a.kind==='json'?-1:1)
   if(out.some(f=>f.kind==='image'))await accept(out,'');else status.textContent='请拖入 PNG / WebP / GIF 图片'
  })

  async function accept(list,folder){
   files=list;meta=null
   const json=files.find(f=>f.kind==='json')
   if(json){try{meta=JSON.parse(json.text)}catch{status.textContent='pet.json 无法解析，将忽略该文件';files=files.filter(f=>f!==json)}}
   format=detect(files)
   const imgs=files.filter(f=>f.kind==='image')
   let main=imgs[0]
   if(meta)main=imgs.find(f=>f.name===String(meta.spritesheetPath||'').split(/[\\/]/).pop())||imgs.find(f=>/sprite/i.test(f.name))||imgs[0]
   const guess=meta?.displayName||folder||main.name.replace(/\.[^.]+$/,'').replace(/[-_ ]*\d+$/,'')||'我的宠物'
   build(main,imgs,String(guess).slice(0,40))
  }

  function build(main,imgs,guess){
   stop();form.hidden=false;form.replaceChildren()
   const name=node('input');name.type='text';name.maxLength=40;name.value=guess
   const fmt=node('select');fmt.setAttribute('aria-label','导入格式')
   for(const [v,t] of [['sheet','精灵图 / Petdex 包'],['image','单张 GIF / APNG / PNG'],['sequence','多张序列帧']]){
    const o=new Option(t,v);if(v==='sequence'&&imgs.length<2)o.disabled=true;if(v==='sheet'&&main.mime==='image/gif')o.disabled=true;fmt.add(o)
   }
   fmt.value=format
   const g=meta?.layout?.cols?{cols:meta.layout.cols,rows:meta.layout.rows}:guessGrid(main.width,main.height)
   const cols=numInput(g.cols,1,64),rows=numInput(g.rows,1,64),fw=numInput(meta?.layout?.frameWidth||Math.floor(main.width/g.cols),1,main.width),fh=numInput(meta?.layout?.frameHeight||Math.floor(main.height/g.rows),1,main.height)
   const count=numInput(meta?.layout?.frames||g.cols*g.rows,1,4096),fps=numInput(meta?.layout?.fps||8,1,60)
   const petdex=node('input');petdex.type='checkbox'
   petdex.checked=!!meta&&!meta.layout&&g.cols===8
   const pd=node('label','pim-check');pd.append(petdex,document.createTextNode(' 按 Petdex 标准动作行播放'))
   const grid=node('div','pim-grid')
   grid.append(field('列数',cols),field('行数',rows),field('帧宽',fw),field('帧高',fh),field('帧数',count))
   const sync=()=>{fw.value=Math.floor(main.width/Math.max(1,+cols.value));fh.value=Math.floor(main.height/Math.max(1,+rows.value));count.value=Math.max(1,+cols.value*+rows.value)}
   cols.oninput=sync;rows.oninput=sync
   const fpsField=field('帧率 FPS',fps)
   const stage=node('div','pim-preview')
   const save=button('pet-btn on pim-save','保存并使用',submit)
   const left=node('div','pim-fields')
   left.append(field('名称',name),field('格式（已自动识别）',fmt),grid,pd,fpsField)
   form.append(node('div','pet-meta','已选择 '+imgs.length+' 张图片'+(meta?' + pet.json':'')+' · '+main.width+'×'+main.height),stage,left,save)
   function update(){
    format=fmt.value
    grid.hidden=pd.hidden=format!=='sheet'
    fpsField.hidden=format==='image'||(format==='sheet'&&petdex.checked)
    grid.hidden=format!=='sheet'||petdex.checked
    status.textContent=''
    clearTimeout(update.t);update.t=setTimeout(preview,120)
   }
   for(const i of [fmt,cols,rows,fw,fh,count,fps,petdex])i.addEventListener('input',update)
   async function preview(){
    stop();const my=seq;built=null;save.disabled=true
    try{
     const rate=+fps.value
     if(!(rate>=1&&rate<=60))throw Error('帧率需在 1–60 之间')
     let src=main.dataUrl,layout,usePd=false
     if(format==='image')layout={kind:'image'}
     else if(format==='sheet'){
      if(petdex.checked){
       const r=Math.max(1,Math.round(main.height/((main.width/8)*208/192)))
       layout={kind:'sheet',cols:8,rows:r,frameWidth:main.width/8,frameHeight:main.height/r};usePd=true
      }else{
       const c=+cols.value,r=+rows.value,w=+fw.value,h=+fh.value,n=+count.value
       if(!(c>=1&&r>=1&&w>=1&&h>=1&&n>=1))throw Error('请填写有效的行列和帧尺寸')
       if(c*w>main.width+1||r*h>main.height+1)throw Error('帧尺寸与行列数超出了图片范围')
       if(n>c*r)throw Error('帧数不能超过 列数×行数')
       layout={kind:'sheet',cols:c,rows:r,frameWidth:w,frameHeight:h,frames:n}
      }
     }else{
      const s=await stitch(imgs.slice(0,120));src=s.dataUrl;layout=s.layout
     }
     const img=await loadImage(src)
     if(my!==seq)return
     const thumb=node('canvas');thumb.width=96;thumb.height=104
     const paint=(cv,i)=>{
      const x=cv.getContext('2d');x.clearRect(0,0,96,104)
      if(layout.kind==='image'){const k=Math.min(96/img.naturalWidth,104/img.naturalHeight);x.drawImage(img,(96-img.naturalWidth*k)/2,104-img.naturalHeight*k,img.naturalWidth*k,img.naturalHeight*k);return}
      const cw=layout.frameWidth,ch=layout.frameHeight,k=Math.min(96/cw,104/ch)
      x.drawImage(img,(i%layout.cols)*cw,Math.floor(i/layout.cols)*ch,cw,ch,(96-cw*k)/2,104-ch*k,cw*k,ch*k)
     }
     paint(thumb,0)
     if(layout.kind==='image'){img.className='pim-live pim-breathe';img.alt='';stage.replaceChildren(img)}
     else{
      const cv=node('canvas','pim-live');cv.width=96;cv.height=104;stage.replaceChildren(cv)
      const n=usePd?Math.min(6,layout.cols):layout.frames
      let i=0;paint(cv,0)
      timer=setInterval(()=>{if(!root.isConnected)return stop();i=(i+1)%n;paint(cv,i)},usePd?180:1000/rate)
     }
     built={format,sprite:src,fps:rate,layout:usePd?{cols:8,rows:layout.rows,frameWidth:Math.round(layout.frameWidth),frameHeight:Math.round(layout.frameHeight),petdex:true}:layout.kind==='image'?undefined:{...layout,petdex:false},preview:thumb.toDataURL('image/png')}
     save.disabled=false
    }catch(err){if(my===seq){status.textContent=err.message;stage.replaceChildren()}}
   }
   async function submit(){
    if(!built)return
    const n=name.value.trim()
    if(!n){status.textContent='请填写宠物名称';name.focus();return}
    save.disabled=true;save.textContent='保存中…'
    const r=await api.importCustom({...built,name:n,petJson:format==='sheet'&&meta?meta:undefined})
    if(!r?.ok){status.textContent=r?.error||'导入失败';save.disabled=false;save.textContent='保存并使用';return}
    stop();onDone?.(r.pet)
   }
   update()
   name.focus()
  }
 }

 async function stitch(frames){
  const imgs=await Promise.all(frames.map(f=>loadImage(f.dataUrl)))
  let cw=Math.max(...imgs.map(i=>i.naturalWidth)),ch=Math.max(...imgs.map(i=>i.naturalHeight))
  const scale=Math.min(1,384/Math.max(cw,ch))
  cw=Math.max(1,Math.round(cw*scale));ch=Math.max(1,Math.round(ch*scale))
  const cols=Math.min(8,imgs.length),rows=Math.ceil(imgs.length/cols)
  const c=node('canvas');c.width=cw*cols;c.height=ch*rows
  const x=c.getContext('2d')
  imgs.forEach((img,i)=>{
   const w=img.naturalWidth*scale,h=img.naturalHeight*scale
   x.drawImage(img,(i%cols)*cw+(cw-w)/2,Math.floor(i/cols)*ch+(ch-h),w,h)
  })
  let dataUrl=c.toDataURL('image/png')
  if(dataUrl.length>15e6)dataUrl=c.toDataURL('image/webp',.92)
  return {dataUrl,layout:{kind:'sheet',cols,rows,frameWidth:cw,frameHeight:ch,frames:imgs.length}}
 }
 return {open,detect,guessGrid,drawThumb}
})()
if(typeof module==='object'&&module.exports)module.exports=PetImport
