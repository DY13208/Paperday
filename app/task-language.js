// Local civil time, with Monday as the first day of the week.
const TaskLanguage=(()=>{
 const pad=n=>String(n).padStart(2,'0')
 const key=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
 const clock=d=>pad(d.getHours())+':'+pad(d.getMinutes())
 const digit=s=>'零一二三四五六七八九'.indexOf(s)
 function num(s){
  if(!s)return 0
  if(/^\d+$/.test(s))return Number(s)
  s=s.replace('两','二').replace('〇','零')
  if(s.includes('十')){
   const [a,b]=s.split('十')
   if(a.length>1||b.length>1||s.indexOf('十')!==s.lastIndexOf('十'))return NaN
   return (a?digit(a):1)*10+(b?digit(b):0)
  }
  return Number([...s].map(digit).join(''))
 }
 function parse(raw,now=new Date()){
  let rest=raw.trim()
  if(!rest||rest.includes('\n'))return null
  const take=re=>{
   const m=rest.match(re)
   if(m)rest=rest.slice(m[0].length).trimStart()
   return m
  }
  take(/^(?:请)?提醒我\s*/)
  const rel=take(/^(\d{1,4}|[零一二两三四五六七八九十]{1,3}|半)\s*(分钟|小时|天)后/)
  const d=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12)
  let repeat,time,step=0,monthDay
  const add=n=>d.setDate(d.getDate()+n)
  const weekly=take(/^(每|下下|下|本|这)?(?:周|星期|礼拜)\s*([一二三四五六日天1-7])/)
  const monthly=!weekly&&take(/^每(?:个)?月\s*(\d{1,2}|[一二三四五六七八九十]{1,3})[日号]/)
  const cycle=!weekly&&!monthly&&take(/^(每个工作日|每工作日|工作日|每天|每日)/)
  const date=!weekly&&!monthly&&!cycle&&!rel&&take(/^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]/)
  const offset=!date&&!weekly&&!monthly&&!cycle&&!rel&&take(/^(大后天|后天|明天|今天|今日|明日|明(?=[早晚])|今(?=[早晚]))/)
  if(rel&&(weekly||cycle||monthly))return null
  if(rel){
   const n=rel[1]==='半'?.5:num(rel[1])
   if(!(n>0)||n===.5&&rel[2]!=='小时')return null
   if(rel[2]==='天')add(n)
   else{
    const at=new Date(now.getTime()+n*(rel[2]==='小时'?3600000:60000))
    d.setFullYear(at.getFullYear(),at.getMonth(),at.getDate())
    time=clock(at)
   }
  }else if(weekly){
   const target=Number(weekly[2])||'一二三四五六日'.indexOf(weekly[2].replace('天','日'))+1
   const delta=target-(d.getDay()||7)
   if(weekly[1]==='每')repeat='weekly'
   if(['下','下下','本','这'].includes(weekly[1]))add(delta+({下:7,下下:14,本:0,这:0})[weekly[1]])
   else{add((delta+7)%7);step=7}
  }else if(monthly){
   monthDay=num(monthly[1])
   if(!(monthDay>=1&&monthDay<=31))return null
   repeat='monthly'
   d.setDate(Math.min(monthDay,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
  }else if(cycle){
   repeat=cycle[1].includes('工作')?'weekday':'daily'
   step=1
  }else if(date){
   const m=Number(date[2]),day=Number(date[3])
   d.setFullYear(Number(date[1])||now.getFullYear(),m-1,day)
   if(!date[1]&&key(d)<key(now))d.setFullYear(d.getFullYear()+1)
   if(d.getMonth()!==m-1||d.getDate()!==day||d.getFullYear()<1000)return null
  }else if(offset)add(offset[1]==='大后天'?3:offset[1]==='后天'?2:offset[1][0]==='明'?1:0)
  const part=take(/^(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|早|晚)/)
  const t=take(/^(\d{1,2}|[零〇一二两三四五六七八九十]{1,3})\s*(?:[:：](\d{2})(?!\d)|[点时](?:钟|整(?=提醒我|，|\s)|半|一刻|三刻|(?:\d{1,2}|[零〇一二三四五六七八九十]{1,3})分?)?)/)
  if(t){
   if(time||/^(?:[\d:：秒刻~～\-]|[至到]\s*(?:\d|上午|下午|晚上|[一二三四五六七八九十]))/.test(rest))return null
   if(!part&&t[0]==='一点'&&/^(?:想法|意见|建议|点)/.test(rest))return null
   let hour=num(t[1])
   const tail=t[0].split(/[点时]/)[1]?.replace(/分$/,'')
   const minute=t[2]?Number(t[2]):({半:30,一刻:15,三刻:45,钟:0,整:0})[tail]??num(tail)
   if(!(hour>=0&&hour<24&&minute>=0&&minute<60))return null
   if(part){
    const p=part[1]
    if(['下午','傍晚','晚上','晚'].includes(p)&&hour<12||p==='中午'&&hour>=1&&hour<=4)hour+=12
    if(hour===12&&p==='凌晨')hour=0
   }
   time=pad(hour)+':'+pad(minute)
  }else if(part||/^(?:\d{1,2}|[一二三四五六七八九十]+)[:：点时]/.test(rest))return null
  if(!weekly&&!monthly&&!cycle&&!offset&&!rel&&!date){
   if(!time)return null
   step=1
  }
  const passed=time&&key(d)===key(now)&&time<=clock(now)
  if(monthly&&(key(d)<key(now)||passed)){
   d.setDate(1);d.setMonth(d.getMonth()+1)
   d.setDate(Math.min(monthDay,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
  }else if(step&&passed)add(step)
  if(repeat==='weekday')while([0,6].includes(d.getDay()))add(1)
  if(!time&&rest.startsWith('的'))return null
  if(weekly&&/^[，,、]\s*(周|星期|[一二三四五六日天1-7])/.test(rest))return null
  take(/^[，,、\s]*(?:请?(?:提醒我|叫我|提醒一下我))?[，,、\s]*/)
  if(!rest||/^(?:和|或|以及|到|至|[-~～])\s*(?:周|星期|\d|[一二三四五六七八九十])/.test(rest)||/^(?:提醒|和|、|至)$/.test(rest))return null
  return {text:rest,day:key(d),time,repeat,monthDay}
 }
 function summary(v){
  const d=new Date(v.day+'T12:00')
  return (d.getMonth()+1)+'月'+d.getDate()+'日 周'+'日一二三四五六'[d.getDay()]+(v.time?' · '+v.time:'')+(v.repeat?' · '+({weekly:'每周',monthly:'每月',daily:'每天',weekday:'工作日'})[v.repeat]:'')
 }
 function draft(){
  let hit,off=false,manual=false
  function reset(){hit=null;off=manual=false}
  function input(text){
   if(!text.trim())reset()
   hit=off?null:parse(text)
  }
  function value(base){
   if(!hit||manual)return base
   const {day,time,repeat,monthDay}=hit
   return {day,time:time||base.time,repeat:repeat||base.repeat,lead:base.lead,monthDay}
  }
  return {reset,input,value,override(){manual=true;if(!hit)off=true},ignore(){off=true;hit=null},
   title:text=>hit?.text||text,preview:base=>{
    if(!hit)return ''
    const v=value(base)
    return manual?'已手动设置 · '+hit.text:v.day?summary(v):''
   }}
 }
 return {parse,summary,draft}
})()
if(typeof module!=='undefined')module.exports=TaskLanguage

