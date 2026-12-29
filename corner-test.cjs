const {_electron}=require('playwright-core'),path=require('path'),fs=require('fs')
const dir=fs.mkdtempSync(path.resolve('build/corners-'))
;(async()=>{
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 await p.waitForSelector('.nw')
 await p.addStyleTag({content:'body.native{background:#85acc9}'})
 const shot=async name=>{
 await p.waitForTimeout(250)
 await p.screenshot({path:'build/corner-'+name+'.png',clip:{x:0,y:0,width:await p.evaluate(()=>innerWidth),height:94}})
 }
 await shot(process.argv[2])
 await p.evaluate(()=>(document.body.classList.add('night'),document.querySelector('main').classList.add('light')))
 await shot(process.argv[2]+'-night')
 }finally{await app.close()}
})()

