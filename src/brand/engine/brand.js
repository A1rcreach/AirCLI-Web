/* eslint-disable */
// 标志引擎（方向三 Prism A 定稿）：从 /workspace/logo-redesign/src 原样移入，只改成 ES 模块入口。不要手改几何与配色。
// 唯一改动：原来用 DOM 的 getBBox 量 i 上的点，这里改成按路径坐标求包围盒（纯函数、可缓存、每帧不再碰 DOM）。
const boxCache=new Map();
function pathBox(d){if(boxCache.has(d))return boxCache.get(d);let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,cx=0,cy=0;
 const re=/([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g;let m;
 while((m=re.exec(d))){const c=m[1];const n=(m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)||[]).map(Number);
  const add=(x,y)=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);};
  if(c==='H'){n.forEach(x=>{cx=x;add(cx,cy);});continue;}if(c==='V'){n.forEach(y=>{cy=y;add(cx,cy);});continue;}
  if(c==='Z'||c==='z')continue;
  for(let i=0;i+1<n.length;i+=2){cx=n[i];cy=n[i+1];add(cx,cy);}}
 const r={x0,x1,y0,y1};boxCache.set(d,r);return r;}
export function installBrand(G){
const PAL={
 dark:{bg:'#0a0f14',cy:'#3dd6e6',cl:'#a8f0e8',am:'#ffc9a8',em:'#ff9a66',hi:'#ffffff',ink1:'#f2f9fa',ink2:'#bfe9ec',hair:'#a8f0e8',glow:0.55,deep:'#0e2a33'},
 light:{bg:'#f3f6f7',cy:'#16aabb',cl:'#0a7584',am:'#f3a57f',em:'#e0703a',hi:'#ffffff',ink1:'#0d1b24',ink2:'#14414c',hair:'#0a7584',glow:0.22,deep:'#d6eef0'}
};
G.PAL=PAL;
const f=n=>(Math.round(n*10)/10);
const lerp=(a,b,t)=>a+(b-a)*t;
const lp=(p,q,t)=>({x:lerp(p.x,q.x,t),y:lerp(p.y,q.y,t)});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const eio=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const eout=t=>1-Math.pow(1-t,3);
G.U={lerp,lp,clamp,ss,eio,eout};
function cubicPts(c,n=140){const o=[];for(let i=0;i<=n;i++){const t=i/n,u=1-t;o.push({x:u*u*u*c[0].x+3*u*u*t*c[1].x+3*u*t*t*c[2].x+t*t*t*c[3].x,y:u*u*u*c[0].y+3*u*u*t*c[1].y+3*u*t*t*c[2].y+t*t*t*c[3].y,t});}return o;}
function splinePts(P,n=600){const o=[];const m=P.length-1;for(let i=0;i<=n;i++){const g=i/n*m;let k=Math.min(Math.floor(g),m-1);const t=g-k;const p0=P[Math.max(k-1,0)],p1=P[k],p2=P[k+1],p3=P[Math.min(k+2,m)];const t2=t*t,t3=t2*t;const q=(a,b,c,d)=>0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);o.push({x:q(p0.x,p1.x,p2.x,p3.x),y:q(p0.y,p1.y,p2.y,p3.y),t:i/n});}return o;}
function normals(pts){return pts.map((p,i)=>{const a=pts[Math.max(i-1,0)],b=pts[Math.min(i+1,pts.length-1)];let dx=b.x-a.x,dy=b.y-a.y;const L=Math.hypot(dx,dy)||1;return {x:-dy/L,y:dx/L,tx:dx/L,ty:dy/L};});}
// ribbon polygon. wf(t) width; upto: draw fraction; chamfer: angled head cut
function ribbon(pts,wf,{upto=1,from=0,chamfer=0}={}){
 const N=pts.length-1;const i0=Math.floor(from*N), i1=Math.max(i0+1,Math.round(upto*N));
 const sub=pts.slice(i0,i1+1);if(sub.length<2)return '';const ns=normals(sub);
 const L=[],R=[];sub.forEach((p,i)=>{const w=Math.max(0,wf(p.t))/2;const n=ns[i];L.push([p.x+n.x*w,p.y+n.y*w]);R.push([p.x-n.x*w,p.y-n.y*w]);});
 if(chamfer){const n=ns[ns.length-1];const w=wf(sub[sub.length-1].t);const l=L[L.length-1];L[L.length-1]=[l[0]+n.tx*w*chamfer,l[1]+n.ty*w*chamfer];}
 return 'M'+L.map(q=>f(q[0])+' '+f(q[1])).join('L')+'L'+R.reverse().map(q=>f(q[0])+' '+f(q[1])).join('L')+'Z';
}
function polyline(pts,a=0,b=1){const N=pts.length-1;return 'M'+pts.slice(Math.floor(a*N),Math.round(b*N)+1).map(p=>f(p.x)+' '+f(p.y)).join('L');}
function sparkle(cx,cy,R,rx=1,ry=1){const a=R*rx,b=R*ry;return 'M'+f(cx)+' '+f(cy-b)+'Q'+f(cx)+' '+f(cy)+' '+f(cx+a)+' '+f(cy)+'Q'+f(cx)+' '+f(cy)+' '+f(cx)+' '+f(cy+b)+'Q'+f(cx)+' '+f(cy)+' '+f(cx-a)+' '+f(cy)+'Q'+f(cx)+' '+f(cy)+' '+f(cx)+' '+f(cy-b)+'Z';}
G.geo={cubicPts,splinePts,ribbon,polyline,sparkle,normals};
function grad(id,p0,p1,stops){return '<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="'+f(p0.x)+'" y1="'+f(p0.y)+'" x2="'+f(p1.x)+'" y2="'+f(p1.y)+'">'+stops.map(s=>'<stop offset="'+s[0]+'" stop-color="'+s[1]+'" stop-opacity="'+(s[2]==null?1:s[2])+'"/>').join('')+'</linearGradient>';}
function rgrad(id,cx,cy,r,stops){return '<radialGradient id="'+id+'" gradientUnits="userSpaceOnUse" cx="'+f(cx)+'" cy="'+f(cy)+'" r="'+f(r)+'">'+stops.map(s=>'<stop offset="'+s[0]+'" stop-color="'+s[1]+'" stop-opacity="'+(s[2]==null?1:s[2])+'"/>').join('')+'</radialGradient>';}
function stopsFor(kind,C,op=1){
 if(kind==='cy')return [[0,C.cy,0],[.38,C.cy,.85*op],[.78,C.cl,op],[1,C.am,op]];
 if(kind==='am')return [[0,C.em,0],[.45,C.em,.8*op],[.85,C.am,op],[1,C.hi,op]];
 if(kind==='hair')return [[0,C.cl,0],[.5,C.cl,.75*op],[1,C.cl,0]];
 if(kind==='cyam')return [[0,C.cy,0],[.3,C.cy,op],[.7,C.cl,op],[1,C.em,op]];
}
G.grad=grad;G.rgrad=rgrad;G.stopsFor=stopsFor;
// =============== Direction 1: STRATOS 层云之翼 ===============
const p=(x,y)=>({x,y});
function stratosSpec(){return [
 {k:'b1',c:[p(66,456),p(118,300),p(214,118),p(326,70)],w:46,pow:1.55,g:'cy',op:1,hl:1,ch:.55},
 {k:'b2',c:[p(112,476),p(162,334),p(232,172),p(306,124)],w:25,pow:1.5,g:'cy',op:.8,hl:1,ch:.5},
 {k:'b3',c:[p(36,414),p(78,266),p(168,108),p(290,86)],w:13,pow:1.4,g:'cy',op:.6,hl:0,ch:.4},
 {k:'b4',c:[p(152,484),p(192,372),p(238,232),p(278,180)],w:8,pow:1.3,g:'cy',op:.42,hl:0,ch:.3},
 {k:'R', c:[p(460,472),p(434,330),p(392,170),p(336,84)],w:24,pow:1.6,g:'am',op:.95,hl:1,ch:.5},
 {k:'X1',c:[p(116,352),p(240,326),p(380,300),p(494,290)],w:4.2,sym:1,g:'hair',op:.9},
 {k:'X2',c:[p(172,380),p(282,358),p(392,342),p(474,338)],w:2,sym:1,g:'hair',op:.6}
];}
G.stratosSpec=stratosSpec;G.drawRibbons=(...a)=>drawRibbons(...a);G.filt=(...a)=>filt(...a);
function wfor(r){return r.sym?(t=>r.w*Math.sin(Math.PI*t)):(t=>r.w*Math.pow(t,r.pow));}
// draws list of ribbons; anim: per-ribbon upto
function drawRibbons(spec,C,uid,{upto=null,glow=true,sheen=null}={}){
 let defs='',body='',glows='',hls='';
 spec.forEach((r,i)=>{ if(r.op<=0.002||r.w<=0.01)return; const pts=cubicPts(r.c);const u=upto?upto(r,i):1; if(u<=0.001)return;
  const id=uid+'g'+i; defs+=grad(id,r.c[0],r.c[3],stopsFor(r.g,C,1));
  const d=ribbon(pts,wfor(r),{upto:u,chamfer:r.ch||0});
  body+='<path d="'+d+'" fill="url(#'+id+')" opacity="'+f(r.op*100)/100+'"/>';
  if(glow&&!r.sym)glows+='<path d="'+d+'" fill="url(#'+id+')" opacity="'+r.op+'"/>';
  if(r.hl&&u>.4){const hid=uid+'h'+i;defs+=grad(hid,r.c[0],r.c[3],[[0,C.hi,0],[.55,C.hi,0.05],[.9,C.hi,.75],[1,C.hi,.2]]);
   hls+='<path d="'+polyline(pts,.3,Math.min(u,.985))+'" fill="none" stroke="url(#'+hid+')" stroke-width="'+f(Math.max(1,r.w*0.045))+'" stroke-linecap="round" opacity="'+r.op+'"/>';}
 });
 return {defs,body,glows,hls};
}
function filt(uid,sd){return '<filter id="'+uid+'blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="'+sd+'"/></filter>';}
G.stratos=function(theme='dark',o={}){
 const C=PAL[theme];const uid=o.uid||'st';const a=o.anim; // anim: {t} 0..1 timeline handled by caller via upto/alpha
 const spec=o.spec||stratosSpec();const small=o.small;
 const R=drawRibbons(small?spec.filter(r=>['b1','b2','R'].includes(r.k)).map(r=>Object.assign({},r,{w:r.w*1.35,op:Math.min(1,r.op*1.15)})):spec,C,uid,{upto:o.upto,glow:!small});
 const bgA=o.bgAlpha==null?1:o.bgAlpha, spA=o.sparkA==null?1:o.sparkA;
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="'+(o.size||512)+'" height="'+(o.size||512)+'"><defs>'+R.defs+filt(uid,9)+
  rgrad(uid+'r1',300,190,175,[[0,C.cy,theme==='dark'?.26:.16],[1,C.cy,0]])+rgrad(uid+'r2',405,370,125,[[0,C.em,theme==='dark'?.18:.12],[1,C.em,0]])+
  rgrad(uid+'sp',410,301,34,[[0,C.hi,1],[.35,C.am,.9],[1,C.em,0]])+
  '<clipPath id="'+uid+'cc"><circle cx="256" cy="270" r="236"/></clipPath>'+
  rgrad(uid+'cf',256,300,250,[[0,C.hair,1],[.75,C.hair,.6],[1,C.hair,0]])+'</defs>';
 if(o.tile){s+='<rect x="8" y="8" width="496" height="496" rx="112" fill="'+(theme==='dark'?'#0b141b':'#ffffff')+'"/><rect x="8.5" y="8.5" width="495" height="495" rx="111.5" fill="none" stroke="'+C.hair+'" stroke-opacity="'+(theme==='dark'?.18:.2)+'"/>';}
 if(!small){
  s+='<g opacity="'+bgA+'"><circle cx="300" cy="190" r="175" fill="url(#'+uid+'r1)"/><circle cx="405" cy="370" r="125" fill="url(#'+uid+'r2)"/>';
  s+='<g clip-path="url(#'+uid+'cc)" fill="none" stroke="url(#'+uid+'cf)" stroke-width="1">';
  for(let k=0;k<8;k++){const rx=60+k*34, ry=24+k*15;s+='<ellipse cx="'+(270+k*2)+'" cy="'+(318-k*3)+'" rx="'+rx+'" ry="'+ry+'" transform="rotate(-14 256 300)" opacity="'+f((theme==='dark'?.13:.16)-k*.012)+'"/>';}
  s+='</g></g>';
  s+='<g filter="url(#'+uid+'blur)" opacity="'+C.glow+'">'+R.glows+'</g>';
 }
 s+='<g'+(theme==='dark'&&!small?' style="mix-blend-mode:screen"':'')+'>'+R.body+'</g>'+R.hls;
 if(!small&&spA>0){const sc=(o.sparkS||1);s+='<g opacity="'+spA+'"><circle cx="410" cy="301" r="'+34*sc+'" fill="url(#'+uid+'sp)" opacity=".55"/><path d="'+sparkle(410,301,26*sc,0.42,1)+'" fill="'+C.hi+'" opacity="'+(theme==='dark'?.95:.0)+'"/><path d="'+sparkle(410,301,26*sc,1,0.28)+'" fill="'+(theme==='dark'?C.hi:C.em)+'" opacity=".9"/><path d="'+sparkle(410,301,12*sc,1,1)+'" fill="'+C.em+'"/></g>';}
 if(o.sheen!=null){ // moving light band clipped to ribbons
  const x=o.sheen;s+='<defs>'+grad(uid+'sh',p(x-120,x-40),p(x+120,x-200),[[0,C.hi,0],[.5,C.hi,theme==='dark'?.55:.6],[1,C.hi,0]])+'<clipPath id="'+uid+'shc">'+spec.filter(r=>!r.sym).map(r=>'<path d="'+ribbon(cubicPts(r.c),wfor(r),{chamfer:r.ch})+'"/>').join('')+'</clipPath></defs><rect width="512" height="512" fill="url(#'+uid+'sh)" clip-path="url(#'+uid+'shc)"/>';}
 return s+'</svg>';
};
// =============== Direction 2: AERO COMPASS 气旋航仪 ===============
G.compass=function(theme='dark',o={}){
 const C=PAL[theme];const uid=o.uid||'cp';const small=o.small;const rot=o.rot||0, tick=o.tick||0, pulse=o.pulse==null?1:o.pulse, draw=o.draw==null?1:o.draw;
 const cx=256,cy=256;let defs='',s='';
 defs+=rgrad(uid+'core',cx,cy,120,[[0,C.cy,theme==='dark'?.35:.18],[.6,C.cy,.06],[1,C.cy,0]])+rgrad(uid+'disc',cx,cy,250,[[0,C.deep,theme==='dark'?.9:.6],[1,C.deep,0]])+filt(uid,7)+
  rgrad(uid+'star',cx,cy,48,[[0,C.hi,1],[.45,theme==='dark'?C.cl:C.cy,1],[1,C.cy,.9]]);
 if(o.tile)s+='<rect x="8" y="8" width="496" height="496" rx="112" fill="'+(theme==='dark'?'#0b141b':'#ffffff')+'"/>';
 if(!small){
  s+='<circle cx="256" cy="256" r="250" fill="url(#'+uid+'disc)"/>';
  for(let k=0;k<7;k++){const r=212-k*27;s+='<circle cx="'+(cx+k*5.5)+'" cy="'+(cy-k*5.5)+'" r="'+r+'" fill="none" stroke="'+C.hair+'" stroke-width=".9" opacity="'+f((theme==='dark'?.06:.09)+k*.018)+'"/>';}
  let tk='';for(let i=0;i<120;i++){const a=(i*3+tick)*Math.PI/180;const maj=i%10===0, mid=i%5===0;const r0=maj?226:(mid?232:236), r1=244;tk+='M'+f(cx+Math.cos(a)*r0)+' '+f(cy+Math.sin(a)*r0)+'L'+f(cx+Math.cos(a)*r1)+' '+f(cy+Math.sin(a)*r1);}
  s+='<path d="'+tk+'" stroke="'+C.hair+'" stroke-width="1.3" opacity="'+(theme==='dark'?.38:.45)*draw+'"/>';
  s+='<circle cx="256" cy="256" r="250" fill="none" stroke="'+C.hair+'" stroke-width="1" opacity="'+(.3*draw)+'"/><circle cx="256" cy="256" r="216" fill="none" stroke="'+C.hair+'" stroke-width="1.2" opacity="'+(.22*draw)+'"/>';
  const ar=o.arcRot||0;const a0=(-72+ar)*Math.PI/180,a1=(-24+ar)*Math.PI/180;
  s+='<path d="M'+f(cx+216*Math.cos(a0))+' '+f(cy+216*Math.sin(a0))+'A216 216 0 0 1 '+f(cx+216*Math.cos(a1))+' '+f(cy+216*Math.sin(a1))+'" fill="none" stroke="'+C.em+'" stroke-width="3.2" stroke-linecap="round" opacity="'+draw+'"/>';
  const am=(-48+ar)*Math.PI/180;const mx=cx+262*Math.cos(am),my=cy+262*Math.sin(am),nx=Math.cos(am),ny=Math.sin(am);
  s+='<path d="M'+f(mx-nx*14)+' '+f(my-ny*14)+'L'+f(mx-ny*8)+' '+f(my+nx*8)+'L'+f(mx+ny*8)+' '+f(my-nx*8)+'Z" fill="'+C.am+'" opacity="'+draw+'"/>';
  s+='<circle cx="256" cy="256" r="120" fill="url(#'+uid+'core)"/>';
 }
 const kinds=[['cyam',1],['cy',.85],['am',.95]];let body='',gl='',hl='';
 for(let b=0;b<(small?3:6);b++){const big=small||b%2===0;const base=-90+b*(small?120:60)+rot;const mk=(r0,r1,sweep,off=0)=>{const o2=[];for(let i=0;i<=160;i++){const t=i/160;const r=lerp(r0,r1,t);const th=(base+off+sweep*eout(t))*Math.PI/180;o2.push({x:cx+Math.cos(th)*r,y:cy+Math.sin(th)*r,t});}return o2;};
  const pts=big?mk(206,34,196):mk(196,58,170);const wf=t=>(small?110:(big?64:22))*Math.pow(t,1.5)*Math.pow(1-t,.7);
  const kk=kinds[small?b:(b%2===0?b/2:[1,1,1][0])];const id=uid+'v'+b;defs+=grad(id,pts[0],pts[110],stopsFor(big?kinds[small?b:b/2][0]:'cy',C,1));
  const d=ribbon(pts,wf,{upto:draw});body+='<path d="'+d+'" fill="url(#'+id+')" opacity="'+(big?kinds[small?b:b/2][1]:.55)+'"/>';gl+='<path d="'+d+'" fill="url(#'+id+')"/>';
  if(!small&&big){const p2=mk(214,70,140,-14);hl+='<path d="'+ribbon(p2,t=>2.2*Math.sin(Math.PI*t),{upto:draw})+'" fill="url(#'+id+')" opacity=".75"/>';
   const p3=mk(196,90,120,-26);hl+='<path d="'+ribbon(p3,t=>1.2*Math.sin(Math.PI*t),{upto:draw})+'" fill="url(#'+id+')" opacity=".5"/>';
   const pc=normals(pts);const hpts=pts.map((q,i)=>({x:q.x+pc[i].x*wf(q.t)*.22,y:q.y+pc[i].y*wf(q.t)*.22,t:q.t}));
   hl+='<path d="'+polyline(hpts,.35,Math.min(draw,.9))+'" fill="none" stroke="'+C.hi+'" stroke-width="1.1" opacity="'+(theme==='dark'?.55:.8)+'" stroke-linecap="round"/>';}
 }
 if(!small)s+='<g filter="url(#'+uid+'blur)" opacity="'+C.glow+'">'+gl+'</g>';
 s+='<g'+(theme==='dark'&&!small?' style="mix-blend-mode:screen"':'')+'>'+body+'</g>'+hl;
 const R=(small?60:46)*pulse;
 s+='<path d="'+sparkle(cx,cy,R,1,1)+'" fill="url(#'+uid+'star)" transform="rotate('+(45+rot*0.25)+' 256 256)"/>'+'<path d="'+sparkle(cx,cy,R*.5,1,1)+'" fill="'+C.em+'" transform="rotate('+(rot*0.25)+' 256 256)"/>';
 if(!small)s+='<circle cx="256" cy="256" r="'+f(5*pulse)+'" fill="'+C.hi+'"/>';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="'+(o.size||512)+'" height="'+(o.size||512)+'"><defs>'+defs+'</defs>'+s+'</svg>';
};
// =============== Direction 3: AEROBATIC LOOP 回环流线 ===============
const LOOP=[p(34,446),p(150,424),p(262,374),p(340,292),p(362,200),p(326,128),p(256,104),p(198,142),p(186,220),p(226,292),p(300,326),p(388,304),p(452,236),p(484,168)];
G.loop=function(theme='dark',o={}){
 const C=PAL[theme];const uid=o.uid||'lp';const small=o.small;const draw=o.draw==null?1:o.draw;const bgc=o.tile?(theme==='dark'?'#0b141b':'#ffffff'):(o.bg||C.bg);
 const pts=splinePts(LOOP,700);const ns=normals(pts);
 // find self crossing
 let ci=-1,cj=-1;const seg=(a,b,c,d)=>{const r=(b.x-a.x)*(d.y-c.y)-(b.y-a.y)*(d.x-c.x);if(!r)return false;const t=((c.x-a.x)*(d.y-c.y)-(c.y-a.y)*(d.x-c.x))/r,u=((c.x-a.x)*(b.y-a.y)-(c.y-a.y)*(b.x-a.x))/r;return t>=0&&t<=1&&u>=0&&u<=1;};
 for(let i=0;i<pts.length-1&&ci<0;i+=1)for(let j=i+80;j<pts.length-1;j++)if(seg(pts[i],pts[i+1],pts[j],pts[j+1])){ci=i;cj=j;break;}
 const N=small?3:7;const mid=(N-1)/2;const sp=t=>(small?7:2.2)+(small?12:8.5)*ss(0,1,t);
 const lines=[];for(let k=0;k<N;k++){const off=k-mid;const end=1-0.035*Math.abs(off);const lp2=pts.map((q,i)=>({x:q.x+ns[i].x*off*sp(q.t),y:q.y+ns[i].y*off*sp(q.t),t:q.t}));lines.push({lp2,off,end,w:small?7:(1.1+2.4*(1-Math.abs(off)/mid))});}
 let defs=grad(uid+'lg',p(40,440),p(484,168),[[0,C.cy,0],[.25,C.cy,.9],[.62,C.cl,1],[1,C.em,1]])+rgrad(uid+'sun',272,212,150,[[0,C.em,theme==='dark'?.32:.2],[.5,C.am,theme==='dark'?.1:.07],[1,C.am,0]])+rgrad(uid+'sky',300,240,260,[[0,C.cy,theme==='dark'?.14:.08],[1,C.cy,0]])+filt(uid,6);
 let s='';if(o.tile)s+='<rect x="8" y="8" width="496" height="496" rx="112" fill="'+bgc+'"/>';
 if(!small){s+='<circle cx="300" cy="240" r="260" fill="url(#'+uid+'sky)"/><circle cx="272" cy="212" r="150" fill="url(#'+uid+'sun)"/>';
  // concentric fine rings inside loop bowl
  for(let k=0;k<5;k++)s+='<circle cx="274" cy="212" r="'+(22+k*16)+'" fill="none" stroke="'+C.am+'" stroke-width=".8" opacity="'+f((theme==='dark'?.22:.35)-k*.04)+'"/>';}
 const part=(a,b,da)=>lines.map(L=>{const e=Math.min(L.end,b, draw*L.end);if(e<=a)return'';return '<path d="'+polyline(L.lp2,a,e)+'" fill="none" stroke="url(#'+uid+'lg)" stroke-width="'+f(L.w)+'" stroke-linecap="round" stroke-linejoin="round" opacity="'+f(L.off===0?1:.55+.45*(1-Math.abs(L.off)/mid))+'"/>';}).join('');
 const tj=cj/(pts.length-1);const ka=tj-0.06,kb=tj+0.06;
 let g1=part(0,ka),g2=part(ka-0.002,1);
 const knock=draw>ka?'<path d="'+polyline(pts,ka,Math.min(kb,draw))+'" fill="none" stroke="'+bgc+'" stroke-width="'+f(sp(tj)*(N-1)+(small?16:14))+'" stroke-linecap="butt"/>':'';
 defs+='<mask id="'+uid+'km" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512"><rect width="512" height="512" fill="#fff"/>'+knock.replace(bgc,'#000')+'</mask>';s+=(small?'':'<g filter="url(#'+uid+'blur)" opacity="'+C.glow*0.8+'">'+part(0,1)+'</g>')+'<g mask="url(#'+uid+'km)">'+g1+'</g>'+g2;
 if(!small&&draw>=1){const hp=lines[Math.floor(mid)].lp2;}
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="'+(o.size||512)+'" height="'+(o.size||512)+'"><defs>'+defs+'</defs>'+s+'</svg>';
};
// =============== WORDMARK ===============
function bboxD(d){const n=d.match(/-?\d+(\.\d+)?/g).map(Number);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i+1<n.length;i+=2){x0=Math.min(x0,n[i]);x1=Math.max(x1,n[i]);y0=Math.min(y0,n[i+1]);y1=Math.max(y1,n[i+1]);}return {x0,x1,y0,y1};}
G.wordGlyphs=function(weight=400,track=46,s=0.19,ox=128,base=232){const g=G.GLYPHS_DATA||G.GLYPHS_ALL['aircreach_'+weight];const out=[];let shift=0;let tittle=null;
 g.glyphs.forEach((gl,gi)=>{let cs=gl.contours;if(gl.ch==='i'){const top=cs.reduce((a,c)=>c.ymax>a.ymax?c:a,cs[0]);const bb=pathBox(top.d);tittle={x:ox+(bb.x0+bb.x1)/2*s+shift*s,y:base+(bb.y0+bb.y1)/2*s,r:(bb.x1-bb.x0)*s};cs=cs.filter(c=>c!==top);}
  out.push({ch:gl.ch,d:cs.map(c=>c.d).join(' '),tx:ox+shift*s,cx:ox+(gl.x+gl.adv/2+shift)*s,s});shift+=track;});
 const width=(g.width+track*(g.glyphs.length-1))*s;return {glyphs:out,tittle,width,s,ox,base,xh:g.xh*s};};
