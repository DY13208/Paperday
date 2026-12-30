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
  slug,still:meta.still===true,
  id:typeof meta.id==='string'&&meta.id?meta.id:slug,
  displayName:typeof meta.displayName==='string'&&meta.displayName.trim()?meta.displayName.trim():slug,
  description:typeof meta.description==='string'?meta.description.trim():'',
  spriteVersionNumber:Number(meta.spriteVersionNumber)||1,
  source,
  removable,
  previewDataUrl,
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

 ipcMain.handle('pets:importImage',guard(async(name,bytes,still)=>{
  if(!(bytes instanceof Uint8Array)||bytes.length>MAX_SPRITE_BYTES)return {error:'图片过大'}
  const buf=Buffer.from(bytes)
  if(buf.length<24||mimeFromBytes(buf)!=='image/png'||buf.readUInt32BE(16)!==(still?192:1536)||
     buf.readUInt32BE(20)%208||buf.readUInt32BE(20)<208||buf.readUInt32BE(20)>(still?208:1872))return {error:'图片规格错误'}
  const slug='custom-'+require('crypto').randomUUID()
  const dir=safeChild(paperdayDir,slug)
  fs.mkdirSync(paperdayDir,{recursive:true})
  fs.mkdirSync(dir)
  try{
   fs.writeFileSync(path.join(dir,'spritesheet.png'),buf)
   fs.writeFileSync(path.join(dir,'pet.json'),JSON.stringify({displayName:String(name).slice(0,32),still:!!still,spritesheetPath:'spritesheet.png'}))
   return {slug}
  }catch(err){fs.rmSync(dir,{recursive:true,force:true});throw err}
 }))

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
  const mime=mimeFromBytes(buf)
  if(!mime)return {error:'不支持的精灵图格式'}
  return {
   slug:found.slug,still:found.still,
   displayName:found.displayName,
   description:found.description,
   source:found.source,
   spriteVersionNumber:found.spriteVersionNumber,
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
