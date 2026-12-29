const minutes=(()=>{
 const pad=n=>String(n).padStart(2,'0')
 function date(m){
  const d=new Date(m.created)
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'   '+pad(d.getHours())+':'+pad(d.getMinutes())+'  ·  '+({voice:'录音',screen:'录屏',camera:'录像'}[m.kind]||'会议')
 }
 function timeline(container,player,clock,save){
  let entries=[],rows=[],last=-1
  function sync(){
   const i=entries.findLastIndex(t=>t.ms<=player.currentTime*1000)
   if(last===i)return
   rows[last]?.classList.remove('now')
   rows[i]?.classList.add('now')
   last=i
  }
  player.addEventListener('timeupdate',sync)
  return m=>{
   entries=m.segments||[];last=-1
   const names=m.speakerNames??={}
   const label=id=>names[id]||'发言人 '+id
   function speakerTag(id){
    const tag=btn(null,'修改本场会议中的发言人名称',()=>{
     const input=el('input','speaker-name')
     input.maxLength=18;input.placeholder='发言人 '+id;input.value=names[id]||''
     input.setAttribute('aria-label','发言人 '+id+' 的名字')
     input.onkeydown=e=>{
      e.stopPropagation()
      if(e.isComposing)return
      if(e.key==='Enter'){e.preventDefault();input.blur()}
      if(e.key==='Escape'){input.value=names[id]||'';input.blur()}
     }
     input.onblur=()=>{
      input.replaceWith(tag)
      if(input.value.trim()===(names[id]||''))return
      names[id]=input.value.trim()
      for(const other of container.querySelectorAll('.speaker-tag'))other.textContent=label(other.dataset.voice)
      save(m).catch(()=>say('名字未保存，请检查存储空间'))
     }
     tag.replaceWith(input);input.focus();input.select()
    },'speaker-tag')
    tag.dataset.voice=id
    tag.style.setProperty('--voice','hsl('+((212+(id-1)*131)%360)+' 57% 55%)')
    tag.textContent=label(id)
    return tag
   }
   rows=entries.map((t,i)=>{
    const row=el('div','minute-turn')
    const seek=btn(null,'跳转至 '+clock(t.ms),()=>{
     player.currentTime=t.ms/1000
     player.play().catch(()=>say('请使用播放器继续播放'))
    },'minute-stamp')
    const head=el('div','minute-head')
    if(t.speaker)head.append(speakerTag(t.speaker))
    else seek.append(el('b','','片段 '+pad(i+1)))
    seek.append(el('span','',clock(t.ms)))
    head.append(seek)
    row.append(head,el('div','',t.text))
    return row
   })
   container.replaceChildren(...rows)
   if(!entries.length)container.textContent=m.transcript||''
   sync()
  }
 }
 function data(m,draft){
  const report=m.report||{}
  const tasks=(draft||m.confirmedTasks||'').split('\n').map(t=>t.trim()).filter(Boolean)
  return {title:report.title||m.name,intro:m.summary||'',conclusions:report.conclusions||[],topics:report.topics||[],table:report.table||[],tasks}
 }
 function render(node,m,draft){
  const d=data(m,draft)
  node.replaceChildren(el('div','minute-intro',d.intro))
  function block(name,lines,cls){
   if(!lines.length)return
   const box=el('section',cls)
   box.append(el('strong','',name))
   for(const text of lines)box.append(el('div','minute-point',text))
   node.append(box)
  }
  block('核心结论',d.conclusions,'minute-key')
  if(d.table.length){
   const table=el('table')
   d.table.forEach((row,i)=>{
    const tr=el('tr')
    for(const t of row)tr.append(el(i?'td':'th','',t))
    table.append(tr)
   })
   node.append(table)
  }
  d.topics.forEach((t,i)=>block(pad(i+1)+'   '+t.title,t.points,'minute-topic tone'+i%3))
  block('待办事项',d.tasks,'minute-todos')
 }
 function pages(m,draft){
  const d=data(m,draft),w=1080,work=document.createElement('canvas').getContext('2d')
  const font=(size,bold)=> (bold?'bold ':'')+size+'px "Microsoft YaHei UI","PingFang SC",sans-serif'
  const ink='#1e293a',muted='#697484',sections=[]
  function wrap(value,size,width,bold=false){
   work.font=font(size,bold)
   const out=[]
   for(const part of String(value).split('\n')){
    let line=''
    for(const c of part){
     if(work.measureText(line+c).width>width){out.push(line);line=''}
     line+=c
    }
    if(line)out.push(line)
   }
   return out
  }
  function add(h,draw){sections.push({h,draw})}
  function para(text,size=32,bold=false,color=ink){
   for(const line of wrap(text,size,944,bold))add(size+21,(g,y)=>write(g,line,68,y,size,color,bold))
   add(22,()=>{})
  }
  function write(g,t,x,y,size,color,bold=false){
   g.fillStyle=color;g.font=font(size,bold);g.textBaseline='top';g.fillText(t,x,y)
  }
  function rect(g,x,y,width,h,fill,r=0){
   g.fillStyle=fill;g.beginPath();g.roundRect(x,y,width,h,r);g.fill()
  }
  function card(title,items,col,bg,checks=false){
   if(!items.length)return
   const lines=items.flatMap(t=>wrap(t,30,830).map((s,i)=>[s,i===0]))
   for(let j=0;j<lines.length;j+=22){
    const set=lines.slice(j,j+22),heads=wrap(title,33,875,true),height=62+heads.length*48+set.length*48
    add(height+30,(g,y)=>{
     rect(g,68,y,944,height,bg,14)
     rect(g,68,y,944,4,col)
     heads.forEach((t,i)=>write(g,t,98,y+26+i*48,33,col,true))
     set.forEach(([text,start],i)=>{
      const yy=y+40+heads.length*48+i*48
      if(start){
       if(checks){g.strokeStyle=col;g.lineWidth=3;g.beginPath();g.arc(112,yy+16,10,0,Math.PI*2);g.stroke()}
       else rect(g,103,yy+12,10,10,col,5)
      }
      write(g,text,143,yy,30,ink)
     })
    })
   }
  }
  para(d.title,50,true)
  para(date(m)+'  ·  '+Math.floor(m.duration/60000)+' 分 '+Math.floor(m.duration/1000%60)+' 秒',25,false,muted)
  para(d.intro)
  card('核心结论',d.conclusions,'#977334','#fff9e8')
  if(d.table.length){
   const width=944/Math.max(1,...d.table.map(r=>r.length))
   d.table.forEach((row,i)=>{
    const cells=row.map(t=>wrap(t,27,width-28,!i))
    const n=Math.max(...cells.map(c=>c.length),1)
    for(let k=0;k<n;k+=25){
     const h=28+Math.min(n-k,25)*42
     add(h,(g,y)=>{
      rect(g,68,y,944,h,i?'#ffffff':'#f0f3f7')
      cells.forEach((c,x)=>c.slice(k,k+25).forEach((t,l)=>write(g,t,82+width*x,y+14+l*42,27,ink,!i)))
      rect(g,68,y+h-2,944,2,'#dee3e9')
     })
    }
   })
   add(32,()=>{})
  }
  const colors=[['#287e69','#edf9f5'],['#b66029','#fff5ed'],['#6b54a8','#f5f3ff']]
  d.topics.forEach((t,i)=>card(pad(i+1)+'   '+t.title,t.points,...colors[i%3]))
  card('待办事项',d.tasks,'#3f699f','#f0f5fc',true)
  const sheets=[]
  for(const part of sections){
   if(!sheets.length||sheets.at(-1).height+part.h>3900)sheets.push({height:0,parts:[]})
   const sheet=sheets.at(-1);sheet.parts.push(part);sheet.height+=part.h
  }
  return sheets.map(({height,parts},i)=>()=>{
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=height+236
   const g=canvas.getContext('2d')
   rect(g,0,0,w,canvas.height,'white')
   rect(g,0,0,w,12,'#4b709f')
   write(g,'Paperday   /   会议纪要',68,54,30,'#416797',true)
   write(g,pad(i+1)+'   /   '+pad(sheets.length),855,58,25,muted)
   rect(g,68,114,944,2,'#e7ebef')
   let y=156
   for(const part of parts){part.draw(g,y);y+=part.h}
   write(g,'AI 整理   ·   请以原始录音为准',68,y+5,23,muted)
   return canvas
  })
 }
 function preview(m,draft){
  const dialog=el('dialog','minute-preview'),main=el('div','poster-scroll')
  const header=el('div','record-tools'),actions=el('div','record-tools')
  const sheets=pages(m,draft),label=el('span','grow')
  let index=0,canvas
  function draw(i){
   index=i;canvas=sheets[i]();main.replaceChildren(canvas);main.scrollTop=0
   label.textContent='总结图'+(sheets.length>1?'  '+(i+1)+' / '+sheets.length:'')
   prev.disabled=!i;next.disabled=i===sheets.length-1
  }
  const prev=btn('chevron-left','上一页',()=>draw(index-1)),next=btn('chevron-right','下一页',()=>draw(index+1))
  header.append(label)
  if(sheets.length>1)header.append(prev,next)
  header.append(btn('x','关闭总结图',()=>dialog.close()))
  const save=btn('download',sheets.length>1?'保存本页 PNG':'保存 PNG',()=>{
   save.disabled=true
   canvas.toBlob(async blob=>{
    try{
     if(!blob)throw Error()
     actions.firstChild.textContent=await window.desktop.saveMinutes(new Uint8Array(await blob.arrayBuffer()))
    }catch{actions.firstChild.textContent='保存失败，请重试'}
    finally{save.disabled=false}
   })
  },'rec-primary',true)
  actions.append(el('small','','仅在本机生成'),save)
  dialog.append(header,main,actions);dialog.onclose=()=>dialog.remove()
  document.body.append(dialog);draw(0);dialog.showModal()
 }
 return {timeline,render,preview,date}
})()