function wordSpec(){return [
 {k:'w1',c:[p(36,300),p(470,318),p(930,304),p(1158,112)],w:15,pow:1.7,g:'cyam',op:1,hl:1,ch:.6},
 {k:'w2',c:[p(96,320),p(520,334),p(958,320),p(1136,170)],w:7,pow:1.5,g:'cyam',op:.7,hl:0,ch:.5},
 {k:'w3',c:[p(14,282),p(460,294),p(906,280),p(1170,66)],w:3.4,pow:1.3,g:'cyam',op:.5,hl:0,ch:.4}
];}
G.wordSpec=wordSpec;
G.wordmark=function(theme='dark',o={}){
 const C=PAL[theme];const uid=o.uid||'wm';const W=G.wordGlyphs(o.weight||400);const spec=o.spec||wordSpec();
 const R=drawRibbons(spec,C,uid,{upto:o.upto});
 const ga=o.glyphA||(()=>1), gy=o.glyphY||(()=>0);
 let defs=R.defs+filt(uid,6)+grad(uid+'ink',p(128,120),p(1040,240),[[0,C.ink1],[1,C.ink2]])+rgrad(uid+'tg',W.tittle.x,W.tittle.y,24,[[0,C.am,theme==='dark'?.6:.4],[1,C.em,0]]);
 let s='<g fill="url(#'+uid+'ink)">'+W.glyphs.map((g,i)=>{const a=ga(i,g);if(a<=0.001)return '';return '<path d="'+g.d+'" transform="translate('+f(g.tx)+' '+f(W.base+gy(i,g))+') scale('+W.s+')" opacity="'+f(a*100)/100+'"/>';}).join('')+'</g>';
 const t=W.tittle;const ta=o.tittleA==null?1:o.tittleA;const ts=o.tittleS||1;
 const tt='<g opacity="'+ta+'"><circle cx="'+f(t.x)+'" cy="'+f(t.y)+'" r="'+f(24*ts)+'" fill="url(#'+uid+'tg)"/><path d="'+sparkle(t.x,t.y,t.r*1.25*ts,1,.34)+'" fill="'+(theme==='dark'?C.hi:C.em)+'"/><path d="'+sparkle(t.x,t.y,t.r*1.05*ts,.34,1)+'" fill="'+(theme==='dark'?C.hi:C.em)+'"/><path d="'+sparkle(t.x,t.y,t.r*.55*ts,1,1)+'" fill="'+C.em+'"/></g>';
 const vb=o.viewBox||'0 0 1200 360';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+vb+'" width="'+(o.w||1200)+'" height="'+(o.h||360)+'"><defs>'+defs+'</defs><g filter="url(#'+uid+'blur)" opacity="'+C.glow*.8+'">'+R.glows+'</g><g'+(theme==='dark'?' style="mix-blend-mode:screen"':'')+'>'+R.body+'</g>'+R.hls+s+tt+'</svg>';
};
G.f=f;

}
