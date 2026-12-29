// Keep only the current result order and local object references while navigating.
// A new query always reads current records, including edits made after the jump.
async function showFinderResult(state){
 const {rows,at,word}=state,r=rows[at],t=r.item
 if(r.type===3&&meeting.busy())return say('请先结束录制或等待保存完成')
 if(r.type!==3&&!(r.type===1?db.tasks:db.notes).includes(t))return openFinder(word,state)
 document.querySelector('.finder-route')?.remove()
 const route=el('div','finder-route')
 const back=btn('arrow-left','返回搜索结果',()=>openFinder(word,state),'route-back')
 back.append(el('span','','搜索结果'+(word.trim()?' · '+word.trim():'')))
 const step=delta=>{
  const next=at+delta
  if(next>=0&&next<rows.length)showFinderResult({...state,at:next,limit:Math.max(state.limit,next+1)})
 }
 const prev=btn('chevron-left','上一条结果',()=>step(-1)),next=btn('chevron-right','下一条结果',()=>step(1))
 prev.disabled=at===0;next.disabled=at===rows.length-1
 route.append(back)
 if(rows.length>1)route.append(el('small','',(at+1)+' / '+rows.length+' 条'),prev,next)
 route.append(btn('x','结束结果浏览',()=>route.remove()))
 if(r.type===3){
  await meeting.open(t,false,r.view)
  const pane=$('.studio-pane.review')
  if(!pane)return
  pane.before(route)
  const root=pageFind.current()
  if(r.view!==undefined&&root?.closest('.review'))pageFind.open(root,r.match)
  return
 }
 if(!$('#studio').hidden)meeting.closePanel()
 if(r.type===2){
  go(3);openNote(t);bar.after(route)
  if(r.field===1)pageFind.open(article.querySelector('.rich-body'),r.match)
  return
 }
 if(t.s===0&&taskFilter!==t.g)taskFilter=-1
 taskBoard.reveal(t);go(t.s);bar.after(route)
 const node=[...article.querySelectorAll('.task-unit')].find(n=>n.task===t)
 const child=node?.querySelectorAll('.child-task')[r.field-1]
 const target=child||node
 target?.scrollIntoView({block:'center'})
 const focus=child||node?.querySelector('.grow')
 focus?.focus({preventScroll:true})
 if(!ribbonReduce.matches)target?.animate([{background:'#709bde45'},{background:'transparent'}],1500)
}
// Word order is flexible. Quoted phrases stay together, including their spaces.
function finderTerms(value){
 const tokens=value.match(/"[^"]+"|“[^”]+”|\S+/gu)||[]
 return [...new Set(tokens.map(t=>t.replace(/^"(.+)"$|^“(.+)”$/u,'$1$2').trim().toLowerCase()).filter(Boolean))]
}
function openFinder(initial='',resume=null){
 if($('dialog[open]'))return
 hideMenu()
 const panel=el('dialog','finder'),head=el('div','finder-head'),input=el('input','grow')
 panel.setAttribute('aria-label','全局搜索')
 input.placeholder='搜索全部内容，空格分隔关键词'
 input.setAttribute('aria-label','搜索全部内容')
 input.value=initial
 head.innerHTML=icons.search
 head.append(input,btn('x','关闭搜索',()=>panel.close()))
 const filters=el('div','finder-tabs'),list=el('div','finder-list'),status=el('small','finder-status')
 status.setAttribute('role','status')
 const facets=el('div','finder-facets'),options=el('div','finder-options')
 panel.append(head,filters,facets,options,list,status)
 let selections={...resume?.selections},expanded=''
 let today,tomorrow
 const dates=['今天','明天','已逾期','未安排']
 const groups=[{}, {状态:labels.slice(0,3),分类:db.categories.map(c=>c.name),日期:dates},
  {收藏:['已收藏','未收藏'],位置:['桌面便签','未贴到桌面']},
  {类型:['录音','录屏','摄像头视频'],日期:['今天','近七天','近三十天']}]
 function accepted(item){
  const {状态,分类,日期,收藏,位置,类型}=selections
  if(scope===1){
   if(状态!=null&&item.s!==状态||分类!=null&&item.g!==分类)return false
   if(日期!=null)return [item.day===today,item.day===dayKey(tomorrow),item.s!==2&&item.day&&item.day<today,!item.day][日期]
  }
  if(scope===2)return (收藏==null||!!item.star===(收藏===0))&&(位置==null||!!item.desk===(位置===0))
  if(scope===3){
   if(类型!=null&&item.kind!==['voice','screen','camera'][类型])return false
   if(日期!=null){
    const start=localDay(today)
    start.setDate(start.getDate()-[0,6,29][日期])
    const created=dayKey(new Date(item.created))
    return created>=dayKey(start)&&created<=today
   }
  }
  return true
 }
 function showFacets(){
  facets.replaceChildren();options.replaceChildren()
  const group=groups[scope]
  for(const [name,values] of Object.entries(group)){
   const selected=selections[name]
   const trigger=btn('chevron-down','筛选'+name,()=>{
    expanded=expanded===name?'':name;showFacets()
    if(expanded)options.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
    else input.focus()
   },'facet')
   trigger.prepend(el('span','',values[selected]??name))
   trigger.setAttribute('aria-expanded',String(expanded===name))
   trigger.setAttribute('aria-pressed',String(selected!=null))
   facets.append(trigger)
   if(expanded!==name)continue
   for(const [i,label] of ['全部'+name,...values].entries()){
    const choice=btn(i&&name==='分类'?db.categories[i-1].icon:null,label,()=>{
     if(i)selections[name]=i-1
     else delete selections[name]
     expanded='';showFacets();refresh();input.focus()
    },'',true)
    choice.setAttribute('aria-pressed',String(i===(selected??-1)+1))
    options.append(choice)
   }
  }
  if(Object.keys(selections).length)facets.append(btn('rotate-ccw','重置筛选',()=>{
   selections={};expanded='';showFacets();refresh();input.focus()
  },'clear-facets'))
 }
 panel.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&expanded&&!e.isComposing){
   e.preventDefault();e.stopPropagation();expanded='';showFacets();input.focus()
  }
 })
 input.onfocus=()=>{if(expanded){expanded='';showFacets()}}
 $('main').append(panel)
 let scope=resume?.scope??0,records=[],pending=true,failed=false,index=0,limit=resume?.limit??40,timer
 const types=['全部','待办','便签','会议']
 types.forEach((name,i)=>filters.append(btn(null,name,()=>{if(scope!==i)selections={};scope=i;expanded='';showFacets();input.focus();refresh()},'',true)))
 function choose(i){
  list.children[index]?.classList.remove('chosen')
  index=i
  const active=list.children[i]
  active?.classList.add('chosen')
  active?.scrollIntoView({block:'nearest'})
 }
 function jump(at,hits){
  if(timer){clearTimeout(timer);timer=null;refresh();return}
  if(hits[at].type===3&&meeting.busy()){status.textContent='请先结束当前录制或等待处理完成';return}
  const rows=hits.map(({type,item,view,field,match})=>({type,item:type===3?item.id:item,view,field,match}))
  const state={rows,at,word:input.value,selections:{...selections},scope,limit,scroll:list.scrollTop}
  panel.close()
  showFinderResult(state)
 }
 function draw(){
  if(timer){index=0;limit=40;list.scrollTop=0}
  clearTimeout(timer);timer=null
  today=dayKey(new Date())
  tomorrow=localDay(today);tomorrow.setDate(tomorrow.getDate()+1)
  const terms=finderTerms(input.value),term=terms.join(" "),hits=[],counts=[0,0,0,0]
  function add(type,item,title,meta,fields){
   const values=[title,...fields,meta]
   const lower=values.map(v=>v?.toLowerCase()||'')
   if(!terms.every(q=>lower.some(s=>s.includes(q))))return
   counts[0]++
   if(scope===type&&!accepted(item))return
   counts[type]++
   if(scope&&scope!==type)return
   let i=lower.findIndex(s=>s.includes(term))
   if(i<0)i=lower.findIndex(s=>terms.every(q=>s.includes(q)))
   if(i<0)i=lower.findIndex((s,j)=>j>0&&terms.some(q=>s.includes(q)))
   if(i<0)i=0
   const token=lower[i].includes(term)?term:terms.find(q=>lower[i].includes(q))
   const offset=lower[i].indexOf(token)
   const match=values[i].slice(offset,offset+token.length)
   const detail=i>0?values[i]:type===1?'':fields.find(Boolean)||''
   const view=type===3?[undefined,2,1,0][i]:undefined
   hits.push({type,item,title,meta,detail,view,match,field:i,rank:i?2:title.toLowerCase().startsWith(term)?0:1})
  }
  for(const t of db.tasks)add(1,t,t.text,[labels[t.s],db.categories[t.g]?.name,t.day].filter(Boolean).join(' · '),(t.subtasks||[]).map(c=>c.text))
  for(const n of db.notes)add(2,n,n.title||'无标题','便签'+(n.star?' · 已收藏':''),[n.text])
  for(const m of records){
   const report=m.report
   const summary=[m.summary,...report?.conclusions||[],...report?.table?.flat()||[],...report?.topics?.flatMap(t=>[t.title,...t.points])||[]].filter(Boolean).join('\n')
   add(3,m,report?.title||m.name,report?.title?'会议 · '+m.name:'会议',[summary,m.transcript,m.draft])
  }
  if(term)hits.sort((a,b)=>a.rank-b.rank)
  Array.from(filters.children).forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(scope===i))
   b.replaceChildren(types[i],el('small','',String(counts[i])))
  })
  function snippet(s,tag){
   const node=el(tag),lower=s.toLowerCase()
   const offsets=terms.map(q=>lower.indexOf(q)).filter(n=>n>=0)
   if(!offsets.length){node.textContent=s.slice(0,90);return node}
   const at=Math.min(...offsets),start=at>15?at-9:0,end=start+90
   if(start)node.append('…')
   let pos=start,plain=start
   while(pos<Math.min(end,s.length)){
    const found=terms.find(q=>lower.startsWith(q,pos))
    if(!found){pos++;continue}
    node.append(s.slice(plain,pos),el('mark','',s.slice(pos,pos+found.length)))
    pos+=found.length;plain=pos
   }
   node.append(s.slice(plain,end))
   return node
  }
  list.replaceChildren()
  if(resume&&pending){status.textContent='正在恢复搜索结果…';return}
  for(const [at,r] of hits.slice(0,limit).entries()){
   const button=btn(['','list-checks','sticky-note','headphones'][r.type],r.title,()=>jump(at,hits),'finder-item kind-'+r.type)
   const block=el('span','grow')
   block.append(snippet(r.title,'strong'),snippet(r.detail&&r.meta!==r.detail?r.meta+' · '+r.detail:r.meta,'small'))
   button.append(block)
   button.onmousemove=e=>{
    if(!e.movementX&&!e.movementY)return
    if(button.classList.contains('chosen'))return
    list.children[index]?.classList.remove('chosen')
    index=Array.prototype.indexOf.call(list.children,button)
    button.classList.add('chosen')
   }
   list.append(button)
  }
  if(hits.length>limit)list.append(btn(null,'显示更多',()=>{const from=limit;limit+=40;draw();choose(from);input.focus()},'finder-more',true))
  if(!hits.length)list.append(el('p','',pending?'正在搜索…':'没有匹配的内容'))
  status.textContent=failed?'会议记录读取失败，其他内容仍可搜索':pending?'正在读取会议记录…':'↑ ↓ 选择　 Enter 打开　 Esc 关闭'
  if(resume){
   const saved=resume.rows[resume.at]
   const found=hits.findIndex(r=>r.type===saved.type&&(r.type===3?r.item.id:r.item)===saved.item)
   index=found<0?resume.at:found
   if(index>=limit&&index<hits.length){limit=index+1;draw();return}
   list.scrollTop=resume.scroll
   resume=null
  }
  if(hits.length)choose(Math.min(index,limit-1,hits.length-1))
 }
 function refresh(){resume=null;index=0;limit=40;list.scrollTop=0;draw()}
 input.oninput=()=>{resume=null;clearTimeout(timer);timer=setTimeout(()=>{timer=null;refresh()},70)}
 input.onkeydown=e=>{
  if(e.isComposing)return
  if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return
  e.preventDefault()
  if(timer){clearTimeout(timer);timer=null;refresh()}
  if(e.key==='Enter')list.children[index]?.click()
  else choose(Math.max(0,Math.min(list.children.length-1,index+(e.key==='ArrowDown'?1:-1))))
 }
 panel.onclose=()=>{clearTimeout(timer);panel.remove()}
 panel.onclick=e=>{if(e.target===panel&&!panel.matches(':hover'))panel.close()}
 showFacets();panel.showModal();input.focus();input.select();draw()
 meeting.searchRecords().then(data=>{records=data}).catch(()=>{failed=true}).finally(()=>{pending=false;if(panel.open)draw()})
}
toolItems.push(btn('search','全局搜索',()=>openFinder(),'',true))
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||e.isComposing||e.altKey||e.shiftKey)return
 if($('dialog[open],.category-editor,.calendar-modal')||(!$('#studio').hidden&&!$('.studio-pane.review'))||!$('#appearance').hidden||!$('#pet-panel').hidden)return
 e.preventDefault();openFinder(query)
},true)

