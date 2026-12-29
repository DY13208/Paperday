const {app,ipcMain}=require('electron')
const fs=require('fs'),path=require('path'),os=require('os')

const MANIFEST_URL='https://petdex.dev/api/manifest/v2'
const ASSET_BASE='https://assets.petdex.dev'
const REFERER='https://petdex.dev/'
const ALLOWED_HOSTS=new Set(['petdex.dev','assets.petdex.dev'])
const SLUG_RE=/^[a-z0-9][a-z0-9_-]{0,80}$/i
const MAX_SPRITE_BYTES=12*1024*1024
const MANIFEST_TTL=15*60*1000
const FEATURED=['boba','lulu-capybara-2','wangcai','boxcat','tiko','noir-webling','mallow','mochi','eve','capvolt','jokebear-codexpet','doraemon']
const FEATURED_RANK=new Map(FEATURED.map((s,i)=>[s,i]))

function validSlug(slug){
 return typeof slug==='string'&&SLUG_RE.test(slug)
}

function safeChild(base,rel){
 const root=path.resolve(base)
 const target=path.resolve(root,rel)
 if(target!==root&&!target.startsWith(root+path.sep))throw Error('Invalid path')
 return target
}

function checkAllowedUrl(raw){
 const u=new URL(raw)
 if(u.protocol!=='https:'||!ALLOWED_HOSTS.has(u.hostname))throw Error('Blocked host: '+u.hostname)
 return u.toString()
}

function mimeFromBytes(buf){
 if(!buf||buf.length<12)return null
 if(buf[0]===0x89&&buf[1]===0x50&&buf[2]===0x4e&&buf[3]===0x47&&buf[4]===0x0d&&buf[5]===0x0a&&buf[6]===0x1a&&buf[7]===0x0a)return 'image/png'
 if(buf.subarray(0,4).toString('ascii')==='RIFF'&&buf.subarray(8,12).toString('ascii')==='WEBP')return 'image/webp'
 return null
}

