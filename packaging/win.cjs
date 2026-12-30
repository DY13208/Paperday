const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process')
const {version}=require('../app/package.json')
const stage=fs.mkdtempSync(path.resolve('build/nsis-')),output=path.resolve('dist')
execFileSync('tar.exe',['xf','dist/Paperday-Windows-x64.zip','-C',stage])
const dirs=[],files=[]
let bytes=0
for(const name of fs.readdirSync(stage,{recursive:true})){
 if(name==='Paperday')continue
 const stat=fs.statSync(path.join(stage,name)),relative=name.slice(9).replaceAll('/','\\')
 if(!relative||/[\r\n"$*?]/.test(relative))throw Error(name)
 if(stat.isDirectory())dirs.push(relative)
 else {files.push(relative);bytes+=stat.size}
}
fs.writeFileSync(path.join(stage,'files.nsh'),files.map(n=>'Delete "$INSTDIR\\'+n+'"').concat(dirs.sort((a,b)=>b.length-a.length).map(n=>'RMDir "$INSTDIR\\'+n+'"')).join('\n'))
fs.copyFileSync('packaging/windows.nsi',path.join(stage,'windows.nsi'))
// NSIS seeks inside its output. Build on native Linux storage before copying to Windows.
execFileSync('docker',['run','--rm','--network','none','-v',stage+':/stage:ro','-v',output+':/dist','--entrypoint','sh','paperday-nsis:1','-c',
 'mkdir -p /output && makensis "$@" && cp /output/*.exe /dist/', 'build','-V3','-DVERSION='+version,'-DSIZE='+Math.ceil(bytes/1024),'/stage/windows.nsi'],{stdio:'inherit'})
console.log('Windows installer ready',stage)
