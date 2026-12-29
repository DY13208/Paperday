const $=s=>document.querySelector(s),kind=new URLSearchParams(location.search).get('kind'),quick=kind==='quick'
if(!quick){
 let data
 $('#bubble').hidden=false
 $('#close').innerHTML=icons.x
 $('#close').onclick=()=>panel.choose('dismiss',data?.id)
 document.onkeydown=e=>{if(e.key==='Escape')$('#close').click()}
for(const id of ['done','later'])$('#'+id).onclick=()=>panel.choose(id,data.id)
panel.onShow(d=>{
 data=d
 document.body.classList.toggle('night',d.dark)
  $('strong').textContent=d.title
  $('#later').textContent=(d.delay||10)+' 分钟后'
  $('#subject').textContent=d.text
  $('#subject').scrollTop=0
  $('#count').textContent=d.meta||''
  $('#bubble footer').hidden=!d.task
})
panel.ready()
}
