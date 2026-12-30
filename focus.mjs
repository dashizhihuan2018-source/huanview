// Copyright © 2026 Nankong. See LICENSE.md.
// The same feature transform is shared by the training script and the player.
export const W=128,H=64
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export const wrap=a=>((a+180)%360+360)%360-180
export const idx=(x,y)=>clamp(y,0,H-1)*W+(x&(W-1))
export function features(rgb,prev,x,y) {
  const i=idx(x,y)*4
  const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
  const f=[(Math.max(r,g,b)-Math.min(r,g,b))/255]
  for(const d of [2,5,11]){
    let sum=0,opposite=0,uniform=0,delta=0
    for(const [a,c] of [[d,0],[0,d],[d,d],[d,-d]]){
      const j=4*idx(x+a,y+c), k=4*idx(x-a,y-c)
      let l=0,m=0
      for(let h=0;h<3;h++){
        l+=Math.abs(rgb[i+h]-rgb[j+h])
        m+=Math.abs(rgb[i+h]-rgb[k+h])
        uniform+=Math.abs(rgb[j+h]-rgb[k+h])
        delta+=Math.abs(rgb[j+h]+rgb[k+h]-2*rgb[i+h])
      }
      sum+=l+m
      opposite+=Math.min(l,m)
    }
    f.push(sum/6120,opposite/3060,uniform/3060,delta/6120)
  }
  f.push(prev?(Math.abs(r-prev[i])+Math.abs(g-prev[i+1])+Math.abs(b-prev[i+2]))/765:0)
  return f
}
export function infer(f,net,mid=[]){
  let z=net.bias
  for(let j=0;j<net.out.length;j++){
    let v=net.b[j]
    const w=net.w[j]
    for(let k=0;k<f.length;k++)v+=w[k]*f[k]
    mid[j]=Math.tanh(v)
    z+=mid[j]*net.out[j]
  }
  return 1/(1+Math.exp(-z))
}
export function detect(pixels,prev,net){
  const map=new Float32Array(W*H), mid=[]
  for(let y=4;y<H-4;y++)for(let x=0;x<W;x++){
    const f=features(pixels,prev,x,y)
    const p=infer(f,net,mid)
    // Complement prediction with a motion and local contrast prior.
    const motion=clamp(f[13]-.04,0,.6)
    const contrast=clamp((f[2]+f[6]+f[10])/3,0,.55)
    map[idx(x,y)]=p*p*(.03+1.8*contrast+3.7*motion)
  }
  const points=[]
  for(let y=7;y<H-7;y+=2)for(let x=0;x<W;x+=2){
    let score=0,dx=0,dy=0
    for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++){
      const w=map[idx(x+a,y+b)]/(1+.12*(a*a+b*b))
      score+=w; dx+=a*w; dy+=b*w
    }
    const yaw=wrap((x+.5+dx/(score+.0001))/W*360-180)
    const pitch=90-(y+.5+dy/(score+.0001))/H*180
    score*=1-Math.abs(pitch)/110
    points.push({yaw,pitch,score:score/17})
  }
  points.sort((a,b)=>b.score-a.score)
  const targets=[]
  for(const p of points){
    if(p.score<.025||targets.length===7)break
    if(targets.every(q=>Math.hypot(wrap(p.yaw-q.yaw),p.pitch-q.pitch)>16))targets.push(p)
  }
  return targets
}
// Global path optimization on the sphere. With weak saliency, prefer the pilot's view.
export function track(frames,start){
  const rows=frames.map(({t,targets})=>targets.concat({...start,score:.06}).map(p=>({
    t,yaw:p.yaw,pitch:clamp(p.pitch,-56,56),score:p.score,value:0,parent:null
  })))
  for(let i=0;i<rows.length;i++)for(const p of rows[i]){
    let best=-Infinity
    for(const q of i?rows[i-1]:[{...start,value:0}]){
      const dist=Math.hypot(wrap(p.yaw-q.yaw),p.pitch-q.pitch)
      const dt=Math.max(.2,p.t-(q.t||0))
      const value=q.value-(i?Math.min(2.4,.012*dist+.00085*dist*dist/dt):.001*dist)
      if(value>best){best=value;p.parent=q}
    }
    p.value=best+p.score
  }
  let current=rows.at(-1).sort((a,b)=>b.value-a.value)[0]
  const path=[]
  for(let i=rows.length-1;i>=0;i--){
    const {yaw,pitch,t,score}=current
    path.unshift({yaw,pitch,t,score})
    current=current.parent
  }
  return path.map((p,i)=>{
    const a=path[i-1]||p,b=path[i+1]||p
    return {...p,yaw:wrap(p.yaw+.22*(wrap(a.yaw-p.yaw)+wrap(b.yaw-p.yaw))),
      pitch:.56*p.pitch+.22*(a.pitch+b.pitch)}
  })
}
export function at(path,t){
  let i=path.findIndex(p=>p.t>=t)
  if(i<0)return path.at(-1)
  if(i===0)return path[0]
  const a=path[i-1],b=path[i],u=clamp((t-a.t)/(b.t-a.t),0,1)
  return {yaw:wrap(a.yaw+wrap(b.yaw-a.yaw)*u),pitch:a.pitch+(b.pitch-a.pitch)*u}
}
// Choose one five-second highlight per chapter and keep the original order.
export function select(path,total,limit){
  if(!limit||limit>=total-.05)return [[0,total]]
  const n=Math.ceil(limit/5),len=limit/n,cuts=[]
  for(let i=0;i<n;i++){
    const lo=i*total/n, hi=(i+1)*total/n
    let best=-1,time=lo
    for(let j=0;j<=24;j++){
      const t=lo+(hi-lo-len)*j/24
      let sum=0,count=0
      for(const p of path)if(p.t>=t&&p.t<t+len){
        sum+=p.score;count++
      }
      const score=sum/(count+.2)
      if(score>best){time=t;best=score}
    }
    cuts.push([time,Math.min(total,time+len)])
  }
  return cuts
}
