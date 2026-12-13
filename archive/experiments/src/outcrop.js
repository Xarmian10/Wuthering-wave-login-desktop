import * as T from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {sequence,noise,rockNoise,smooth,clamp} from './common.js';

// Individual survey points for exposed edges, picked on a 1000 x 562.5 guide.
// The third coordinate is depth in world space. Back and side faces are solid.
const blocks=[
  // Broad tilted spine with a cleaved left face.
  [[364,239,-.48],[379,216,-.62],[405,194,-.52],[433,168,-.34],[444,175,-.44],[464,201,-.32],[467,217,-.2],[447,254,-.04],[376,272,-.12],[392,246,.05],[444,178,-.24],[420,209,-.08],[371,239,-.07],[396,243,.14],[458,225,.02]],
  // The split edge in front of the spine
  [[396,248,.26],[434,229,.13],[451,194,.912],[458,198,.925],[472,221,.79],[475,260,.41],[430,306,.66],[394,302,.73],[459,208,.86],[432,243,.61],[450,275,.72]],
  [[328,303,.57],[372,267,.41],[403,234,.47],[417,234,.62],[445,243,.76],[448,277,.91],[432,296,.97],[364,339,1.08],[335,338,.83],[400,242,.85],[365,307,1.16],[414,292,1.07]],
  // The low block visible in the centre of the move.
  [[486,224,-1.285],[498,216,-1.28],[516,219,-1.26],[524,228,-1.14],[539,292,-.84],[486,276,-.83],[487,222,-1.07],[512,219,-1.03],[521,236,-.96]],
  [[440,273,-.46],[471,238,-.74],[494,242,-.71],[520,266,-.15],[465,317,.14],[488,262,.21]],
  // Upper right shoulder, made of interlocking ledges.
  [[513,264,-.46],[531,229,-.53],[549,222,-.46],[577,234,-.53],[593,265,-.25],[550,283,-.03],[511,279,.27],[522,241,.055],[547,233,.04],[563,270,.22]],
  [[552,248,-.22],[577,234,-.19],[593,236,-.12],[633,253,-.03],[643,266,.01],[635,295,.29],[592,307,.65],[571,283,.65],[580,238,.04],[608,258,.41],[636,265,.33],[609,289,.64]],
  [[483,266,.24],[511,242,.13],[537,216,.34],[544,196,.92],[555,199,.937],[561,204,.91],[576,227,.54],[580,229,.76],[586,245,.32],[575,247,.99],[565,260,.95],[528,234,.86],[563,268,.76],[523,281,.59],[487,284,.62],[534,243,.84],[511,270,.76]],
  // Cap stone. Note the nearly horizontal lip and the smaller bevel beneath it.
  [[459,274,.85],[473,257,.44],[498,255,.34],[548,261,.47],[581,270,.71],[596,284,1.01],[596,311,1.09],[583,325,1.21],[516,330,1.14],[476,318,1.17],[461,284,1.17],[490,275,1.22],[542,275,1.24],[571,273,1.08],[583,280,1.24],[565,313,1.29],[503,283,1.31]],
  // Broken rock on which the cap and the small marker sit.
  [[409,270,-.87],[466,244,-1.07],[499,243,-.76],[551,248,-.71],[588,265,-.11],[614,336,.64],[458,355,1.02],[380,312,.59],[501,295,.82]],
  [[448,318,.73],[489,296,.52],[565,295,.68],[594,332,1.14],[566,368,1.6],[493,367,1.64],[452,349,1.27]],
  // Front steps
  [[385,354,1.29],[422,313,1.01],[459,302,1.06],[481,310,1.25],[470,352,1.65],[399,370,1.67],[438,324,1.61],[422,347,1.85]],
  [[426,374,1.83],[471,335,1.36],[548,337,1.39],[589,329,1.42],[600,345,1.62],[589,379,1.94],[529,413,2.25],[461,415,2.24],[437,396,2.27],[518,371,2.31],[552,360,2.21],[589,339,1.86],[478,374,2.31]],
  [[554,339,1.03],[602,311,.8],[632,336,1.09],[635,376,1.38],[587,409,1.9],[557,381,1.81],[594,337,1.66],[595,361,1.75]],
  [[584,304,.39],[621,287,.35],[652,306,.23],[673,335,.43],[642,351,.76],[629,341,1.02],[628,311,.88]],
  [[640,399,1.91],[666,381,1.52],[706,376,1.33],[742,391,1.74],[751,420,1.91],[692,436,2.28],[644,425,2.17],[680,402,2.22],[714,395,2.05]],
  [[700,394,.82],[744,366,.16],[785,388,.41],[843,420,.82],[821,437,1.09],[746,428,1.63],[759,386,1.27]],
  [[795,415,1.09],[853,395,.18],[905,410,.23],[945,446,.46],[921,484,1.43],[828,474,1.91],[849,421,1.58],[902,432,1.41]],
  // Long shallow foreground plates
  [[206,458,2.36],[252,431,2.14],[299,415,1.86],[347,405,1.85],[398,393,1.79],[440,397,2.02],[467,423,2.38],[447,449,2.62],[365,463,2.79],[246,469,2.63],[363,425,2.53],[411,402,2.36],[415,432,2.73]],
  [[74,456,1.37],[125,406,.65],[173,385,.24],[229,373,.19],[278,384,1.31],[256,423,2.17],[193,443,2.27],[157,417,1.86]],
  [[50,528,2.45],[95,457,1.82],[172,431,1.94],[245,440,2.31],[278,473,2.93],[238,518,3.38],[98,641,3.64],[141,517,3.56],[197,510,3.15]],
  [[171,614,3.74],[240,456,2.89],[291,460,2.95],[367,458,2.93],[419,469,3.06],[413,516,3.44],[345,613,3.88],[263,529,3.62]],
  [[210,389,.76],[267,341,.38],[324,296,.22],[348,283,.67],[343,324,1.24],[296,388,1.82],[242,397,1.73],[300,342,1.47]],
  [[315,354,.95],[339,291,.56],[364,276,.48],[392,268,.72],[383,321,1.3],[347,347,1.56]],
  [[687,521,3.17],[754,455,2.4],[806,437,2.18],[848,450,2.32],[915,493,2.66],[913,577,3.12],[767,612,3.65],[722,535,3.31]],
  [[363,594,3.33],[388,516,3.22],[447,483,3.24],[524,468,3.11],[583,485,3.43],[578,591,3.95],[438,628,4.21],[470,538,3.75]]
];

