if(quick){
 const field=$('textarea'),day=$('#day'),time=$('#time'),save=$('#save')
 let data,category,repeat='once',note=false,saving=false,opened=''
 const language=TaskLanguage.draft()
 let base={}
 const lead=$('#lead')
 lead.onchange=()=>manual()
 const read=()=>({lead:time.value&&Number(lead.value)||undefined,day:day.value||undefined,time:time.value||undefined,repeat:repeat==='once'?undefined:repeat})
 function infer(){
  language.input(field.value)
  const v=language.value(base)
  lead.value=String(v.lead||0)
  day.value=v.day||'';time.value=v.time||'';repeat=v.repeat||'once'
  draw()
 }
 $('#literal').onclick=()=>{language.ignore();infer();field.focus()}
 function manual(){base=read();language.override();draw()}
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 function offset(n){
  const d=new Date()
  d.setDate(d.getDate()+n)
  return dateKey(d)
 }
 const weekend=()=>[0,6].includes(new Date(day.value+'T12:00').getDay())
 function ensureDay(){
  if(day.value)return
  let n=0
  day.value=offset(n)
  while(repeat==='weekday'&&weekend())day.value=offset(++n)
 }
 function mark(button,icon,text){
  button.innerHTML=icons[icon]||icons.bookmark
  const label=document.createElement('span')
  label.textContent=text
  button.append(label)
 }
 function message(text){
  $('#notice').textContent=text
  $('#notice').hidden=!text
 }
 function validation(){
  if(note)return ''
  if(day.validity.badInput||!day.validity.valid||time.validity.badInput||!time.validity.valid)return '请补全日期和时间'
  if((time.value||repeat!=='once')&&!day.value)return '请选择开始日期'
  if(repeat==='weekday'&&weekend())return '工作日从周一到周五，请调整开始日期'
  return ''
 }
 function draw(){
  $('#leadRow').hidden=!time.value
  const preview=note?'':language.preview(base)
  $('.intent').hidden=!preview
  $('.intent span').textContent=preview
  const date=day.value===offset(0)?'今天':day.value===offset(1)?'明天':day.value.slice(day.value.slice(0,4)===offset(0).slice(0,4)?5:2).replaceAll('-','/')
  const values=[['dateBtn','calendar-days',date,'日期'],['timeBtn','alarm-clock',time.value,'提醒'],['repeatBtn','refresh-cw',repeat==='once'?'':data.periods[repeat],'重复']]
  for(const [id,icon,value,label] of values){
   const b=$('#'+id)
   mark(b,icon,value||label)
   b.classList.toggle('chosen',!!value)
   b.setAttribute('aria-expanded',String(opened==='schedule'))
  }
  mark($('#category'),category.icon,category.name)
  $('#category').title=category.name
  $('#category').setAttribute('aria-expanded',String(opened==='categories'))
  for(const b of $('#periods').children)b.setAttribute('aria-pressed',b.value===repeat)
  for(const b of $('#categories').children)b.setAttribute('aria-pressed',b.value===category.name)
  $('#today').classList.toggle('active',day.value===offset(0))
  $('#tomorrow').classList.toggle('active',day.value===offset(1))
  for(const b of document.querySelectorAll('[data-time]'))b.classList.toggle('active',b.dataset.time===time.value)
  const problem=validation()
  save.disabled=saving||!field.value.trim()||!!problem
  message(problem||(!note&&time.value&&new Date(day.value+'T'+time.value)<=new Date()?'已过提醒时间，保存后会立即提醒。':''))
 }
 function open(name){
  opened=note?'':name
  $('#categories').hidden=opened!=='categories'
  $('#schedule').hidden=opened!=='schedule'
  draw()
 }
 function mode(v){
  note=v
  $('#task').setAttribute('aria-pressed',!note)
  $('#note').setAttribute('aria-pressed',note)
  $('#controls').hidden=note
  field.placeholder=note?'第一行写标题，换行写正文…':'有什么想记下的待办？'
  save.textContent=note?'保存便签':'添加待办'
  save.insertAdjacentHTML('beforeend','<kbd>↵</kbd>')
  if(!note)infer()
  open('')
  field.focus()
 }
 function clear(){lead.value='0';day.value='';time.value='';repeat='once';manual()}
 document.body.classList.add('capture')
 $('#quick').hidden=$('#modes').hidden=false
 $('#close').innerHTML=icons.x
 $('#close').onclick=()=>panel.choose('dismiss')
 $('#task').onclick=()=>mode(false)
 $('#note').onclick=()=>mode(true)
 $('#task').insertAdjacentHTML('afterbegin',icons['list-checks'])
 $('#note').insertAdjacentHTML('afterbegin',icons['sticky-note'])
 $('#category').onclick=()=>open(opened==='categories'?'':'categories')
 let lastTrigger
 for(const [id,target] of [['dateBtn',day],['timeBtn',time],['repeatBtn',$('#periods')]]){
  $('#'+id).onclick=()=>{
   if(opened==='schedule'&&lastTrigger===id){open('');field.focus();return}
   open('schedule');lastTrigger=id
   if(target===$('#periods'))target.querySelector('[aria-pressed=true]').focus()
   else target.focus()
  }
 }
 $('#today').onclick=()=>{day.value=offset(0);manual()}
 $('#tomorrow').onclick=()=>{day.value=offset(1);manual()}
 $('#reset').onclick=clear
 for(const b of document.querySelectorAll('[data-time]'))b.onclick=()=>{
  time.value=b.dataset.time
  if(time.value)ensureDay()
  manual()
 }
 day.oninput=manual
 time.oninput=()=>{if(time.value)ensureDay();manual()}
 field.oninput=e=>{panel.choose('draft',!!field.value.trim());if(note)draw();else if(!e.isComposing)infer()}
 field.oncompositionend=()=>{if(!note)infer()}
 field.onpointerdown=()=>open('')
 document.onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){
   if(opened){open('');field.focus()}else $('#close').click()
  }
  if(e.key==='Enter'&&!e.shiftKey&&(e.target===field||e.ctrlKey||e.metaKey)){
   e.preventDefault();save.click()
  }
 }
 save.onclick=()=>{
  if(saving||!field.value.trim()||validation())return
  saving=true;save.disabled=true
  const task=note?{}:{category:category.name,...read(),monthDay:language.value(base).monthDay}
  panel.choose('save',{note,text:note?field.value.trim():language.title(field.value.trim()),...task})
 }
 panel.onSaved(ok=>{
  saving=false
  if(ok){panel.choose('draft',false);field.value='';note=false;clear();language.reset();base={};open('')}
  else{draw();message('保存失败，请检查设置和本机存储空间')}
 })
 panel.onShow(d=>{
  data=d
  document.body.classList.toggle('night',d.dark)
  category=d.groups.find(c=>c.name===category?.name)||d.groups[0]
  $('#categories').replaceChildren(...d.groups.map(c=>{
   const b=document.createElement('button')
   mark(b,c.icon,c.name);b.value=b.title=c.name
   b.onclick=()=>{category=c;open('');field.focus()}
   return b
  }))
  $('#periods').replaceChildren(...Object.entries(d.periods).map(([id,label])=>{
   const b=document.createElement('button')
   b.value=id;b.textContent=label
   b.onclick=()=>{repeat=id;if(id!=='once')ensureDay();manual()}
   return b
  }))
  mode(note)
 })
 new ResizeObserver(()=>panel.choose('resize',Math.ceil($('main').getBoundingClientRect().height)+24)).observe($('main'))
 panel.ready()
}

