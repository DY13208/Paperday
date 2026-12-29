const categoryGlyphs=('briefcase-business house book-open bookmark dumbbell shopping-bag wallet plane heart coffee music camera palette flower-2 sun moon gamepad-2 gift utensils car bike mountain trees paw-print baby graduation-cap laptop code-xml mail phone users message-circle target trophy alarm-clock flag rocket lightbulb clapperboard headphones stethoscope cake map-pin umbrella star calendar-days clock-3 sticky-note').split(' ')
const glyphLabels='公文包 房子 书本 书签 哑铃 购物袋 钱包 飞机 爱心 咖啡 音乐 相机 调色盘 花朵 太阳 月亮 游戏 礼物 餐具 汽车 自行车 山峰 树木 爪印 宝宝 学位帽 电脑 代码 邮件 电话 团队 聊天 目标 奖杯 闹钟 旗帜 火箭 灵感 电影 耳机 医疗 蛋糕 地点 雨伞 星星 日历 时钟 便签'.split(' ')
const toneLabels=['雾蓝','薄荷','琥珀','藤紫','珊瑚','玫粉','青碧','靛蓝']
function baseCategories(){
 return ['工作','生活','学习','其他','运动','购物','财务','出行'].map((name,tone)=>({name,tone,icon:categoryGlyphs[tone]}))
}
function mergeCategories(data){
 const incoming=data.categories??baseCategories().slice(0,4)
 const categories=db.categories.slice()
 const ids=incoming.map(c=>{
  if(!c||typeof c.name!=='string'||!c.name.trim()||c.name.length>12||!categoryGlyphs.includes(c.icon)||!Number.isInteger(c.tone)||!toneLabels[c.tone])throw Error()
  const name=c.name.trim()
  const i=categories.findIndex(x=>x.name.toLowerCase()===name.toLowerCase())
  if(i>=0)return i
  return categories.push({name,icon:c.icon,tone:c.tone})-1
 })
 const tasks=db.tasks.concat(data.tasks.map(t=>{
  if(!Number.isInteger(ids[t.g]))throw Error()
  return {...t,g:ids[t.g]}
 }))
 return {categories,tasks}
}
function pickCategory(anchor,current,select,filter=false,chooseOnly=false){
 if(categoryOwner===anchor&&!menu.hidden){hideMenu();return}
 hideMenu()
 categoryOwner=anchor
 anchor.setAttribute('aria-expanded','true')
 menu.className='pick-category'
 menu.setAttribute('role','group')
 menu.setAttribute('aria-label','选择分类')
 const grid=el('div','category-grid'),actions=el('div','category-actions')
 const fromComposer=!!anchor.closest('#composer')
 db.categories.forEach(({name,icon,tone},i)=>{
  const item=btn(icon,name,()=>{
   hideMenu();anchor.focus({preventScroll:true});select(i)
  },'category-tone tone-'+tone)
  item.append(el('span','',name))
  item.setAttribute('aria-pressed',String(i===current))
  grid.append(item)
 })
 function editCategory(create){
  hideMenu()
  categoryEditor(create?-1:current,i=>{
   if(create&&fromComposer){if(editing)editGroup=i;else group=i}else if(create)select(i)
   save();render()
   if(fromComposer)$('#composer textarea')?.focus()
  })
 }
 actions.append(btn('plus','新建分类',()=>editCategory(true),'',true),btn('settings-2','管理分类',()=>editCategory(false),'',true))
 if(filter){
  const all=btn('list-checks','全部',()=>{hideMenu();select(-1)},'category-tone tone-0 filter-all',true)
  all.setAttribute('aria-pressed',String(current===-1))
  actions.replaceChildren(all)
 }
 menu.replaceChildren(grid,...(chooseOnly?[]:[actions]))
 menu.hidden=false
 const r=anchor.getBoundingClientRect(),p=menu.offsetParent.getBoundingClientRect()
 const x=fromComposer?r.left-p.left-5:r.right-p.left-menu.offsetWidth
 const above=r.top-p.top>=p.bottom-r.bottom
 grid.style.maxHeight=Math.min(184,Math.max(54,(above?r.top-p.top:p.bottom-r.bottom)-80))+'px'
 menu.style.left=Math.max(12,Math.min(x,p.width-menu.offsetWidth-12))+'px'
 menu.style.top=Math.max(8,Math.min(p.height-menu.offsetHeight-8,(above?r.top-p.top-menu.offsetHeight-9:r.bottom-p.top+7)))+'px'
 menu.style.transformOrigin=(fromComposer?'left':'right')+(above?' bottom':' top')
 const options=[...menu.querySelectorAll('button')]
 function focus(i){
  const b=options[i]
  b.focus({preventScroll:true})
  if(b.parentElement!==grid)return
  if(b.offsetTop<grid.scrollTop)grid.scrollTop=b.offsetTop
  if(b.offsetTop+b.offsetHeight>grid.scrollTop+grid.clientHeight)grid.scrollTop=b.offsetTop+b.offsetHeight-grid.clientHeight
 }
 focus(current<0?(chooseOnly?0:options.length-1):current)
 menu.onkeydown=e=>{
  const i=options.indexOf(document.activeElement)
  const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:4,ArrowUp:-4,Tab:e.shiftKey?-1:1}[e.key]
  if(delta){e.preventDefault();focus((i+delta+options.length)%options.length)}
  if(e.key==='Escape'){e.stopPropagation();hideMenu();anchor.focus({preventScroll:true})}
 }
}
function categoryEditor(index,changed){
 const dlg=el('dialog','category-editor')
 const creating=index<0
 dlg.setAttribute('aria-label',creating?'新建分类':'管理分类')
 dlg.innerHTML=`<div class="cat-heading"><strong></strong></div>
 <div class="cat-content">
 <select aria-label="要修改的分类"></select>
 <div class="cat-name"><div class="cat-preview"></div><input aria-label="分类名称" maxlength="12" placeholder="分类名称" autocomplete="off"></div>
 <div class="cat-colors" role="group" aria-label="颜色"></div>
 <div class="cat-glyphs" role="group" aria-label="图标"></div>
 <div class="cat-error" role="status"></div></div>
 <div class="cat-buttons"></div>`
 const find=s=>dlg.querySelector(s)
 const list=find('select'),input=find('input'),preview=find('.cat-preview'),colors=find('.cat-colors'),glyphs=find('.cat-glyphs'),error=find('.cat-error')
 let value,confirming=false
 const close=()=>dlg.close()
 find('strong').textContent=creating?'新建分类':'管理分类'
 find('.cat-heading').append(btn('x','关闭分类设置',close))
 const del=btn('trash-2','删除分类',removeCategory,'danger',true)
 const submit=btn('check',creating?'创建并使用':'保存分类',commit,'cat-save',true)
 find('.cat-buttons').append(del,submit)
 db.categories.forEach((c,i)=>list.add(new Option(c.name,i)))
 list.hidden=creating
 list.onchange=()=>load(Number(list.value))
 function reset(){
  error.textContent='';confirming=false
  del.lastChild.textContent='删除分类'
 }
 function paint(){
  reset()
  preview.innerHTML=icons[value.icon]
  dlg.className='category-editor category-tone tone-'+value.tone
  for(const [i,b] of [...colors.children].entries())b.setAttribute('aria-pressed',String(i===value.tone))
  for(const [i,b] of [...glyphs.children].entries())b.setAttribute('aria-pressed',String(categoryGlyphs[i]===value.icon))
 }
 function load(i){
  index=i
  value=i<0?{name:'',icon:'heart',tone:5}:{...db.categories[i]}
  list.value=String(i)
  input.value=value.name
  del.hidden=i<4
  paint()
  glyphs.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'})
 }
 function removeCategory(){
  if(index<4)return
  if(!confirming){
   const n=db.tasks.filter(t=>t.g===index).length
   error.textContent=n?n+' 项任务将移至「'+db.categories[3].name+'」':'确认删除「'+db.categories[index].name+'」？'
   confirming=true;del.lastChild.textContent='确认删除';return
  }
  // Keep the four legacy positions stable.
  const remap=g=>g===index?3:g>index?g-1:g
  db.categories.splice(index,1)
  db.tasks.forEach(t=>t.g=remap(t.g))
  taskFilter=taskFilter===index?-1:remap(taskFilter)
  group=remap(group)
  if(editing)editGroup=remap(editGroup)
  close();changed(group)
 }
 function commit(){
  const name=input.value.trim()
  if(!name||db.categories.some((c,i)=>i!==index&&c.name.toLowerCase()===name.toLowerCase())){
   error.textContent=name?'这个分类名称已使用':'请填写分类名称';input.focus();return
  }
  const id=creating?db.categories.length:index
  db.categories[id]={...value,name}
  close();changed(id)
 }
 input.oninput=reset
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)commit()}
 toneLabels.forEach((name,i)=>colors.append(btn(null,name,()=>{value.tone=i;paint()},'category-tone tone-'+i)))
 categoryGlyphs.forEach((name,i)=>glyphs.append(btn(name,glyphLabels[i],()=>{value.icon=name;paint()},'')))
 dlg.onclose=()=>dlg.remove()
 dlg.oncancel=e=>e.stopPropagation()
 dlg.onpointerdown=e=>{
  const r=dlg.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }
 $('main').append(dlg)
 dlg.showModal()
 load(index);input.focus();input.select()
}


