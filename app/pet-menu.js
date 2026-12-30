function buildPetMenu({desktop=false,pin=false,busy=false,lock=false},choose){
 const menu=document.createElement('div')
 menu.className='pet-popup'
 menu.setAttribute('role','menu')
 menu.setAttribute('aria-label','桌宠快捷菜单')
 function item(id,name,icon,tone){
  const row=document.createElement('button')
  row.type='button'
  row.dataset.id=id
  row.setAttribute('role',id==='pin'?'menuitemcheckbox':'menuitem')
  row.setAttribute('aria-label',name)
  row.style.setProperty('--tone',tone)
  row.innerHTML=icons[icon]
  row.append(name)
  if(id==='pin'){
   row.setAttribute('aria-checked',String(pin))
   row.append(document.createElement('i'))
  }
  if(id==='voice')row.disabled=busy
  row.onclick=()=>choose(id)
  menu.append(row)
  return row
 }
 const divider=()=>menu.append(document.createElement('hr'))
 const open=item('expand','展开 Paperday','cat','#6085c1')
 open.insertAdjacentHTML('beforeend',icons['chevron-right'])

 const pair=document.createElement('div')
 pair.className='pet-pair'
 pair.append(item('pat','摸摸','heart','#d67388'),item('feed','投喂','cake','#b77b39'))
 menu.append(pair)
 divider()
 item('task','新建待办','circle-plus','#537fca')
 item('note','新建便签','sticky-note','#c58a38')
 item('calendar','查看日历','calendar-days','#429a88')
 item('voice','会议录音','audio-lines','#9871c4')
 divider()
 item('pets','更换宠物','paw-print','#cb8060')
 if(desktop){
  item('pin','窗口置顶','pin','#6389c3')
  if(lock)item('lock','立即锁定','lock-keyhole','#6389c3')
  item('hide','隐藏到托盘','panel-top-close','#7989a1')
  divider()
  item('quit','退出 Paperday','power','#c75858')
 }
 menu.onkeydown=e=>{
  if(e.key==='Escape'){e.stopPropagation();choose(null);return}
  if(!['ArrowUp','ArrowDown','Tab','Home','End'].includes(e.key))return
  e.preventDefault()
  const items=[...menu.querySelectorAll('button:enabled')]
  const i=items.indexOf(document.activeElement)
  const step=e.key==='ArrowUp'||e.shiftKey?-1:1
  items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+step+items.length)%items.length].focus()
 }
 return menu
}
if(window.choosePetItem){
 const q=new URLSearchParams(location.search)
 document.body.classList.toggle('night',q.get('dark')==='1')
 const menu=buildPetMenu({desktop:true,lock:q.get('lock')==='1',pin:q.get('pin')==='1',busy:q.get('busy')==='1'},window.choosePetItem)
 document.body.append(menu)
 menu.tabIndex=-1;menu.focus()
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))window.choosePetItem(null)})
 document.oncontextmenu=e=>e.preventDefault()
}
