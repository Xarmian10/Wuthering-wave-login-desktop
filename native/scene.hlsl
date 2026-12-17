#include "frame.hlsli"
Texture2D u_base : register(t0); SamplerState u_base_sampler : register(s0);
Texture2D u_reflect : register(t1); SamplerState u_reflect_sampler : register(s1);
Texture2D u_slopes : register(t2); SamplerState u_slopes_sampler : register(s2);
Texture2D u_noise : register(t3); SamplerState u_noise_sampler : register(s3);
Texture2D u_strata : register(t4); SamplerState u_strata_sampler : register(s4);
Texture2D u_basin : register(t5); SamplerState u_basin_sampler : register(s5);
Texture2D u_lighting : register(t6); SamplerState u_lighting_sampler : register(s6);
Texture2D u_next : register(t7); SamplerState u_next_sampler : register(s7);
Texture2D u_nextReflect : register(t8); SamplerState u_nextReflect_sampler : register(s8);
Texture2D u_mask : register(t9); SamplerState u_mask_sampler : register(s9);
Texture2D u_shore : register(t10); SamplerState u_shore_sampler : register(s10);

float4 VSMain(uint id : SV_VertexID) : SV_Position {
    float2 uv=float2((id<<1)&2,id&2);
    return float4(uv*float2(2,-2)+float2(-1,1),0,1);
}
float gauss(float v) { return exp(-v*v); }
#include "meteor.hlsli"
Texture2D u_liveMirror : register(t11);
SamplerState u_liveMirror_sampler : register(s11);
float3 reflectAt(float2 uv) {
    float3 result=lerp(u_reflect.Sample(u_reflect_sampler,uv).rgb,
                u_nextReflect.Sample(u_nextReflect_sampler,uv).rgb,u_blend.x);
    [branch] if(u_params.w<.5){
        float4 sky=u_liveMirror.SampleLevel(u_liveMirror_sampler,uv,0);
        result=result*(1-sky.a)+sky.rgb;
    }else if(u_params.w<1.5)result+=meteorReflection(uv);
    return result;
}
float n(float2 p) {
    float2 i=floor(p), f=frac(p);
    return u_noise.Sample(u_noise_sampler,(i+f*f*(3-2*f)+.5)/512).r;
}
float fb(float2 p) { return dot(u_noise.Sample(u_noise_sampler,p*.126).ba,float2(.78,.22)); }
float3 basinAt(float2 p) {
    uint w,h; u_basin.GetDimensions(w,h);
    float2 size=float2(w,h);
    float2 uv=float2(.5+.59375*p.x/(6+abs(p.x)),log(max(1.,-5-p.y))/log(60.));
    float3 field=u_basin.SampleLevel(u_basin_sampler,(uv*(size-1)+.5)/size,0).rgb;
    float z=field.r*2-1;
    return float3(.75*z*abs(z),field.g,field.b);
}
float valleyLight(float3 positionWorld) {
    float3 ray=positionWorld-float3(0,.71,-5);
    float2 uv=.5+float2(ray.x,-ray.y)/(max(.01,-ray.z)*float2(3.84,1.2));
    float2 edge=smoothstep(0,.04,min(uv,1-uv));
    float balance=dot(u_lighting.Sample(u_lighting_sampler,uv),u_light)-160./255.;
    return 1+edge.x*edge.y*clamp(balance*.78,-.21,.16);
}
float lakeBed(float2 bed) {
    float stone=fb(bed*float2(.73,1.04))-.5;
    float2 base=float2(.064*bed.x+.033*bed.y,-.041*bed.x+.129*bed.y);
    float2 relief=u_strata.Sample(u_strata_sampler,base+.023*stone).rg-.5;
    float chips=u_strata.Sample(u_strata_sampler,base*2.83+float2(.32,.41)).g-.5;
    float2 joints=float2(1.7*bed.x+.74*bed.y,-.98*bed.x+1.52*bed.y);
    float slab=n(joints+.19*stone);
    float seam=gauss((slab+.08*relief.x-.43)/.033);
    float2 grooves=bed*float2(7.4,19.1);
    grooves.y+=stone*2.23+.71*n(grooves*.47);
    float sand=n(grooves)+.21*n(grooves*float2(2.23,1.82))-.605;
    float facet=smoothstep(-.069,.091,sand)-.47;
    return .22*stone+.19*relief.x+.15*relief.y+.082*chips+.077*facet+.14*(slab-.48)-.079*seam;
}
float3 waterColor(float2 screen, float3 pos, float2 uv) {
    float2 s=(screen-float2(800,596))/float2(800,304);
    float range=max(0.,s.y), nearValue=min(1.,range);
    float2 p=float2(29*s.x/(.68+.59*range),49*log(.53+range)+4.8*s.x*s.x);
    float2 broad=u_slopes.Sample(u_slopes_sampler,p*.018).rg-.5;
    p+=.52*broad;
    float4 kx=float4(1.08,-1.63,2.06,-.89),kz=float4(1.76,.87,-1.34,-2.55);
    float clock=6.2831853*fmod(u_params.x,12.)/12.;
    float4 phase=p.x*kx+p.y*kz+float4(.17,1.46,3.71,5.04);
    float4 slope=cos(phase-clock*float4(3,4,5,6))*float4(.17,.135,.113,.085)*rsqrt(kx*kx+kz*kz);
    float2 wave=float2(dot(slope,kx),dot(slope,kz));
    float2 ripples=u_slopes.Sample(u_slopes_sampler,p*.041+.002*wave).ba-.5;
    float2 slope2=wave+.53*ripples;
    float facing=slope2.y+.25*s.x*slope2.x;
    float3 view=normalize(pos-float3(0,.71,-5));
    float3 normal=normalize(float3(.028*slope2.x,1,.028*slope2.y));
    float3 transmitted=refract(view,normal,.75);
    float depth=max(.01,-5-pos.z);
    float3 terrain=basinAt(pos.xz);
    float shoal=1-smoothstep(2.,8.4,depth);
    float waterDepth=max(0.,-terrain.r);
    float margin=1-smoothstep(-.009,.031,waterDepth+.014*(fb(pos.xz*9)-.5));
    float bedDepth=max(0.,-terrain.r);
    float estimate=bedDepth/max(.2,-transmitted.y);
    float rise=basinAt(pos.xz+transmitted.xz*estimate).r-terrain.r;
    float path=estimate*bedDepth/max(.0001,max(.55*bedDepth,bedDepth+rise));
    float3 hit=pos+transmitted*path;
    float mineral=lakeBed(hit.xz);
    float3 deep=u_light.x*float3(.062,.086,.091)+u_light.y*float3(.095,.235,.313)+u_light.z*float3(.126,.09,.129)+u_light.w*float3(.038,.056,.097);
    float3 tint=u_light.x*float3(.398,.617,.756)+u_light.y*float3(.36,.729,.907)+u_light.z*float3(.91,.543,.392)+u_light.w*float3(.143,.286,.58);
    float3 key=u_light.x*float3(.79,.94,1.)+u_light.y*float3(.761,.929,1.)+u_light.z*float3(1.,.776,.53)+u_light.w*float3(.413,.622,1.);
    float pool=gauss((s.x-.041)/.57),shaft=gauss(s.x/.19);
    float illumination=pool*exp(-2.42*nearValue);
    float3 floorLight=deep+tint*(.112+.60*pool)*(.108+.89*exp(-2.78*nearValue));
    float clarity=exp(-1.18*path);
    float3 bedColor=floorLight+lerp(tint,key,.38)*mineral*(.26+.47*pool)*(.45+.55*shoal);
    floorLight=lerp(floorLight,bedColor*valleyLight(hit),clarity);
    float2 ray=uv+float2(0,.107*(1-smoothstep(.06,.94,nearValue)));
    float core=gauss(s.x/.17)*gauss((nearValue-.18)/.18);
    ray+=float2(.0034*slope2.x+.0028*facing,.014*facing)*(.63+.45*shaft+.68*core);
    float2 blur=float2(.00051,.0012+.001*abs(facing));
    float3 city=.66*reflectAt(ray)+.17*(reflectAt(ray-blur)+reflectAt(ray+blur));
    float fresnel=pow(1-saturate(dot(-view,normal)),3.);
    float reflected=(.018+.77*fresnel)*(.32+.68*pool)*(1-.94*smoothstep(.10,.70,nearValue));
    float3 water=lerp(floorLight,city,reflected);
    water+=tint*(.29*illumination+.05*pool*(1-nearValue));
    water+=key*(.237*shaft+.096)*exp(-3.9*nearValue);
    water+=tint*(.096+.049*pool)*gauss((nearValue-.56)/.21);
    water+=tint*.073*gauss((s.x-.11)/.21)*gauss((nearValue-.74)/.19);
    water-=tint*.067*gauss((s.x+.21)/.156)*gauss((nearValue-.37)/.21);
    water+=u_light.x*float3(.078,.072,.064)*gauss((s.x-.049)/.119)*gauss((nearValue-.103)/.142);
    water+=u_light.x*float3(.049,.046,.018)*gauss((s.x+.39)/.22)*gauss((nearValue-.41)/.22);
    float h=nearValue+.032*facing;
    float x=s.x+.062*(h-.24)+.004*slope2.x+.005*facing;
    float glassEdge=n(float2(x*174,h*6.4)+.085*wave);
    water+=key*core*(.22*(glassEdge-.45)+.079*wave.y);
    float lightLine=gauss(x/.006)*gauss((h-.32)/.194);
    float strip=gauss((x-.055-.36*(h-.34))/.007)*gauss((h-.35)/.046);
    float lamp=gauss((h-.407)/.033)*gauss(x/.008);
    water+=key*(.242*lightLine+.16*strip)+float3(1,.68,.34)*(.41+.59*u_light.x)*(.33*lamp+.24*strip);
    float2 crease=p*float2(1.09,2.64)+.49*ripples+.135*wave;
    float ridge=n(crease)+.24*n(crease*float2(2.61,1.85))-.62;
    float tilt=n(crease*float2(.73,1.26)+.52*ridge)-.5;
    float trough=smoothstep(-.093,.07,ridge+.56*tilt)-.5;
    float litFace=smoothstep(.21,.38,facing);
    float glint=gauss((ridge-.082)/(.089+.12*fwidth(ridge)))*litFace;
    water+=key*(.27+.73*pool)*(.029*facing+.043*ripples.y+.048*ridge+.058*trough+.121*glint);
    water=lerp(water,floorLight+key*(.06+.042*mineral),.38*margin)*(1-.09*terrain.g*margin);
    float peak=max(water.r,max(water.g,water.b)),over=max(0.,peak-.86);
    return water*(1-over*over/((.20+over)*max(.01,peak)));
}
float shoreline(float d,float east) {
    uint w,h;u_shore.GetDimensions(w,h);
    float i=saturate(1-log(max(d,.3))/log(60.))*(w-1);
    float4 banks=u_shore.SampleLevel(u_shore_sampler,float2((i+.5)/w,.5),0);
    return dot(lerp(banks.rg,banks.ba,east),float2(256,1))*(32./257.);
}
float4 tideFront(float2 p) {
    float d=max(.3,-p.y-5),east=step(0,p.x);
    float4 result=float4(1,0,1,0);
    if(d>=12.1){
        float side=smoothstep(-3,4,p.x);
        float2 q=float2(p.x/lerp(10.82,14.4,side),(d-14)/7.6);
        float phase=frac(u_tide.x+.148+.081*side);
        float ageFar=frac(phase+.335);
        float primary=smoothstep(.094,.234,phase)*(1-smoothstep(.332,.493,phase));
        float echo=.46*smoothstep(.16,.27,ageFar)*(1-smoothstep(.29,.384,ageFar));
        float t=echo>primary?ageFar:phase;
        float fold=.013*sin(p.x*1.41+4*t)+.006*sin(d*3.1-p.x*2.7-8*t);
        result=float4((length(q)-(.994+.47*(t-.292))+fold)*10,
          (primary+echo)*smoothstep(12.1,15.9,d)*smoothstep(1.7,5.8,abs(p.x))*u_tide.z,.46-.19*side,t);
    } else {
    float limit=shoreline(d,east),outer=smoothstep(5.35,8.5,d),along=d+east*23;
    float age=frac(u_tide.x+.215*east+.19*outer+.022*sin(1.6*along));
    float reach=lerp(1,1.63,east)+outer*(.79+east*.23)+max(0,d-10)*.14;
    float bend=1.04+1.14*exp(-1.11*max(0,d-1.66));
    float origin=reach*(bend+.42*outer+.23*east);
    float center=lerp(origin+reach*3.25*(age-.225),min(limit+.13,origin+1.85*reach),smoothstep(.22,.74,age))-.61*reach*smoothstep(.68,.99,age);
    float scallop=.059*sin(4.3*along-6.28*age)+.027*sin(9.7*along+9.4*age)+.011*sin(21.3*along-12.5*age);
    float life=smoothstep(.006,.176,age)*(1-smoothstep(.59,.986,age));
    life*=(1-.91*gauss((d-5.73)/.77))*(1-smoothstep(8.5,12.1,d));
    life*=1-east*(.26+.37*exp(-.51*(d-5.3)*(d-5.3)));
    float width=(.119+.096*exp(-.9*max(0,d-1.62)))*reach;
    width*=1+.22*sin(5.67*along+8*age)+.35*smoothstep(.22,.74,age);
    result=float4(abs(p.x)-center+scallop*reach,life*u_tide.y,width,age);
    }
    return result;
}
float3 lahaiWater(float3 pos,float2 uv) {
    float2 p=pos.xz;
    float depth=max(.01,-5-p.y),daylight=u_light.y+u_light.z;
    float3 terrain=basinAt(p);
    float fetch=fb(p*.61+float2(.014,.025)*u_params.x);
    float2 q=p+float2(.15,-.26)*(fetch-.5);
    float2 a=u_slopes.Sample(u_slopes_sampler,q*.129+float2(.002,-.009)*u_params.x).rg-.5;
    float2 b=u_slopes.Sample(u_slopes_sampler,float2(.31*q.x+.17*q.y,-.17*q.x+.31*q.y)+float2(-.008,.015)*u_params.x).ba-.5;
    float2 micro=u_slopes.Sample(u_slopes_sampler,float2(1.21*p.x-.57*p.y,.26*p.x+1.92*p.y)+.043*a-float2(.021,.028)*u_params.x).rg-.5;
    float2 wave=(a+.72*b+.38*micro)*(.62+.86*fetch);
    float3 view=normalize(pos-float3(0,.71,-5));
    float3 normal=normalize(float3(.144*wave.x,1,.144*wave.y));
    float fres=pow(1-saturate(dot(-view,normal)),3.);
    float grain=fb(p*float2(9.3,11.1))-.5;
    float shelf=1-smoothstep(1.7,6.7,depth);
    float3 ray=refract(view,normal,.75);
    float bedDepth=max(0.,-terrain.r);
    float estimate=bedDepth/max(.2,-ray.y);
    float rise=basinAt(p+ray.xz*estimate).r-terrain.r;
    float travel=estimate*bedDepth/max(.0001,max(.55*bedDepth,bedDepth+rise));
    float3 hit=pos+ray*travel;
    float2 bedding=float2(.041*hit.x-.048*hit.z,.078*hit.x+.022*hit.z);
    bedding+=float2(.02,-.011)*(n(hit.xz*3.2)-.5)+.019*(fb(hit.xz*1.34)-.5);
    float2 slab=u_strata.Sample(u_strata_sampler,bedding).rg-float2(.51,.49);
    float2 chips=u_strata.Sample(u_strata_sampler,float2(.347*hit.x-.094*hit.z,.099*hit.x+.51*hit.z)).rg-float2(.51,.49);
    float rock=dot(slab,float2(.084,.068))+dot(chips,float2(.041,.074))+.046*smoothstep(.13,.39,slab.y+.65*chips.y);
    float3 shade=(u_light.x*float3(101,127,167)+u_light.y*float3(115,153,187)+u_light.z*float3(136,146,132)+u_light.w*float3(86,96,139))/255.;
    float3 snow=(u_light.x*float3(211,234,250)+u_light.y*float3(239,255,255)+u_light.z*float3(255,245,211)+u_light.w*float3(177,194,230))/255.;
    float3 glow=(u_light.x*float3(171,191,223)+u_light.y*float3(101,197,234)+u_light.z*float3(192,204,161)+u_light.w*float3(196,178,229))/255.;
    float3 ring=(u_light.x*float3(145,242,239)+u_light.y*float3(141,233,223)+u_light.z*float3(141,237,230)+u_light.w*float3(154,239,239))/255.;
    float3 deep=(u_light.x*float3(24,45,76)+u_light.y*float3(18,52,75)+u_light.z*float3(22,45,49)+u_light.w*float3(25,30,60))/255.;
    float3 floorLight=u_light.x*float3(.145,.25,.34)+u_light.y*float3(.138,.176,.215)+u_light.z*float3(.117,.16,.20)+u_light.w*float3(.131,.205,.314);
    floorLight+=lerp(shade,snow,.55)*rock*1.67;
    float3 body=deep+shade*(.19+.016*u_light.y-.025*u_light.z);
    float channelDepth=max(.01,-basinAt(float2(0,hit.z)).r);
    float sediment=1-smoothstep(0,channelDepth,-hit.y);
    floorLight=lerp(floorLight,body+shade*(.026+.72*rock),.69*sediment);
    float3 col=lerp(body,floorLight*valleyLight(hit),exp(-travel*float3(3.96,3.12,2.81)));
    float basin=gauss((p.x+.1)/(.89+.16*length(pos-float3(0,.71,-5))));
    uv.y+=.079*(1-smoothstep(3,32,depth))*saturate((1-uv.y)*6);
    float2 distortion=wave*float2(.022,.042)*(.28+.86*smoothstep(1.7,6.,depth));
    uv+=distortion;
    float2 blur=float2(.0006,.0014+.29*abs(distortion.y))*(1+daylight*3);
    float3 mirror=reflectAt(uv)*.58+.21*(reflectAt(uv+blur)+reflectAt(uv-blur));
    float reflectance=lerp(.12+.59*fres,.027+.107*fres,daylight);
    col=lerp(col,mirror,reflectance)*(.94+.06*basin);
    col+=pow(mirror,3)*ring*basin*.14*(1-daylight);
    float ripple=.63*wave.y+.29*wave.x+.54*micro.y;
    col+=shade*(.055*ripple+.022*grain)*(.17+.83*shelf);
    col+=snow*.073*smoothstep(.26,.53,ripple)*shelf;
    float mist=smoothstep(3,15,depth);
    col=lerp(col,lerp(lerp(shade,glow,.54),body+.15*shade,daylight),mist*lerp(.34,.55,daylight));
    col*=lerp(.65+.35*smoothstep(1.35,6.5,depth),.98,daylight);
    float contact=smoothstep(-.006,.003,terrain.r+.005*grain+.002*wave.y);
    return lerp(col,shade,.39*contact)*(1-.092*terrain.g*sediment);
}
// The slope of the moving crest bends the reflected curtain and spiral together.
float swell(float4 wave,float d){
    float s=wave.x/wave.z;
    if(d>=12.1)return .012*wave.y*gauss(s);
    float roller=.021*gauss(s/(s>0?.72:1.55))-.005*gauss(.734847*(s+2.25));
    float wake=.0026*sin(3.9*s-13.*wave.w)*gauss(.489898*(s+3.1));
    return wave.y*(roller+wake)*(.31+.69/(1.+.51*max(0.,d-2.2)));
}
float3 coastWater(float3 pos,float2 uv) {
    float2 p=pos.xz;
    float d=max(.01,-5-p.y);
    float2 current=float2(.02,-.038)*u_params.x;
    float2 a=u_slopes.Sample(u_slopes_sampler,p*.129+current*.2).rg-.5;
    float2 b=u_slopes.Sample(u_slopes_sampler,float2(.31*p.x+.17*p.y,-.17*p.x+.31*p.y)-current*.37).ba-.5;
    float2 small=u_slopes.Sample(u_slopes_sampler,p*float2(.86,1.27)+.052*a+current).rg-.5;
    float2 ripple=u_slopes.Sample(u_slopes_sampler,p*float2(1.48,2.6)+.047*b-current*1.52).ba-.5;
    float2 w=a+.76*b+.47*small+.42*ripple;
    float nearValue=1-smoothstep(2,11,d),channel=gauss((p.x+.12)/(.92+.36*d));
    float3 terrain=basinAt(p);
    float shallows=1-smoothstep(0,.07,max(0,-terrain.r));
    float4 wave=tideFront(p);
    float3 surface=float3(p.x,swell(wave,d),p.y);
    float3 normal=normalize(cross(ddx(surface),ddy(surface)));
    float2 slope=normal.xz*sign(normal.y);
    uv.y+=1.55*pow(max(0,uv.y-.319),2);
    uv+=float2(.007,.015)*w*(.44+.75*(1-nearValue)+.31*shallows-.24*channel*nearValue);
    uv+=float2(.082,.058)*slope*(.07+.93*nearValue*nearValue);
    float2 blur=float2(.00039,.00075+.0016*abs(w.y));
    float3 reflected=.66*reflectAt(uv)+.17*(reflectAt(uv+blur)+reflectAt(uv-blur));
    float3 bed=lerp(float3(.113,.169,.177),float3(.27,.37,.391),channel*(.26+.73*(1-nearValue)));
    float fres=.21+.38*(1-nearValue)+.27*channel;
    float focus=channel*gauss((d-1.94)/.51);
    reflected*=1.-float3(.323,.276,.112)*focus;
    float eye=gauss(p.x/.48)*gauss((d-2.04)/.34);
    float3 col=lerp(bed,reflected*float3(.79,.91,.995),fres+.23*eye);
    col-=float3(.054,.065,.044)*eye;
    float glitter=smoothstep(.18,.47,w.y+.48*small.y);
    col+=float3(.047,.071,.085)*(.28+w.y+small.y*.49+glitter*.47+.88*ripple.y)*(.74+.44*(1-channel));
    col+=float3(.14,.125,.095)*gauss((p.x-.61)/.86)*gauss((d-4.1)/3.6);
    col*=1-.14*nearValue*nearValue;
    col+=float3(-.035,.001,.12)*channel*nearValue*max(0.,reflected.b-reflected.r);
    float3 ambient=u_light.x*float3(.052,.052,.098)+u_light.y*float3(.042,.134,.139)+u_light.z*float3(.122,.048,.025);
    float3 sun=u_light.x*float3(.17,.18,.27)+u_light.y*float3(.49,.444,.252)+u_light.z*float3(.64,.289,.096);
    float sunPath=gauss((p.x/d-.35-.17*w.x)/(.088+.16*nearValue));
    col+=ambient*(.84-.38*channel+.15*shallows)+sun*sunPath*(.06+.31*glitter+.21*max(0,w.y))*(1-.52*nearValue);
    {
        float u=wave.x/max(.01,wave.z);
        float foam=gauss(u/(.8+.2*abs(ripple.y)))*wave.y;
        foam*=.65+.35*fb(float2(p.y*5.42-u_tide.x*6,u*.64+u_tide.x*2.7));
        float3 foamTint=u_light.x*float3(.84,.9,1.04)+u_light.y*float3(1.09,1.052,.97)+u_light.z*float3(1.13,.934,.812)+u_light.w;
        col=lerp(col,float3(.81,.914,.94)*foamTint,saturate(foam));
    }
    return col;
}
float3 groundWave(float3 base,float3 world,float path) {
    float age=frac((u_waveClock.x-u_waveClock.w-path*u_waveClock.z)/max(.001,u_waveClock.y))*u_waveClock.y;
    float incoming=u_waveClock.y-age;
    float tail=1-smoothstep(u_waveBand.x,u_waveBand.x+u_waveBand.w,age);
    float lead=1-smoothstep(u_waveBand.x,u_waveBand.x+u_waveBand.z,incoming);
    float core=gauss(min(age,incoming)/max(.001,u_waveBand.y));
    float wave=lerp(u_wave.x*max(tail*tail,lead),1,core);
    float3 p=world-float3(0,.71,-5);
    float r=length(p*float3(.86,.64,1));
    float2 grid=float2(.997*p.x+.077*(-p.z),-.077*p.x+.997*(-p.z))/3.2;
    float scale=lerp(8.,1.,smoothstep(5,95,r));
    float2 dist=abs(frac(grid*scale+.5)-.5);
    float2 width=max(fwidth(grid*scale),.0001);
    float2 aa=(1-smoothstep(0,.88*max(1.,u_params.z/1080.)*width,dist))*(1-smoothstep(.20,.61,width));
    float intensity=wave*u_wave.y*smoothstep(.004,.026,world.y);
    float3 light=float3(.70,1.,.98);
    return base+light*intensity*(.10+.085*core)*(1-base*.72)+intensity*max(aa.x,aa.y)*light*(.375-.205*saturate(base.g));
}
float4 PSMain(float4 pixel : SV_Position) : SV_Target {
    float2 uv=pixel.xy/u_params.yz;
    float aspect=u_params.y/u_params.z;
    if(aspect>16./9.)uv.y=.5+(uv.y-.5)*(16./9.)/aspect;
    else uv.x=.5+(uv.x-.5)*aspect/(16./9.);
    float4 mask=u_mask.SampleLevel(u_mask_sampler,uv,0);
    float groundDepth=exp2((mask.b*256.+mask.a)*255./65535.*12.)-1.;
    float4 base=lerp(u_base.Sample(u_base_sampler,uv),u_next.Sample(u_next_sampler,uv),u_blend.x);
    float2 ndc=float2((uv.x*2-1)*(16./9.),1-uv.y*2);
    float pitch=u_params.w<.5?.258:.261;
    const float tangent=u_params.w>1.5?.823458:.824336386;
    float sy=sin(pitch),cy=cos(pitch);
    float3 direction=float3(ndc.x*tangent,ndc.y*tangent*cy+sy,ndc.y*tangent*sy-cy);
    float distance=-.71/min(-.00001,direction.y);
    float3 pos=float3(0,.71,-5)+direction*distance;
    float3 mirrorRay=pos-float3(0,-.71,-5);
    float signPitch=u_params.w<.5?1.:-1.;
    float forward=dot(mirrorRay,float3(0,signPitch*sy,-cy));
    float2 mirrorUV=.5+float2(mirrorRay.x/(tangent*(16./9.)),dot(mirrorRay,float3(0,cy,signPitch*sy))/tangent)/(2*max(.0001,forward));

    float pulse=.028*sin(2.094395*u_params.x);
    float city=gauss((uv.x-.5)/.18)*gauss((uv.y-.54)/.18);
    float3 color=base.rgb*(1+pulse*city*step(1.5,u_params.w));
    [branch] if(u_params.w>.5 && u_params.w<1.5 && groundDepth<.01 && mask.r<.001){
        color+=meteors(direction)*(1-mask.g);
    }
    if(u_params.w>.5 && u_params.w<1.5 && groundDepth>.01) {
        float cameraForward=dot(direction,float3(0,sy,-cy));
        float3 groundPos=float3(0,.71,-5)+direction*(groundDepth/max(.001,cameraForward));
        color=groundWave(color,groundPos,mask.g);
    }
    [branch] if(mask.r > 0.001) {
        float3 water;
        [branch] if(u_params.w>1.5) water=waterColor(uv*float2(1600,900),pos,mirrorUV);
        else if(u_params.w<.5) water=coastWater(pos,mirrorUV);
        else water=lahaiWater(pos,mirrorUV);
        color=lerp(color,water,mask.r);
    }
    return float4(color,1);
}
