// GPU vs CPU. Run the exact vertex evaluator in WebGL 2 transform feedback.
// The surrounding triangle is taken from Water's real intervals and row texture.
import {chromium} from 'playwright';
import * as T from 'three';
import {Water} from '../src/water.js';
import {Ride} from '../src/game.js';
import {row,point,oceanGLSL,D} from '../src/sea.js';
import assert from 'node:assert/strict';
const water=new Water(new T.Scene());
const run=async(page,level)=>{
 water.change(level);
 const g=new Ride(),rows=[],vertices=[],samples=[];
 const n=water.N,m=water.surface.geometry.attributes.position.count/n-1;
 for(let j=0;j<=384;j++){
  const t=j*.125;
  g.s=t*15;g.time=t;
  g.bands={low:.5+.47*Math.sin(11*t),mid:.5+.4*Math.cos(13*t),high:.5+.4*Math.sin(3*t)};
  water.update(g,t,false,g.s,0,null,1);
  const data=water.tex.image.data;
  let index=0;
  while(data[16*(index+1)+4]<=g.s)index++;
  const id=rows.length/16;
  for(const a of data.slice(index*16,(index+2)*16))rows.push(a);
  const off=index*16,x0=data[off+4],x1=data[off+20],f=(g.s-x0)/(x1-x0);
  const min=(1-f)*data[off+12]+f*data[off+28];
  const max=(1-f)*data[off+13]+f*data[off+29];
  const w0=(data[off+13]-data[off+12])/m,w1=(data[off+29]-data[off+28])/m;
  const angles=[0,13,26,43,66,75,88,100,50+50*Math.cos(t*1.63)];
  if(t>=40&&t<=44.5)angles.push(-90,180,269.99,((t-40)*90+90)%360-90);
  for(const angle of angles){
   const a=angle*D,k=Math.floor(m*(a-min)/(max-min)),lo=k/m,hi=(k+1)/m;
   const delta=a-(min+(max-min)*lo);
   const lower=delta<=f*w1;
   const y=lower?delta/w1:f+(delta-f*w1)/w0;
   if(lower)vertices.push(id,lo,t,id+1,lo,t,id+1,hi,t);
   else vertices.push(id,lo,t,id,hi,t,id+1,hi,t);
   const weights=lower?[1-f,f-y,y]:[1-y,y-f,f];
   samples.push({t,angle,weights,p:point(row(g.s,t,g.bands),a)});
  }
 }
 const values=await page.evaluate(({glsl,rows,vertices})=>{
   const gl=document.createElement('canvas').getContext('webgl2');
   const program=gl.createProgram();
   function attach(type,s){
    const sh=gl.createShader(type);gl.shaderSource(sh,s);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
   }
   attach(gl.VERTEX_SHADER,'#version 300 es\nprecision highp float;\n'+glsl.replace('uniform float clock;', 'float clock;')+
     'layout(location=0) in vec3 inputData;out vec3 position;void main(){clock=inputData.z;Station q=section(inputData.x);position=seaPoint(q,mix(q.a.x,q.a.y,inputData.y),0.);gl_Position=vec4(position,1.);}');
   attach(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;out vec4 color;void main(){color=vec4(0.);}');
   gl.transformFeedbackVaryings(program,['position'],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,4,rows.length/16,0,gl.RGBA,gl.FLOAT,new Float32Array(rows));
   const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
   const feedback=gl.createBuffer();gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,feedback);
   gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,vertices.length*4,gl.STREAM_READ);
   gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,feedback);
   gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);
   gl.drawArrays(gl.POINTS,0,vertices.length/3);gl.endTransformFeedback();
   const out=new Float32Array(vertices.length);gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
   if(gl.getError())throw Error('WebGL read error');
   return Array.from(out);
 },{glsl:oceanGLSL,rows,vertices});
 let max=0,peak,avg=0;
 for(const [n,{p,weights,t,angle}] of samples.entries()){
  const v=new T.Vector3;
  for(let j=0;j<3;j++)v.addScaledVector(new T.Vector3().fromArray(values,n*9+j*3),weights[j]);
  const error=v.distanceTo(p);
  if(error>max){max=error;peak=[t,angle]}
  avg+=error;
 }
 console.log(JSON.stringify({level,samples:samples.length,meanMM:1000*avg/samples.length,maxMM:1000*max,peak}));
 assert.ok(max<.055);
};
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'});
try{const page=await browser.newPage();for(const level of [2,1,0])await run(page,level)}
finally{await browser.close()}
