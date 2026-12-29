const {_electron}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/looks-'))
let app,p
const click=(w,t)=>w.getByRole('button',{name:t,exact:true}).first().click()
async function start(){
 app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir],timeout:8000})
 p=await app.firstWindow();p.setDefaultTimeout(2600)
 await p.waitForSelector('nav')
}
async function paper(name){
 for(let i=0;i<60;i++){
  const w=app.windows().find(w=>w.url().endsWith('paper.html')&&!w.isClosed()&&w!==p&&w.key===name)
  if(w)return w
  for(const win of app.windows()){
   if(win.url().endsWith('paper.html')&&await win.locator('.line input').count()&&await win.inputValue('.line input')===name){
    win.key=name;win.setDefaultTimeout(2500);return win
   }
  }
  await p.waitForTimeout(80)
 }
 throw Error('missing '+name)
}
async function verify(w,color,alpha,size){
 const values=await w.evaluate(()=>[document.querySelector('.sheet').style.getPropertyValue('--paper'),getComputedStyle(document.querySelector('.sheet'),'::before').opacity,getComputedStyle(document.querySelector('textarea')).fontSize])
 assert.deepEqual(values,[color,String(1-alpha/100),size+'px'])
}
async function scroll(w,selector){
 const result=await w.locator(selector).evaluate(e=>{e.scrollTop=80;return [getComputedStyle(e).scrollbarWidth,e.scrollTop,getComputedStyle(document.querySelector('.se'),'::after').content]})
 console.log(selector,result);assert.equal(result[0],'none');assert(result[1]>0);assert.equal(result[2],'none')
}
;(async()=>{
 try{
 await start()
 for(let i=0;i<6;i++){await p.fill('form textarea','清单 '+i);await p.press('form textarea','Control+Enter')}
 await scroll(p,'article')
 await p.screenshot({path:'build/clean.png',scale:'css'})
 await click(p,'便签');await click(p,'贴到桌面')
 let a=await paper('周末去湖边')
 await click(a,'便签外观')
 await a.fill('input[type=color]','#364862')
 await a.fill('[aria-label="背景透明度"]','25')
 await a.fill('[aria-label="字号"]','20')
 await verify(a,'#364862',25,20)
 await a.screenshot({path:'build/paper-settings.png',scale:'css'})
 await click(a,'完成')
 await click(p,'新建便签')
 await p.fill('.edit input','阅读摘记')
 await click(p,'贴到桌面')
 let b=await paper('阅读摘记')
 await b.fill('textarea','记下一句喜欢的话。\n'.repeat(26))
 await click(b,'便签外观');await click(b,'奶黄');await b.fill('[aria-label="字号"]','16');await click(b,'完成')
 await scroll(b,'textarea');await verify(b,'#fceec9',0,16)
 await verify(a,'#364862',25,20)
 await app.close();await start()
 a=await paper('周末去湖边');b=await paper('阅读摘记')
 await verify(a,'#364862',25,20);await verify(b,'#fceec9',0,16)
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.getTitle().includes('阅读摘记')).setSize(264,215))
 await click(b,'便签外观');await click(b,'恢复默认');await click(b,'完成')
 await verify(b,'#deebfe',0,15);await verify(a,'#364862',25,20)
 console.log('Separate appearance passed')
 }finally{await app?.close()}
})()
