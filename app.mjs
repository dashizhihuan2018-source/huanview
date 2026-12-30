import {W,H,detect,track,at,select,clamp,wrap} from './focus.mjs'
import weights from './weights.mjs'
import {landscape} from './scene.mjs'
import {camera} from './projection.mjs'

const $=id=>document.getElementById(id)
const canvas=$('sphere'), viewer=$('viewer'), seek=$('seek')
const defaults=()=>({yaw:0,pitch:4,fov:95})
const settings={mode:'ai',aspect:'16:9',length:15,size:720}
const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve))
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':')
let video=null,objectURL='',demo,render,origAudio=null,job=null,loading=false
let total=24,t=0,playing=false,pose=defaults(),path=null,follow=false,dirty=true
let last=0,lastFrame=-1,outputURL='',savedSource='',resume=false
const sample=document.createElement('canvas')
sample.width=W; sample.height=H
const reader=sample.getContext('2d',{willReadFrequently:true})
function warn(msg=''){
  $('message').textContent=msg;$('message').hidden=!msg
}
function icon(id,name){$(id).querySelector('use').setAttribute('href','#'+name)}
function audioIcon(){
  $('volume').disabled=!video
  $('volume').title=video?'静音或开启声音':'示例无声'
  icon('volume',video&&!video.muted?'sound':'silent')
}
function setPlay(on){
  playing=on;last=performance.now()
  if(video){
    if(on)video.play().catch(e=>{if(e.name!=='AbortError'){setPlay(false);warn('播放失败，请检查视频编码。')}})
    else video.pause()
  }
  icon('toggle',playing?'pause':'play')
}
function toggle(){
  if(job||loading)return
  if(t>=total-.01){t=0;if(video)video.currentTime=0}
  setPlay(!playing)
}
function source(time){return video||demo(time)}
function paint(refresh=true){
  if(!render)return
  if(follow&&path)Object.assign(pose,at(path,t))
  render(refresh?source(t):null,pose)
  $('needle').setAttribute('transform','rotate('+(-pose.yaw)+')')
  $('pose').textContent='方向 '+Math.round(pose.yaw)+'°  ·  视场 '+Math.round(pose.fov)+'°'
  $('clock').textContent=clock(t)
  seek.value=t
  seek.style.setProperty('--p',t/total*100+'%')
}
function loop(now){
  requestAnimationFrame(loop)
  if(job||!render)return
  if(playing){
    t=video?video.currentTime:t+Math.max(0,now-last)*.001
    if(t>=total||video?.ended){
      if(video)setPlay(false)
      else t%=total
    }
  }
  last=now
  if(dirty||(playing&&now-lastFrame>=31)){
    dirty=false;lastFrame=now
    try{paint()}catch(e){warn(e.message);setPlay(false)}
  }
}
function resize(){
  if(job?.encoding)return
  const scale=Math.min(2,devicePixelRatio,2048/Math.max(1,viewer.clientWidth))
  canvas.width=Math.round(viewer.clientWidth*scale)
  canvas.height=Math.round(viewer.clientHeight*scale)
  dirty=true
}
function manual(){
  follow=false
  $('free').setAttribute('aria-pressed','true')
  $('fpv').setAttribute('aria-pressed','false')
  $('tip').classList.add('dim')
  dirty=true
}
function reset(){if(!job){manual();pose=defaults();path=null}}
function rotate(dx,dy){
  manual();path=null
  pose.yaw=wrap(pose.yaw+dx);pose.pitch=clamp(pose.pitch+dy,-89,89)
}
function zoom(z){manual();pose.fov=clamp(z,35,120)}
function expand(){
  if(document.fullscreenElement)document.exitFullscreen()
  else if(viewer.requestFullscreen)viewer.requestFullscreen().catch(()=>viewer.classList.toggle('max'))
  else viewer.classList.toggle('max')
}
const pointers=new Map()
const dist=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{
  if(job)return
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
}
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId)||job)return
  const old=pointers.get(e.pointerId),d=pointers.size===2?dist():0
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(d)zoom(pose.fov*d/Math.max(2,dist()))
  else{
    const speed=pose.fov/Math.max(canvas.clientWidth,canvas.clientHeight)
    rotate((old.x-e.clientX)*speed,(e.clientY-old.y)*speed)
  }
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
canvas.onwheel=e=>{
  e.preventDefault()
  if(!job)zoom(pose.fov+clamp(e.deltaY*.1,-10,10))
}
canvas.ondblclick=expand
$('expand').onclick=expand
$('toggle').onclick=toggle
$('volume').onclick=()=>{if(video){video.muted=!video.muted;audioIcon()}}
$('free').onclick=manual
$('home').onclick=$('compass').onclick=reset
seek.oninput=()=>{t=Number(seek.value);if(video)video.currentTime=t;dirty=true}
window.addEventListener('keydown',e=>{
  if(job||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.target===seek&&e.key.startsWith('Arrow'))return
  if(e.code==='Space'&&e.target.tagName==='BUTTON')return
  const action={ArrowRight:()=>rotate(5,0),ArrowLeft:()=>rotate(-5,0),ArrowUp:()=>rotate(0,5),
    ArrowDown:()=>rotate(0,-5),Space:toggle,KeyR:reset,KeyF:expand,Escape:()=>viewer.classList.remove('max')}[e.code]
  if(action){e.preventDefault();action()}
})
function event(target,type,ms=20000){
  return new Promise((resolve,reject)=>{
    let timer
    function done(e){
      clearTimeout(timer)
      target.removeEventListener(type,done)
      target.removeEventListener('error',done)
      if(e?.type===type)resolve(e)
      else reject(Error(e?'浏览器无法解码，请改用 H.264 MP4。':'读取超时，请检查素材或换用短片。'))
    }
    timer=setTimeout(done,ms)
    target.addEventListener(type,done);target.addEventListener('error',done)
  })
}
function replace(v,url,title){
  setPlay(false)
  if(origAudio){origAudio.ctx.close();origAudio=null}
  if(objectURL)URL.revokeObjectURL(objectURL)
  objectURL=url;video=v
  if(v)v.onseeked=()=>{dirty=true}
  $('name').textContent=title
  total=v?v.duration:24
  seek.max=total;$('duration').textContent=clock(total)
  t=0;reset();audioIcon();warn()
  $('tip').classList.remove('dim')
  setTimeout(()=>$('tip').classList.add('dim'),5200)
  if(!v)setPlay(!matchMedia('(prefers-reduced-motion: reduce)').matches)
}
async function load(file){
  if(!file||loading||job||document.querySelector('dialog[open]'))return
  if(/\.insv$/i.test(file.name))return warn('请先在影石 Studio 中将 INSV 拼接为 2:1 全景 MP4。')
  if(!file.size)return warn('文件为空，请选择有效的全景视频。')
  loading=true;warn('正在本机读取视频…')
  let url
  try{
    // Cache short clips to avoid a network-volume seek per sample.
    const media=file.size<=64*1024*1024?new Blob([await file.arrayBuffer()],{type:file.type||'video/mp4'}):file
    url=URL.createObjectURL(media)
    const v=document.createElement('video')
    v.playsInline=true;v.preload='auto';v.src=url
    await event(v,'loadeddata')
    if(!Number.isFinite(v.duration)||v.duration<.1)throw Error('视频缺少有效时长，请重新封装为 MP4。')
    if(Math.abs(v.videoWidth/v.videoHeight-2)>.05)throw Error('请选择已拼接的 2:1 全景视频，当前文件为 '+v.videoWidth+' × '+v.videoHeight+'。')
    replace(v,url,file.name)
  }catch(e){URL.revokeObjectURL(url);warn(e.message)}
  finally{loading=false}
}
$('pick').onclick=()=>$('file').click()
$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''}
document.ondragover=e=>{e.preventDefault();$('drop').hidden=false}
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true}
document.ondrop=e=>{e.preventDefault();$('drop').hidden=true;load(e.dataTransfer.files[0])}
$('help').onclick=()=>{$('guide').returnValue='';$('guide').showModal()}
$('guide').onclose=()=>{if($('guide').returnValue==='demo')replace(null,'','暮光湖畔 · 示例')}
function note(){
  const fixed=$('mode').value==='fixed'
  $('note').textContent=fixed?'锁定当前方向、仰角和视场，从片头截取。':'自动判断焦点并平滑转向。短片按时间顺序精选，原片较短时保留全长。'
}
$('mode').onchange=note
$('settings').onclick=()=>{
  for(const key in settings)$(key).value=settings[key]
  note();$('options').returnValue='';$('options').showModal()
}
$('options').onclose=()=>{
  if($('options').returnValue!=='apply')return
  for(const key in settings)settings[key]=typeof settings[key]==='number'?Number($(key).value):$(key).value
  $('config').textContent=[settings.aspect,settings.length?settings.length+' 秒':'全片',settings.size+'p'].join(' · ')
  $('create').querySelector('span').textContent=settings.mode==='ai'?'AI 一键出片':'固定视角出片'
}
function check(){
  if(job.aborted)throw Error(job.aborted)
}
function progress(name,value,detail){
  $('phase').textContent=name
  document.querySelector('progress').value=value
  $('status').textContent=detail
}
async function goto(time){
  if(video&&(Math.abs(video.currentTime-time)>.0001||video.seeking)){
    const ready=event(video,'seeked',45000)
    video.currentTime=time
    await ready
  }
}
async function analyze(){
  if(path)return path
  const count=Math.max(2,Math.min(160,Math.ceil(total*1.5)))
  const frames=[]
  let prev=null
  for(let i=0;i<count;i++){
    check()
    const time=Math.max(0,total-.06)*i/(count-1)
    progress('正在识别画面',i/count,'本机分析 · '+(i+1)+' / '+count+' 个采样点')
    await goto(time)
    const img=source(time)
    reader.drawImage(img,0,0,W,H)
    const rgb=reader.getImageData(0,0,W,H).data
    frames.push({t:time,targets:detect(rgb,prev,weights)})
    prev=rgb
    if(i%2===0)await raf()
  }
  path=track(frames,pose)
  return path
}
function setupAudio(){
  if(!video||video.muted||video.audioTracks?.length===0||video.mozHasAudio===false)return null
  if(!window.AudioContext)return null
  // Chrome exposes track metadata via captureStream once the element has loaded.
  if(video.captureStream){
    const probe=video.captureStream()
    const audio=probe.getAudioTracks().length
    const ready=probe.getVideoTracks().length>0
    probe.getTracks().forEach(track=>track.stop())
    if(ready&&!audio)return null
  }
  if(!origAudio){
    const ctx=new AudioContext()
    const src=ctx.createMediaElementSource(video)
    const dest=ctx.createMediaStreamDestination()
    src.connect(ctx.destination);src.connect(dest)
    origAudio={ctx,dest,src}
  }
  origAudio.ctx.resume().catch(()=>{})
  return origAudio
}
function recorder(stream,audio){
  const formats=audio?['video/mp4;codecs=avc1.420028,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm']:
    ['video/mp4;codecs=avc1.420028','video/webm;codecs=vp8','video/mp4','video/webm']
  for(const mimeType of formats)if(MediaRecorder.isTypeSupported(mimeType)){
    try{return new MediaRecorder(stream,{mimeType,videoBitsPerSecond:settings.size===720?5500000:9500000})}catch{}
  }
  throw Error('浏览器不支持当前编码，请尝试新版 Chrome 或 Safari。')
}
async function encode(route,cuts,audio){
  const {aspect,size}=settings
  job.encoding=true
  const long=size*16/9
  canvas.width=aspect==='16:9'?long:size
  canvas.height=aspect==='9:16'?long:size
  await goto(cuts[0][0])
  draw(cuts[0][0])
  await raf()
  const stream=canvas.captureStream(30)
  if(audio?.ctx.state==='running')stream.addTrack(audio.dest.stream.getAudioTracks()[0].clone())
  const hasAudio=stream.getAudioTracks().length>0
  const parts=[],rec=recorder(stream,hasAudio)
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  let error
  rec.onerror=e=>{error=e.error||Error('浏览器编码失败，请降低分辨率再试。')}
  const complete=new Promise(resolve=>{rec.onstop=resolve})
  let elapsed=0
  const duration=cuts.reduce((n,[a,b])=>n+b-a,0)
  function draw(time){
    const angle=route?{...at(route,time),fov:pose.fov}:pose
    render(source(time),angle)
  }
  try{
    for(const [a,b] of cuts){
      check()
      await goto(a)
      check();draw(a)
      if(rec.state==='inactive'){
        await raf()
        draw(a)
        await raf()
        check()
      }
      if(video)await video.play()
      if(rec.state==='inactive')rec.start()
      else rec.resume()
      const begin=performance.now()
      let frame=-1
      while(true){
        check()
        if(error)throw error
        const u=video?video.currentTime:a+(performance.now()-begin)/1000
        if(u>=b||video?.ended)break
        if(u>frame+.028){
          draw(u);frame=u
          progress('正在生成成片',(elapsed+u-a)/duration,
            clock(elapsed+u-a)+' / '+clock(Math.round(duration))+' · 请保持此页可见')
        }
        if(performance.now()-begin>(b-a+20)*1000)throw Error('视频播放中断，未完成出片。')
        await raf()
      }
      video?.pause()
      elapsed+=b-a
      rec.pause()
    }
  }finally{
    video?.pause()
    if(rec.state!=='inactive'){rec.stop();await complete}
    stream.getTracks().forEach(track=>track.stop())
  }
  if(error)throw error
  const mime=parts[0]?.type||rec.mimeType
  const blob=new Blob(parts,{type:mime})
  if(!blob.size)throw Error('未生成有效视频，请重试。')
  if(outputURL)URL.revokeObjectURL(outputURL)
  outputURL=URL.createObjectURL(blob)
  const ext=mime.includes('mp4')?'mp4':'webm'
  const label=video?$('name').textContent.replace(/\.[^.]+$/,''):'暮光湖畔'
  $('save').download=label+' · 环映 '+canvas.width+'×'+canvas.height+'.'+ext
  $('save').href=outputURL
  $('film').src=outputURL
  $('film').onloadedmetadata=()=>{if($('film').currentTime===0&&Number.isFinite($('film').duration))$('film').currentTime=.04}
  $('summary').textContent=[canvas.width+' × '+canvas.height,ext.toUpperCase(),cuts.length+' 段',
    (blob.size/1048576).toFixed(1)+' MB',hasAudio?'已接入音频':'无声'].join(' · ')
}
function cancel(reason='已取消'){if(job)job.aborted=reason}
$('job').oncancel=e=>{e.preventDefault();cancel()}
$('cancel').onclick=()=>cancel()
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&job?.encoding)cancel('页面进入后台，已停止出片。请保持页面可见再试。')
})
async function run(exportFilm){
  if(job||loading||!render)return
  if(exportFilm&&(!window.MediaRecorder||!canvas.captureStream))return warn('当前浏览器不支持录制，请使用新版 Chrome 或 Safari。')
  warn();job={};resume=playing;setPlay(false)
  savedSource=objectURL
  progress('正在准备',0,'视频只在本机处理')
  $('job').showModal()
  let success=false
  try{
    const audio=exportFilm?setupAudio():null
    const ai=!exportFilm||settings.mode==='ai'
    const route=ai?await analyze():null
    check()
    if(exportFilm){
      const cuts=ai?select(route,total,settings.length):[[0,Math.min(total,settings.length||total)]]
      await encode(route,cuts,audio)
    }else{
      follow=true
      $('fpv').setAttribute('aria-pressed','true')
      $('free').setAttribute('aria-pressed','false')
      $('tip').classList.add('dim')
    }
    check();success=true
  }catch(e){if(e.message!=='已取消')warn(e.message||'处理失败，请更换视频后重试。')}
  finally{
    video?.pause()
    if(!exportFilm&&success&&t>total-.1)t=0
    try{await goto(t)}catch(e){warn(e.message)}
    $('job').close();job=null
    resize()
    if(success&&exportFilm)$('result').showModal()
    else setPlay(success||resume)
  }
}
$('fpv').onclick=()=>run(false)
$('create').onclick=()=>run(true)
$('result').onclose=()=>{$('film').pause();if(resume&&savedSource===objectURL)setPlay(true)}
try{
  render=camera(canvas);demo=landscape()
  new ResizeObserver(resize).observe(viewer)
  resize();replace(null,'','暮光湖畔 · 示例')
  if(matchMedia('(pointer:coarse)').matches)$('tip').querySelector('span').textContent='拖动探索全景 · 双指缩放'
  requestAnimationFrame(loop)
}catch(e){warn(e.message)}
