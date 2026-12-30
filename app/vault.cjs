const {app,BrowserWindow,ipcMain,powerMonitor}=require('electron')
const {randomBytes}=require('node:crypto')
const {seal,open,wrapping}=require('./crypto-box.cjs')
const fs=require('node:fs'),path=require('node:path')
const base=app.getPath('userData'),dir=path.join(base,'private-v1'),header=path.join(dir,'vault.json')
const backupDir=path.join(base,'daily-backups')
const prefix='Paperday:v1:'
function atomic(file,data){
 fs.writeFileSync(file+'.new',data,{mode:0o600,flush:true})
 fs.renameSync(file+'.new',file)
}
module.exports=(main,options)=>{
 let creatingGate=false
 let config=null,secret=null,busy=false,gate,locked=false,loaded=false,lastUnlock=0
 const record=name=>{
  if(!/^paperday-(focus-v1|v1(-unreadable-\d+)?)$/.test(name))throw Error()
  return path.join(dir,name+'.bin')
 }
 const encrypted=(label,text)=>prefix+seal(secret,label,Buffer.from(text)).toString('base64')
 const decrypted=(label,text)=>{
  if(!text.startsWith(prefix))throw Error()
  return open(secret,label,Buffer.from(text.slice(prefix.length),'base64')).toString()
 }
 const commit=next=>{atomic(header,JSON.stringify(next));config=next}
 if(fs.existsSync(header)){
  try{config=JSON.parse(fs.readFileSync(header,'utf8'));if(config?.version!==1)throw Error()}
  catch{config={broken:true}}
 }else if(fs.existsSync(record('paperday-v1')))config={broken:true}
 const hidden=new Set()
 function shield(w){
  if(w===gate||w.isDestroyed())return
  if(w.isVisible())hidden.add(w)
  w.setOpacity(0);w.setEnabled(false);w.hide()
 }
 function watch(w){
  if(locked&&!creatingGate){w.setOpacity(0);w.setEnabled(false)}
  w.webContents.on('before-input-event',(event,input)=>{
   if(config&&!locked&&input.type==='keyDown'&&input.code==='KeyL'&&input.shift&&(input.control||input.meta)){
    event.preventDefault();lock()
   }
  })
  w.on('show',()=>{if(locked&&w!==gate)shield(w)})
 }
 watch(main)
 app.on('browser-window-created',(_,w)=>watch(w))
 function show(){
  if(!locked)return false
  if(gate&&!gate.isDestroyed()){
   if(gate.isMinimized())gate.restore()
   gate.show();gate.focus()
  }
  return true
 }
 function lock(quiet=false){
  if(!config||locked||main.isDestroyed())return
  locked=true
  for(const w of BrowserWindow.getAllWindows())shield(w)
  if(loaded)main.webContents.send('privacy-pause')
  creatingGate=true
  gate=new BrowserWindow({width:376,height:428,show:false,resizable:false,maximizable:false,frame:false,
   backgroundColor:'#f6f9ff',icon:path.join(__dirname,'icon.png'),webPreferences:{sandbox:true,preload:path.join(__dirname,'unlock-preload.cjs')}})
  creatingGate=false
  gate.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  gate.webContents.on('will-navigate',e=>e.preventDefault())
  gate.on('close',e=>{if(!options.quitting()){e.preventDefault();gate.hide()}})
  gate.loadFile('unlock.html').then(()=>{if(!quiet||config?.move)show()})
 }
 function resume(){
  locked=false;lastUnlock=Date.now()
  if(gate){gate.destroy();gate=null}
  for(const w of BrowserWindow.getAllWindows()){
   w.setEnabled(true);w.setOpacity(1)
   if(hidden.has(w)&&w!==main)w.showInactive()
  }
  hidden.clear()
  if(!loaded){loaded=true;main.loadFile('index.html')}
  if(main.isMinimized())main.restore()
  main.show();main.focus()
 }
 async function verify(password){
  const k=await wrapping(password,config.salt)
  try{return open(k,'master',Buffer.from(config.wrapped,'base64'))}finally{k.fill(0)}
 }
 async function rewrap(password,key,settings){
  const salt=randomBytes(16).toString('base64'),k=await wrapping(password,salt)
  try{commit({...settings,version:1,salt,wrapped:seal(k,'master',key).toString('base64')})}finally{k.fill(0)}
 }
 const isMain=e=>e.sender===main.webContents&&e.senderFrame===main.webContents.mainFrame
 const isGate=e=>gate&&e.sender===gate.webContents&&e.senderFrame===gate.webContents.mainFrame
 function trusted(e){
  return isMain(e)||isGate(e)&&config?.move||BrowserWindow.getAllWindows().some(w=>w.webContents===e.sender&&e.senderFrame===e.sender.mainFrame&&e.sender.getURL()===require('url').pathToFileURL(path.join(__dirname,'paper.html')).href)
 }
 ipcMain.on('private-record',(e,action,name,value)=>{
  try{
   if(action==='active'&&(trusted(e)||isGate(e))){e.returnValue=!!config;return}
   if(!trusted(e))throw Error()
   if(!secret)throw Error()
   let result
   if(action==='read'){
    if(!isMain(e)&&!isGate(e))throw Error()
    const f=record(name)
    result=fs.existsSync(f)?open(secret,name,fs.readFileSync(f)).toString():null
   }else if(action==='write'){
    if(!isMain(e)&&!isGate(e))throw Error()
    atomic(record(name),seal(secret,name,Buffer.from(value)))
    result=true
   }else if(action==='names'&&isGate(e)){
    result=fs.readdirSync(dir).filter(n=>n.endsWith('.bin')).map(n=>n.slice(0,-4))
   }else if(action==='seal')result=encrypted('db:'+name,value)
   else if(action==='open')result=decrypted('db:'+name,value)
   else throw Error()
   e.returnValue={result}
  }catch{e.returnValue={error:true}}
 })
 ipcMain.handle('private-media',(e,encode,name,bytes)=>{
  if((!isMain(e)&&!(isGate(e)&&config?.move))||!secret)throw Error('不可用')
  return (encode?seal:open)(secret,'media:'+name,Buffer.from(bytes))
 })
 function migrateBackups(toPrivate){
  if(!fs.existsSync(backupDir))return
  for(const name of fs.readdirSync(backupDir).filter(n=>/^(latest|\d{4}-\d\d-\d\d)\.json(\.tmp)?$/.test(n))){
   const file=path.join(backupDir,name),raw=fs.readFileSync(file,'utf8')
   const label='backup:'+name.replace(/\.tmp$/,'')
   if(raw.startsWith(prefix)){
    const plain=decrypted(label,raw)
    if(!toPrivate)atomic(file,plain)
   }else if(toPrivate)atomic(file,encrypted(label,raw))
  }
 }
 function migrate(){
  if(options.capturing())throw Error()
  options.flush()
  loaded=false
  lock()
  for(const w of BrowserWindow.getAllWindows())if(w!==gate&&w!==main)w.hide()
  main.loadURL('about:blank')
 }
 ipcMain.handle('privacy',async(e,action,data={})=>{
  const owner=isMain(e)&&!locked,challenge=isGate(e)&&locked
  if(!owner&&!challenge)return {error:'不可用'}
  if(action==='status')return {enabled:!!config,idle:config?.idle??10,move:secret&&config?.move,broken:config?.broken}
  if(action==='hide'&&challenge){gate.hide();return}
  if(action==='quit'&&challenge){
   if(options.capturing())return {error:'正在录制，请先解锁并结束录制'}
   options.quit();return
  }
  if(busy)return {error:'请稍候'}
  busy=true
  try{
   const idle=[0,1,5,10,15,30].includes(data.idle)?data.idle:10
   if(owner&&action==='lock'&&config){lock();return}
   if(owner&&action==='idle'&&config){commit({...config,idle});return {ok:true}}
   if(owner&&['enable','disable'].includes(action)&&options.capturing())return {error:'请先结束录制并等待保存'}
   if(owner&&['enable','change'].includes(action)){
    if(typeof data.next!=='string'||data.next.trim().length<8||data.next.length>256)return {error:'请使用 8 至 256 位密码'}
    if(action==='enable'&&!config){
     fs.mkdirSync(dir,{recursive:true,mode:0o700})
     options.flush()
     const key=randomBytes(32)
     await rewrap(data.next,key,{idle,move:'encrypt'})
     secret=key;migrate();return
    }
    if(action==='change'&&config){
     const key=await verify(data.password)
     try{await rewrap(data.next,key,{idle})}finally{key.fill(0)}
     return {ok:true}
    }
   }
   if(owner&&action==='disable'&&config){
    const key=await verify(data.password);key.fill(0)
    commit({...config,move:'decrypt'});migrate();return
   }
   if(challenge&&action==='unlock'){
    const key=await verify(data.password)
    if(!secret)secret=key
    else key.fill(0)
    if(config.move)return {move:config.move}
    if(!loaded){
     for(const name of ['paperday-v1','paperday-focus-v1']){
      const file=record(name)
      if(fs.existsSync(file))open(secret,name,fs.readFileSync(file))
     }
    }
    resume();return
   }
   if(challenge&&action==='finish'&&config.move&&secret){
    const encrypt=config.move==='encrypt'
    migrateBackups(encrypt)
    if(encrypt)commit({...config,move:null})
    else{
     for(const f of fs.readdirSync(dir))if(/^paperday-[\w-]+\.bin(\.new)?$/.test(f))fs.unlinkSync(path.join(dir,f))
     fs.unlinkSync(header);config=null;secret.fill(0);secret=null
    }
    resume();return
   }
   return {error:'操作不可用'}
  }catch{return {error:'密码错误或数据无法读取，请检查密码及磁盘空间'}}
  finally{busy=false}
 })
 const automatic=()=>{if(config&&!locked&&!busy)lock(!main.isVisible())}
 powerMonitor.on('lock-screen',automatic)
 powerMonitor.on('suspend',automatic)
 setInterval(()=>{if(config?.idle&&Date.now()-lastUnlock>3000&&powerMonitor.getSystemIdleTime()>=config.idle*60)automatic()},3000).unref()
 app.on('quit',()=>secret?.fill(0))
 return {start:()=>{if(config){main.loadURL('about:blank');lock()}else resume()},show,lock,enabled:()=>!!config,locked:()=>locked,
  pack:(name,raw)=>config?encrypted('backup:'+name,raw):raw,
  unpack:(name,raw)=>config?decrypted('backup:'+name,raw):raw}
}

