const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const {execFileSync}=require('node:child_process'),{version}=require('../app/package.json')
const names=['Windows-x64-Setup.exe','Mac-arm64.dmg','Mac-x64.dmg'].map(s=>'Paperday-'+version+'-'+s)
if(!process.argv.includes('--checksums')){
 const run=(file,...args)=>execFileSync(process.execPath,[file,...args],{stdio:'inherit'})
 run('pack.cjs')
 run('packaging/win.cjs')
 for(const arch of ['arm64','x64'])run('packaging/mac.cjs',arch)
}
;(async()=>{
 const rows=[]
 for(const name of names){
  const hash=createHash('sha256')
  for await(const data of fs.createReadStream(path.join('dist',name)))hash.update(data)
  rows.push(hash.digest('hex')+'  '+name)
 }
 fs.writeFileSync('dist/Paperday-'+version+'-SHA256SUMS.txt',rows.join('\n')+'\n')
 execFileSync('pwsh',['-NoProfile','-File','packaging/sign-update.ps1'],{stdio:'inherit'})
 console.log(rows.join('\n'))
})().catch(e=>{console.error(e);process.exitCode=1})
