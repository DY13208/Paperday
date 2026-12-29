function landscape(){
 const ctx=document.querySelector('canvas').getContext('2d')
 let seed=76
 function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 ctx.scale(2,2)
 const gradient=ctx.createLinearGradient(0,0,0,160)
 gradient.addColorStop(0,'#b6d5f1');gradient.addColorStop(.56,'#ffeed6');gradient.addColorStop(1,'#90c0e3')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,480,160)
 ctx.shadowBlur=32;ctx.shadowColor='#fffbd9'
 ctx.beginPath();ctx.arc(339,65,19,0,2*Math.PI);ctx.fillStyle='#fff9d6';ctx.fill()
 ctx.shadowBlur=0
 function pine(x,y,h,col){
 ctx.fillStyle=col
 ctx.fillRect(x,y-h,.65,h)
 for(let i=1;i<=18;i++){
 const w=h*.19*(i/18)*(.6+rand()*.55),t=y-h+i*h/22
 ctx.beginPath();ctx.moveTo(x,t-h*.16);ctx.lineTo(x-w,t);ctx.lineTo(x,t-w*.32);ctx.lineTo(x+w,t+rand());ctx.fill()
 }
 }
 function ridge(ys,col,trees=0){
 let n=0
 for(let x=0;x<480;x+=.5){
 const a=x/480*(ys.length-1),j=Math.floor(a)
 n=n*.87+(rand()-.5)*1.5
 const y=ys[j]+(ys[j+1]-ys[j])*(a-j)+n+Math.sin(x*.22)*1.2+Math.sin(x*.52)*.7
 ctx.fillStyle=col;ctx.fillRect(x,y,.6,161-y)
 if(trees&&rand()<.26)pine(x,y+2,rand()*trees+2,col)
 }
 }
 ridge([91,80,81,70,78,66,79,61,75,57,45,53,68,83,77,64,58,47,64],'#acbfd7')
 ridge([99,82,94,81,70,87,69,81,92,79,71,82,94,84,76,65,59],'#819fc2',4)
 ridge([93,87,90,86,94,84,83,90,101,104,94,100,92,81,79],'#587da5',8)
 ctx.fillStyle='#b4d4e9';ctx.fillRect(0,105,480,55)
 for(let i=0;i<350;i++){ctx.fillStyle=rand()<.7?'#ffffff66':'#8ab4d966';ctx.fillRect(200+rand()*280,106+rand()*52,rand()*24,.65)}
 ridge([124,121,118,108,121,137,147,155,139,118,112,95],'#3b6085',14)
 for(let i=0;i<38;i++)pine(384+rand()*96,144+rand()*19,15+rand()*62,'#284d70')
 for(const [x,y,w] of [[274,46,6],[293,36,5],[305,47,3],[365,31,4]]){
 ctx.beginPath();ctx.moveTo(x-w,y-2);ctx.quadraticCurveTo(x-1,y-2,x,y+1);ctx.quadraticCurveTo(x+1,y-2,x+w,y-3);ctx.strokeStyle='#425878';ctx.lineWidth=1.2;ctx.stroke()
 }
 const data=ctx.getImageData(0,0,960,320)
 for(let i=0;i<data.data.length;i+=4){let n=(rand()-.5)*15;for(let j=0;j<3;j++)data.data[i+j]+=n}
 ctx.putImageData(data,0,0)
}
landscape()
