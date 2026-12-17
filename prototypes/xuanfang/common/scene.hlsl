cbuffer Frame : register(b0) { float4 u_params; };
Texture2D u_base : register(t0); SamplerState u_base_sampler : register(s0);
Texture2D u_reflect : register(t1); SamplerState u_reflect_sampler : register(s1);
Texture2D u_slopes : register(t2); SamplerState u_slopes_sampler : register(s2);
Texture2D u_noise : register(t3); SamplerState u_noise_sampler : register(s3);
Texture2D u_strata : register(t4); SamplerState u_strata_sampler : register(s4);
Texture2D u_basin : register(t5); SamplerState u_basin_sampler : register(s5);
Texture2D u_lighting : register(t6); SamplerState u_lighting_sampler : register(s6);

float4 VSMain(uint id : SV_VertexID) : SV_Position {
    float2 uv=float2((id<<1)&2,id&2);
    return float4(uv*float2(2,-2)+float2(-1,1),0,1);
}
float gauss(float v) { return exp(-v*v); }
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
    float balance=u_lighting.Sample(u_lighting_sampler,uv).a-160./255.;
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
    float3 deep=float3(.038,.056,.097),tint=float3(.143,.286,.58),key=float3(.413,.622,1.);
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
    float3 city=.66*u_reflect.Sample(u_reflect_sampler,ray).rgb+.17*(u_reflect.Sample(u_reflect_sampler,ray-blur).rgb+u_reflect.Sample(u_reflect_sampler,ray+blur).rgb);
    float fresnel=pow(1-saturate(dot(-view,normal)),3.);
    float reflected=(.018+.77*fresnel)*(.32+.68*pool)*(1-.94*smoothstep(.10,.70,nearValue));
    float3 water=lerp(floorLight,city,reflected);
    water+=tint*(.29*illumination+.05*pool*(1-nearValue));
    water+=key*(.237*shaft+.096)*exp(-3.9*nearValue);
    water+=tint*(.096+.049*pool)*gauss((nearValue-.56)/.21);
    water+=tint*.073*gauss((s.x-.11)/.21)*gauss((nearValue-.74)/.19);
    water-=tint*.067*gauss((s.x+.21)/.156)*gauss((nearValue-.37)/.21);
    float h=nearValue+.032*facing;
    float x=s.x+.062*(h-.24)+.004*slope2.x+.005*facing;
    float glassEdge=n(float2(x*174,h*6.4)+.085*wave);
    water+=key*core*(.22*(glassEdge-.45)+.079*wave.y);
    float lightLine=gauss(x/.006)*gauss((h-.32)/.194);
    float strip=gauss((x-.055-.36*(h-.34))/.007)*gauss((h-.35)/.046);
    float lamp=gauss((h-.407)/.033)*gauss(x/.008);
    water+=key*(.242*lightLine+.16*strip)+float3(1,.68,.34)*.41*(.33*lamp+.24*strip);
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
float4 PSMain(float4 pixel : SV_Position) : SV_Target {
    float2 uv=pixel.xy/u_params.yz;
    float4 base=u_base.Sample(u_base_sampler,uv);
    float2 ndc=float2((uv.x*2-1)*(u_params.y/u_params.z),1-uv.y*2);
    const float pitch=.261, tangent=.823458; // tan(79 degrees / 2)
    float sy=sin(pitch),cy=cos(pitch);
    float3 direction=float3(ndc.x*tangent,ndc.y*tangent*cy+sy,ndc.y*tangent*sy-cy);
    float distance=-.71/min(-.00001,direction.y);
    float3 pos=float3(0,.71,-5)+direction*distance;
    float3 mirrorRay=pos-float3(0,-.71,-5);
    float forward=dot(mirrorRay,float3(0,-sy,-cy));
    float2 mirrorUV=.5+float2(mirrorRay.x/(tangent*(u_params.y/u_params.z)),dot(mirrorRay,float3(0,cy,-sy))/tangent)/(2*max(.0001,forward));

    float pulse=.028*sin(2.094395*u_params.x);
    float city=gauss((uv.x-.5)/.18)*gauss((uv.y-.54)/.18);
    float3 color=base.rgb*(1+pulse*city);
    float2 cells=uv*float2(48,27)+float2(0,u_params.x*.045);
    float2 cell=floor(cells), local=frac(cells)-.5;
    float seed=frac(sin(dot(cell,float2(127.1,311.7)))*43758.5453);
    float spark=step(.989,seed)*gauss(length(local)/.11)*(.5+.5*sin(u_params.x+seed*20));
    color+=float3(.18,.31,.55)*spark*(1-smoothstep(.55,.7,uv.y));
    [branch] if(base.a > 0.001) {
        float3 water=waterColor(uv*float2(1600,900),pos,mirrorUV);
        color=lerp(color,water,base.a);
    }
    return float4(color,1);
}

