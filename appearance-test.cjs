const {chromium,_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/appearance-'))
async function run(native){
 let host,p
 async function start(){
 if(native){
 host=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir],timeout:7000})
 p=await host.firstWindow()
 }else{
 host=await chromium.launch({channel:'msedge'})
 p=await host.newPage({viewport:{width:388,height:494}})
 await p.goto(require('url').pathToFileURL(path.resolve('dist/Paperday.html')).href)
 }
 p.setDefaultTimeout(3000);p.on('pageerror',console.error)
 }
 const click=t=>p.getByRole('button',{name:t,exact:true}).click()
 try{
 await start()
 await p.click('[title=工具菜单]');await p.click('#menu [title=外观设置]');await click('深海');await p.waitForSelector('main.light')
 await p.fill('#alpha','32')
 await p.screenshot({path:'build/dark-'+native+'.png',scale:'css'})
 await p.fill('#color','#f5d3e4')
 await p.setInputFiles('#photo','app/icon.png')
 await p.waitForSelector('#adjust')
 await p.fill('#strength','41');await p.fill('#blur','6')
 await p.waitForTimeout(200)
 await p.screenshot({path:'build/appearance-'+native+'.png',scale:'css'})
 assert.equal(await p.textContent('#warning'),'')
 if(native){await host.close();await start()}else await p.reload()
 await p.waitForSelector('main.photo')
 await p.click('[title=工具菜单]');await p.click('#menu [title=外观设置]')
 for(const [k,v] of Object.entries({alpha:'32',color:'#f5d3e4',strength:'41',blur:'6'}))assert.equal(await p.inputValue('#'+k),v)
 assert(await p.evaluate(()=>document.querySelector('#wall').naturalWidth>0))
 await click('移除');await click('恢复默认');await click('完成')
 assert.equal(await p.isVisible('#wall'),false);if(!native){assert.equal(await p.isVisible('canvas'),false);await p.setViewportSize({width:460,height:670})}await p.waitForSelector('canvas')
 console.log(native?'Windows':'Browser','appearance passed')
 }finally{await host?.close()}
}
run(false).then(()=>run(true)).catch(e=>{console.error(e);process.exit(1)})