function gifMime(buf){
 return buf&&buf.length>=13&&/^GIF8[79]a$/.test(buf.subarray(0,6).toString('ascii'))?'image/gif':null
}
const anyImageMime=buf=>mimeFromBytes(buf)||gifMime(buf)
function imageSize(buf){
 const mime=anyImageMime(buf)
 try{
  if(mime==='image/png')return {mime,width:buf.readUInt32BE(16),height:buf.readUInt32BE(20)}
  if(mime==='image/gif')return {mime,width:buf.readUInt16LE(6),height:buf.readUInt16LE(8)}
  if(mime==='image/webp'){
   const kind=buf.subarray(12,16).toString('ascii')
   if(kind==='VP8X')return {mime,width:buf.readUIntLE(24,3)+1,height:buf.readUIntLE(27,3)+1}
   if(kind==='VP8L'){const b=buf.readUInt32LE(21);return {mime,width:(b&0x3fff)+1,height:((b>>>14)&0x3fff)+1}}
   if(kind==='VP8 ')return {mime,width:buf.readUInt16LE(26)&0x3fff,height:buf.readUInt16LE(28)&0x3fff}
  }
 }catch{}
 return null
}
const EXT={'image/png':'png','image/webp':'webp','image/gif':'gif'}
const MAX_SIDE=8192,MAX_FRAMES=120
function decodeDataUrl(url,limit=MAX_SPRITE_BYTES){
 if(typeof url!=='string')throw Error('缺少图片数据')
 const m=/^data:(image\/(?:png|apng|webp|gif)|application\/octet-stream);base64,/.exec(url)
 if(!m)throw Error('仅支持 PNG / APNG / WebP / GIF 图片')
 if((url.length-m[0].length)*.75>limit+4)throw Error('图片超过 12MB 限制')
 const buf=Buffer.from(url.slice(m[0].length),'base64')
 const info=imageSize(buf)
 if(!info)throw Error('无法识别图片格式')
 if(!info.width||!info.height||info.width>MAX_SIDE||info.height>MAX_SIDE)throw Error('图片尺寸需在 8192 像素以内')
 return {buf,...info}
}
function normalizeAnimations(raw,cols,rows){
 const out={}
 if(!raw||typeof raw!=='object')return out
 const list=Array.isArray(raw)?raw.map(a=>[a?.name,a]):Object.entries(raw)
 for(const [key,a] of list.slice(0,32)){
  if(typeof key!=='string'||!/^[a-z0-9_-]{1,24}$/i.test(key)||!a||typeof a!=='object')continue
  const row=Number(a.row),frames=Number(a.frames??a.frameCount)
  if(!Number.isInteger(row)||row<0||row>=rows||!Number.isFinite(frames)||frames<1)continue
  const clip={row,frames:Math.min(cols,Math.floor(frames))}
  const fps=Number(a.fps)
  if(fps>=1&&fps<=60)clip.fps=fps
  out[key.toLowerCase()]=clip
 }
 return out
}
function intIn(v,lo,hi,label){
 const n=Number(v)
 if(!Number.isInteger(n)||n<lo||n>hi)throw Error(label+'需为 '+lo+'–'+hi+' 的整数')
 return n
}
function readLayout(meta){
 const l=meta?.layout
 if(!l||typeof l!=='object')return null
 if(l.kind==='image')return {kind:'image',fps:Number(l.fps)||8}
 const cols=Number(l.cols),rows=Number(l.rows)
 if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<1||rows<1||cols>64||rows>64)return null
 return {kind:'sheet',cols,rows,frameWidth:Number(l.frameWidth)||0,frameHeight:Number(l.frameHeight)||0,frames:Math.max(1,Math.min(cols*rows,Number(l.frames)||cols*rows)),fps:Math.max(1,Math.min(60,Number(l.fps)||8))}
}
// --- Minimal PNG stitching for frame sequences (8-bit, non-interlaced) ---
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})()
function crc32(buf){let c=0xffffffff;for(const b of buf)c=CRC[(c^b)&0xff]^(c>>>8);return (c^0xffffffff)>>>0}
function pngChunk(type,data){
 const head=Buffer.alloc(8);head.writeUInt32BE(data.length);head.write(type,4,'ascii')
 const tail=Buffer.alloc(4);tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4),data])))
 return Buffer.concat([head,data,tail])
}
function decodePng(buf){
 if(mimeFromBytes(buf)!=='image/png')throw Error('非 PNG 序列帧需要先在界面中拼接')
 const width=buf.readUInt32BE(16),height=buf.readUInt32BE(20),depth=buf[24],type=buf[25],lace=buf[28]
 const ch={0:1,2:3,3:1,4:2,6:4}[type]
 if(depth!==8||!ch||lace||width*height>4096*4096)throw Error('该 PNG 需要先在界面中拼接')
 const idat=[];let pal=null,trn=null
 for(let o=8;o+8<=buf.length;){
  const len=buf.readUInt32BE(o),name=buf.subarray(o+4,o+8).toString('ascii'),d=buf.subarray(o+8,o+8+len)
  if(name==='IDAT')idat.push(d);else if(name==='PLTE')pal=d;else if(name==='tRNS')trn=d;else if(name==='IEND')break
  o+=12+len
 }
 const stride=width*ch
 const raw=require('zlib').inflateSync(Buffer.concat(idat),{maxOutputLength:(stride+1)*height})
 const px=Buffer.alloc(stride*height)
 for(let y=0;y<height;y++){
  const f=raw[y*(stride+1)],src=y*(stride+1)+1,dst=y*stride
  for(let i=0;i<stride;i++){
   const a=i>=ch?px[dst+i-ch]:0,b=y?px[dst-stride+i]:0,c=y&&i>=ch?px[dst-stride+i-ch]:0
   let p=0
   if(f===1)p=a;else if(f===2)p=b;else if(f===3)p=(a+b)>>1
   else if(f===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);p=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
   px[dst+i]=(raw[src+i]+p)&255
  }
 }
 const out=Buffer.alloc(width*height*4)
 for(let i=0;i<width*height;i++){
  const s=i*ch,o=i*4
  if(type===6)px.copy(out,o,s,s+4)
  else if(type===2){out[o]=px[s];out[o+1]=px[s+1];out[o+2]=px[s+2];out[o+3]=255}
  else if(type===3){const k=px[s];out[o]=pal?.[k*3]||0;out[o+1]=pal?.[k*3+1]||0;out[o+2]=pal?.[k*3+2]||0;out[o+3]=trn&&k<trn.length?trn[k]:255}
  else{out[o]=out[o+1]=out[o+2]=px[s];out[o+3]=type===4?px[s+1]:255}
 }
 return {width,height,data:out}
}
function encodePng(width,height,data){
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6
 const raw=Buffer.alloc((width*4+1)*height)
 for(let y=0;y<height;y++)data.copy(raw,y*(width*4+1)+1,y*width*4,(y+1)*width*4)
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',ihdr),pngChunk('IDAT',require('zlib').deflateSync(raw)),pngChunk('IEND',Buffer.alloc(0))])
}
function stitchFrames(frames){
 const imgs=frames.map(f=>decodePng(f.buf))
 const cw=Math.max(...imgs.map(i=>i.width)),chh=Math.max(...imgs.map(i=>i.height))
 const cols=Math.min(imgs.length,8),rows=Math.ceil(imgs.length/cols)
 const W=cw*cols,H=chh*rows
 if(W>MAX_SIDE||H>MAX_SIDE||W*H>24e6)throw Error('序列帧总尺寸过大')
 const out=Buffer.alloc(W*H*4)
 imgs.forEach((img,i)=>{
  const ox=(i%cols)*cw+((cw-img.width)>>1),oy=Math.floor(i/cols)*chh+(chh-img.height)
  for(let y=0;y<img.height;y++)img.data.copy(out,((oy+y)*W+ox)*4,y*img.width*4,(y+1)*img.width*4)
 })
 return {buf:encodePng(W,H,out),mime:'image/png',width:W,height:H,layout:{kind:'sheet',cols,rows,frameWidth:cw,frameHeight:chh,frames:imgs.length}}
}
function buildCustomPet(input,now=Date.now()){
 if(!input||typeof input!=='object')throw Error('导入内容为空')
 const name=typeof input.name==='string'?input.name.trim().slice(0,40):''
 if(!name)throw Error('请填写宠物名称')
 const format=input.format
 if(!['sheet','image','sequence'].includes(format))throw Error('未知的导入格式')
 let source={}
 if(input.petJson){
  try{source=typeof input.petJson==='string'?JSON.parse(input.petJson):input.petJson}catch{throw Error('pet.json 格式无效')}
  if(!source||typeof source!=='object')throw Error('pet.json 格式无效')
 }
 const fps=input.fps==null?Number(source.layout?.fps)||8:Number(input.fps)
 if(!(fps>=1&&fps<=60))throw Error('帧率需在 1–60 之间')
 let img,layout,animations={}
 if(format==='sequence'&&Array.isArray(input.frames)&&!input.sprite){
  if(input.frames.length<2||input.frames.length>MAX_FRAMES)throw Error('序列帧需为 2–'+MAX_FRAMES+' 张图片')
  let total=0
  const frames=input.frames.map(f=>{const d=decodeDataUrl(f);total+=d.buf.length;if(total>MAX_SPRITE_BYTES*2)throw Error('序列帧文件过大');return d})
  img=stitchFrames(frames);layout={...img.layout,fps}
  if(img.buf.length>MAX_SPRITE_BYTES)throw Error('拼接后的精灵图超过 12MB')
 }else{
  img=decodeDataUrl(input.sprite)
  if(format==='image')layout={kind:'image',fps}
  else{
   if(img.mime==='image/gif')throw Error('精灵图请使用 PNG 或 WebP')
   const l=input.layout||source.layout||{}
   const defRows=Math.max(1,Math.round(img.height/((img.width/8)*208/192)))
   const cols=intIn(l.cols??8,1,64,'列数'),rows=intIn(l.rows??defRows,1,64,'行数')
   const frameWidth=intIn(l.frameWidth??Math.floor(img.width/cols),1,img.width,'帧宽')
   const frameHeight=intIn(l.frameHeight??Math.floor(img.height/rows),1,img.height,'帧高')
   if(frameWidth*cols>img.width+1||frameHeight*rows>img.height+1)throw Error('帧尺寸与行列数超出了图片范围')
   const frames=intIn(l.frames??cols*rows,1,cols*rows,'帧数')
   const isPetdex=format==='sheet'&&(l.petdex??(input.petJson&&!input.layout&&!source.layout))&&cols===8
   if(isPetdex)layout=null
   else layout={kind:'sheet',cols,rows,frameWidth,frameHeight,frames,fps}
   animations=normalizeAnimations(source.animations||source.states,cols,rows)
  }
 }
 const slugPart=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32)||'pet'
 const slug='custom-'+slugPart+'-'+now
 const spriteName='spritesheet.'+EXT[img.mime]
 const meta={id:slug,displayName:name,description:typeof source.description==='string'?source.description.slice(0,200):'',spriteVersionNumber:Number(source.spriteVersionNumber)||1,spritesheetPath:spriteName,custom:true,format,importedAt:now}
 if(layout)meta.layout=layout
 if(Object.keys(animations).length)meta.animations=animations
 let preview=null
 if(input.preview){try{const p=decodeDataUrl(input.preview,480*1024);if(p.mime!=='image/gif')preview=p.buf}catch{}}
 return {slug,meta,spriteName,sprite:img.buf,preview}
}
function isCustomSlug(slug){return validSlug(slug)&&/^custom-[a-z0-9-]+-\d+$/.test(slug)}
function writeCustomPet(baseDir,input,now){
 const pkg=buildCustomPet(input,now)
 fs.mkdirSync(baseDir,{recursive:true})
 const tmp=safeChild(baseDir,'.tmp-'+pkg.slug),dest=safeChild(baseDir,pkg.slug)
 if(fs.existsSync(dest))throw Error('导入过于频繁，请重试')
 try{
  fs.mkdirSync(tmp,{recursive:true})
  fs.writeFileSync(path.join(tmp,'pet.json'),JSON.stringify(pkg.meta,null,2),'utf8')
  fs.writeFileSync(path.join(tmp,pkg.spriteName),pkg.sprite)
  if(pkg.preview)fs.writeFileSync(path.join(tmp,'preview.webp'),pkg.preview)
  fs.renameSync(tmp,dest)
 }catch(err){fs.rmSync(tmp,{recursive:true,force:true});throw err}
 return readLocalPet(dest,pkg.slug,'paperday',true)
}
function removeCustomPet(baseDir,slug){
 if(!isCustomSlug(slug))throw Error('只能删除自定义导入的宠物')
 const dir=safeChild(baseDir,slug)
 let meta=null
 try{meta=JSON.parse(fs.readFileSync(path.join(dir,'pet.json'),'utf8'))}catch{}
 if(meta?.custom!==true)throw Error('只能删除自定义导入的宠物')
 fs.rmSync(dir,{recursive:true,force:true})
 return {ok:true}
}
function collectImportFiles(paths){
 const files=[];let total=0
 const add=p=>{
  if(files.length>=MAX_FRAMES+1)return
  const ext=path.extname(p).toLowerCase()
  const st=fs.lstatSync(p)
  if(!st.isFile())return
  if(ext==='.json'){
   if(st.size>64*1024||files.some(f=>f.kind==='json'))return
   files.push({kind:'json',name:path.basename(p),text:fs.readFileSync(p,'utf8')});return
  }
  if(st.size>MAX_SPRITE_BYTES||total+st.size>40*1024*1024)throw Error('所选图片过大（单张 ≤12MB，总计 ≤40MB）')
  const buf=fs.readFileSync(p),info=imageSize(buf)
  if(!info)return
  total+=buf.length
  files.push({kind:'image',name:path.basename(p),width:info.width,height:info.height,mime:info.mime,dataUrl:'data:'+info.mime+';base64,'+buf.toString('base64')})
 }
 let folder=''
 for(const p of paths){
  if(fs.statSync(p).isDirectory()){
   folder=path.basename(p)
   const list=fs.readdirSync(p).filter(n=>/\.(png|apng|webp|gif)$/i.test(n)||/^pet\.json$/i.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
   const hasJson=list.some(n=>/^pet\.json$/i.test(n))
   for(const n of list)if(!(hasJson&&/^preview\./i.test(n)))add(path.join(p,n))
  }else add(p)
 }
 files.sort((a,b)=>a.kind===b.kind?a.name.localeCompare(b.name,undefined,{numeric:true}):a.kind==='json'?-1:1)
 return {files,folder}
}

function findSpriteFile(dir,meta){
 const candidates=[]
 if(meta&&typeof meta.spritesheetPath==='string'&&meta.spritesheetPath.trim()){
  try{candidates.push(safeChild(dir,meta.spritesheetPath.trim()))}catch{}
 }
 for(const name of ['spritesheet.webp','spritesheet.png','sprite.webp','sprite.png']){
  candidates.push(path.join(dir,name))
 }
 for(const p of candidates){
  try{if(fs.statSync(p).isFile())return p}catch{}
 }
 return null
}

function readLocalPet(dir,slug,source,removable){
 let meta={}
 const jsonPath=path.join(dir,'pet.json')
 try{meta=JSON.parse(fs.readFileSync(jsonPath,'utf8'))||{}}catch{}
 const spriteFile=findSpriteFile(dir,meta)
 if(!spriteFile)return null
 let previewDataUrl=null
 const previewPath=path.join(dir,'preview.webp')
 try{
  const buf=fs.readFileSync(previewPath)
  const mime=mimeFromBytes(buf)
  if(mime&&buf.length<512*1024)previewDataUrl='data:'+mime+';base64,'+buf.toString('base64')
 }catch{}
 return {
  slug,
  id:typeof meta.id==='string'&&meta.id?meta.id:slug,
  displayName:typeof meta.displayName==='string'&&meta.displayName.trim()?meta.displayName.trim():slug,
  description:typeof meta.description==='string'?meta.description.trim():'',
  spriteVersionNumber:Number(meta.spriteVersionNumber)||1,
  source,
  removable,
  previewDataUrl,
  ...(meta.custom===true&&isCustomSlug(slug)?{custom:true,format:String(meta.format||'sheet')}:{}),
  layout:readLayout(meta),
  animations:normalizeAnimations(meta.animations||meta.states,64,64),
  dir,
  spriteFile
 }
}

module.exports=function setupPets(win){
 const paperdayDir=path.join(app.getPath('userData'),'pets')
 const manifestCacheFile=path.join(app.getPath('userData'),'petdex-manifest-v2.json')
 const roots=()=>[
  {dir:paperdayDir,source:'paperday',removable:true},
  {dir:path.join(os.homedir(),'.petdex','pets'),source:'petdex',removable:false},
  {dir:path.join(os.homedir(),'.codex','pets'),source:'codex',removable:false}
 ]

 let manifestCache=null
 let manifestTime=0
 const previewCache=new Map()

 function scanLocal(){
  const bySlug=new Map()
  for(const r of roots()){
   let entries
   try{entries=fs.readdirSync(r.dir,{withFileTypes:true})}catch{continue}
   for(const ent of entries){
    if(!ent.isDirectory()||ent.name.startsWith('.')||!validSlug(ent.name))continue
    const key=ent.name.toLowerCase()
    if(bySlug.has(key))continue
    const pet=readLocalPet(path.join(r.dir,ent.name),ent.name,r.source,r.removable)
    if(pet)bySlug.set(key,pet)
   }
  }
  return [...bySlug.values()].sort((a,b)=>{
   if(a.source!==b.source){
    const order={paperday:0,petdex:1,codex:2}
    return (order[a.source]??9)-(order[b.source]??9)
   }
   return a.displayName.localeCompare(b.displayName,'zh-Hans-CN')
  })
 }

 function parseManifest(raw){
  if(!raw||!Array.isArray(raw.pets))throw Error('Invalid manifest')
  const base=typeof raw.assetBase==='string'&&raw.assetBase?raw.assetBase.replace(/\/+$/,''):ASSET_BASE
  checkAllowedUrl(base+'/')
  const items=[]
  for(const row of raw.pets){
   if(!Array.isArray(row)||!validSlug(row[0]))continue
   items.push({
    slug:row[0],
    displayName:String(row[1]||row[0]),
    kind:String(row[2]||'creature'),
    submittedBy:String(row[3]||''),
    spritesheet:String(row[4]||''),
    petJson:String(row[5]||''),
    spriteVersionNumber:Number(row[7])||1,
    featuredRank:FEATURED_RANK.has(row[0])?FEATURED_RANK.get(row[0]):9999
   })
  }
  return {assetBase:base,total:Number(raw.total)||items.length,items}
 }

 async function fetchWithTimeout(url,ms=15000){
  const safe=checkAllowedUrl(url)
  const ctrl=new AbortController()
  const timer=setTimeout(()=>ctrl.abort(),ms)
  try{
   const res=await fetch(safe,{
    signal:ctrl.signal,
    headers:{'Referer':REFERER,'User-Agent':'Paperday/1.0'}
   })
   if(!res.ok)throw Error('HTTP '+res.status)
   return res
  }finally{clearTimeout(timer)}
 }

 async function getManifest(force=false){
  if(!force&&manifestCache&&Date.now()-manifestTime<MANIFEST_TTL)return {data:manifestCache,stale:false}
  try{
   const res=await fetchWithTimeout(MANIFEST_URL,15000)
   const text=await res.text()
   const parsed=parseManifest(JSON.parse(text))
   manifestCache=parsed
   manifestTime=Date.now()
   try{fs.writeFileSync(manifestCacheFile,text,'utf8')}catch{}
   return {data:parsed,stale:false}
  }catch(err){
   if(manifestCache)return {data:manifestCache,stale:true,warning:err.message}
   try{
    const disk=parseManifest(JSON.parse(fs.readFileSync(manifestCacheFile,'utf8')))
    manifestCache=disk
    manifestTime=Date.now()-MANIFEST_TTL+60000
    return {data:disk,stale:true,warning:err.message}
   }catch{
    throw err
   }
  }
 }

 const guard=fn=>async(e,...args)=>{
  if(e.sender!==win.webContents)return null
  return fn(...args)
 }

 ipcMain.handle('pets:listLocal',guard(async()=>{
  return scanLocal().map(({dir,spriteFile,...rest})=>rest)
 }))

 ipcMain.handle('pets:loadSprite',guard(async(slug)=>{
  if(!validSlug(slug))return {error:'无效的宠物标识'}
  const found=scanLocal().find(p=>p.slug.toLowerCase()===slug.toLowerCase())
  if(!found)return {error:'未找到该本地宠物'}
  const stat=fs.statSync(found.spriteFile)
  if(stat.size>MAX_SPRITE_BYTES)return {error:'精灵图文件过大'}
  const buf=fs.readFileSync(found.spriteFile)
  const mime=found.custom?anyImageMime(buf):mimeFromBytes(buf)
  if(!mime)return {error:'不支持的精灵图格式'}
  return {
   slug:found.slug,
   displayName:found.displayName,
   description:found.description,
   source:found.source,
   spriteVersionNumber:found.spriteVersionNumber,
   custom:!!found.custom,
   format:found.format||'',
   layout:found.layout,
   animations:found.animations,
   mimeType:mime,
   dataUrl:'data:'+mime+';base64,'+buf.toString('base64')
  }
 }))

 ipcMain.handle('pets:browseRemote',guard(async(opts={})=>{
  const query=typeof opts.query==='string'?opts.query.trim().toLowerCase():''
  const kind=typeof opts.kind==='string'?opts.kind.trim().toLowerCase():'all'
  const page=Math.max(1,Number(opts.page)||1)
  const limit=Math.min(24,Math.max(4,Number(opts.limit)||12))
  try{
   const {data,stale}=await getManifest(!!opts.refresh)
   const localSet=new Set(scanLocal().map(p=>p.slug.toLowerCase()))
   let list=data.items
   if(kind&&kind!=='all'&&kind!=='featured'){
    list=list.filter(p=>p.kind===kind)
   }
   if(query){
    list=list.filter(p=>
     p.slug.toLowerCase().includes(query)||
     p.displayName.toLowerCase().includes(query)||
     p.submittedBy.toLowerCase().includes(query)
    )
    list=[...list].sort((a,b)=>{
     const ae=a.slug.toLowerCase()===query||a.displayName.toLowerCase()===query?0:1
     const be=b.slug.toLowerCase()===query||b.displayName.toLowerCase()===query?0:1
     if(ae!==be)return ae-be
     return a.featuredRank-b.featuredRank
    })
   }else{
    list=[...list].sort((a,b)=>a.featuredRank-b.featuredRank)
   }
   const filtered=list.length
   const pages=Math.max(1,Math.ceil(filtered/limit))
   const safePage=Math.min(page,pages)
   const slice=list.slice((safePage-1)*limit,safePage*limit).map(p=>({
    slug:p.slug,
    displayName:p.displayName,
    kind:p.kind,
    submittedBy:p.submittedBy,
    spriteVersionNumber:p.spriteVersionNumber,
    featured:p.featuredRank<9999,
    installed:localSet.has(p.slug.toLowerCase())
   }))
   return {total:data.total,filtered,page:safePage,pages,stale,items:slice}
  }catch(err){
   return {error:'无法连接 Petdex 在线图库，请检查网络后重试',detail:String(err.message||err),total:0,filtered:0,page:1,pages:1,items:[]}
  }
 }))

 ipcMain.handle('pets:fetchPreview',guard(async(slug)=>{
  if(!validSlug(slug))return {dataUrl:null}
  const key=slug.toLowerCase()
  if(previewCache.has(key))return {dataUrl:previewCache.get(key)}
  try{
   const res=await fetchWithTimeout(ASSET_BASE+'/pets/'+encodeURIComponent(slug)+'/preview.webp',10000)
   const buf=Buffer.from(await res.arrayBuffer())
   const mime=mimeFromBytes(buf)
   if(!mime||buf.length>512*1024)return {dataUrl:null}
   const dataUrl='data:'+mime+';base64,'+buf.toString('base64')
   if(previewCache.size>=80){
    const first=previewCache.keys().next().value
    previewCache.delete(first)
   }
   previewCache.set(key,dataUrl)
   return {dataUrl}
  }catch{
   return {dataUrl:null}
  }
 }))

 ipcMain.handle('pets:downloadRemote',guard(async(slug)=>{
  if(!validSlug(slug))return {error:'无效的宠物标识'}
  let tmpDir=null
  try{
   const {data}=await getManifest(false)
   const item=data.items.find(p=>p.slug.toLowerCase()===slug.toLowerCase())
   if(!item)return {error:'图库中未找到该宠物'}
   if(!item.spritesheet||!item.petJson)return {error:'该宠物缺少资源文件'}
   const spriteUrl=checkAllowedUrl(data.assetBase+'/'+item.spritesheet.replace(/^\/+/,'') )
   const jsonUrl=checkAllowedUrl(data.assetBase+'/'+item.petJson.replace(/^\/+/,'') )

   const [jsonRes,spriteRes]=await Promise.all([
    fetchWithTimeout(jsonUrl,15000),
    fetchWithTimeout(spriteUrl,30000)
   ])
   const jsonText=await jsonRes.text()
   let meta
   try{meta=JSON.parse(jsonText)}catch{return {error:'宠物元数据损坏'}}
   const spriteBuf=Buffer.from(await spriteRes.arrayBuffer())
   if(spriteBuf.length>MAX_SPRITE_BYTES)return {error:'精灵图文件超过 12MB 限制'}
   const mime=mimeFromBytes(spriteBuf)
   if(!mime)return {error:'精灵图格式校验失败'}
   const ext=mime==='image/png'?'png':'webp'
   const spriteName='spritesheet.'+ext
   meta={
    id:typeof meta.id==='string'&&meta.id?meta.id:item.slug,
    displayName:typeof meta.displayName==='string'&&meta.displayName.trim()?meta.displayName.trim():item.displayName,
    description:typeof meta.description==='string'?meta.description:'',
    spriteVersionNumber:Number(meta.spriteVersionNumber)||item.spriteVersionNumber||1,
    spritesheetPath:spriteName,
    submittedBy:item.submittedBy,
    sourceUrl:'https://petdex.dev/pets/'+item.slug
   }

   let previewBuf=null
   try{
    const prevRes=await fetchWithTimeout(ASSET_BASE+'/pets/'+encodeURIComponent(item.slug)+'/preview.webp',8000)
    const pb=Buffer.from(await prevRes.arrayBuffer())
    if(mimeFromBytes(pb)&&pb.length<512*1024)previewBuf=pb
   }catch{}

   fs.mkdirSync(paperdayDir,{recursive:true})
   tmpDir=safeChild(paperdayDir,'.tmp-'+item.slug+'-'+Date.now())
   const destDir=safeChild(paperdayDir,item.slug)
   fs.mkdirSync(tmpDir,{recursive:true})
   fs.writeFileSync(path.join(tmpDir,'pet.json'),JSON.stringify(meta,null,2),'utf8')
   fs.writeFileSync(path.join(tmpDir,spriteName),spriteBuf)
   if(previewBuf)fs.writeFileSync(path.join(tmpDir,'preview.webp'),previewBuf)

   fs.rmSync(destDir,{recursive:true,force:true})
   fs.renameSync(tmpDir,destDir)
   tmpDir=null

   const saved=readLocalPet(destDir,item.slug,'paperday',true)
   if(!saved)return {error:'宠物保存后校验失败'}
   const {dir,spriteFile,...publicPet}=saved
   return {ok:true,pet:publicPet}
  }catch(err){
   if(tmpDir)try{fs.rmSync(tmpDir,{recursive:true,force:true})}catch{}
   return {error:'下载失败：'+(err?.message||'网络异常')}
  }
 }))

 ipcMain.handle('pets:pickImportFiles',guard(async(mode)=>{
  const {dialog}=require('electron')
  const folder=mode==='folder'
  const res=await dialog.showOpenDialog(win,folder
   ?{title:'选择宠物素材文件夹',properties:['openDirectory']}
   :{title:'选择宠物素材',properties:['openFile','multiSelections'],filters:[{name:'宠物素材',extensions:['png','apng','webp','gif','json']}]})
  if(res.canceled||!res.filePaths.length)return {canceled:true}
  try{
   const r=collectImportFiles(res.filePaths)
   return r.files.some(f=>f.kind==='image')?r:{error:'没有找到可用的 PNG / WebP / GIF 图片'}
  }catch(err){return {error:err.message||'读取文件失败'}}
 }))

 ipcMain.handle('pets:importCustom',guard(async(input)=>{
  try{
   const {dir,spriteFile,...pet}=writeCustomPet(paperdayDir,input)
   return {ok:true,pet}
  }catch(err){return {error:err.message||'导入失败'}}
 }))

 ipcMain.handle('pets:deleteCustom',guard(async(slug)=>{
  try{return removeCustomPet(paperdayDir,slug)}catch(err){return {error:err.message||'删除失败'}}
 }))

 ipcMain.handle('pets:removeLocal',guard(async(slug)=>{
  if(!validSlug(slug))return {error:'无效的宠物标识'}
  try{
   const target=safeChild(paperdayDir,slug)
   if(!fs.existsSync(target))return {error:'只能移除由 Paperday 下载的宠物'}
   fs.rmSync(target,{recursive:true,force:true})
   return {ok:true}
  }catch(err){
   return {error:'移除失败：'+(err?.message||err)}
  }
 }))
}
module.exports.customPets={imageSize,buildCustomPet,writeCustomPet,removeCustomPet,collectImportFiles,encodePng,decodePng,isCustomSlug}
