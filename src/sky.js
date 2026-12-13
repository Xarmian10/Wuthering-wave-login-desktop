import * as T from 'three';
import {shader,sequence} from './common.js';

export function firmament(scene) {
  const mat=shader(`
  varying vec3 ray;
  void main(){
    vec3 v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
    ray=v*mat3(viewMatrix);
    gl_Position=vec4(position.xy,1.,1.);
  }`,`
  varying vec3 ray;
  vec3 stars(vec2 p,float scale,float density,float phase){
    vec2 g=p*scale;
    vec2 id=floor(g);
    float h=rand(id+517.1);
    vec2 d=(fract(g)-.18-.64*vec2(rand(id),rand(id+8.41)))/scale;
    float r=length(d),m=pow(rand(id+15.2),6.);
    float pix=max(.00032,.65/uHeight);
    float glow=gauss(r/(pix+.00038*m))*(.34+m)*min(1.,.00068/pix);
    glow+=.14*m*gauss(r/.0036);
    glow+=.23*m*m*(gauss(d.x/.00032)*gauss(d.y/.006)+gauss(d.y/.00027)*gauss(d.x/.004));
    float twinkle=.82+.18*sin(uTime*(.8+2.*h)+phase+id.x*62.+id.y*12.);
    return mix(vec3(.47,.67,1.),vec3(1.,.94,.86),rand(id+2.54))*glow*twinkle*step(h,density);
  }
  float bands(float d,float v){
    return .42*n(vec2(d*180.,v))+.33*n(vec2(d*550.,v+17.))+.18*n(vec2(d*1550.,v))+.07*n(vec2(d*3280.,v+34.));
  }
  vec3 rings(vec2 p){
    float x=p.x;
    float z=p.y-.322+x*.432+.076*x*x;
    float d=z/(1.-.49*x);
    float u=1.6*x-.012*uTime;
    float b=bands(d,42.);
    float l=n(vec2(u*6.,d*310.));
    float width=gauss((d-.014)/.091);
    float aura=gauss(d/.162)*(.16+.27*n(vec2(5.*x,d*17.)));
    float fade=smoothstep(.058,.222,p.y)*gauss((x+.024)/.64);
    vec3 c=vec3(.16,.42,.49)*aura;
    float gaps=1.-.9*gauss((d-.047)/.006)-.62*gauss((d+.035)/.012)-.96*gauss((d-.085)/.008);
    float streaks=width*(pow(b,2.4)*1.62+.04+l*.095)*gaps;
    streaks+=gauss((d-.067)/.012)*(.10+.43*b*b)+gauss((d+.001)/.028)*(.14+.24*b);
    streaks+=gauss((d+.086)/.007)*.26*b+gauss((d-.103)/.004)*.20*b;
    float f=gauss((d-.059)/.00125)+gauss((d+.019)/.00078)+gauss((d-.111)/.00068)*.48;
    streaks+=f*(.10+.15*l);
    c+=mix(vec3(.45,.55,.72),vec3(.46,.93,.76),smoothstep(-.112,.03,d))*streaks;
    c+=vec3(.41,.44,.47)*gauss((d+.038)/.048)*gauss(x/.27)*(.62+b);
    c+=vec3(.12,.22,.21)*width*pow(l,4.);
    c+=vec3(.20,.26,.31)*gauss(d/.106)*pow(rand(floor(p*1590.)),12.);
    vec3 scatter=vec3(.081,.122,.117)*gauss((d+.015)/.092)*gauss((x+.05)/.40);
    scatter*=.59+.92*fBm(vec2(x*13.,d*19.)+uTime*.004);
    float dust=pow(n(vec2(x*1311.+uTime*3.1,d*1230.)),6.);
    scatter+=vec3(.36,.34,.39)*dust*gauss((d+.01)/.067);
    return ((1.-exp(-c*.895))*vec3(1.,1.02,.92)+scatter)*fade;
  }
  vec3 meteor(vec2 p,float period,float offset,vec2 origin,float speed){
    float t=mod(uTime+offset,period);
    vec2 v=p-origin-vec2(-1.,-.51)*speed*t;
    float along=dot(v,vec2(.891,.454));
    float off=dot(v,vec2(-.454,.891));
    float light=gauss(off/.00053)*exp(-abs(along)*20.)*smoothstep(-.001,0.,along)
               +.35*gauss(off/.002)*gauss(along/.045)+gauss(length(v)/.002);
    return vec3(.64,.84,1.)*light*smoothstep(.0,.32,t)*(1.-smoothstep(.72,1.7,t));
  }
  void main(){
    vec3 v=ray/length(ray.xz);
    float a=atan(v.x,-v.z);
    if(a>1.57)a-=6.2831853;
    vec2 p=vec2(a,v.y);
    vec2 orbit=vec2(v.x,v.y)*(1.+.5*v.x*v.x);
    float y=max(0.,p.y);
    vec2 drift=vec2(uTime*.0012,0.);
    float clouds=fBm(6.*p+drift+3.);
    vec2 q=vec2(p.x,p.y-.32*p.x);
    float gal=fBm(q*vec2(4.,12.)+clouds*1.6+drift);
    float veil=gauss((q.y-.267+.13*clouds)/.126);
    float elevation=y/max(.58,-v.z);
    vec3 base=mix(glow,midSky,smoothstep(.02,.61,elevation));
    base=mix(base,topSky,smoothstep(.43,1.56,elevation));
    float high=fBm(vec2(p.x*3.,p.y*9.)+clouds*.54+drift*4.);
    float billow=fBm(vec2(p.x*6.,p.y*8.)+vec2(clouds,.2)+drift*8.);
    float plume=smoothstep(.27,.76,billow)*gauss((y-.31)/.17)*smoothstep(.24,.84,abs(a));
    base=mix(base,cloud,plume*(.47+.28*lightMix.z));
    base+=cloud*(.10+.15*lightMix.z)*(high-.43);
    base+=vec3(.07,.08,.105)*pow(gal,2.5)*veil;
    vec3 dots=stars(p+1.,49.,.32,1.)+stars(p,119.,.19,3.)*.52+stars(p+5.,237.,.12,2.)*(.06+gal*.26);
    base+=dots*dot(lightMix,vec4(.19,.097,.085,.36))*smoothstep(.09,.29,p.y);
    vec3 band=rings(orbit)*(1.09+.13*lightMix.y+.19*lightMix.z);
    base+=band*(1.-base*.73)*ringLight*vec3(1.54,1.,1.);
    p.x=orbit.x;
    base+=meteor(p,18.,.55,vec2(.59,.5),.22)+meteor(p,27.,14.,vec2(-.24,.43),.205);
    float haze=exp(-pow(y*7.7,1.45))*(.84+.25*clouds);
    base=mix(base,horizon(p.x),sat(haze));
    base+=glow*.105*gauss((p.y-.106)/.09)*gauss((p.x-.02)/.21);
    vec2 g=vec2(a*66.,log(1.+elevation)*103.);
    vec2 width=max(fwidth(g),vec2(.0001));
    vec2 grid=1.-smoothstep(vec2(0.),width*.87*max(1.,uHeight/1070.),abs(fract(g)-.5));
    base+=ringLight*max(grid.x,grid.y)*.035*smoothstep(.55,1.24,elevation)*(1.-smoothstep(1.22,1.88,elevation));
    base+=.009*(rand(gl_FragCoord.xy)-.5);
    gl_FragColor=vec4(base,1.);
  }`,{depthWrite:false,depthTest:true});
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  sky.frustumCulled=false;sky.renderOrder=10;scene.add(sky);
}

// Free-floating crystals of light at different depths.
export function motes(scene){
  const count=430, rng=sequence(3230),pos=[];
  for(let i=0;i<count;i++)pos.push((rng()-.5)*36,rng()**2*9,18-rng()*36);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const mat=shader(`
    uniform float uTime,uHeight;
    varying float alpha,size;
    void main(){
      vec3 p=position;
      float phi=position.x*93.+position.z*46.;
      p.x+=.26*sin(uTime*.22+phi);p.y+=.21*sin(uTime*.34+phi*2.)+.19;
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      size=clamp(62./-v.z,2.,14.)*uHeight/850.;
      gl_PointSize=max(2.,size);
      alpha=(.2+.63*pow(.5+.5*sin(uTime*1.17+phi),2.))*smoothstep(3.,7.,-v.z);
    }`,`
    varying float alpha,size;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(vec3(.53,.86,1.)*(gauss(r*9.)+.24*gauss(r*4.)),alpha);
    }`,{transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  scene.add(new T.Points(geo,mat));
}