const vector=(x,y,z)=>new T.Vector3(x,y,z);
function unproject([x,y,z]){
  const slope=(281.25-y)/662.6, d=(7.04-z)/(Math.cos(.04)-slope*Math.sin(.04));
  return vector((x-500)*d/662.6,3.62+d*(Math.sin(.04)+slope*Math.cos(.04)),z);
}
function fracture(points,detail){
  const hull=new ConvexGeometry(points);
  hull.deleteAttribute('normal');
  const g=mergeVertices(hull,.0001);
  let xyz=Array.from(g.attributes.position.array),idx=g.index.array;
  for(let n=0;n<detail;n++){
    const edges=new Map(),next=[],count=xyz.length;
    function midpoint(i,j){
      const k=Math.min(i,j)*count+Math.max(i,j);
      if(edges.has(k))return edges.get(k);
      const m=xyz.length/3;
      for(let d=0;d<3;d++)xyz.push((xyz[3*i+d]+xyz[3*j+d])*.5);
      edges.set(k,m);return m;
    }
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const l=midpoint(a,b),m=midpoint(b,c),r=midpoint(c,a);
      next.push(a,l,r,l,b,m,r,m,c,l,m,r);
    }
    idx=next;
  }
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
    for(let k=0;k<3;k++){
      xyz[i+k]+=.015*rockNoise(4*x+k*9,4*y,4*z)+.006*rockNoise(12*x,10*y-k*3,11*z)+.003*rockNoise(28*x,22*y,23*z+k*3);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setIndex(Array.from(idx));
  return geo;
}

function bed(x,z){
  const a=Math.abs(x);
  const h=4.08-.105*a-.142*x*x-.283*Math.max(0,z)**2-.53*Math.min(0,z+.55)**2
    +.49*Math.exp(-((z-2.95)**2)*1.6)-.28*Math.exp(-((z-1.42)**2)*3)
    -.085*Math.sin(2.61*x+1.67*z);
  const skirt=2.376-.023*x*x-.09*Math.max(0,z-.9)**2-.17*Math.min(0,z+.4)**2-.58*Math.max(0,a-3.68)**2
    -.63*Math.max(0,z-2.87)**2+.09*Math.sin(x*2+z);
  const union=.5*(h+skirt+Math.sqrt((skirt-h)**2+.046))-.12*Math.max(0,a-4.1)**2;
  return union+.088*noise(x*1.65,z*1.72)+.039*noise(x*4.3,z*4.3)+.024*noise(x*11,z*11)+.011*noise(x*23,z*26);
}

