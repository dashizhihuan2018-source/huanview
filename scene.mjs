// A small original panorama for trying the player without a video file.
const tau=Math.PI*2
function canvas(w,h){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  return el.getContext('2d',{alpha:true,willReadFrequently:true})
}
function gradient(g,colors){
  for(const [offset,c] of colors)g.addColorStop(offset,c)
  return g
}
function fill(c,style,x,y,w,h){c.fillStyle=style;c.fillRect(x,y,w,h)}
function balloon(colors){
  const c=canvas(360,485)
  c.translate(180,181)
  c.strokeStyle='#40282b';c.lineWidth=2
  for(let i=-3;i<=3;i++){
    c.beginPath();c.moveTo(i*16,143);c.lineTo(i*5,253);c.stroke()
  }
  fill(c,'#442522',-18,251,36,26);fill(c,'#aa6330',-17,253,13,22)
  fill(c,'#301f20',-21,248,42,6)
  const curve=(u,reverse)=>{
    if(reverse)c.bezierCurveTo(u*49,120,u*173,61,u*164,-55)
    else c.bezierCurveTo(u*173,61,u*49,120,u*35,196)
  }
  const panel=i=>Math.sin(i*Math.PI/12)
  for(let i=-6;i<6;i++){
    const a=panel(i),b=panel(i+1)
    c.beginPath();c.moveTo(0,-163)
    c.bezierCurveTo(a*79,-162,a*156,-144,a*164,-55)
    curve(a,false);c.lineTo(b*35,196)
    curve(b,true);c.bezierCurveTo(b*156,-144,b*79,-162,0,-163)
    c.closePath()
    c.fillStyle=colors[(i+6)%colors.length];c.fill()
    c.lineWidth=1.1;c.strokeStyle='#63240f77';c.stroke()
    c.save();c.clip()
    fill(c,gradient(c.createLinearGradient(0,-165,0,197),[[0,'#ffdc7444'],[.4,'#fea45412'],[1,'#48111a9a']]),-180,-185,360,395)
    fill(c,gradient(c.createLinearGradient(-165,0,165,0),[[0,'#fff6bda8'],[.19,'#ffde7733'],[.48,'#7c130820'],[1,'#240c1bc9']]),-180,-185,360,395)
    for(let k=0;k<14;k++)fill(c,'#70200c34',-170,-136+k*24,340,1)
    c.restore()
  }
  fill(c,'#562124',-35,195,70,6)
  return c.canvas
}
export function landscape(){
  let state=3589
  function r(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  const w=4096,h=2048,sx=1740,sy=920,water=1078
  const base=canvas(w,h),out=canvas(w,h),c=base
  const sky=gradient(c.createLinearGradient(0,280,0,water),
    [[0,'#06283f'],[.28,'#235976'],[.53,'#709aa3'],[.75,'#efaf89'],[.96,'#ffd27f'],[1,'#f0b369']])
  fill(c,sky,0,0,w,water)
  const sunGlow=gradient(c.createRadialGradient(sx,sy,23,sx,sy,525),
    [[0,'#fff9ac'],[.12,'#ffbf597d'],[.53,'#ffad6150'],[1,'#ffc97700']])
  fill(c,sunGlow,0,0,w,water)
  for(let i=0;i<120;i++){
    const x=r()*w,y=540+r()*386,len=r()*300+35
    for(let k=0;k<28;k++){
      c.fillStyle=i%2?'#ffe2b512':'#ffe4cf15'
      const dx=r()*len
      c.beginPath();c.ellipse(x+dx,y-dx*.065+r()*12,5+r()*len*.21,1+r()*2.5,-.055,0,tau);c.fill()
    }
  }
  c.fillStyle='#ffffce';c.beginPath();c.arc(sx,sy,36,0,tau);c.fill()
  const seed=Array.from({length:4096},r)
  function noise(t,n){
    const x=t*n/w,i=Math.floor(x),f=x-i
    return (1-f)*seed[i%n]+f*seed[(i+1)%n]-.5
  }
  function pine(x,y,s,color){
    c.fillStyle=color;c.beginPath();c.moveTo(x,y-s)
    for(let d=1;d<=10;d++){
      const a=d*s/10
      c.lineTo(x-(.08+r()*.14)*a,y-s+a)
      c.lineTo(x-a*.05,y-s+a*.93)
    }
    c.lineTo(x,y)
    for(let d=10;d>=1;d--){
      const a=d*s/10
      c.lineTo(x+(.08+r()*.14)*a,y-s+a);c.lineTo(x+a*.05,y-s+a*.85)
    }
    c.fill()
  }
  const bands=['#b57465','#ae655b','#805259','#624453','#3e3949','#252f3e','#122839']
  for(let n=0;n<bands.length;n++){
    const col=bands[n],offset=n*517
    const profile=[]
    for(let x=0;x<w;x++){
      const a=(x+offset)%w
      let spread=0
      for(let k=0;k<9;k++)spread+=noise(a,8<<k)*(210*.6**k)
      const arc=Math.cos((x-sx)*tau/w*3+n*.24-1.1)
      const valley=1-Math.exp(-(((x-sx-n*34)/(240+n*28))**2))
      const height=(36+valley*(194+arc*40+spread))-n*17
      profile.push(water-height)
    }
    const shade=gradient(c.createLinearGradient(0,737,0,water),[[0,col],[1,['#ffd28f','#eea074','#d58063','#916065','#624957','#41404e','#273543'][n]]])
    for(let x=0;x<w;x++){
      const y=profile[x]
      if(y>=water)continue
      fill(c,shade,x,y,1,water-y+1)
      if(n<5&&profile[(x+w-5)%w]>y+1){
        c.fillStyle='#ffc2821a';c.beginPath();c.moveTo(x,y)
        c.lineTo(x-1,y+1);c.lineTo(x-26,y+34+r()*72);c.fill()
      }
      if(n>=4&&r()>.45)pine(x,y+2,2+(n-3)*4*r(),col)
    }
  }
  fill(c,gradient(c.createLinearGradient(0,water,0,h),[[0,'#e3ac87'],[.25,'#40616f'],[.62,'#143447'],[1,'#132433']]),0,water,w,h-water)
  const mirror=canvas(w,water)
  mirror.drawImage(c.canvas,0,0)
  c.globalAlpha=.64
  for(let y=water;y<1600;y++){
    const dx=(r()-.5)*(y-water)*.09
    c.drawImage(mirror.canvas,0,water-1-(y-water)*.88,w,1,dx,y,w,1)
  }
  c.globalAlpha=1
  for(let i=0;i<39000;i++){
    const x=r()*w,y=water+r()**2*605
    fill(c,i%2?'#ffcab22b':'#1a35422c',x,y,(1+r()*22)*(.3+(y-water)*.003),.4+r()*1.25)
  }
  for(let i=0;i<1500;i++){
    const a=r()**2*460,x=sx+(r()+r()+r()-1.5)*(58+a*.42)
    fill(c,i%2?'#ffe99779':'#ffba407d',x,water+a,r()*21,1+r()*1.5)
  }
  for(const [x0,size,top] of [[1200,565,1003],[2740,567,987],[2330,151,1094],[420,560,923],[3590,640,975],[1665,550,1380]]){
    for(let i=-size;i<=size;i++){
      const x=(x0+i+w)%w,k=Math.sqrt(1-(i/size)**2)
      const y=top+(1-k)*145+noise(x,66)*31+noise(x,112)*14
      const end=top+152+noise(x,201)*3
      if(y>end)continue
      fill(c,'#122733',x,y,1,end-y+2)
      if(r()<.56)pine(x,y+5,k*(r()**3+.15)*(size>180?97:34),'#112631')
      fill(c,'#102735ad',x,end,1,Math.max(0,end-y)*(.65+.2*r()))
    }
  }
  for(let i=0;i<12500;i++){
    const y=1150+r()*370
    fill(c,i%2?'#f4c79c14':'#081b2726',r()*w,y,2+r()*40,.6+r()*1.6)
  }
  const tex=c.getImageData(0,0,w,h),d=tex.data
  for(let i=0;i<d.length;i+=4){
    const v=(r()-.5)*7
    d[i]+=v;d[i+1]+=v;d[i+2]+=v
  }
  c.putImageData(tex,0,0)
  const red=balloon(['#f93612','#ffbe50','#fc5d15','#ffe8ab'])
  const gold=balloon(['#392338','#de7025','#f59d33','#fed27d'])
  const blue=balloon(['#413551','#efe6ca','#23536c','#f7ce89'])
  return function draw(t){
    out.drawImage(base.canvas,0,0)
    const u=t/24*tau
    for(const [sprite,x,y,s] of [
      [gold,1820-86*Math.sin(u),873+19*Math.cos(u),.15],
      [blue,2492+37*Math.sin(u),802+29*Math.cos(u),.21],
      [red,2254-174*Math.sin(u),828+54*Math.sin(u+.42),.53],
      [red,3697-210*Math.cos(u),775+67*Math.sin(u),.45],
      [blue,828+113*Math.sin(u),872+30*Math.cos(u),.32]]){
      out.drawImage(sprite,x-180*s,y-181*s,s*360,s*485)
    }
    out.strokeStyle='#302837';out.lineWidth=2
    for(let i=0;i<9;i++){
      const x=2011+i*17+210*Math.sin(u),y=901+Math.sin(i*2.3)*24+30*Math.cos(u)
      const a=4+3*Math.sin(i+u*11)
      out.beginPath();out.moveTo(x-7,y-a);out.lineTo(x,y);out.lineTo(x+7,y-a);out.stroke()
    }
    return out.canvas
  }
}
