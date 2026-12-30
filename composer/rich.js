import {Schema,Slice,Fragment} from 'prosemirror-model'
import {EditorState,TextSelection} from 'prosemirror-state'
import {EditorView} from 'prosemirror-view'
import {history,undo,redo} from 'prosemirror-history'
import {keymap} from 'prosemirror-keymap'
import {baseKeymap,toggleMark} from 'prosemirror-commands'

// Only local, raster image IDs are allowed in a document. No stored HTML.
let connection
function storage(){
 return connection??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('paperday-images',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('images')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>{connection=null;reject(req.error)}
 })
}
async function imageData(id,value){
 const db=await storage()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('images',value?'readwrite':'readonly'),table=tx.objectStore('images')
  const req=value?table.put(window.privateData.encode('images',id,value),id):table.get(id)
  tx.oncomplete=()=>{try{resolve(value?req.result:window.privateData.decode('images',id,req.result))}catch(e){reject(e)}}
  tx.onabort=()=>reject(tx.error)
 })
}
const imageId=v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)
const raster=v=>typeof v==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/]+=*$/.test(v)
export function imageIds(notes){
 return [...new Set(notes.flatMap(n=>n.rich?.content?.filter(b=>b.type==='image').map(b=>b.attrs.id)||[]))]
}
export async function exportImages(ids){
 const images={}
 for(const id of ids){
  const value=await imageData(id)
  if(!value)throw Error('缺少图片')
  images[id]=value
 }
 return images
}
export async function importImages(data){
 const ids=imageIds(data.notes),mapped=new Map()
 for(const id of ids){
  const src=data.images?.[id]
  const existing=await imageData(id)
  if(!raster(src)&&!existing)throw Error('缺少图片')
  if(!src||existing===src)continue
  if(!raster(src))throw Error('图片不受支持')
  const key=existing?crypto.randomUUID():id
  await imageData(key,src);mapped.set(id,key)
 }
 for(const n of data.notes)for(const b of n.rich?.content||[])if(b.type==='image'&&mapped.has(b.attrs.id))b.attrs.id=mapped.get(b.attrs.id)
}
const schema=new Schema({
 nodes:{
  doc:{content:'block+'},
  paragraph:{group:'block',content:'text*',attrs:{checked:{default:null}},toDOM:()=>['p',0],parseDOM:[{tag:'p'}]},
  image:{group:'block',atom:true,attrs:{id:{}},toDOM:()=>['div','[图片]']},
  text:{group:'inline'}
 },
 marks:Object.fromEntries([['bold','strong'],['italic','em'],['strike','s'],['highlight','mark']].map(([name,tag])=>[name,{parseDOM:[{tag}],toDOM:()=>[tag,0]}]))
})
export function valid(n){
 if(!n.rich)return true
 try{
  const doc=schema.nodeFromJSON(n.rich)
  doc.check()
  return doc.type===schema.nodes.doc&&n.rich.content.every(b=>b.type==='image'?imageId(b.attrs.id):b.attrs?.checked==null||typeof b.attrs.checked==='boolean')
 }catch{return false}
}
function documentFor(n){
 if(n.rich&&valid(n))return schema.nodeFromJSON(n.rich)
 return schema.node('doc',null,n.text.split('\n').map(s=>schema.node('paragraph',null,s?[schema.text(s)]:[])))
}
function plain(doc){
 const lines=[]
 doc.forEach(n=>lines.push(n.type===schema.nodes.image?'[图片]':(n.attrs.checked==null?'':n.attrs.checked?'☑ ':'☐ ')+n.textContent))
 return lines.join('\n')
}
function paragraph(node,view,pos){
 const dom=document.createElement('div'),contentDOM=document.createElement('div')
 dom.className='rich-line'
 if(node.attrs.checked!=null){
  const c=document.createElement('input')
  c.type='checkbox';c.checked=node.attrs.checked;c.contentEditable='false'
  c.setAttribute('aria-label','勾选清单项')
  c.onchange=()=>view.dispatch(view.state.tr.setNodeMarkup(pos(),null,{checked:c.checked}))
  dom.append(c)
 }
 dom.append(contentDOM)
 return {dom,contentDOM,stopEvent:e=>e.target.tagName==='INPUT'}
}
function image(node,view,pos){
 const dom=document.createElement('div'),img=document.createElement('img'),remove=document.createElement('button')
 dom.className='rich-image'
 img.alt='便签图片';remove.type='button';remove.title='移除图片';remove.innerHTML=icons.x
 remove.onclick=()=>view.dispatch(view.state.tr.delete(pos(),pos()+1))
 dom.append(img,remove)
 imageData(node.attrs.id).then(src=>{if(src)img.src=src;else img.alt='图片缺失'}).catch(()=>img.alt='图片加载失败')
 return {dom,stopEvent:e=>remove.contains(e.target)}
}
function check(state,dispatch){
 const tr=state.tr,{from,to}=state.selection
 const enabled=state.selection.$from.parent.attrs.checked==null
 state.doc.nodesBetween(from,to,(node,pos)=>{
  if(node.type===schema.nodes.paragraph)tr.setNodeMarkup(pos,null,{checked:enabled?false:null})
 })
 dispatch(tr);return true
}
function enter(state,dispatch){
 const {selection:s}=state
 if(s.$from.parent.attrs.checked==null||!s.empty)return false
 if(!s.$from.parent.content.size)return check(state,dispatch)
 dispatch(state.tr.split(s.from,1,[{type:schema.nodes.paragraph,attrs:{checked:false}}]).scrollIntoView());return true
}
const shortcuts={'Mod-z':undo,'Mod-y':redo,'Mod-Shift-z':redo,'Mod-b':toggleMark(schema.marks.bold),'Mod-i':toggleMark(schema.marks.italic),'Mod-Shift-7':check,Enter:enter}
const plugins=[history(),keymap(shortcuts),keymap(baseKeymap)]
export function mount(card,n,change,convert){
 const box=document.createElement('div'),bar=document.createElement('div'),status=document.createElement('span')
 box.className='rich-body';bar.className='rich-tools';bar.contentEditable='false';status.className='rich-feedback';status.hidden=true
 card.append(box,bar,status)
 let timer
 function feedback(text){
  status.hidden=false;status.textContent=text
  clearTimeout(timer);timer=setTimeout(()=>status.hidden=true,2600)
 }
 async function insert(file){
  try{
   if(!file||!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>16*1024*1024)throw Error()
   const value=await new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)
   })
   const id=crypto.randomUUID()
   await imageData(id,value)
   if(!card.isConnected)return
   const tr=view.state.tr.replaceSelectionWith(schema.node('image',{id}))
   if(tr.doc.lastChild.type===schema.nodes.image)tr.insert(tr.doc.content.size,schema.node('paragraph'))
   view.dispatch(tr.scrollIntoView());view.focus()
  }catch{feedback('请检查空间，或选择 16 MB 内的图片')}
 }
 const stateFor=note=>EditorState.create({doc:documentFor(note),plugins})
 const view=new EditorView(box,{
  state:stateFor(n),attributes:{role:'textbox','aria-label':'便签正文','aria-multiline':'true'},
  nodeViews:{paragraph,image},
  handlePaste(v,e){
   const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'))
   if(file){insert(file);return true}
   const text=e.clipboardData.getData('text/plain')
   if(text){
    const nodes=text.split(/\r?\n/).map(t=>schema.node('paragraph',null,t?[schema.text(t)]:[]))
    v.dispatch(v.state.tr.replaceSelection(new Slice(Fragment.from(nodes),1,1)).scrollIntoView())
   }
   return true
  },
  handleDrop(v,e){
   if(e.dataTransfer.files.length)insert(e.dataTransfer.files[0])
   return true
  },
  dispatchTransaction(tr){
   view.updateState(view.state.apply(tr))
   sync()
   if(tr.docChanged)change({text:plain(view.state.doc),rich:view.state.doc.toJSON()})
  }
 })
 const actions=[]
 function button(icon,label,fn,active){
  const b=document.createElement('button')
  b.type='button';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icons[icon]
  b.onmousedown=e=>e.preventDefault()
  b.onclick=fn;bar.append(b)
  if(active)actions.push([b,active])
  return b
 }
 function sync(){
  const s=view.state
  box.classList.toggle('blank',s.doc.childCount===1&&!s.doc.firstChild.content.size&&s.doc.firstChild.type===schema.nodes.paragraph&&s.doc.firstChild.attrs.checked==null)
  for(const [b,test] of actions)b.setAttribute('aria-pressed',!!test(s))
 }
 const run=cmd=>()=>{view.focus();cmd(view.state,view.dispatch)}
 for(const [name,label,icon] of [['bold','加粗','bold'],['italic','斜体','italic'],['strike','删除线','strikethrough'],['highlight','高亮','highlighter']]){
  const mark=schema.marks[name]
  button(icon,label,run(toggleMark(mark)),s=>s.selection.empty?mark.isInSet(s.storedMarks||s.selection.$from.marks()):s.doc.rangeHasMark(s.selection.from,s.selection.to,mark))
 }
 button('list-checks','复选清单',run(check),s=>s.selection.$from.parent.attrs.checked!=null)
 button('image-plus','插入图片',()=>{
  const input=document.createElement('input')
  input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif'
  input.onchange=()=>insert(input.files[0]);input.click()
 })
 const transfer=button('circle-plus','转为待办',()=>{
  if(!plain(view.state.doc).trim()&&!card.querySelector('.line input').value.trim())return feedback('先写点内容吧')
  convert()
 })
 transfer.className='note-transfer'
 sync()
 const observer=new MutationObserver(()=>{if(!card.isConnected){observer.disconnect();view.destroy()}})
 observer.observe(document.body,{subtree:true,childList:true})
 return {focus:()=>view.focus(),feedback,update(data){
  const next=documentFor(data)
  if(!next.eq(view.state.doc)){view.updateState(stateFor(data));sync()}
 }}
}
