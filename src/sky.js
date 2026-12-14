import {projection,streamGLSL} from './projection.js';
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
    if(h>density)return vec3(0.);
    vec2 d=(fract(g)-.18-.64*vec2(rand(id),rand(id+8.41)))/scale;
    float r=length(d),m=pow(rand(id+15.2),6.);
    float pix=max(.00032,.65/uHeight);
    float glow=gauss(r/(pix+.00038*m))*(.34+m)*min(1.,.00068/pix);
    glow+=.14*m*gauss(r/.0036);
    glow+=.23*m*m*(gauss(d.x/.00032)*gauss(d.y/.006)+gauss(d.y/.00027)*gauss(d.x/.004));
    float twinkle=.82+.18*sin(uTime*(.8+2.*h)+phase+id.x*62.+id.y*12.);
    return mix(vec3(.47,.67,1.),vec3(1.,.94,.86),rand(id+2.54))*glow*twinkle;
  }
  ${projection}
  ${streamGLSL}
  vec3 rings(vec2 p){
    float d=crossStream(p);
    float x=p.x-800.;
    float u=x-4.*uTime;
    float l=n(vec2(u*.014,d*.76));
    float b=.49*n(vec2(.003*u,d*.39))+.31*n(vec2(7.,d*1.1))+.2*n(vec2(19.,d*2.9));
    float aura=gauss(d/79.)*(.10+.12*fb(vec2(u/85.,d/28.)));
    float fade=smoothstep(256.,734.,p.x)*(1.-smoothstep(1003.,1260.,p.x));
    float detail=.45+.94*b+.33*l;
    // Separated lanes of ice, shadow gaps and a finer outer strand.
    float lanes=.57*gauss((d+32.)/5.2)+.18*gauss((d+41.)/2.5);
    lanes+=.34*gauss((d+22.)/1.1)+.24*gauss((d+17.)/2.7);
    lanes+=.16*gauss((d+51.)/.9)+.21*gauss((d+36.)/.75);
    float core=.71*gauss((d+5.)/10.)+.69*gauss((d-11.)/9.);
    core+=.15*gauss((d-2.)/23.)+.28*gauss((d-23.)/1.4);
    float outer=.49*gauss((d-53.)/7.)+.18*gauss((d-45.)/1.6)+.11*gauss((d-65.)/2.);
    vec3 c=vec3(.32,.68,.77)*aura;
    c+=vec3(.66,.93,.79)*lanes*detail;
    c+=vec3(.75,.91,.76)*core*(.56+.83*b+.12*l);
    c+=vec3(.48,.68,.79)*outer*detail;
    float knots=fb(vec2(u*.04,d*.09));
    c+=vec3(.36,.38,.42)*gauss((d-16.)/48.)*gauss(x/194.)*(.33+knots);
    c+=vec3(.19,.27,.25)*gauss(d/45.)*pow(l,4.);
    float dissolve=.46+.64*fb(vec2(u*.013,d*.115));
    return (1.-exp(-c*.79))*fade*mix(dissolve,1.,smoothstep(383.,830.,p.x));
  }
  vec3 meteor(vec2 p,float period,float offset,vec2 origin,float speed){
    float t=mod(uTime+offset,period);
    if(t>=1.7)return vec3(0.);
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
    base=mix(base,cloud,plume*(.35+.27*lightMix.z));
    base+=cloud*(.10+.15*lightMix.z)*(high-.43);
    base+=vec3(.07,.08,.105)*pow(gal,2.5)*veil;
    vec3 dots=stars(p+1.,49.,.32,1.)+stars(p,119.,.19,3.)*.52+stars(p+5.,237.,.12,2.)*(.06+gal*.26);
    base+=dots*dot(lightMix,vec4(.12,.07,.07,.23))*smoothstep(.09,.29,p.y);
    vec3 band=rings(composition(normalize(ray)))*(1.07+.18*lightMix.z);
    base+=band*(1.-base*.73)*ringLight*vec3(1.55,1.,.92);
    p.x=orbit.x;
    base+=meteor(p,18.,.55,vec2(.59,.5),.22)+meteor(p,27.,14.,vec2(-.24,.43),.205);
    float haze=exp(-pow(y*7.7,1.45))*(.84+.25*clouds);
    base=mix(base,horizon(p.x),sat(haze));
    base+=glow*.105*gauss((p.y-.106)/.09)*gauss((p.x-.02)/.21);
    vec2 g=vec2(a*66.,log(1.+elevation)*103.);
    vec2 width=max(fwidth(g),vec2(.0001));
    vec2 grid=1.-smoothstep(vec2(0.),width*.87*max(1.,uHeight/1070.),abs(fract(g)-.5));
    base+=ringLight*max(grid.x,grid.y)*.023*smoothstep(.55,1.24,elevation)*(1.-smoothstep(1.22,1.88,elevation));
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
      alpha=(.11+.4*pow(.5+.5*sin(uTime*1.17+phi),2.))*smoothstep(3.,7.,-v.z);
    }`,`
    varying float alpha,size;
    void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(vec3(.53,.86,1.)*(gauss(r*9.)+.24*gauss(r*4.)),alpha);
    }`,{transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  scene.add(new T.Points(geo,mat));
}
