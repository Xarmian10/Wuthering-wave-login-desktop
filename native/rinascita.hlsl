// Draw the original 1.4.9 funnel, orbiting particles and two folded curtains.
// The same geometry is projected from the camera and the reflected eye.
#include "frame.hlsli"
Texture2D skyMap; SamplerState skyMap_sampler;
Texture2D skyline; SamplerState skyline_sampler;
Texture2D noiseMap; SamplerState noiseMap_sampler;
Texture2D terrain; SamplerState terrain_sampler;
#define uTime u_params.x
#define uOrbit u_blend.y
#define lightMix u_light
#define reflected (u_blend.w>0.5)
static const float focal=545.89365;
float sq(float x){return x*x;}
float gauss(float x){return exp(-x*x);}
float3 dayColors(float3 dawn,float3 noon,float3 dusk){
    return dawn*lightMix.x+noon*lightMix.y+dusk*lightMix.z;
}
float2 turn(float angle,float2 v){
    float c=cos(angle),s=sin(angle);
    return float2(c*v.x-s*v.y,s*v.x+c*v.y);
}
float n(float2 p){
    float2 i=floor(p),f=frac(p);
    return noiseMap.SampleLevel(noiseMap_sampler,(i+f*f*(3.-2.*f)+.5)/512,0).r;
}
float fb(float2 p){
    return dot(noiseMap.SampleLevel(noiseMap_sampler,p*.126,0).ba,float2(.78,.22));
}
float2 crop(){
    float ratio=u_params.y/u_params.z*(9./16.);
    return min(1.,float2(ratio,1./ratio));
}
struct Vertex{
    float3 pos:ATTRIB0;
    float2 uv:ATTRIB1;
    float kind:ATTRIB2;
};
struct Fragment{
    float4 clipPos:SV_Position;
    float3 chart:TEXCOORD0;
    nointerpolation float kind:TEXCOORD1;
};
Fragment SkyVS(Vertex v){
    Fragment o;
    o.kind=v.kind;
    float3 pos=v.pos;
    float2 size=0;
    const float s=sin(.274),c=cos(.274);
    if(v.kind==1){
        float r=v.pos.x,seed=v.pos.z;
        float a=v.pos.y-uOrbit*(.041+.445*exp(-r*.015))*(.7+.61*seed);
        float2 q=float2(cos(a),.78*sin(a))*r;
        float d=392.+seed*52.+.18*r*sin(a);
        float2 xy=(float2(11,134)+float2(.899*q.x-.438*q.y,.438*q.x+.899*q.y))*d/focal;
        pos=float3(xy.x,.71+c*xy.y+s*d,-5.-c*d+s*xy.y);
        size=(v.uv-.5)*max(1.,(.91+1.94*seed)*u_params.z/900.)*2./u_params.yz;
        float alpha=.83*pow(saturate(seed),1.65)*(.47+.42*sin(seed*123.+uTime*(.42+.45*seed)));
        o.chart=float3(v.uv,alpha);
    }else{
        float depth=dot(pos-float3(0,.71,-5),float3(0,s,-c));
        o.chart=float3(v.uv*float2(1600,900),1)*depth;
        if(v.kind>=2){
            float phase=uTime*.32+depth*.047+v.uv.x*34.;
            pos.x+=.74*sin(phase+v.uv.y*3.);
            pos.y+=.51*cos(phase);
        }
    }
    float3 ray=pos-float3(0,reflected?-.71:.71,-5);
    float z=dot(ray,float3(0,sin(.258),-cos(.258)));
    float y=dot(ray,float3(0,cos(.258),sin(.258)));
    float2 clipXY=focal*float2(ray.x,reflected?-y:y)/float2(800,450)/crop();
    o.clipPos=float4(clipXY+size*z,.5*z,z);
    return o;
}

