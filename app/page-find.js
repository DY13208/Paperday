// Keep search decorations outside the editable document and its undo history.
const pageFind=(()=>{
 let active
 function current(){
  const studio=document.querySelector('#studio:not([hidden])')
  if(studio)return studio.querySelector('.review :is(.minutes-body,.meeting-tasks):not([hidden])')
  const sheet=document.activeElement.closest('.floating')||document.querySelector('.paper-window .floating')
  if(sheet)return sheet.matches('.rolled')?null:sheet.querySelector('.rich-body')
  return document.querySelector('.edit .rich-body')
 }
 function matches(root,word){
  if(!word)return []
  const hits=[],pattern=new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu')
  if(root.tagName==='TEXTAREA')return Array.from(root.value.matchAll(pattern),m=>m.index)
  const blocks=root.querySelectorAll('.rich-line>div,.minute-turn>div:last-child,.minute-intro,.minute-point,section>strong,td,th')
  for(const block of blocks.length?blocks:[root]){
   const text=block.textContent
   if(!pattern.test(text))continue
   pattern.lastIndex=0
   // One word may span multiple bold, italic or highlighted text nodes.
   const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT)
   let node=walker.nextNode(),base=0
   function locate(offset){
    while(node&&base+node.length<offset){base+=node.length;node=walker.nextNode()}
    return [node,offset-base]
   }
   for(const m of text.matchAll(pattern)){
    const range=new Range()
    range.setStart(...locate(m.index))
    range.setEnd(...locate(m.index+m[0].length))
    hits.push(range)
   }
  }
  return hits
 }
 function open(root,initial=''){
  if(!root||!root.isConnected)return
  if(active?.root===root&&!initial){active.focus();return}
  active?.close()
  const line=document.createElement('div')
  line.className='page-find'
  line.innerHTML=icons.search+'<input placeholder="在当前内容中查找" aria-label="页内查找"><small role="status"></small>'
  const input=line.querySelector('input'),status=line.querySelector('small')
  const draft=root.tagName==='TEXTAREA'
  let hits=[],index=0,timer
  function button(icon,name,action){
   const b=document.createElement('button')
   b.type='button';b.title=name;b.setAttribute('aria-label',name);b.innerHTML=icons[icon]
   b.onmousedown=e=>e.preventDefault()
   b.onclick=action;line.append(b)
   return b
  }
  const prev=button('chevron-up','上一个匹配',()=>move(-1)),next=button('chevron-down','下一个匹配',()=>move(1))
  button('x','关闭页内查找',close)
  function clear(){
   CSS.highlights?.delete('paper-hits')
   CSS.highlights?.delete('paper-current')
  }
  function close(){
   observer.disconnect();clearTimeout(timer);clear();line.remove();active=null
   root.removeEventListener('input',refresh)
  }
  function move(delta,scroll=true){
   if(!hits.length)return
   index=(index+delta+hits.length)%hits.length
   status.textContent=(index+1)+' / '+hits.length
   const hit=hits[index]
   if(draft){
    if(!scroll)return
    // Measure wrapped lines without changing the draft or interrupting IME input.
    const mirror=document.createElement('div'),style=getComputedStyle(root)
    for(const key of ['font','letterSpacing','padding','whiteSpace','overflowWrap','wordBreak','lineHeight','tabSize'])mirror.style[key]=style[key]
    Object.assign(mirror.style,{position:'fixed',visibility:'hidden',width:root.clientWidth+'px',left:'0',top:'0'})
    const marker=document.createElement('span')
    marker.textContent=input.value
    mirror.append(root.value.slice(0,hit),marker)
    document.body.append(mirror)
    root.scrollTop=marker.offsetTop-root.clientHeight/2
    mirror.remove()
    root.setSelectionRange(hit,hit+input.value.length)
    return
   }
   if(CSS.highlights){
    const main=new Highlight(hit)
    main.priority=1
    CSS.highlights.set('paper-current',main)
   }
   if(scroll){
    const box=root.getBoundingClientRect(),rect=hit.getBoundingClientRect()
    root.scrollTop+=rect.top-box.top-(root.clientHeight-rect.height)/2
   }
  }
  function scan(scroll){
   clearTimeout(timer);clear()
   hits=matches(root,input.value)
   index=scroll?0:Math.min(index,Math.max(0,hits.length-1))
   prev.disabled=next.disabled=!hits.length
   status.textContent=input.value?'0 / 0':''
   if(hits.length&&!draft&&CSS.highlights){
    const all=new Highlight()
    for(const range of hits)all.add(range)
    CSS.highlights.set('paper-hits',all)
   }
   move(0,scroll)
  }
  function refresh(){clearTimeout(timer);timer=setTimeout(()=>scan(false),100)}
  input.value=initial
  input.oninput=()=>scan(true)
  input.onkeydown=e=>{
   if(e.isComposing||e.key!=='Enter')return
   e.preventDefault();move(e.shiftKey?-1:1)
  }
  root.before(line)
  const observer=new MutationObserver(changes=>{
   if(!root.isConnected||root.closest('[hidden],.rolled'))return close()
   if(changes.some(c=>root.contains(c.target)&&c.type!=='attributes'))refresh()
  })
  observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden']})
  for(let p=root.parentElement;p;p=p.parentElement)observer.observe(p,{childList:true,attributes:true,attributeFilter:['hidden','class']})
  root.addEventListener('input',refresh)
  active={root,close,focus(){input.focus({preventScroll:true});input.select()},move}
  active.focus();scan(true)
 }
 document.addEventListener('keydown',e=>{
  if(e.isComposing||document.querySelector('dialog[open],#appearance:not([hidden]),#pet-panel:not([hidden]),.calendar-modal,.category-editor'))return
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
   const root=current()
   if(!root)return
   e.preventDefault();e.stopImmediatePropagation();open(root)
  }else if(active&&(e.key==='Escape'||e.key==='F3')){
   e.preventDefault();e.stopImmediatePropagation()
   if(e.key==='Escape')active.close()
   else active.move(e.shiftKey?-1:1)
  }
 },true)
 return {open,current}
})()
