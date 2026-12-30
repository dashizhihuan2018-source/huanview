// Reproject equirectangular textures onto a pinhole camera.
export function camera(canvas){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true})
  if(!gl)throw Error('此设备没有启用 WebGL，请开启硬件加速后刷新。')
  const program=gl.createProgram()
  function shader(type,src){
    const s=gl.createShader(type)
    gl.shaderSource(s,src);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('此浏览器无法编译全景投影。')
    gl.attachShader(program,s)
  }
  shader(gl.VERTEX_SHADER,'attribute vec2 pos;varying vec2 uv;void main(){uv=pos;gl_Position=vec4(pos,0.,1.);}')
  shader(gl.FRAGMENT_SHADER,[
    'precision highp float; varying vec2 uv; uniform sampler2D pano; uniform vec4 lens;',
    'void main(){',
    'float y=lens.x,p=lens.y;vec2 v=uv*lens.zw;',
    'vec3 front=vec3(sin(y)*cos(p),sin(p),cos(y)*cos(p));',
    'vec3 right=vec3(cos(y),0.,-sin(y));',
    'vec3 d=normalize(front+right*v.x+cross(front,right)*v.y);',
    'vec2 st=vec2(0.5+atan(d.x,d.z)/6.28318531,0.5-asin(clamp(d.y,-1.,1.))/3.14159265);',
    'gl_FragColor=texture2D(pano,st);}'
  ].join('\n'))
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('无法启动全景投影。')
  gl.useProgram(program)
  const xy=gl.getAttribLocation(program,'pos'),lens=gl.getUniformLocation(program,'lens')
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  gl.enableVertexAttribArray(xy)
  gl.vertexAttribPointer(xy,2,gl.FLOAT,false,0,0)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const temp=document.createElement('canvas')
  return function render(source,pose){
    if(gl.isContextLost())throw Error('图形资源不足，请刷新并尝试分辨率更低的素材。')
    const ratio=canvas.width/canvas.height
    const rad=Math.PI/180
    const k=Math.tan(pose.fov*rad/2)
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform4f(lens,pose.yaw*rad,pose.pitch*rad,k*Math.min(1,ratio),k*Math.min(1,1/ratio))
    if(source){
      if((source.videoWidth||source.width)>max){
        if(temp.width!==max){temp.width=max;temp.height=max/2}
        temp.getContext('2d').drawImage(source,0,0,max,max/2)
        source=temp
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
    }
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}