// Convert the captured gas into the orbital coordinates of the mesh.
float2 disk(float2 p){
  float2 xy=turn(.46,(p-float2(811.,316.)));
  return xy*float2(1.,1.22)/max(.6,1.+.00064*xy.y);
}
float2 projectDisk(float2 v){
  float2 xy=v*float2(1.,1./1.22);
  return float2(811.,316.)+turn(-.46,xy)/max(.6,1.-.00064*xy.y);
}
float3 gasSample(float2 uv,float2 dx,float2 dy){
  float3 gas=skyMap.SampleGrad(skyMap_sampler,uv,dx,dy).rgb;
  // Evaluate both scales at the moving material coordinate so fine
  // filaments track the cloud rather than sliding past it.
  float3 broad=skyMap.SampleLevel(skyMap_sampler,uv,4.).rgb;
  return gas+.78*clamp(gas-broad,-.049,.049);
}
float3 advect(float2 coord,float2 v,float speed,float phase,float2 dx,float2 dy){
  float a=(phase-.5)*speed;
  float2 source=coord+projectDisk(turn(-a,v))-projectDisk(v);
  return gasSample(source/float2(1600.,900.),dx,dy);
}
float3 skyFlow(float2 coord,float2 p,float2 size){
  float2 dx=ddx(p)/size,dy=ddy(p)/size;
  float2 v=disk(p);
  float r=length(v);
  float3 core=0;
  if(r>211.){
    core=gasSample(coord/size,dx,dy);
  }else if(r<88.){
    core=advect(coord,v,.205,uOrbit+.5,dx,dy);
  }
  if(r>42. && r<=211.){
    // Stagger the material samples so each one returns to its starting
    // streamline while the other is fully visible. Limits radial shear.
    float speed=(.078+.23*exp(-r*.021))*(1.-smoothstep(101.,211.,r));
    float phase=frac(uOrbit/4.2+.0013*r+.5);
    float mixB=.5+.5*cos(6.283185*phase);
    float3 a=advect(coord,v,speed*4.2,phase,dx,dy);
    float3 b=advect(coord,v,speed*4.2,frac(phase+.5),dx,dy);
    // Keep bright knots on a continuous orbit inside the eye.
    core=lerp(core,lerp(a,b,mixB),smoothstep(42.,88.,r));
  }
  return core;
}
// Bright streamers move continuously through the clouds. Local shear
// makes the inner blue knots overtake the warmer, slower outer arms.
float3 streamers(float2 p){
  float2 v=disk(p);
  float r=length(v);
  float t=uOrbit;
  float2 axis=v/max(1.,r);
  float2 fast=turn(-.38*t-.043*r,axis);
  float2 slow=turn(-.151*t-.019*r,axis);
  float sweep=r+12.*slow.y+4.*sin(4.2*slow.x+.021*r)+6.*fb(3.2*slow+float2(.036*r,.14*t));
  float core=gauss((r-35.)/18.);
  float arm=gauss((sweep-108.)/48.);
  float shell=gauss((sweep-178.)/43.);
  float silk=n(fast*4.5+float2(.26*r,.26*t));
  float knots=fb(slow*3.1+float2(.144*sweep,.13*t));
  float streak=fb(slow*3.2+float2(.32*sweep,.13*t+knots));
  float eddy=fb(13.*slow+float2(.17*r,knots*1.6)+4.*streak);
  float glow=.5+.5*(slow.x*slow.x-slow.y*slow.y);
  float hot=smoothstep(.42,.76,.33*knots+.32*streak+.35*eddy)*(.41+.59*sq(slow.x));
  float trail=gauss((r-32.+6.*fast.y+3.*sin(4.*fast.x)) / 2.8);
  float3 c=float3(.39,.89,1.)*core*(.56*trail+.58*silk)*(.62+.52*fast.x);
  c+=lerp(float3(.09,.43,.98),float3(1.,.86,.52),glow)*arm*hot*(.48+.42*glow);
  c+=float3(.074,.36,.95)*shell*hot*pow(max(0.,slow.y),2.);
  return c;
}
// A folded curtain is brightest at the lower edge. Different speeds
// of the broad folds and fine rays send light along the arc.
float3 curtain(float arc,float height,float weight,float seed){
  float t=uTime;
  float flow=arc*.014-seed-.39*t;
  float fold=n(float2(flow,seed+.155*t))-.5;
  float thread=arc+6.*fold+.043*height+1.6*sin(height*.031+seed+t*.4);
  float broad=n(float2(.037*thread+.27*t,seed+.09*t));
  float silk=n(float2(.38*thread-.38*t,seed+.25*t));
  float offset=height+22.*fold+7.*(broad-.5);
  float tail=gauss(offset/(offset>0.?14.+broad*65.:9.));
  float edge=gauss(offset/5.);
  float front=.51+.49*sin(arc*.03-t*1.04+seed+fold*1.73);
  float intensity=weight*(.26+.89*broad)*(.48+.90*silk)*(.49+1.18*front);
  float3 hue=lerp(float3(.068,.27,.87),float3(.11,.96,.96),broad);
  return hue*intensity*(.34*tail+.21*edge+.074*gauss(offset/51.));
}
// A long tapered fold can hang below a moving ribbon. Its tip trails
// the root and its fine threads brighten in sequence, like a curtain.
float pendant(float2 p,float width,float depth,float seed){
  float y=p.y/depth;
  float t=uTime*.38+seed;
  float x=p.x/width+.19*sin(t-2.3*y)+.12*sin(2.2*t-y);
  float taper=1.-smoothstep(.02,1.,y);
  float thread=n(float2(7.*x+t,y*.86));
  return gauss(x/(.10+.84*taper))*smoothstep(-.36,.05,y)*taper*
    (.56+.42*thread+.2*sin(t*1.6-x));
}
float3 aurora(float2 p,float3 sky,bool farLayer){
  float2 v=(p-float2(794.,218.))*float2(.98,1.18);
  float a=atan2(v.y,v.x);
  float bend=length(v)-280.+7.*sin(4.*a)+4.*cos(7.*a);
  float lower=smoothstep(-.30,.3,sin(a)-.26*cos(a));
  float cyan=smoothstep(.04,.37,sky.b-sky.r);
  float span=gauss((p.x-786.)/385.);
  float3 result=0;
  if(farLayer){
    result=curtain(p.x+.26*p.y,bend+15.,lower*cyan*.58,16.)*span*.38;
  }else{
    float3 light=curtain(p.x-.22*p.y,bend,lower*(.34+.87*cyan),6.);
    // Hanging rays on the left and the fine inner blue veil.
    float rays=.64*pendant(p-float2(625.,379.),11.,72.,4.)
              +.54*pendant(p-float2(659.,401.),8.,43.,2.)
              +1.68*pendant(p-float2(896.,358.),8.,70.,7.)
              +.54*pendant(p-float2(937.,435.),10.,44.,11.);
    // The two broken tips of the near arc sweep across one another.
    float x=p.x-740.,t=uTime*.33;
    float lip=p.y-(448.+.207*x-.00194*x*x)+2.2*sin(.042*x+t);
    float flicker=n(float2(.023*x-t,.078*lip));
    float tip=gauss((x+9.)/59.)*gauss(lip/(2.+7.*flicker));
    tip+=.85*gauss((x-13.)/42.)*gauss((lip+15.+.25*x)/4.);
    result=light*span*.38+rays*float3(.065,.222,.34)
          +tip*float3(.176,.219,.245)*(.6+.4*flicker);
  }
  return result;
}
// The full sky capture has a daylight tint. Its green channel follows
// cloud density, while the cyan excess separates the aurora from dust.
// The three palettes sample dark gas, lit clouds and the lower ribbons
// in the same part of the four supplied views, before adding emission.
float3 skylight(float2 p,float3 sky,float3 light){
  float g=sky.g;
  float cyan=sky.g-sky.r;
  float blue=sky.b-sky.g;
  float arc=smoothstep(.15,.33,cyan);
  float gold=smoothstep(.015,.146,.083-blue)*smoothstep(.31,.77,g);
  float sun=gauss((p.x-1070.)/384.)*gauss((p.y-448.)/179.);
  float frost=smoothstep(.72,.975,g);
  float3 shadow=dayColors(float3(.052,.069,.097),float3(.019,.059,.071),float3(.064,.071,.105))
              +lightMix.w*float3(.047,.058,.103);
  float3 gas=dayColors(float3(.456,.53,.655),float3(.645,.74,.762),float3(.762,.694,.687))
              +lightMix.w*float3(.196,.401,.646);
  float3 ribbon=dayColors(float3(.50,.615,.81),float3(.37,.712,.89),float3(.506,.717,.895))
              +lightMix.w*float3(.113,.425,.732);
  float3 dust=dayColors(float3(.026,.028,.026),float3(.149,.118,.011),float3(.175,.064,-.026))
              +lightMix.w*float3(.028,.014,.032);
  // Suppress scattered light in the gaps between the arms. The dark
  // sky and the crest whites keep separate ends of the transfer curve.
  float body=smoothstep(.14,.74,g);
  float mist=smoothstep(320.,461.,p.y)*smoothstep(870.,1000.,p.x);
  float3 col=shadow*(1.-.82*body)+g*lerp(gas,ribbon,arc)*(.72+.28*body);
  col+=dust*gold*(1.-.32*mist);
  col+=sun*dayColors(float3(.026,.031,.036),float3(.062,.059,.038),float3(.055,.039,.032))*(1.-arc)*(1.-mist);
  col+=float3(-.23,-.08,.38)*blue;
  float lower=smoothstep(376.,491.,p.y);
  col+=lower*(dayColors(float3(.073,.071,.047),float3(.009,.009,.018),float3(.025,.043,.066))
       +lightMix.w*float3(.037,.061,.058))*gauss((p.x-799.)/249.);
  // Preserve the small variations in the cloud knots and star trails.
  col+=float3(.17,.13,.09)*frost*frost*(1.-arc);
  float2 v=disk(p);
  float r=length(v);
  float eye=gauss(r/47.);
  float ring=smoothstep(.56,.98,g)*eye;
  col*=1.-.16*gauss(r/22.);
  col+=float3(.53,.67,.91)*ring*ring;
  col+=float3(.016,.052,.086)*eye;
  float3 tint=dayColors(float3(.52,.56,.79),float3(.53,.74,.9),float3(.55,.68,.95))
             +lightMix.w*float3(.22,.56,.89);
  col+=light*tint*(1.-col*.78);
  float peak=max(col.r,max(col.g,col.b)),over=max(0.,peak-.83);
  return col*(1.-over*over/((.18+over)*max(.01,peak)));
}
float4 vortex(float2 p){
  float radius=length(disk(p));
  float border=min(min(p.x,1600.-p.x),p.y);
  float last=skyline.SampleLevel(skyline_sampler,float2(p.x/1600.,.5),0).r*637.5;
  // The material occupies only sky rays. Extend the atmosphere outside
  // the original field of view for portrait and ultrawide monitors.
  float low=max(0.,p.y-last+34.);
  float2 samplePoint=float2(p.x,p.y-low+33.*(1.-exp(-low/33.)));
  float2 size=float2(1600.,900.);
  float3 sky=skyFlow(samplePoint,p,size);
  float cloud=fb(p*.016+float2(.008*uTime,0.));
  float3 air=lerp(float3(.066,.115,.143),float3(.18,.28,.342),smoothstep(8.,505.,p.y));
  air*=.87+.28*cloud;
  float mist=gauss((p.x-800.)/324.)*gauss((p.y-561.)/106.);
  air=lerp(air,float3(.69,.764,.811),mist*(.73+.24*cloud));
  float coverage=smoothstep(-21.,24.,border)*(1.-smoothstep(last+10.,last+68.,p.y));
  float3 base=lerp(air,sky,coverage);
  float3 light=float3(0,0,0);
  light=streamers(p)*.54;
  float flow=fb((p+float2(-3.1,1.7)*uOrbit)*.032);
  float veil=gauss((p.y-296.)/193.)*gauss((p.x-800.)/443.);
  float pulse=cos(radius*.029+uOrbit*1.32);
  base*=1.+veil*((flow-.49)*.08+.017*pulse);
  base=skylight(p,base,light);
  // Optical glint on the near upper edge of the eye. It occurs in
  // the camera, so the mirrored view sees only the luminous disk.
  if(!reflected){
    float2 delta=p-float2(803.,297.);
    float pulse=.88+.09*sin(uTime*1.81)+.045*sin(uTime*3.67);
    float width=max(1.,fwidth(p.y));
    float ray=gauss(delta.x/82.)*gauss(delta.y/(1.1+.4*width));
    float bloom=gauss(delta.x/80.)*gauss(delta.y/5.6);
    float spot=gauss(delta.x/31.)*gauss(delta.y/12.5);
    float halo=gauss(delta.x/95.)*gauss(delta.y/24.);
    base+=float3(.87,.982,1.)*pulse*(.055*ray+.04*bloom+.11*spot+.023*halo);
  }
  float alpha=1.-smoothstep(213.,277.,radius);
  return float4(base*alpha,alpha);
}

