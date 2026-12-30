;(()=>{
 const store='paperday-guide-v1'
 const fresh=localStorage.getItem(store)===null&&!privateData.storage.getItem(key)&&!readFailure
 if(fresh)localStorage.setItem(store,'0')
 const examples=[
  ['calendar-plus','用一句话安排待办','试试「每周一上午9点提醒我开会」，添加前可调整日期和重复周期。','试填一句',()=>{
   if(!draft&&!draftDay&&!draftAlarm.time){draft='每周一上午9点提醒我开会';draftLanguage.input(draft)}
   compose()
   requestAnimationFrame(()=>$('#composer textarea')?.focus())
  }],
  ['sticky-note','把便签贴到桌面','打开一张便签，点击右上角的弹出图标。拖动胶带就能移动便签。','查看便签',()=>go(3)],
  ['paw-print','让桌宠陪你工作','双击窗口顶部收起，单击桌宠展开。右键可以投喂、记待办或新建便签。','收起试试',()=>petController.foldPreview()]
 ]
 const card=el('section','start-tour')
 card.setAttribute('aria-label','上手指南')
 function show(){
  const value=localStorage.getItem(store)
  if(value===null||!examples[value]||tab!==0||editing||searching||query||taskFilter!==-1)return
  const index=Number(value)
  const [icon,title,description,label,run]=examples[index]
  function move(next){
   localStorage.setItem(store,next<examples.length?String(next):'done')
   card.remove();show()
  }
  const line=el('div'),controls=el('div')
  const badge=el('span')
  badge.innerHTML=icons[icon]
  line.append(badge,el('strong','',title),el('small','',(index+1)+' / '+examples.length),btn('x','结束引导',()=>move(examples.length)))
  const primary=btn(null,label,()=>{move(index+1);run()},'tour-primary',true)
  controls.append(btn(null,index===examples.length-1?'完成':'下一步',()=>move(index+1),'',true),primary)
  card.replaceChildren(line,el('p','',description),controls)
  article.prepend(card)
 }
 window.paperGuide=show
 toolItems.push(btn('book-open','上手指南',()=>{
  if(editing||note){say('请先退出编辑再查看指南');return}
  taskFilter=-1;localStorage.setItem(store,'0');go(0)
 },'',true))
 show()
})()
