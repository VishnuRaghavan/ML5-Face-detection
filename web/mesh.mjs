import {CANONICAL_FACE} from './canonical-face.mjs';
// Orthographic projection of a 3D reference face. UV texture coordinates are
// deliberately not used as frontal positions: that was the source of distortion.
export function expressionGeometry(label=0){
  return CANONICAL_FACE.map(([baseX,baseY,z])=>{
    let x=baseX,y=baseY;
    const mouth=Math.exp(-((x/3.15)**2+((y+4.35)/1.65)**2));
    if(label===0){
      y+=(-4.35-y)*mouth*.25;
    }else if(label===1){
      x+=x*.17*mouth;
      y+=.85*mouth*Math.min(1.4,(Math.abs(baseX)/2.4)**1.5);
    }else if(label===2){
      y+=.9*mouth*Math.tanh((baseY+4.35)*3);
      if(baseY<-4.35)y-=.35*(1-Math.exp(-(-4.35-baseY)));
    }
    return {x:320+x*21,y:208-y*21,z};
  });
}
export const FACE_LOOPS = [
  [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10],
  [33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246,33],
  [263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466,263],
  [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185,61],
  [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191,78],
  [46,53,52,65,55,107,66,105,63,70,46],
  [276,283,282,295,285,336,296,334,293,300,276],
  [168,6,197,195,5,4,1,19,94,2],
  [98,97,2,326,327],
];
