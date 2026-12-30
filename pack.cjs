const fs=require('fs'),path=require('path'),crypto=require('crypto'),yauzl=require('yauzl'),yazl=require('yazl')
const exec=(cmd,args)=>require('child_process').execFileSync(cmd,args)
require('./assets.cjs')
exec(process.execPath,['composer/build.cjs'])
const {version}=require('./app/package.json')
const app='app/',read=f=>fs.readFileSync(app+f,'utf8')
const addAI=require("./ai-pack.cjs")
const html=read("index.html").replace('<script src="ai/media.js"></script>','').replace('src="brand-mark.png"','src="data:image/png;base64,'+fs.readFileSync(app+'brand-mark.png').toString('base64')+'"').replace('<link rel="stylesheet" href="recording.css">',()=>'<style>'+read('recording.css')+'</style>').replace('<link rel="stylesheet" href="calendar.css">',()=>'<style>'+read('calendar.css')+'</style>').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css').replace('nunito.woff2','data:font/woff2;base64,'+fs.readFileSync('app/nunito.woff2').toString('base64')).replace('pen.woff2','data:font/woff2;base64,'+fs.readFileSync('app/pen.woff2').toString('base64')).replace('parisienne.woff2','data:font/woff2;base64,'+fs.readFileSync('app/parisienne.woff2').toString('base64'))+'</style>').replace(/<script src="(.*?)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
fs.writeFileSync('dist/Paperday.html',html+'<!--'+read('nunito.txt')+read('caveat.txt')+read('parisienne.txt')+read('lucide.txt')+read('compose-licenses.txt')+'-->')
function finish(z,name){
 return new Promise((resolve,reject)=>{
 const out=fs.createWriteStream('dist/Paperday-'+name+'.zip')
 z.outputStream.pipe(out);out.on('close',()=>{console.log(name,'built');resolve()});out.on('error',reject);z.end()
 })
}
function check(platform){
 const f='electron-v45.8.2-'+platform+'.zip',file='build/'+f
 const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
 if(!fs.readFileSync('build/sums.txt','utf8').includes(hash+' *'+f))throw Error('Incomplete download '+f)
 return file
}
async function win(){
 const base='dist/Paperday',exe=base+'/Paperday.exe'
 if(!fs.existsSync(exe)){
 fs.mkdirSync(base,{recursive:true})
 exec('tar.exe',['-xf',check('win32-x64'),'-C',base])
 fs.renameSync(base+'/electron.exe',exe)
 fs.renameSync(base+'/resources/default_app.asar',base+'/resources/default_app.original')
 }
 fs.cpSync(app,base+'/resources/app',{recursive:true})
 fs.writeFileSync('build/icon.ico',await (await import('png-to-ico')).default('app/icon.png'))
 addAI('win-x64',(src,f)=>{const target=base+'/resources/app/ai/'+f;fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(src,target)})
 exec(path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/codepage:65001','/win32icon:'+path.resolve('app/icon.ico'),'/out:'+path.resolve(base,'resources','PaperdayUpgrade.exe'),path.resolve('packaging/Upgrade.cs')])
 const staged='build/Paperday-new.exe'
 fs.copyFileSync(exe,staged)
 exec('node_modules/rcedit/bin/rcedit-x64.exe',[staged,'--set-icon','build/icon.ico','--set-version-string','ProductName','Paperday','--set-version-string','FileDescription','Paperday','--set-version-string','OriginalFilename','Paperday.exe','--set-product-version',version,'--set-file-version',version])
 const previous='build/Paperday-previous-'+Date.now()+'.exe'
 fs.renameSync(exe,previous)
 try{fs.renameSync(staged,exe)}catch(err){fs.renameSync(previous,exe);throw err}
 const z=new yazl.ZipFile()
 for(const f of fs.readdirSync(base,{recursive:true})){
 const file=path.join(base,f)
 if(fs.statSync(file).isFile()&&!file.endsWith('.original')&&!file.endsWith('.log'))z.addFile(file,'Paperday/'+f.replaceAll('\\','/'),{compressionLevel:3})
 }
 await finish(z,'Windows-x64')
}
async function mac(arch){
 const z=new yazl.ZipFile(),file=check('darwin-'+arch)
 const archive=await new Promise((resolve,reject)=>yauzl.open(file,{lazyEntries:true},(err,v)=>err?reject(err):resolve(v)))
 await new Promise((resolve,reject)=>{
 archive.on('error',reject)
 archive.on('entry',entry=>{
 const f=entry.fileName.replace(/^Electron\.app\//,'Paperday.app/')
 if(f.endsWith('/')||f.endsWith('/default_app.asar'))return archive.readEntry()
 const mode=entry.externalFileAttributes>>>16
 archive.openReadStream(entry,(err,stream)=>{
 if(err)return reject(err)
 const parts=[]
 stream.on('error',reject);stream.on('data',b=>parts.push(b));stream.on('end',()=>{
 let b=Buffer.concat(parts)
 if(f==='Paperday.app/Contents/Info.plist'){
 b=Buffer.from(b.toString().replace('This app needs access to the microphone','录制语音和会议时采集麦克风声音').replace('This app needs access to the camera','选用摄像头录制会议视频').replace('This app needs access to audio capture','在共享屏幕时录制系统声音').replace(/(<key>CFBundle(?:Display)?Name<\/key>\s*<string>)Electron/g,'$1Paperday').replace('com.github.Electron','local.paperday.desktop').replaceAll('45.8.2',version))
 }
 if(f==='Paperday.app/Contents/Resources/electron.icns'){
 const png=fs.readFileSync('app/icon.png'),header=Buffer.alloc(16)
 header.write('icns');header.writeUInt32BE(png.length+16,4);header.write('ic09',8);header.writeUInt32BE(png.length+8,12);b=Buffer.concat([header,png])
 }
 z.addBuffer(b,f,{mode:mode||0o100644,compressionLevel:3})
 archive.readEntry()
 })
 })
 })
 archive.on('end',resolve);archive.readEntry()
 })
 for(const f of fs.readdirSync(app))z.addFile(app+f,'Paperday.app/Contents/Resources/app/'+f)
 addAI('darwin-'+arch,(src,f)=>z.addFile(src,'Paperday.app/Contents/Resources/app/ai/'+f))
 await finish(z,'Mac-'+arch)
}
;(async()=>{if(process.argv[2]!=='mac')await win();if(process.argv[2]!=='win')for(const a of ['arm64','x64'])await mac(a)})()
