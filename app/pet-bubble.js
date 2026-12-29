;(()=>{
 const api=window.petBubble,card=document.getElementById('card')
 const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n}
 const button=(cls,txt,fn,label)=>{const b=node('button',cls,txt);b.type='button';b.onclick=fn;if(label)b.setAttribute('aria-label',label);return b}
 function place(p){
  document.body.dataset.side=p.side||'corner'
  document.body.style.setProperty('--anchor',(p.anchor||0)+'px')
 }
 function speech(d){
  const row=node('div','speech')
  row.append(node('span','ico',d.tag||'💬'))
  const body=node('div')
  if(d.title)body.append(node('small','',d.title))
  body.append(document.createTextNode(d.text))
  row.append(body)
  card.append(row)
  card.onclick=()=>api.action('dismiss')
 }
 function reminder(d){
  const head=node('div','head')
  head.append(node('span','','🔔'),node('span','grow',d.text||'待办提醒'),button('x','×',()=>api.action('dismiss'),'关闭'))
  const meta=node('div','meta')
  if(d.tag)meta.append(node('span','tag'+(d.overdue?' late':''),d.tag))
  if(d.meta)meta.append(node('span','',d.meta))
  if(d.more>0)meta.append(node('span','','· 还有 '+d.more+' 项'))
  const actions=node('div','actions')
  actions.append(button('btn primary','✓ 完成',()=>api.action('done')),button('btn','⏰ 稍后 15 分钟',()=>api.action('later')),button('btn','× 关闭',()=>api.action('dismiss')))
  card.append(head,node('div','title',d.title),meta,actions)
 }
 function dock(d){
  const head=node('div','head')
  head.append(node('span','grow','投喂零食'),button('x','×',()=>api.action('dismiss'),'关闭'))
  const top=node('div','dock-top'),target=node('div','target')
  target.title='把零食拖到这里'
  if(d.avatar){const img=node('img');img.src=d.avatar;img.alt='';img.draggable=false;target.append(img)}else target.textContent='🐾'
  const stats=node('div','stats')
  stats.append(node('strong','',d.name||'我的宠物'),node('span','','💗 心情 '+Math.round(d.mood)+'   🍡 饱腹 '+Math.round(d.satiety)),node('span','','拖动零食喂给它，或直接点一下'))
  top.append(target,stats)
  const snacks=node('div','snacks')
  for(const s of d.snacks||[]){
   const b=button('snack','',e=>{if(e.detail===0)api.action('feed',s.id)},'投喂'+s.name)
   b.append(node('b','',s.icon),node('span','',s.name))
   b.onpointerdown=e=>{
    if(e.button!==0)return
    b.setPointerCapture(e.pointerId)
    const x0=e.clientX,y0=e.clientY
    let ghost=null,last=0
    const over=ev=>{const r=target.getBoundingClientRect();return ev.clientX>=r.left&&ev.clientX<=r.right&&ev.clientY>=r.top&&ev.clientY<=r.bottom}
    b.onpointermove=ev=>{
     if(!ghost&&Math.hypot(ev.clientX-x0,ev.clientY-y0)<5)return
     if(!ghost){ghost=node('div','ghost',s.icon);document.body.append(ghost);api.action('drag',true)}
     ghost.style.left=ev.clientX+'px';ghost.style.top=ev.clientY+'px'
     target.classList.toggle('over',over(ev))
     if(Date.now()-last>80){last=Date.now();api.action('dragover')}
    }
    const end=ev=>{
     b.onpointermove=b.onpointerup=b.onpointercancel=null
     target.classList.remove('over')
     const dragged=!!ghost;ghost?.remove()
     if(ev.type==='pointercancel'){if(dragged)api.action('drag',false);return}
     if(!dragged||over(ev)){if(dragged)api.action('drag',false);api.action('feed',s.id)}
     else api.action('drop',s.id)
    }
    b.onpointerup=b.onpointercancel=end
   }
   snacks.append(b)
  }
  const hint=node('div','hint')
  hint.append(node('span','','也可以直接拖到桌宠身上'),button('btn','摸摸头',()=>api.action('pet')))
  card.append(head,top,snacks,hint)
 }
 api.onShow(d=>{
  document.body.classList.toggle('night',!!d.dark)
  place(d)
  card.replaceChildren();card.onclick=null
  card.dataset.mode=d.mode;card.dataset.tone=d.tone||''
  card.setAttribute('role',d.mode==='speech'?'status':'dialog')
  card.style.animation='none';void card.offsetWidth;card.style.animation=''
  ;({speech,reminder,dock}[d.mode]||speech)(d)
  api.size(card.offsetHeight+20)
  if(d.mode==='dock')card.querySelector('.snack')?.focus({preventScroll:true})
 })
 api.onPlace(place)
 document.addEventListener('keydown',e=>{if(e.key==='Escape')api.action('dismiss')})
 document.oncontextmenu=e=>e.preventDefault()
 api.ready()
})()
