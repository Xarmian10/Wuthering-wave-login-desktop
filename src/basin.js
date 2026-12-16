// World-space lookup for the continuous Blender basin. The horizontal
// mapping packs the banks more densely than the outer snowfield.
export const basinField=`
  uniform sampler2D basinMap;
  vec3 basinAt(vec2 p){
    vec2 size=vec2(textureSize(basinMap,0));
    vec2 uv=vec2(.5+.59375*p.x/(6.+abs(p.x)),log(max(1.,-5.-p.y))/log(60.));
    vec3 field=textureLod(basinMap,(uv*(size-1.)+.5)/size,0.).rgb;
    float z=field.r*2.-1.;
    return vec3(.75*z*abs(z),field.g,field.b);
  }
  // Fit the bed slope along the refracted ray with one extra height sample.
  // Solve depth = travel * (downward ray speed + uphill bed speed).
  // The wave's actual elevation is the origin, including during run-up.
  vec3 bedHit(vec3 surface,vec3 ray,float bedY,out float travel){
    float depth=max(0.,surface.y-bedY);
    float estimate=depth/max(.2,-ray.y);
    float rise=basinAt(surface.xz+ray.xz*estimate).r-bedY;
    // Limit extrapolation when the bed drops away almost parallel to the ray.
    travel=estimate*depth/max(.0001,max(.55*depth,depth+rise));
    return surface+ray*travel;
  }
`;
