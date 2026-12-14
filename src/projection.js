export const cameraPitch=.261, verticalFov=79;

// Project world rays onto the fixed 1600 x 900 composition. Both the lake
// and the main pass see the same layout, even on an ultrawide display.
export const focal=450/Math.tan(verticalFov*Math.PI/360);
// Xuanfang's light sits at the spark origin, in camera-plane coordinates.
export const cityFocus=[800,489],cityDepth=278;
export const projection=`
  vec2 composition(vec3 ray){
    vec3 up=vec3(0.,${Math.cos(cameraPitch)},${Math.sin(cameraPitch)});
    return vec2(800.,450.)+${focal.toFixed(5)}*vec2(ray.x,-dot(ray,up))/
      max(.08,dot(ray,vec3(0.,up.z,-up.y)));
  }
`;

// Position and thickness along the broken planet's orbital plane.
export const stream=(x,offset)=>410+.512*(x-800)+.000043*(x-800)**2+offset*(1-.00072*(x-800));
export const streamGLSL=`
  float crossStream(vec2 p){
    float x=p.x-800.;
    return (p.y-410.-x*(.512+.000043*x))/(1.-.00072*x);
  }
`;
