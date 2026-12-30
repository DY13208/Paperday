const {execFile,spawn}=require('node:child_process')
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),run=require('node:util').promisify(execFile)
const {verifyFile,fail}=require('./update-download.cjs')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function location(){
 const mac=process.platform==='darwin'
 const root=mac?path.resolve(process.execPath,'../../..'):path.dirname(process.execPath)
 return {mac,root,parent:mac?path.dirname(root):root}
}
async function cleanup(app){
 const {parent}=location()
 const marker=path.join(app.getPath('userData'),'update-stage.json')
 try{
  const {name,target}=JSON.parse(await fsp.readFile(marker,'utf8'))
  if(!/^\.paperday-update-[a-z0-9]{6}$/i.test(name)||target!==app.getVersion())return
  const stage=path.resolve(parent,name)
  if(path.dirname(stage)!==parent||(await fsp.lstat(stage)).isSymbolicLink())return
  for(let i=0;i<20&&!fs.existsSync(path.join(stage,'done'));i++)await wait(250)
  await fsp.access(path.join(stage,'done'))
  await fsp.rm(stage,{recursive:true,force:true,maxRetries:5,retryDelay:400})
  await fsp.unlink(marker)
 }catch{}
}
async function prepare(app,item,file,progress,blocked){
 if(!app.isPackaged||!['win32','darwin'].includes(process.platform))fail('此安装环境请使用手动安装')
 const {mac,root,parent}=location()
 if(mac&&(!root.endsWith('.app')||root.startsWith('/Volumes/')||root.includes('/AppTranslocation/')))fail('请先将 Paperday 拖入应用程序文件夹')
 const profile=app.getPath('userData')
 const pkg=path.join('resources','app','package.json')
 if(!mac&&(path.basename(process.execPath)!=='Paperday.exe'||!fs.existsSync(path.join(root,pkg))))fail('无法识别安装目录，请使用手动安装')
 if(!await verifyFile(file,item))fail('安装包已变化，请重新检查更新')
 if(blocked())fail('请先解锁，并结束录制或处理未保存的草稿')
 const work=await fsp.mkdtemp(path.join(parent,'.paperday-update-'))
 let handed=false
 try{
  const incoming=path.join(work,mac?'new.app':'new')
  const flags={windowsHide:true,timeout:300000,cwd:work}
  let program,args
  if(mac){
   const mount=path.join(work,'volume')
   await fsp.mkdir(mount)
   progress('正在挂载更新镜像…')
   await run('/usr/bin/hdiutil',['attach','-readonly','-nobrowse','-noautoopen','-mountpoint',mount,file],flags)
   try{
    progress('正在复制新版应用…')
    await run('/usr/bin/ditto',[path.join(mount,'Paperday.app'),incoming],flags)
   }finally{await run('/usr/bin/hdiutil',['detach',mount],flags)}
   progress('正在检查 Mac 应用签名…')
   await run('/usr/bin/codesign',['--verify','--deep','--strict',incoming],flags)
   const plist=path.join(incoming,'Contents','Info.plist')
   const id=await run('/usr/bin/plutil',['-extract','CFBundleIdentifier','raw',plist],flags)
   if(id.stdout.trim()!=='local.paperday.desktop')fail('应用标识不匹配')
   program='/bin/sh'
   args=[path.join(__dirname,'update-mac.sh'),String(process.pid),root,profile,work]
  }else{
   progress('正在静默解压新版程序…')
   // NSIS expects /D= as the final, unquoted argument, including paths with spaces.
   await new Promise((resolve,reject)=>{
    const setup=spawn(file,['/S','/ISOLATED','/D='+incoming],{...flags,argv0:'"'+file+'"',windowsVerbatimArguments:true,stdio:'ignore'})
    setup.once('error',reject)
    setup.once('exit',code=>code===0?resolve():reject(Error('Installation failed')))
   })
   await fsp.unlink(path.join(incoming,'.isolated-test'))
   await fsp.access(path.join(incoming,'Paperday.exe'))
   program=path.join(work,'upgrade.exe')
   await fsp.copyFile(path.join(root,'resources','PaperdayUpgrade.exe'),program)
   args=[String(process.pid),profile,item.latest]
  }
  const metadata=JSON.parse(await fsp.readFile(path.join(incoming,mac?'Contents/Resources/app/package.json':pkg),'utf8'))
  if(metadata.name!=='paperday'||metadata.version!==item.latest)fail('新版程序版本不匹配，已停止安装')
  if(blocked())fail('请先解锁，并结束录制或等待保存完成')
  progress('正在准备重启…')
  const child=spawn(program,args,{detached:true,stdio:'ignore',cwd:work,windowsHide:true})
  let failed=false
  child.once('error',()=>{failed=true})
  child.unref()
  for(let i=0;i<100&&!failed&&child.exitCode===null;i++){
   if(fs.existsSync(path.join(work,'waiting'))){
    if(blocked())fail('请结束录制或等待当前操作完成')
    fs.writeFileSync(path.join(profile,'update-stage.json'),JSON.stringify({name:path.basename(work),target:item.latest}))
    fs.writeFileSync(path.join(work,'commit'),'ok')
    handed=true
    return
   }
   await wait(100)
  }
  fail('无法启动升级助手，请使用手动安装')
 }finally{
  if(!handed)await fsp.rm(work,{recursive:true,force:true}).catch(()=>{})
 }
}
module.exports={prepare,cleanup}
