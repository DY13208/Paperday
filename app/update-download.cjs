const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {pipeline}=require('node:stream/promises'),{Transform}=require('node:stream')
const fsp=fs.promises
const publicKey=fs.readFileSync(path.join(__dirname,'update-public.pem'))
const fail=message=>{throw Object.assign(Error(message),{display:true})}
function verifyManifest(raw,item){
 let valid=false
 try{
  const {checksums,signature}=JSON.parse(raw)
  valid=typeof checksums==='string'&&crypto.verify('sha256',Buffer.from(checksums),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64'))&&
    checksums.split(/\r?\n/).includes(item.hash+'  '+item.filename)
 }catch{}
 if(!valid)fail('更新签名与安装包不匹配，已停止下载')
}
async function get(url,signal){
 for(let i=0;i<5;i++){
  const u=new URL(url)
  if(u.protocol!=='https:'||u.port||u.username||u.password||!['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname))fail('下载地址不受信任')
  const response=await fetch(u,{redirect:'manual',signal,headers:{'Accept-Encoding':'identity'}})
  if(response.status===200)return response
  await response.body?.cancel()
  if(![301,302,303,307,308].includes(response.status)||!response.headers.has('location'))break
  url=new URL(response.headers.get('location'),u).href
 }
 fail('无法从 GitHub 下载安装包，请重试')
}
async function verifyFile(file,item,signal){
 const hash=crypto.createHash('sha256')
 if((await fsp.stat(file)).size!==item.size)return false
 for await(const part of fs.createReadStream(file,{signal}))hash.update(part)
 return hash.digest('hex')===item.hash
}
async function download(item,dir,signal,progress){
 const manifest=await get(item.manifest,AbortSignal.any([signal,AbortSignal.timeout(30000)]))
 let data=''
 for await(const part of manifest.body){
  data+=Buffer.from(part).toString('utf8')
  if(data.length>16384)fail('更新清单格式异常')
 }
 verifyManifest(data,item)
 await fsp.mkdir(dir,{recursive:true,mode:0o700})
 const file=path.join(dir,item.filename)
 if(fs.existsSync(file)){
  if(await verifyFile(file,item,signal))return file
  await fsp.unlink(file)
 }
 const tmp=file+'.'+crypto.randomUUID()+'.part'
 const timeout=new AbortController()
 let timer,received=0,last=0
 const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>timeout.abort(),45000)}
 try{
  reset()
  const combined=AbortSignal.any([signal,timeout.signal])
  const response=await get(item.download,combined)
  const meter=new Transform({transform(chunk,enc,done){
   reset()
   received+=chunk.length
   if(received>item.size)return done(Error('size mismatch'))
   if(Date.now()-last>140||received===item.size){
    last=Date.now()
    progress(received,item.size)
   }
   done(null,chunk)
  }})
  await pipeline(response.body,meter,fs.createWriteStream(tmp,{flags:'wx',mode:0o600}),{signal:combined})
  clearTimeout(timer)
  if(received!==item.size||!await verifyFile(tmp,item,signal))fail('安装包校验未通过，请重新下载')
  signal.throwIfAborted()
  await fsp.rename(tmp,file)
  return file
 }finally{clearTimeout(timer);await fsp.unlink(tmp).catch(()=>{})}
}
module.exports={download,verifyFile,verifyManifest,fail}
