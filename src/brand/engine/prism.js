/* eslint-disable */
// 标志引擎（方向三 Prism A 定稿）：从 /workspace/logo-redesign/src 原样移入，只改成 ES 模块入口。不要手改几何与配色。
export function installPrism(G){const {lerp,lp,clamp,ss,eio,eout}=G.U;const f=G.f;const geo=G.geo;const PAL=G.PAL;
const p=(x,y)=>({x,y});
const AP=p(262,58),O1=p(84,456),I1=p(170,456),CN=p(262,182),O2=p(432,456),I2=p(352,456),M1=p(126,456),M2=p(394,456);
// bevelled apex
const AL=p(252,76),AR=p(272,76);
const FACETS=[
 {k:'F1',pts:[O1,AL,AP,M1],tone:'lit'},
 {k:'F2',pts:[M1,AP,CN,I1],tone:'shade'},
 {k:'F3',pts:[AP,M2,I2,CN],tone:'amlit'},
 {k:'F4',pts:[AP,AR,O2,M2],tone:'amshade'},
 {k:'F5',pts:[AL,AP,AR],tone:'cap'}
];
const BEAM={P0:p(-40,398),P1:p(146,318),P2:p(353,270),P3:p(600,64),R1:p(600,22),R2:p(600,118)};
const WBEAM={P0:p(-20,296),P1:p(470,280),P2:p(1052,252),P3:p(1230,132),R1:p(1230,96),R2:p(1230,170)};
G.PRISM={FACETS,BEAM,WBEAM,AP};
const poly=(pts,T)=>'M'+pts.map(q=>{const r=T?T(q):q;return f(r.x)+' '+f(r.y);}).join('L')+'Z';
function seg(a,b,n=60){const o=[];for(let i=0;i<=n;i++){const t=i/n;o.push({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),t});}return o;}
function toneStops(tone,C,ph){const th=Math.sin(ph*2*Math.PI)*.06;
 if(tone==='lit')return [[0,C.cy,.95],[.5+th,C.cl,.95],[1,C.hi,.9]];
 if(tone==='shade')return [[0,C.deep,.85],[.6,C.cy,.55],[1,C.cl,.7]];
 if(tone==='amlit')return [[0,C.cl,.55],[.55-th,C.cl,.8],[1,C.hi,.9]];
 if(tone==='amshade')return [[0,C.deep,.7],[1,C.cy,.45]];
 return [[0,C.hi,1],[1,C.cl,1]];}
