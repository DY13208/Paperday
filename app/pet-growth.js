// Pet growth system. Stored separately from todo/note data.
var PetGrowth=(function(){
 const KEY='paperday.petGrowth.v1'
 const TITLES=[[1,'桌面新朋友'],[3,'效率小跟班'],[5,'默契搭子'],[8,'专注伙伴'],[12,'灵感捕手'],[16,'节奏大师'],[20,'传奇守护宠']]
 const SNACKS=[
  {id:'fish',icon:'🐟',name:'小鱼干',satiety:18,mood:8,xp:4,thanks:'小鱼干太香啦，谢谢你！'},
  {id:'cookie',icon:'🍪',name:'黄油饼干',satiety:12,mood:10,xp:3,thanks:'黄油味好幸福，咔嚓咔嚓～'},
  {id:'boba',icon:'🧋',name:'珍珠奶茶',satiety:14,mood:12,xp:4,thanks:'吸一口奶茶，满血复活！'},
  {id:'cake',icon:'🍓',name:'草莓蛋糕',satiety:22,mood:10,xp:5,thanks:'草莓蛋糕最棒了，你真好！'},
  {id:'coffee',icon:'⚡',name:'能量咖啡',satiety:8,mood:6,xp:5,thanks:'精神满满，陪你一起冲！'}
 ]
 const MILESTONES=[
  {id:'first',label:'第一件待办',test:s=>s.totalCompleted>=1},
  {id:'done10',label:'完成 10 件',test:s=>s.totalCompleted>=10},
  {id:'done50',label:'完成 50 件',test:s=>s.totalCompleted>=50},
  {id:'done100',label:'完成 100 件',test:s=>s.totalCompleted>=100},
  {id:'streak3',label:'连续 3 天',test:s=>s.streakDays>=3},
  {id:'streak7',label:'连续 7 天',test:s=>s.streakDays>=7},
  {id:'feed10',label:'贴心饲养员',test:s=>s.feedCount>=10},
  {id:'lv5',label:'晋升默契搭子',test:s=>s.level>=5}
 ]
 const FEED_XP_DAILY=5,PET_COOLDOWN=20000,PET_DAILY=10
 const clamp=n=>Math.max(0,Math.min(100,Math.round(n*10)/10))
 const num=(v,d)=>Number.isFinite(v)?v:d
 const dayOf=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 const dayDiff=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000)
 function stepFor(level){return 60+20*(level-1)}
 function xpForLevel(level){let total=0;for(let l=1;l<level;l++)total+=stepFor(l);return total}
 function levelFor(xp){let l=1,need=stepFor(1),left=Math.max(0,xp);while(left>=need&&l<99){left-=need;l++;need=stepFor(l)}return l}
 function titleFor(level){let t=TITLES[0][1];for(const [min,name] of TITLES)if(level>=min)t=name;return t}
 function fingerprint(task){
  if(!task||typeof task!=='object')return String(task??'')
  const raw=[task.text,task.day||'',task.time||'',task.g??''].join('|')
  let h=5381;for(let i=0;i<raw.length;i++)h=(h*33^raw.charCodeAt(i))>>>0
  return h.toString(36)
 }
 function create(storage,now=()=>Date.now()){
  const listeners=new Set()
  const fresh=()=>({xp:0,level:1,mood:70,satiety:70,totalCompleted:0,todayCompleted:0,todayDate:dayOf(now()),streakDays:0,feedCount:0,unlockedMilestones:[],lastDoneDate:'',tickAt:now(),todayFeeds:0,todayPets:0,lastPetAt:0,awarded:[]})
  let s=fresh()
  try{
   const raw=JSON.parse(storage?.getItem(KEY)||'null')
   if(raw&&typeof raw==='object'){
    for(const k of ['xp','totalCompleted','todayCompleted','streakDays','feedCount','tickAt','todayFeeds','todayPets','lastPetAt'])s[k]=Math.max(0,num(raw[k],s[k]))
    s.mood=clamp(num(raw.mood,70));s.satiety=clamp(num(raw.satiety,70))
    if(typeof raw.todayDate==='string')s.todayDate=raw.todayDate
    if(typeof raw.lastDoneDate==='string')s.lastDoneDate=raw.lastDoneDate
    if(Array.isArray(raw.unlockedMilestones))s.unlockedMilestones=raw.unlockedMilestones.filter(x=>typeof x==='string')
    if(Array.isArray(raw.awarded))s.awarded=raw.awarded.filter(x=>typeof x==='string').slice(-300)
   }
  }catch{}
  s.level=levelFor(s.xp)
  function persist(){try{storage?.setItem(KEY,JSON.stringify(s))}catch{}}
  function tick(){
   const t=now(),today=dayOf(t)
   const hours=Math.max(0,(t-s.tickAt)/3600000)
   if(hours>=.1){s.satiety=Math.max(10,clamp(s.satiety-hours*2.5));s.mood=s.mood>40?Math.max(40,clamp(s.mood-hours*1.2)):s.mood;s.tickAt=t}
   else if(t<s.tickAt)s.tickAt=t
   if(s.todayDate!==today){
    s.todayDate=today;s.todayCompleted=0;s.todayFeeds=0;s.todayPets=0;s.awarded=[]
    if(s.lastDoneDate&&dayDiff(s.lastDoneDate,today)>1)s.streakDays=0
   }
  }
  function snapshot(){
   tick()
   const base=xpForLevel(s.level),span=stepFor(s.level)
   const out={...s,unlockedMilestones:[...s.unlockedMilestones],title:titleFor(s.level),levelXp:s.xp-base,levelSpan:span,progress:Math.min(1,(s.xp-base)/span),mood:Math.round(s.mood),satiety:Math.round(s.satiety)}
   delete out.awarded
   return out
  }
  function grant(xp,mood=0,satiety=0){
   const before=s.level
   const m0=s.mood,s0=s.satiety
   s.xp+=xp;s.level=levelFor(s.xp)
   s.mood=clamp(s.mood+mood);s.satiety=clamp(s.satiety+satiety)
   const milestones=[]
   for(const m of MILESTONES)if(!s.unlockedMilestones.includes(m.id)&&m.test(s)){s.unlockedMilestones.push(m.id);milestones.push(m.label)}
   persist()
   const result={xp,mood:Math.round(s.mood-m0),satiety:Math.round(s.satiety-s0),leveledUp:s.level>before,level:s.level,title:titleFor(s.level),milestones,state:snapshot()}
   for(const fn of listeners){try{fn(result.state)}catch{}}
   return result
  }
  function completeTask(task){
   tick()
   const fp=task==null?null:fingerprint(task)
   if(fp&&s.awarded.includes(fp))return {xp:0,mood:0,satiety:0,duplicate:true,leveledUp:false,level:s.level,title:titleFor(s.level),milestones:[],state:snapshot()}
   if(fp)s.awarded=[...s.awarded,fp].slice(-300)
   const today=s.todayDate
   let onTime=false
   if(task&&typeof task==='object'&&task.day){
    if(task.day>today)onTime=true
    else if(task.day===today)onTime=!task.time||now()<=new Date(task.day+'T'+task.time).getTime()+15*60000
   }
   if(s.lastDoneDate!==today){
    s.streakDays=s.lastDoneDate&&dayDiff(s.lastDoneDate,today)===1?s.streakDays+1:1
    s.lastDoneDate=today
   }
   s.totalCompleted++;s.todayCompleted++
   const r=grant(15+(onTime?5:0),5,0)
   r.bonus=onTime?5:0
   return r
  }
  function feed(id){
   tick()
   const snack=SNACKS.find(x=>x.id===id)||(id&&typeof id==='object'?SNACKS.find(x=>x.id===id.id):null)
   if(!snack)return null
   if(s.satiety>=98)return {snack,full:true,xp:0,mood:0,satiety:0,leveledUp:false,level:s.level,title:titleFor(s.level),milestones:[],state:snapshot()}
   s.feedCount++
   const xp=s.todayFeeds<FEED_XP_DAILY?snack.xp:0
   s.todayFeeds++
   return {...grant(xp,snack.mood,snack.satiety),snack}
  }
  function pet(){
   tick()
   if(s.lastPetAt&&now()-s.lastPetAt<PET_COOLDOWN||s.todayPets>=PET_DAILY)return {limited:true,xp:0,mood:0,satiety:0,leveledUp:false,milestones:[],state:snapshot()}
   s.lastPetAt=now();s.todayPets++
   return grant(0,2,0)
  }
  tick();persist()
  return {snapshot,completeTask,feed,pet,onChange:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}}
 }
 return {KEY,SNACKS,TITLES,MILESTONES,create,levelFor,xpForLevel,titleFor,dayOf}
})()
if(typeof module==='object'&&module.exports)module.exports=PetGrowth
