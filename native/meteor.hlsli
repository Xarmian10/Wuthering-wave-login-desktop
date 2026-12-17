// Lahai-Roi. Projection, trail profile and the two independent clocks from src/sky.js.
float meteorLight(float2 p,float t,float2 origin,float speed,float footprint){
    float2 v=p-origin-float2(-1,-.51)*speed*t;
    float along=dot(v,float2(.891,.454));
    float off=dot(v,float2(-.454,.891));
    // Integrate the narrow tail over the angular pixel footprint. Match the
    // variance and preserve its energy as the desktop render budget changes.
    const float sigma=.00053;
    float width=sqrt(sigma*sigma+footprint*footprint/6.);
    float light=gauss(off/width)*(sigma/width)*exp(-abs(along)*20.)*smoothstep(-.001,0.,along)
              +.35*gauss(off/.002)*gauss(along/.045)+gauss(length(v)/.002);
    return light*smoothstep(0.,.32,t)*(1.-smoothstep(.72,1.7,t));
}
float3 meteors(float3 ray){
    float first=fmod(u_params.x+.55,18.),second=fmod(u_params.x+14.,27.);
    float intensity=0;
    [branch] if(min(first,second)<1.7){
        float2 v=ray.xy/max(.0001,length(ray.xz));
        float2 p=float2(v.x*(1.+.5*v.x*v.x),v.y);
        float footprint=1.648672772/max(u_params.z,u_params.y*9./16.);
        if(first<1.7)intensity+=meteorLight(p,first,float2(.59,.5),.22,footprint);
        if(second<1.7)intensity+=meteorLight(p,second,float2(-.24,.43),.205,footprint);
        float haze=exp(-pow(max(0.,p.y)*7.7,1.45))*.96;
        intensity*=1.-haze;
    }
    return float3(.64,.84,1.)*intensity;
}
float3 meteorReflection(float2 uv){
    // The reflection target is stored bottom-up, pitched down from the mirrored eye.
    float2 q=(uv*2-1)*float2(16./9.,1.)*.824336386;
    return meteors(float3(q.x,q.y*cos(.261)-sin(.261),-q.y*sin(.261)-cos(.261)));
}
