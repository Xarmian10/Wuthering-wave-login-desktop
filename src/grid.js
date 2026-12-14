// A single outgoing pulse on the actual bank and mountain triangles. Both
// camera passes sample the same world coordinates, including mesh scale.
export const terrainWave=`
  uniform vec4 waveClock, waveBand;
  uniform float shoulder,wavePower;
  float gridLines(vec2 uv,vec2 footprint){
    vec2 dist=abs(fract(uv+.5)-.5)/footprint;
    vec2 aa=1.-smoothstep(vec2(.0),vec2(.88*max(1.,uHeight/1080.)),dist);
    aa*=1.-smoothstep(vec2(.20),vec2(.61),footprint);
    return max(aa.x,aa.y);
  }
  vec3 terrainWave(vec3 base,vec3 world,float vPath){
    if(wavePower==0.)return base;
    vec3 p=world-vec3(0.,.71,-5.);
    float r=length(p*vec3(.86,.64,1.));
    // Evaluate both adjacent crests. Even if waves overlap, the dim
    // shoulders don't add up to a second highlight at the cycle seam.
    float phase=waveClock.x, period=waveClock.y;
    float age=mod(phase-waveClock.w-vPath*waveClock.z,period);
    float incoming=period-age;
    float tail=1.-smoothstep(waveBand.x,waveBand.x+waveBand.w,age);
    float lead=1.-smoothstep(waveBand.x,waveBand.x+waveBand.z,incoming);
    float core=gauss(min(age,incoming)/waveBand.y);
    // Short face followed by a longer, low-intensity wake.
    float wave=mix(shoulder*max(tail*tail,lead),1.,core);
    vec2 uv=mat2(.997,-.077,.077,.997)*vec2(p.x,-p.z)/3.2;
    vec2 footprint=max(fwidth(uv),vec2(.0001));
    if(wave<=0.)return base;
    float line=gridLines(uv,footprint);
    line=mix(gridLines(uv*2.,footprint*2.),line,smoothstep(45.,95.,r));
    line=mix(gridLines(uv*4.,footprint*4.),line,smoothstep(9.,26.,r));
    line=mix(gridLines(uv*8.,footprint*8.),line,smoothstep(5.,11.,r));
    float brightness=mix(.88,1.,smoothstep(3.,38.,r))*(1.-.30*lightMix.z);
    vec3 light=mix(rimLight,vec3(.70,1.,.98),.35);
    float intensity=wave*brightness*wavePower;
    vec3 tint=base+light*intensity*(.10+.085*core)*(1.-base*.72);
    return tint+intensity*line*light*(.375-.205*sat(base.g));
  }`;