// draws prism elements; T maps icon coords->target coords, sc = scale; beam is given in target coords
G.prismParts=function(th,uid,o){const C=PAL[th];const ph=o.ph||0;const T=o.T||(q=>q);const sc=o.sc||1;const beam=o.beam;const small=o.small;
 let defs='',back='',glass='',lines='',beamS='',top='';
 // facets with flowing light: gradient axis rotates with phase
 const ang=ph*2*Math.PI;
 FACETS.forEach((F,i)=>{const id=uid+'f'+i;const c=F.pts.reduce((a,q)=>({x:a.x+q.x/F.pts.length,y:a.y+q.y/F.pts.length}),{x:0,y:0});
  const R=220;const a0={x:c.x-Math.cos(ang+i*.9)*R*.3,y:c.y+R*.5},a1={x:c.x+Math.cos(ang+i*.9)*R*.3,y:c.y-R*.5};
  defs+=G.grad(id,T(a0),T(a1),toneStops(F.tone,C,ph+i*.2));glass+='<path d="'+poly(F.pts,T)+'" fill="url(#'+id+')"/>';});
 if(!small){const ridge=[[AP,M1],[AP,M2],[AP,CN],[AL,AR]];lines+=ridge.map(([a,b])=>'<path d="M'+f(T(a).x)+' '+f(T(a).y)+'L'+f(T(b).x)+' '+f(T(b).y)+'" stroke="'+C.hi+'" stroke-width="'+f(1.3*sc)+'" opacity="'+(th==='dark'?.55:.9)+'"/>').join('');
  lines+='<path d="'+poly([O1,AL,AP,AR,O2,I2,CN,I1],T)+'" fill="none" stroke="'+C.hi+'" stroke-width="'+f(1*sc)+'" opacity="'+(th==='dark'?.35:.7)+'"/>';}
 // beam
 if(beam&&o.beamA!==0){const ba=o.beamA==null?1:o.beamA;const B=beam;
  const gid=uid+'bg';defs+=G.grad(gid,B.P0,B.P3,[[0,C.cy,0],[.3,C.cy,.9],[.45,C.cl,1],[.62,C.hi,1],[.86,C.cl,1],[1,C.cl,0]]);
  const w=(o.bw||10)*sc;
  const rv=o.reveal==null?1:o.reveal;const l1=Math.hypot(B.P1.x-B.P0.x,B.P1.y-B.P0.y),l2=Math.hypot(B.P2.x-B.P1.x,B.P2.y-B.P1.y),l3=Math.hypot(B.P3.x-B.P2.x,B.P3.y-B.P2.y),LT=l1+l2+l3;const u1=clamp(rv*LT/l1),u2=clamp((rv*LT-l1)/l2),u3=clamp((rv*LT-l1-l2)/l3);const inA=seg(B.P0,B.P1);if(u1>0.01)beamS+='<path d="'+geo.ribbon(inA,t=>w*Math.pow(t,1.2),{upto:u1})+'" fill="url(#'+gid+')"/>';
  const mid=seg(B.P1,B.P2);if(u2>0.01)beamS+='<path d="'+geo.ribbon(mid,t=>w*(1-.25*Math.sin(Math.PI*t)),{upto:u2})+'" fill="'+C.hi+'" opacity="'+(th==='dark'?.85:.95)+'"/>';
  if(th==='light'&&u2>0.01)beamS+='<path d="'+geo.ribbon(mid,t=>w*.35,{upto:u2})+'" fill="'+C.cl+'" opacity=".5"/>';
  const rays=[[B.P3,1,'cl'],[B.R1,.3,'cy'],[B.R2,.3,'cy']];
  rays.forEach(([E,k,c],j)=>{const id=uid+'r'+j;const col=c==='cy'?C.cy:C.cl;defs+=G.grad(id,B.P2,E,j===0?[[0,th==='dark'?C.hi:C.cl,1],[.35,C.cl,1],[.62,C.am,1],[1,C.am,0]]:[[0,col,.9],[.6,col,.4],[1,col,0]]);
   if(u3>0.01)beamS+='<path d="'+geo.ribbon(seg(B.P2,E),t=>w*k*(1-.55*t),{upto:u3})+'" fill="url(#'+id+')"/>';});
  // travelling pulse along whole path
  if(o.pulse!=null){const L=[B.P0,B.P1,B.P2,B.P3];const lens=[0];for(let i=1;i<4;i++)lens.push(lens[i-1]+Math.hypot(L[i].x-L[i-1].x,L[i].y-L[i-1].y));
   const at=s=>{const d=s*lens[3];let i=1;while(i<3&&lens[i]<d)i++;const u=(d-lens[i-1])/(lens[i]-lens[i-1]);return lp(L[i-1],L[i],clamp(u));};
   for(let k=0;k<1;k++){const s=o.pulse%1;const q=at(s);const id=uid+'pu'+k;defs+=G.rgrad(id,q.x,q.y,28*sc,[[0,C.hi,.9],[.3,s<.85?C.cl:C.am,.55],[1,C.cl,0]]);
    top+='<circle cx="'+f(q.x)+'" cy="'+f(q.y)+'" r="'+f(28*sc)+'" fill="url(#'+id+')" opacity="'+f(ss(0,.08,s)*(1-ss(.9,1,s))*ba)+'"/>';}}
  beamS='<g opacity="'+ba+'">'+beamS+'</g>';
 }
 return {defs,glass,lines,beamS,top};
};
G.prismIcon=function(th='dark',o={}){const C=PAL[th];const uid=o.uid||'pa';const ph=o.ph||0;const small=o.small;const sz=o.size||512;
 const P=G.prismParts(th,uid,{ph,beam:BEAM,pulse:small?null:(o.pulse==null?null:o.pulse),small,bw:small?18:(o.compact?13:10),reveal:o.reveal});
 let defs=P.defs+G.filt(uid,10)+G.rgrad(uid+'g1',262,250,230,[[0,C.cy,th==='dark'?.22:.13],[1,C.cy,0]])+G.rgrad(uid+'g2',380,262,118,[[0,C.em,th==='dark'?.2:.12],[1,C.em,0]])+'<clipPath id="'+uid+'cl"><rect x="8" y="8" width="496" height="496" rx="'+(o.tile?112:0)+'"/></clipPath>';
 let s='';if(o.tile)s+='<rect x="8" y="8" width="496" height="496" rx="112" fill="'+(th==='dark'?'#0b141b':'#ffffff')+'"/>';
 if(!small&&!o.compact){const px=Math.sin(ph*2*Math.PI)*3,py=-Math.cos(ph*2*Math.PI)*2+2;const fa=o.facetA==null?1:o.facetA;
  s+='<circle cx="262" cy="250" r="230" fill="url(#'+uid+'g1)"/><circle cx="380" cy="262" r="118" fill="url(#'+uid+'g2)"/>';
  // altitude arcs (far layer, slow parallax)
  s+='<g transform="translate('+f(px*.4)+' '+f(py*.4)+')" fill="none" stroke="'+C.hair+'">';for(let k=0;k<7;k++)s+='<path d="M'+(40-k*6)+' '+(470-k*4)+'Q262 '+(330-k*34)+' '+(500+k*6)+' '+(440-k*30)+'" stroke-width=".8" opacity="'+f((th==='dark'?.16:.22)-k*.018)+'"/>';s+='</g>';
  // ghost prism (mid layer parallax)
  if(!o.atmosOnly)s+='<g transform="translate('+f(22+px)+' '+f(-16+py)+')" opacity="'+(th==='dark'?.28:.35)+'"><path d="'+poly([O1,AL,AP,AR,O2,I2,CN,I1])+'" fill="none" stroke="'+C.cl+'" stroke-width="1"/><path d="M'+AP.x+' '+AP.y+'L'+M1.x+' '+M1.y+'M'+AP.x+' '+AP.y+'L'+M2.x+' '+M2.y+'" stroke="'+C.cl+'" stroke-width=".7"/></g>';
  if(!o.atmosOnly)s+='<g filter="url(#'+uid+'blur)" opacity="'+C.glow+'">'+P.beamS+P.glass+'</g>';}
 if(o.construct){const k=o.construct;const ex=(a,b,e)=>({x:a.x+(b.x-a.x)*e,y:a.y+(b.y-a.y)*e});const g0=ex(BEAM.P1,BEAM.P2,-1.2),g1=ex(BEAM.P1,BEAM.P2,2.4);s+='<g opacity="'+f(k)+'" stroke="'+C.hair+'" fill="none"><path d="M'+f(g0.x)+' '+f(g0.y)+'L'+f(g1.x)+' '+f(g1.y)+'" stroke-width=".8" stroke-dasharray="3 5" opacity=".7"/>'+[BEAM.P1,BEAM.P2].map(q=>'<circle cx="'+q.x+'" cy="'+q.y+'" r="7" stroke-width="1"/><path d="M'+(q.x-13)+' '+q.y+'h26M'+q.x+' '+(q.y-13)+'v26" stroke-width=".8"/>').join('')+'</g>';}
 if(!o.atmosOnly)s+='<g opacity="'+(o.facetA==null?1:o.facetA)+'"><g'+(th==='dark'&&!small?' style="mix-blend-mode:screen"':'')+'>'+P.glass+'</g>'+P.lines+'</g><g'+(th==='dark'?' style="mix-blend-mode:screen"':'')+'>'+P.beamS+'</g>'+P.top;
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="'+sz+'" height="'+sz+'"><defs>'+defs+'</defs><g clip-path="url(#'+uid+'cl)">'+s+'</g></svg>';
};
// ---------- wordmark in the same language ----------
const TK=0.085; // tittle prism scale
G.prismWordmark=function(th='dark',o={}){const C=PAL[th];const uid=o.uid||'pw';const ph=o.ph||0;const W=G.wordGlyphs(400);const t=W.tittle;
 const TT=q=>({x:t.x+(q.x-262)*TK,y:t.y+6+(q.y-300)*TK});
 const P=G.prismParts(th,uid,{ph,T:TT,sc:TK,beam:WBEAM,pulse:o.pulse,bw:9,reveal:o.reveal});
 const Pt=G.prismParts(th,uid+'t',{ph,T:TT,sc:TK,small:true});
 const ga=o.glyphA||(()=>1),gy=o.glyphY||(()=>0);
 let defs=P.defs+Pt.defs+G.filt(uid,6)+G.grad(uid+'ink',p(128,120),p(1040,240),[[0,C.ink1],[1,C.ink2]]);
 // sheen across letters
 const shx=o.sheen;if(shx!=null)defs+=G.grad(uid+'sh',p(shx-90,0),p(shx+90,60),[[0,C.hi,0],[.5,C.hi,th==='dark'?.6:.5],[1,C.hi,0]]);
 const gl=W.glyphs.map((g,i)=>{const a=ga(i,g);if(a<=0.001)return '';return '<path d="'+g.d+'" transform="translate('+f(g.tx)+' '+f(W.base+gy(i,g))+') scale('+W.s+')" opacity="'+f(a*100)/100+'"/>';}).join('');
 let s='<g filter="url(#'+uid+'blur)" opacity="'+C.glow*.7+'">'+P.beamS+'</g><g'+(th==='dark'?' style="mix-blend-mode:screen"':'')+'>'+P.beamS+'</g>'+P.top+'<g fill="url(#'+uid+'ink)">'+gl+'</g>';
 if(shx!=null)s+='<g fill="url(#'+uid+'sh)">'+gl+'</g>';
 const ta=o.tittleA==null?1:o.tittleA;s+='<g opacity="'+ta+'">'+Pt.glass+'</g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 360" width="'+(o.w||1200)+'" height="'+(o.h||360)+'"><defs>'+defs+'</defs>'+s+'</svg>';
};
// ---------- morph (frame 1280x720), m=0 wordmark, m=1 icon ----------
const WX=40,WY=180,IS=1.1,IX=(1280-512*IS)/2+20,IY=(720-512*IS)/2;
G.prismMorph=function(m,th='dark',ph=0){const C=PAL[th];const W=G.wordGlyphs(400);const t=W.tittle;
 const mm=eio(clamp(m));
 const TI=q=>({x:IX+IS*q.x,y:IY+IS*q.y}), TW=q=>({x:WX+t.x+(q.x-262)*TK,y:WY+t.y+6+(q.y-300)*TK});
 // prism travels along an arc from tittle to icon position
 const T=q=>{const a=TW(q),b=TI(q);const r=lp(a,b,mm);return {x:r.x,y:r.y-Math.sin(Math.PI*mm)*40};};
 const sc=lerp(TK,IS,mm);
 const beam={};Object.keys(BEAM).forEach(k=>{const a={x:WX+WBEAM[k].x,y:WY+WBEAM[k].y},b=TI(BEAM[k]);const d=eio(clamp((m-0.1)/0.8));beam[k]=lp(a,b,d);});
 const P=G.prismParts(th,'mm',{ph,T,sc,beam,pulse:ph,bw:lerp(7/sc,10,mm),small:mm<.35});
 const ga=i=>1-ss(0.05+i*0.04,0.4+i*0.04,m);
 const gl=W.glyphs.map((g,i)=>{const a=ga(i);if(a<=0.001)return '';return '<path d="'+g.d+'" transform="translate('+f(WX+g.tx)+' '+f(WY+W.base+10*(1-a))+') scale('+W.s+')" opacity="'+f(a)+'"/>';}).join('');
 const bgA=ss(.55,1,m);const bg=G.prismIcon(th,{uid:'mbg',size:512*IS,ph,atmosOnly:true}).replace('<svg ','<svg x="'+IX+'" y="'+IY+'" opacity="'+bgA+'" ');
 const defs=P.defs+G.filt('mm',8)+G.grad('mmink',p(168,300),p(1080,420),[[0,C.ink1],[1,C.ink2]]);
 // background icon layer: only its atmosphere is useful; we draw the morphing prism on top
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"><defs>'+defs+'</defs>'+(bgA>0.01?bg:'')+'<g filter="url(#mmblur)" opacity="'+C.glow*.7+'">'+P.beamS+'</g><g'+(th==='dark'?' style="mix-blend-mode:screen"':'')+'>'+P.glass+'</g>'+(mm>.35?P.lines:'')+'<g'+(th==='dark'?' style="mix-blend-mode:screen"':'')+'>'+P.beamS+'</g>'+P.top+'<g fill="url(#mmink)">'+gl+'</g>'+(m>0.9?G.prismIcon(th,{uid:'mfull',size:512*IS,ph,pulse:ph}).replace('<svg ','<svg x="'+IX+'" y="'+IY+'" opacity="'+f(ss(.9,1,m))+'" '):'')+'</svg>';
};

}
