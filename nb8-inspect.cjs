
const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path')
;(async()=>{
const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+fs.mkdtempSync(path.resolve('build/nb8-'))]})
try{
const p=await app.firstWindow();p.on('pageerror',e=>console.log('PAGEERROR',e.message))
await p.waitForSelector('#composer')
await p.waitForTimeout(800)
const info=await p.evaluate(()=>{
 const out=[]
 const f=document.querySelector('footer')
 const walk=(e,d)=>{
  const cs=getComputedStyle(e)
  const r=e.getBoundingClientRect()
  out.push(' '.repeat(d)+e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().replace(/\s+/g,'.'):'')+' ['+[r.x,r.y,r.width,r.height].map(Math.round).join(',')+'] bg='+cs.backgroundColor+' bgi='+cs.backgroundImage.slice(0,80)+' border='+cs.borderTopWidth+' '+cs.borderTopColor+' shadow='+cs.boxShadow.slice(0,80)+' radius='+cs.borderRadius+' pad='+cs.padding)
  if(d<6) for(const c of e.children) if(c.tagName!=='STYLE') walk(c,d+1)
 }
 walk(f,0)
 const bef=getComputedStyle(f,'::before'), aft=getComputedStyle(f,'::after')
 out.push('footer::before '+bef.content+' '+bef.backgroundColor+' '+bef.backgroundImage)
 out.push('footer::after '+aft.content+' '+aft.backgroundColor+' '+aft.backgroundImage)
 const m=document.querySelector('main')
 out.push('main bg '+getComputedStyle(m).backgroundImage)
 out.push('hero '+JSON.stringify(document.querySelector('#hero')?.getBoundingClientRect()))
 out.push('nav '+JSON.stringify(document.querySelector('nav').getBoundingClientRect()))
 out.push('article '+JSON.stringify(document.querySelector('article').getBoundingClientRect()))
 return out.join('\n')
})
console.log(info)
await p.screenshot({path:'build/nb8-before.png'})
}finally{await app.close()}
})().catch(e=>{console.error(e);process.exit(1)})

