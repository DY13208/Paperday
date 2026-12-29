const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/key-test-'))
const token='fake-private-test-'+Date.now()
let app,p,probes=0
const server=require('http').createServer((req,res)=>{
 if(req.headers.authorization!=='Bearer '+token){res.writeHead(401);return res.end('{}')}
 if(req.url==='/v1/models')return res.end(JSON.stringify({data:[{id:'local-chat'}]}))
 assert.equal(req.url,'/v1/chat/completions')
 let body=''
 req.on('data',c=>body+=c)
 req.on('end',()=>{
  const {model,messages}=JSON.parse(body)
  assert.equal(model,'local-chat')
  assert.deepEqual(messages,[{role:'user',content:'Reply with only OK.'}])
  probes++
  res.end(JSON.stringify({choices:[{message:{content:'OK'}}]}))
 })
})
async function start(){
 app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 p=await app.firstWindow()
 p.setDefaultTimeout(6000);p.on('pageerror',e=>console.error(e.message))
 await p.click('[title="工具菜单"]');await p.click('[title="会议 AI 设置"]')
}
const click=name=>p.getByRole('button',{name,exact:true}).first().click()
const wait=async s=>p.locator('.model-settings [role=status]').filter({hasText:s}).waitFor()
const shot=async f=>{await p.waitForTimeout(300);await p.screenshot({path:'build/'+f+'.png',scale:'css'})}
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
 await start()
 await click('供应商');await p.getByRole('option',{name:'自定义 · OpenAI 兼容'}).click()
 await p.fill('[aria-label="接口地址"]','http://127.0.0.1:'+server.address().port+'/v1')
 await wait('请填写')
 await p.fill('[aria-label="API Key"]',token)
 await wait('已读取')
 await p.check('.session-key input');await click('测试连接');await wait('连接成功')
 await shot('key-test')
 await click('保存设置');await p.waitForSelector('.model-settings',{state:'detached'})
 assert(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes(token))
 const file=fs.readdirSync(dir+'/meeting-keys')[0]
 assert(!fs.readFileSync(dir+'/meeting-keys/'+file).includes(token))
 await app.close()
 await start();await wait('已读取')
 assert.equal(await p.inputValue('[aria-label="API Key"]'),'')
 await click('测试连接');await wait('连接成功');assert.equal(probes,2)
 await shot('key-restored')
 await click('忘记密钥');await wait('已移除')
 assert(!fs.existsSync(dir+'/meeting-keys/'+file))
 await app.close();await start();await wait('请填写')
 console.log('PASS persisted, model probe, encrypted file, restart, deletion')
 }finally{server.close();await app?.close().catch(()=>{})}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1})
