const toggle=document.querySelector('#toggle')
document.querySelector('#stop').innerHTML=icons.square
document.querySelector('#expand').innerHTML=icons['external-link']
for(const b of document.querySelectorAll('button'))b.onclick=()=>window.mini.send(b.id)
window.mini.listen(({time,paused,dark,label})=>{
 document.body.classList.toggle('paused',paused)
 document.body.classList.toggle('dark',dark)
 document.querySelector('time').textContent=time
 document.querySelector('time').title=paused?'已暂停':label
 toggle.innerHTML=icons[paused?'play':'pause']
 toggle.title=paused?'继续录制':'暂停录制'
})