// Premultiplied blending lets one ordered mesh batch both replace the
// opaque core and add the light of the thin transparent outer curtains.
float4 SkyPS(Fragment f):SV_Target{
    float2 uv=.5+(f.clipPos.xy/u_params.yz-.5)*crop();
    float4 mask=terrain.SampleLevel(terrain_sampler,uv,0);
    float cover=reflected?mask.g:saturate(mask.r+mask.b*255.+mask.a*255.);
    if(cover>=1.)discard;
    float4 color;
    [branch] if(f.kind==0){
        color=vortex(f.chart.xy/f.chart.z);
    }else if(f.kind==1){
        float amount=f.chart.z*gauss(3.9*length(f.chart.xy-.5))*dot(lightMix,float4(.32,.19,.31,.44));
        color=float4(float3(.65,.94,1.)*amount,0.);
    }else{
        float2 p=f.chart.xy/f.chart.z;
        float3 gas=skyMap.Sample(skyMap_sampler,p/float2(1600,900)).rgb;
        float3 tint=dayColors(float3(.52,.56,.79),float3(.53,.74,.9),float3(.55,.68,.95))
                  +lightMix.w*float3(.22,.56,.89);
        float3 transmission=1.-gas*lerp(float3(.54,.58,.68),float3(.22,.35,.53),lightMix.w);
        float3 glow=aurora(p,gas,f.kind==2)*tint*transmission;
        color=float4(glow*(1.-smoothstep(526.,590.,p.y)),0.);
    }
    return color*(1.-cover);
}
