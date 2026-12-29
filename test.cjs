const {_electron,chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/profile-'))
async function start(){
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir],timeout:8000})
 const p=await app.firstWindow();p.setDefaultTimeout(2200);p.on('pageerror',console.error)
 return [app,p]
}
async function test(){
 let [app,p]=await start()
 try{
 const click=t=>p.getByRole('button',{name:t,exact:true}).first().click()
 await p.waitForSelector('.row');await p.waitForTimeout(350)
 await p.screenshot({path:'build/tasks.png'})
 await click('窗口置顶');await p.waitForTimeout(800);assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isAlwaysOnTop()))
 await p.fill('form textarea','测试任务');await click('添加待办')
 await click('更多操作');await p.click('#menu button:nth-child(2)');await click('暂缓')
 await click('测试任务');await p.fill('form textarea','修改任务');await click('保存修改')
 await click('标记完成');await click('已完成');await p.waitForSelector('text=修改任务')
 await click('便签');await p.screenshot({path:'build/list.png'});await click('周末去湖边');await p.screenshot({path:'build/note.png'})
 await click('全部便签');await click('新建便签')
 await p.fill('.note input','测试便签');await p.fill('textarea','跨平台记录');await click('更换纸色')
 await app.close();[app,p]=await start()
 await click('已完成');await p.waitForSelector('text=修改任务')
 await click('便签');await click('测试便签');assert.equal(await p.inputValue('textarea'),'跨平台记录')
 await click('删除便签');await click('撤销');await click('测试便签')
 await p.click('[title=工具菜单]');await p.click('#menu [title=数据管理]');await p.click('#menu [title=清除示例]');await click('已完成');assert.equal(await p.locator('.row').count(),1)
 await click('便签');await click('测试便签')
 console.log('Windows passed')
 }finally{await app.close()}
}
test().catch(e=>{console.error(e);process.exit(1)})

