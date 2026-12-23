import * as T from 'three';
const quadVert=`varying vec2 vUv;void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`;
const blur=`
uniform sampler2D src;
uniform vec2 axis;
uniform float threshold;
varying vec2 vUv;
vec3 tap(float i){
 vec3 b=texture2D(src,vUv+axis*i).rgb;
 return max(b-vec3(threshold),vec3(0.));
}
void main(){
 vec3 c=tap(0.)*.227027;
 c+=(tap(-1.384615)+tap(1.384615))*.316216;
 c+=(tap(-3.230769)+tap(3.230769))*.07027;
 gl_FragColor=vec4(c,1.);
}`;
const grade=`
varying vec2 vUv;
uniform sampler2D src,light,glow;
uniform float tick,hit,fade;
vec3 ACES(vec3 c){
 return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
void main(){
 vec2 p=vUv-.5;
 vec3 c=texture2D(src,vUv).rgb;
 c+=texture2D(light,vUv).rgb*(.255+.125*hit)+texture2D(glow,vUv).rgb*(.31+.19*hit);
 c*=1.005-.53*dot(p,p);
 c=max(vec3(0.),c-.002);
 c=ACES(c*.945);
 c=mix(12.92*c,1.055*pow(c,vec3(.416667))-.055,step(.0031308,c));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy+floor(tick*18.),vec2(.06711,.005838))));
 gl_FragColor=vec4((c+.008*(grain-.47))*(1.-fade),1.);
}`;
const sky=`
varying vec2 vUv;
uniform float time,ratio,energy,weight;
void main(){
 vec2 p=(vUv-vec2(.545,.51))*vec2(ratio,1.);
 float r=length(p);
 float a=atan(p.y,p.x);
 float rays=.7+.22*cos(a*9.+sin(a*12.+time*.17))+.08*sin(a*31.-time*.04);
 float shaft=exp(-abs(p.x+p.y*.78-.14)*8.);
 float haze=exp(-r*4.8)*(.54+rays*.62)*(.63+.37*shaft)*(.48+.52*smoothstep(.05,.23,r));
 vec3 light=vec3(.029,.058,.062)*haze*weight*(1.+energy*.46);
 gl_FragColor=vec4(vec3(.0062,.0082,.0092)+light,1.);
}`;
function pass(shader,values){
 let u={};for(const [k,v] of Object.entries(values))u[k]={value:v};
 return new T.ShaderMaterial({uniforms:u,vertexShader:quadVert,fragmentShader:shader,depthTest:false,depthWrite:false});
}
export class Finish{
 constructor(renderer,scene){
  this.r=renderer;
  this.cam=new T.Camera();
  this.blur=pass(blur,{src:null,axis:new T.Vector2,threshold:0});
  this.grade=pass(grade,{src:null,light:null,glow:null,tick:0,hit:0,fade:0});
  this.sky=pass(sky,{time:0,ratio:1,energy:0,weight:1});
  this.plane=new T.Mesh(new T.PlaneGeometry(2,2),this.blur);
  this.plane.frustumCulled=false;
  const back=new T.Mesh(this.plane.geometry,this.sky);
  back.renderOrder=-100;back.frustumCulled=false;scene.add(back);
  const type=this.r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
  this.buffers=Array.from({length:5},(_,i)=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:!i}));
 }
 size(w,h,quality){
  this.sky.uniforms.ratio.value=w/h;
  const step=quality===0?4:quality===1?3:2;
  this.buffers[0].samples=quality===2?2:0;
  this.buffers.forEach((rt,i)=>{
   const f=i===0?1:i<3?step:step*3;
   rt.setSize(Math.ceil(w/f),Math.ceil(h/f));
  });
 }
 render(scene,cam,t,energy,hit,weight,fade){
  const r=this.r,sk=this.sky.uniforms;
  sk.time.value=t;sk.energy.value=energy;sk.weight.value=weight;
  const [hdr,h,v,f,b]=this.buffers;
  r.setRenderTarget(hdr);r.render(scene,cam);
  const blur=(src,dest,x,y,k=0)=>{
   const u=this.blur.uniforms;
   u.src.value=src.texture;u.axis.value.set(x/dest.width,y/dest.height);u.threshold.value=k;
   r.setRenderTarget(dest);r.render(this.plane,this.cam);
  };
  this.plane.material=this.blur;
  blur(hdr,h,1.06,0,.22);blur(h,v,0,1.06);
  blur(v,f,2.2,0);blur(f,b,0,2.2);
  const u=this.grade.uniforms;
  u.src.value=hdr.texture;u.light.value=v.texture;u.glow.value=b.texture;
  u.tick.value=t;u.hit.value=hit;u.fade.value=fade;
  this.plane.material=this.grade;r.setRenderTarget(null);r.render(this.plane,this.cam);
 }
}