// One-time terrain horizon test. It provides contact shadows on both the loose
// gravel and the larger stones, without a shadow-map pass on every frame.
function bake(geo){
  const size=384,density=32,map=new Float32Array(size*size);
  const p=geo.attributes.position,ao=new Float32Array(p.count);
  const cell=(x,z)=>Math.round(x*density+192)+size*Math.round(z*density+192);
  for(let i=0;i<p.count;i++){
    const k=cell(p.getX(i),p.getZ(i)),height=p.getY(i);
    for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++){
      let m=k+j*size+l;map[m]=Math.max(map[m],height-.017*(j*j+l*l));
    }
  }
  const dirs=[-1,-1-size,-size,1-size,1,size+1,size,size-1];
  for(let i=0;i<p.count;i++){
    const k=cell(p.getX(i),p.getZ(i)),y=p.getY(i);
    let sum=0;
    for(const dir of dirs){
      let occ=0;
      for(let l=2;l<=32;l*=2)occ=Math.max(occ,((map[k+l*dir]||0)-y-.018)*density/l);
      sum+=clamp(occ*.78);
    }
    ao[i]=clamp(1.05-.125*sum);
  }
  geo.setAttribute('occlusion',new T.BufferAttribute(ao,1));
  geo.setAttribute('orbit',new T.BufferAttribute(new Float32Array(p.count*4),4));
  geo.computeVertexNormals();
  return geo;
}
export function outcrop(){
  // Back-fill the foot of every projecting boulder. Propagate a slope-limited
  // height field across the scree, then add a small amount of eroded detail.
  const parts=blocks.map((points,i)=>fracture(points.map(unproject),i<12?4:3));
  const size=256,step=22,fill=new Float32Array(size*size);
  const cell=(x,z)=>Math.round(x*step+128)+size*Math.round(z*step+128);
  for(const [index,part] of parts.entries()){
    const v=part.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),z=v.getZ(i),k=cell(x,z);
      const thickness=index<4?.46:index<10?.31:index<16?.243:.12;
      fill[k]=Math.max(fill[k],v.getY(i)-thickness);
    }
  }
  for(const sign of [1,-1]){
    for(let j=size+1;j<fill.length-size-1;j++){
      const i=sign>0?j:fill.length-j-1;
      const d=(i%size>97&&i%size<159?1.52:1.04)/step;
      fill[i]=Math.max(fill[i],fill[i-sign]-d,fill[i-sign*size]-d,
        fill[i-sign*size-1]-1.414*d,fill[i-sign*size+1]-1.414*d);
    }
  }
  function slope(x,z){
    const base=bed(x,z),envelope=fill[cell(x,z)]||0;
    const raised=envelope+.066*noise(x*2.7,z*2.8)+.031*noise(x*7,z*7)+.018*noise(x*17,z*17);
    const h=.5*(base+raised+Math.sqrt((base-raised)**2+.013));
    // Keep the outside boundary below the lake, including portrait framing.
    const edge=Math.max(smooth(4.66,5.43,Math.abs(x)),smooth(3.84,4.47,Math.abs(z)));
    return h-(h+.42)*edge;
  }
  const bedrock=new T.PlaneGeometry(10.9,9,230,184).rotateX(-Math.PI/2);
  bedrock.deleteAttribute('normal');bedrock.deleteAttribute('uv');
  const p=bedrock.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,slope(p.getX(i),p.getZ(i)));
  const rng=sequence(57),chips=new T.IcosahedronGeometry(1,0);
  chips.deleteAttribute('normal');chips.deleteAttribute('uv');
  const chip=mergeVertices(chips);
  for(let i=0;i<930;i++){
    const x=(rng()-.5)*8.55,z=rng()*3.89,y=slope(x,z);
    if(y<.15)continue;
    const r=.009+.092*rng()**5;
    parts.push(chip.clone().scale(r*1.54,r*.72,r).rotateY(6*rng()).rotateZ(rng()-.5).translate(x,y-r*.36,z));
  }
  parts.push(bedrock);
  return bake(mergeGeometries(parts));
}

