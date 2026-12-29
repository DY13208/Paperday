const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+fs.mkdtempSync(path.resolve('build/header-'))]})
try{
const p=await app.firstWindow();p.setDefaultTimeout(2400);p.on('pageerror',console.error)
const tap=name=>p.locator('button[title="'+name+'"]:visible').first().click()
const shot=async file=>{await p.waitForTimeout(400);await p.screenshot({path:'build/'+file+'.png',scale:'css',clip:{x:0,y:0,width:496,height:237}})}
await p.waitForSelector('#tools button')
assert.equal(await p.locator('#tools button').count(),4)
await shot('header')
await tap('工具菜单');await shot('quick')
await tap('数据管理');await p.waitForSelector('#menu [title=合并导入]')
await p.keyboard.press('Escape')
await tap('外观设置');await tap('深海');await p.click('#finish')
await tap('工具菜单');await shot('quick-dark');await tap('工具菜单')
assert(await p.locator('#menu').isHidden())
await tap('窗口置顶');await p.waitForTimeout(650)
await tap('工具菜单');await tap('收起为小猫');await p.click('.pet');await p.waitForSelector('main')
await tap('工具菜单');await p.keyboard.press('Escape');assert(await p.locator('#menu').isHidden())
console.log('Header passed')
}finally{await app.close()}
})()
