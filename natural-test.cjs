const {_electron}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const {parse}=require('./app/task-language.js')
const text='每周一上午9点提醒我开会'
for(const [s,day,time,repeat,title] of [
 [text,'2026-12-28','09:00','weekly','开会'],
 ['明天下午三点半提醒我开会','2026-12-29','15:30',undefined,'开会'],
 ['明早八点吃饭','2026-12-29','08:00',undefined,'吃饭'],
 ['下周五 15:45 交报告','2027-01-08','15:45',undefined,'交报告'],
 ['每个工作日早上8点喝水','2026-12-29','08:00','weekday','喝水'],
 ['每月31号下午三点整理账单','2026-12-31','15:00','monthly','整理账单'],
 ['30分钟后提醒我回电话','2026-12-28','08:45',undefined,'回电话'],
 ['每天晚上九点半散步','2026-12-28','21:30','daily','散步']]){
 const r=parse(s,new Date('2026-12-28T08:15'))
 assert.deepEqual([r?.day,r?.time,r?.repeat,r?.text],[day,time,repeat,title],s)
}
assert.equal(parse(text,new Date('2026-12-28T09:01')).day,'2027-01-04')
for(const s of ['每周一、三开会','每周一上午25点开会','每周例会','整理明天的资料','明天','每月32号还款','下周安排','周一到周五开会'])assert(!parse(s),s)
console.log('PASS parser')
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/natural-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(4200)
 p.on('pageerror',e=>console.log(e.message))
 const field=p.locator('#composer textarea')
 await field.fill(text)
 const hit=parse(text)
 const shot=async(w,name)=>{await w.waitForTimeout(500);await w.screenshot({path:'build/natural-'+name+'.png',scale:'css'})}
 await shot(p,'main')
 assert((await p.innerText('.intent')).includes('09:00'))
 await field.press('Control+Enter')
 await p.waitForFunction(()=>db.tasks[0].text==='开会',null,{timeout:3000})
 const read=()=>p.evaluate(()=>{const {text,day,time,repeat}=db.tasks[0];return {text,day,time,repeat}})
 assert.deepEqual(await read(),{text:'开会',day:hit.day,time:'09:00',repeat:'weekly'})
 await field.fill(text);await p.click('.intent button')
 await field.press('Control+Enter')
 assert.deepEqual(await read(),{text,day:undefined,time:undefined,repeat:undefined})
 await field.fill(text);await p.click('.task-alarm')
 await p.fill('[aria-label=提醒时间]','10:30');await p.click('.apply')
 await p.waitForTimeout(450)
 await field.fill(text+'讨论')
 await field.press('Control+Enter')
 assert.deepEqual(await read(),{text:'开会讨论',day:hit.day,time:'10:30',repeat:'weekly'})
 console.log('PASS main, ignore and override')
 assert(!(await p.evaluate(()=>desktop.captureKey('CommandOrControl+Shift+F9'))).error)
 const key=()=>require('child_process').execFileSync('powershell.exe',['-NoProfile','-Command','Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.SendKeys]::SendWait("^+{F9}")'])
 const ready=app.waitForEvent('window',{timeout:5000})
 key()
 const q=await ready
 q.setDefaultTimeout(3500)
 await q.waitForSelector('textarea:focus')
 await q.fill('textarea',text)
 await shot(q,'quick')
 assert.equal(await q.inputValue('#time'),'09:00')
 await q.press('textarea','Enter');await p.waitForFunction(()=>db.tasks[0].text==='开会',null,{timeout:3000})
 assert.deepEqual(await read(),{text:'开会',day:hit.day,time:'09:00',repeat:'weekly'})
 key();await q.waitForTimeout(400)
 await q.fill('textarea',text)
 await q.fill('textarea','普通待办')
 assert.equal(await q.inputValue('#time'),'')
 await q.fill('textarea',text);await q.click('#timeBtn');await q.fill('#time','11:00')
 await q.fill('textarea',text+'讨论');await q.press('textarea','Enter')
 await p.waitForFunction(()=>db.tasks[0].time==='11:00',null,{timeout:3000})
 assert.deepEqual(await read(),{text:'开会讨论',day:hit.day,time:'11:00',repeat:'weekly'})
 console.log('PASS quick, removal and manual override')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.stack.slice(0,400));process.exitCode=1})

