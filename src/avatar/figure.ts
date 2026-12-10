// The full-body avatar, drawn as one SVG string. Everything is layered (back hair, legs, torso,
// head, face, front hair, glasses, headwear) so every option shows and nothing overlaps.
// Coordinates: ground at y = 0, figure centred on x = 0, an adult is about 230 units tall.
// Render it with <SvgXml>; crop it with the viewBox helpers at the bottom (head, bust, body).
/* eslint-disable */

export type FigureState = {
  age: number;
  build: "slim" | "average" | "stocky" | "athletic";
  height: "short" | "average" | "tall";
  skin: string;
  hairStyle: string;
  hairColor: string;
  eye: string; // hex
  facial: string;
  glasses: "none" | "round" | "square" | "shades";
  headwear: "none" | "beanie" | "cap" | "headphones";
  expr: "happy" | "neutral" | "sad";
  freckles: boolean;
  outfit: string;
  outfitColor: string;
  blink?: boolean;
  tired?: boolean; // low health: darker eye bags
};

"use strict";
/* ---------- colour helpers ---------- */
var h2r=function(h: string): number[]{h=h.replace('#','');return [0,2,4].map(function(i){return parseInt(h.substr(i,2),16)})};
var r2h=function(a: number[]): string{return '#'+a.map(function(v: number){return Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')}).join('')};
var mix=function(a: string,b: string,t: number): string{var x=h2r(a),y=h2r(b);return r2h(x.map(function(v,i){return v+(y[i]-v)*t}))};
var tint=function(c: string,t: number): string{return mix(c,'#ffffff',t)};
var shade=function(c: string,t: number): string{return mix(c,'#000000',t)};
var BUILDS: Record<string,{sh:number;wa:number;hp:number;aw:number}>={slim:{sh:29,wa:21,hp:25,aw:11},average:{sh:34,wa:27,hp:31,aw:13},stocky:{sh:41,wa:39,hp:41,aw:16},athletic:{sh:42,wa:27,hp:31,aw:15}};
function group(age: number){return age<=3?'baby':age<=12?'child':age<=19?'teen':age<=49?'adult':age<=69?'mid':'elder'}
var GK: Record<string,{k:number;hs:number;w:number}>={baby:{k:.42,hs:1.55,w:1.3},child:{k:.66,hs:1.28,w:1.05},teen:{k:.9,hs:1.08,w:1},adult:{k:1,hs:1,w:1},mid:{k:1,hs:1,w:1.04},elder:{k:.95,hs:1,w:.98}};
function hairPaths(style: string,col: string,part: string): string{
  var d=shade(col,.22),o='';
  var cap='M-30,-6 C-34,-38 -14,-41 0,-41 C14,-41 34,-38 30,-6 C26,-22 14,-26 0,-25 C-14,-26 -26,-22 -30,-6 Z';
  if(part==='back'){
    if(style==='long')o='<path d="M-32,-12 C-40,14 -36,36 -26,50 Q0,56 26,50 C36,36 40,14 32,-12 Z" fill="'+col+'"/><path d="M-35,30 Q-33,42 -26,50 Q0,56 26,50 Q33,42 35,30 Q0,40 -35,30Z" fill="'+d+'" opacity=".35"/>';
    else if(style==='bob')o='<path d="M-34,-10 Q-40,22 -31,36 Q0,44 31,36 Q40,22 34,-10 Z" fill="'+col+'"/>';
    else if(style==='afro')o='<circle cx="0" cy="-10" r="46" fill="'+col+'"/><circle cx="-22" cy="-30" r="14" fill="'+d+'" opacity=".25"/>';
    else if(style==='ponytail')o='<path d="M14,-34 Q58,-30 52,14 Q50,38 38,54 Q44,24 32,0 Z" fill="'+col+'"/><circle cx="30" cy="-26" r="4.5" fill="'+shade(col,.45)+'"/>';
    else if(style==='bun')o='<circle cx="0" cy="-47" r="14" fill="'+col+'"/><path d="M-8,-52 Q0,-58 8,-52" stroke="'+d+'" stroke-width="2" fill="none"/>';
    else if(style==='braids')o=[-1,1].map(function(s){var x=s*29;var seg='';for(var i=0;i<6;i++){seg+='<ellipse cx="'+(x+s*(i%2?2:-1))+'" cy="'+(6+i*10)+'" rx="6.5" ry="6" fill="'+(i%2?d:col)+'"/>'}return seg+'<circle cx="'+x+'" cy="66" r="4" fill="#e9eaf2"/>'}).join('');
    else if(style==='curly')o=[[-30,-18],[-22,-34],[-8,-42],[8,-42],[22,-34],[30,-18],[-34,0],[34,0]].map(function(p){return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="12" fill="'+col+'"/>'}).join('');
    return o;
  }
  if(style==='buzz')return '<path d="M-29,-6 C-33,-34 -14,-38 0,-38 C14,-38 33,-34 29,-6 C25,-20 14,-24 0,-23 C-14,-24 -25,-20 -29,-6Z" fill="'+col+'" opacity=".78"/>';
  if(style==='short')return '<path d="'+cap+'" fill="'+col+'"/><path d="M-30,-6 C-30,-16 -22,-24 -8,-24 C-18,-18 -22,-12 -24,-4 Z" fill="'+col+'"/>';
  if(style==='balding')return '<path d="M-30,-6 C-32,-16 -28,-24 -22,-26 C-24,-18 -25,-10 -24,-2Z M30,-6 C32,-16 28,-24 22,-26 C24,-18 25,-10 24,-2Z" fill="'+col+'"/>';
  if(style==='side'||style==='sidepart')return '<path d="M-30,-6 C-34,-38 -10,-43 6,-41 C26,-39 34,-26 30,-6 C28,-18 20,-22 8,-20 C-8,-18 -22,-14 -30,-6Z" fill="'+col+'"/><path d="M8,-41 C14,-30 6,-22 -4,-20" stroke="'+d+'" stroke-width="2" fill="none" opacity=".5"/>';
  if(style==='curly'||style==='afro')return '<path d="M-30,-8 C-30,-26 -14,-30 0,-27 C14,-30 30,-26 30,-8 C24,-20 12,-22 0,-21 C-12,-22 -24,-20 -30,-8Z" fill="'+col+'"/>';
  if(style==='long'||style==='bob')return '<path d="'+cap+'" fill="'+col+'"/><path d="M-30,-6 C-31,-2 -33,10 -31,26 C-26,10 -26,0 -22,-12Z M30,-6 C31,-2 33,10 31,26 C26,10 26,0 22,-12Z" fill="'+col+'"/><path d="M-8,-26 Q4,-24 14,-14 Q-4,-20 -22,-14 Q-14,-24 -8,-26Z" fill="'+d+'" opacity=".35"/>';
  if(style==='ponytail'||style==='bun'||style==='braids')return '<path d="'+cap+'" fill="'+col+'"/><path d="M-30,-6 C-31,-1 -32,6 -31,14 C-27,6 -26,-2 -22,-12Z M30,-6 C31,-1 32,6 31,14 C27,6 26,-2 22,-12Z" fill="'+col+'"/>';
  if(style==='mohawk')return '<path d="M-9,-46 Q0,-64 9,-46 L11,-22 L-11,-22Z" fill="'+col+'"/><path d="M-30,-6 C-33,-30 -14,-36 -11,-34 L-11,-22 C-18,-20 -26,-14 -30,-6Z M30,-6 C33,-30 14,-36 11,-34 L11,-22 C18,-20 26,-14 30,-6Z" fill="'+shade('#000000',0)+'" opacity=".18"/>';
  return '';
}
function outfitSpec(s: FigureState,g: string): any{
  var o=s.outfit,c=s.outfitColor;
  if(g==='baby')o='onesie';
  var spec: any={top:c,pants:'#3b4a78',shoes:'#e9eaf2',sleeve:'short',skirt:false,kind:o};
  if(o==='tee'){spec.pants='#3b5aa0';}
  else if(o==='hoodie'){spec.sleeve='long';spec.pants='#4a4f66';spec.shoes='#f2f2f6'}
  else if(o==='dress'){spec.skirt=true;spec.sleeve='none';spec.shoes='#2b2d42'}
  else if(o==='suit'){spec.top='#2f3a4d';spec.pants='#2a3345';spec.sleeve='long';spec.shoes='#1c1c26'}
  else if(o==='scrubs'){spec.top='#2fb8ac';spec.pants='#27a398'}
  else if(o==='jersey'){spec.pants='#e9eaf2';spec.short=true;spec.shoes='#ef5b5b'}
  else if(o==='onesie'){spec.top=['#ffd6e0','#cfe8ff','#e4f5d0','#fff1c1'][0];spec.pants=spec.top;spec.sleeve='long';spec.shoes=spec.top;spec.all=true}
  else if(o==='apron'){spec.pants='#3a3f52';spec.shoes='#2b2d42'}
  else if(o==='hivis'){spec.top='#556270';spec.pants='#3a4452';spec.sleeve='long';spec.shoes='#2b2d42'}
  else if(o==='uniform'){spec.top='#2c3e75';spec.pants='#1f2a52';spec.sleeve='long';spec.shoes='#15151d'}
  else if(o==='jumpsuit'){spec.top='#f0861a';spec.pants='#f0861a';spec.sleeve='long';spec.shoes='#e9eaf2';spec.all=true}
  else if(o==='cardigan'){spec.sleeve='long';spec.pants='#4a4f66';spec.shoes='#6b4e36'}
  else if(o==='school'){spec.pants='#2d3340';spec.shoes='#f2f2f6'}
  else if(o==='lanyard'){spec.pants='#3a3f52'}
  return spec;
}
/* returns <g> markup, ground at y=0, figure facing front, centred on x=0 */
export function figure(s: FigureState): string{
  var g=group(s.age),G=GK[g],k=G.k,hs=G.hs,bw=BUILDS[s.build],W=G.w;
  var ht=s.height==='short'?0.93:s.height==='tall'?1.07:1;
  var skin=s.skin,skinD=shade(skin,.14),skinL=tint(skin,.12);
  var hairCol=s.hairColor;
  if(g==='elder')hairCol=mix(hairCol,'#cfcfd8',.85);else if(g==='mid')hairCol=mix(hairCol,'#cfcfd8',.4);
  var sp=outfitSpec(s,g);
  var sh=bw.sh*k*W,wa=bw.wa*k*W,hp=bw.hp*k*W,aw=bw.aw*k*(g==='baby'?1.1:1);
  var sy=-172*k,wy=-138*k,hy=-106*k,ground=0,neckTop=-188*k;
  var HB=1.16;var hsc=hs*k*HB;var headY=neckTop-31*hsc;
  var Y=function(o: number){return (-172+(o+214)*.786)*k};
  var out='';
  /* shadow */
  var shw=(bw.hp+24)*k*W;
  out+='<ellipse cx="0" cy="2" rx="'+(shw*1.05)+'" ry="'+(7*Math.max(.5,k))+'" fill="#000" opacity=".32"/>';
  /* legs */
  var legBottomOuter=hp*.78,legInner=4*k;
  function leg(sg: number){
    var ox=sg*hp,ix=sg*2*k,bo=sg*legBottomOuter,bi=sg*legInner;
    var color=sp.skirt?skin:sp.pants;
    var yTop=sp.skirt?-64*k:hy;
    var yEnd=sp.short?-52*k:-10*k;
    var p='<path d="M'+ox+','+yTop+' L'+ix+','+yTop+' L'+bi+','+yEnd+' L'+bo+','+yEnd+' Z" fill="'+(sp.short?sp.pants:color)+'" stroke="'+(sp.short?sp.pants:color)+'" stroke-width="'+(4*k)+'" stroke-linejoin="round"/>';
    if(sp.short||sp.skirt){ // bare lower leg
      var y0=sp.short?-52*k:-64*k;
      p+='<path d="M'+(sg*(hp*.84))+','+y0+' L'+(sg*3*k)+','+y0+' L'+bi+','+(-10*k)+' L'+bo+','+(-10*k)+' Z" fill="'+skin+'" stroke="'+skin+'" stroke-width="'+(3*k)+'" stroke-linejoin="round"/>';
      if(sp.short)p+='<path d="M'+ox+','+(-52*k)+' L'+ix+','+(-52*k)+' L'+(sg*(hp*.18))+','+(-56*k)+' L'+(sg*hp*.98)+','+(-56*k)+'Z" fill="'+sp.pants+'"/>';
    }
    // shoe
    var sx=sg*((legBottomOuter+legInner)/2);
    var shoeW=(legBottomOuter-legInner)/2+7*k;
    p+='<rect x="'+(sx-shoeW)+'" y="'+(-12*k)+'" width="'+(shoeW*2+(sg<0?-3*k:3*k)*0)+'" height="'+(12*k)+'" rx="'+(5*k)+'" fill="'+sp.shoes+'"/>';
    p+='<rect x="'+(sx-shoeW)+'" y="'+(-3*k)+'" width="'+(shoeW*2)+'" height="'+(3*k)+'" rx="'+(1.5*k)+'" fill="#000" opacity=".22"/>';
    return p;
  }
  out+=leg(-1)+leg(1);
  /* the figure above the ground breathes */
  out+='<g>';
  { var hx0=g==='elder'?2.5*k:0; out+='<g transform="translate('+hx0+','+headY+') scale('+hsc+')">'+hairPaths(s.hairStyle,hairCol,'back')+'</g>'; }
  /* neck */
  out+='<rect x="'+(-8*k*W)+'" y="'+neckTop+'" width="'+(16*k*W)+'" height="'+(22*k)+'" rx="'+(4*k)+'" fill="'+skinD+'"/>';
  /* arms (behind torso edge but over background) */
  function arm(sg: number){
    var x1=sg*(sh-3*k),y1=sy+11*k,x2=sg*(sh+5*k),y2=-94*k;
    var elbowT=sp.sleeve==='long'?.96:sp.sleeve==='short'?.34:.02;
    var ex=x1+(x2-x1)*elbowT,ey=y1+(y2-y1)*elbowT;
    var sleeveCol=shade(sp.top,.07);
    var p='<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+skin+'" stroke-width="'+(aw*.86)+'" stroke-linecap="round"/>';
    if(sp.sleeve!=='none')p+='<line x1="'+x1+'" y1="'+y1+'" x2="'+ex+'" y2="'+ey+'" stroke="'+sleeveCol+'" stroke-width="'+aw+'" stroke-linecap="round"/>';
    else p+='<circle cx="'+x1+'" cy="'+(y1+1*k)+'" r="'+(aw*.5)+'" fill="'+sp.top+'"/>';
    if(sp.sleeve==='long')p+='<circle cx="'+ex+'" cy="'+ey+'" r="'+(aw*.5)+'" fill="'+shade(sp.top,.2)+'"/>';
    p+='<circle cx="'+x2+'" cy="'+(y2+3*k)+'" r="'+(aw*.62)+'" fill="'+skin+'"/>';
    return p;
  }
  out+=arm(-1)+arm(1);
  /* torso / dress */
  var T=sp.top,Td=shade(T,.16);
  var torso;
  if(sp.skirt){
    var hem=-58*k,hw=hp*1.5;
    torso='<path d="M'+(-sh)+','+(sy+10*k)+' Q'+(-sh)+','+sy+' '+(-sh*.6)+','+sy+' L'+(sh*.6)+','+sy+' Q'+sh+','+sy+' '+sh+','+(sy+10*k)+' L'+wa+','+wy+' L'+hw+','+hem+' L'+(-hw)+','+hem+' L'+(-wa)+','+wy+' Z" fill="'+T+'" stroke="'+T+'" stroke-width="'+(5*k)+'" stroke-linejoin="round"/>'+
      '<path d="M'+(-hw*.5)+','+(wy+6*k)+' L'+(-hw*.62)+','+hem+' M0,'+(wy+6*k)+' L0,'+hem+' M'+(hw*.5)+','+(wy+6*k)+' L'+(hw*.62)+','+hem+'" stroke="'+Td+'" stroke-width="'+(1.6*k)+'" opacity=".5" fill="none"/>'+
      '<path d="M'+(-wa)+','+wy+' L'+wa+','+wy+'" stroke="'+Td+'" stroke-width="'+(3*k)+'"/>';
  }else{
    torso='<path d="M'+(-sh)+','+(sy+10*k)+' Q'+(-sh)+','+sy+' '+(-sh*.6)+','+sy+' L'+(sh*.6)+','+sy+' Q'+sh+','+sy+' '+sh+','+(sy+10*k)+' L'+wa+','+wy+' L'+hp+','+hy+' L'+(-hp)+','+hy+' L'+(-wa)+','+wy+' Z" fill="'+T+'" stroke="'+T+'" stroke-width="'+(5*k)+'" stroke-linejoin="round"/>';
  }
  out+=torso;
  /* soft side shade for volume */
  out+='<path d="M'+(sh*.45)+','+sy+' L'+sh+','+(sy+10*k)+' L'+wa+','+wy+' L'+(sp.skirt?hp*1.5:hp)+','+(sp.skirt?-58*k:hy)+' L'+(hp*.4)+','+(sp.skirt?-58*k:hy)+' Q'+(wa*.7)+','+wy+' '+(sh*.45)+','+sy+'Z" fill="#000" opacity=".1"/>';
  /* outfit details */
  var k_=sp.kind;
  if(k_==='tee'||k_==='dress'||k_==='jersey'||k_==='onesie'){
    out+='<ellipse cx="0" cy="'+(sy+1*k)+'" rx="'+(10.5*k)+'" ry="'+(6.5*k)+'" fill="'+skinD+'"/><path d="M'+(-10.5*k)+','+(sy+1*k)+' Q0,'+(sy+13*k)+' '+(10.5*k)+','+(sy+1*k)+'" stroke="'+Td+'" stroke-width="'+(2.4*k)+'" fill="none" stroke-linecap="round"/>';
  }
  if(k_==='jersey'){
    out+='<path d="M'+(-sh)+','+(sy+10*k)+' L'+(-wa)+','+wy+' L'+(-wa+4*k)+','+wy+' L'+(-sh+5*k)+','+(sy+12*k)+'Z M'+sh+','+(sy+10*k)+' L'+wa+','+wy+' L'+(wa-4*k)+','+wy+' L'+(sh-5*k)+','+(sy+12*k)+'Z" fill="#e9eaf2"/>'+
         '<text x="0" y="'+Y(-150)+'" text-anchor="middle" font-family="Nunito,system-ui,sans-serif" font-weight="800" font-size="'+(30*k)+'" fill="#e9eaf2">7</text>';
  }
  if(k_==='hoodie'){
    out+='<path d="M'+(-15*k)+','+(sy-1*k)+' Q0,'+(sy+22*k)+' '+(15*k)+','+(sy-1*k)+' Q'+(20*k)+','+(sy-12*k)+' 0,'+(sy-13*k)+' Q'+(-20*k)+','+(sy-12*k)+' '+(-15*k)+','+(sy-1*k)+'Z" fill="'+shade(T,.22)+'"/>'+
         '<ellipse cx="0" cy="'+(sy+1*k)+'" rx="'+(9*k)+'" ry="'+(5*k)+'" fill="'+skinD+'"/>'+
         '<path d="M'+(-6*k)+','+(sy+8*k)+' L'+(-7*k)+','+(sy+34*k)+' M'+(6*k)+','+(sy+8*k)+' L'+(7*k)+','+(sy+34*k)+'" stroke="#e9eaf2" stroke-width="'+(1.8*k)+'" stroke-linecap="round"/>'+
         '<path d="M'+(-wa*.8)+','+Y(-160)+' Q0,'+Y(-146)+' '+(wa*.8)+','+Y(-160)+' L'+(hp*.9)+','+(hy+2*k)+' L'+(-hp*.9)+','+(hy+2*k)+'Z" fill="'+Td+'" opacity=".55"/>';
  }
  if(k_==='suit'){
    out+='<path d="M'+(-11*k)+','+sy+' L0,'+Y(-170)+' L'+(11*k)+','+sy+'Z" fill="#f4f4f6"/>'+
         '<path d="M0,'+(sy+4*k)+' L'+(-3.5*k)+','+Y(-196)+' L0,'+Y(-190)+' L'+(3.5*k)+','+Y(-196)+'Z" fill="#c0392b"/>'+
         '<path d="M'+(-3.5*k)+','+Y(-196)+' L0,'+Y(-186)+' L'+(3.5*k)+','+Y(-196)+' L0,'+Y(-170)+'Z" fill="#c0392b"/>'+
         '<path d="M'+(-12*k)+','+(sy+1*k)+' L'+(-2*k)+','+Y(-140)+' L'+(-16*k)+','+Y(-160)+'Z M'+(12*k)+','+(sy+1*k)+' L'+(2*k)+','+Y(-140)+' L'+(16*k)+','+Y(-160)+'Z" fill="#232c3b"/>'+
         '<circle cx="'+(-2*k)+'" cy="'+Y(-142)+'" r="'+(1.8*k)+'" fill="#6b7a99"/>';
  }
  if(k_==='scrubs'){
    out+='<path d="M'+(-11*k)+','+(sy-1*k)+' L0,'+(sy+22*k)+' L'+(11*k)+','+(sy-1*k)+'Z" fill="'+skinD+'"/><path d="M'+(-11*k)+','+(sy-1*k)+' L0,'+(sy+22*k)+' L'+(11*k)+','+(sy-1*k)+'" stroke="#1c8a80" stroke-width="'+(3*k)+'" fill="none" stroke-linejoin="round"/>'+
         '<rect x="'+(8*k)+'" y="'+Y(-186)+'" width="'+(14*k)+'" height="'+(13*k)+'" rx="'+(2*k)+'" fill="#1c8a80" opacity=".7"/>';
  }
  if(k_==='onesie'){
    out+='<circle cx="0" cy="'+Y(-150)+'" r="'+(2*k)+'" fill="#fff" opacity=".8"/><circle cx="0" cy="'+Y(-140)+'" r="'+(2*k)+'" fill="#fff" opacity=".8"/>';
  }
  if(k_==='apron'){
    out+='<path d="M'+(-wa*.8)+','+Y(-168)+' L'+(wa*.8)+','+Y(-168)+' L'+(hp*.9)+','+(hy+4*k)+' L'+(-hp*.9)+','+(hy+4*k)+'Z" fill="#f7f7f2"/><rect x="'+(-7*k)+'" y="'+Y(-130)+'" width="'+(14*k)+'" height="'+(9*k)+'" rx="'+(2*k)+'" fill="#e5e5dc"/><path d="M'+(-wa*.7)+','+Y(-168)+' L'+(-10*k)+','+sy+' M'+(wa*.7)+','+Y(-168)+' L'+(10*k)+','+sy+'" stroke="#f7f7f2" stroke-width="'+(2*k)+'"/>';
  }
  if(k_==='hivis'){
    out+='<path d="M'+(-sh*.78)+','+(sy+2*k)+' L'+(-wa*.95)+','+(hy+2*k)+' L'+(wa*.95)+','+(hy+2*k)+' L'+(sh*.78)+','+(sy+2*k)+' L'+(10*k)+','+(sy+2*k)+' L0,'+Y(-168)+' L'+(-10*k)+','+(sy+2*k)+'Z" fill="#d4e600"/><rect x="'+(-wa*.95)+'" y="'+Y(-150)+'" width="'+(wa*1.9)+'" height="'+(3.4*k)+'" fill="#eceff1"/><rect x="'+(-wa*.95)+'" y="'+Y(-128)+'" width="'+(wa*1.9)+'" height="'+(3.4*k)+'" fill="#eceff1"/>';
  }
  if(k_==='uniform'){
    out+='<path d="M'+(-11*k)+','+sy+' L0,'+Y(-168)+' L'+(11*k)+','+sy+'Z" fill="#f4f4f6"/><circle cx="'+(sh*.45)+'" cy="'+Y(-150)+'" r="'+(4*k)+'" fill="#e8b923"/><rect x="'+(-sh*.7)+'" y="'+(sy+7*k)+'" width="'+(10*k)+'" height="'+(5*k)+'" rx="'+(1.5*k)+'" fill="#e8b923" opacity=".9"/>';
  }
  if(k_==='cardigan'){
    out+='<path d="M0,'+Y(-186)+' L0,'+(hy+1*k)+'" stroke="'+shade(T,.35)+'" stroke-width="'+(1.8*k)+'"/><circle cx="'+(3*k)+'" cy="'+Y(-168)+'" r="'+(1.6*k)+'" fill="'+shade(T,.5)+'"/><circle cx="'+(3*k)+'" cy="'+Y(-146)+'" r="'+(1.6*k)+'" fill="'+shade(T,.5)+'"/><circle cx="'+(3*k)+'" cy="'+Y(-124)+'" r="'+(1.6*k)+'" fill="'+shade(T,.5)+'"/><path d="M'+(-9*k)+','+sy+' L0,'+Y(-168)+' L'+(9*k)+','+sy+'Z" fill="#f4f1ea"/>';
  }
  if(k_==='school'){
    out+='<path d="M'+(-sh*.55)+','+(sy+2*k)+' L'+(-wa*.75)+','+(hy+2*k)+' M'+(sh*.55)+','+(sy+2*k)+' L'+(wa*.75)+','+(hy+2*k)+'" stroke="#2d3340" stroke-width="'+(5*k)+'" stroke-linecap="round"/>';
  }
  if(k_==='lanyard'){
    out+='<path d="M'+(-8*k)+','+sy+' L'+(-1.5*k)+','+Y(-140)+' M'+(8*k)+','+sy+' L'+(1.5*k)+','+Y(-140)+'" stroke="#e74c3c" stroke-width="'+(2*k)+'" fill="none"/><rect x="'+(-6*k)+'" y="'+Y(-140)+'" width="'+(12*k)+'" height="'+(15*k)+'" rx="'+(2*k)+'" fill="#ffffff"/><rect x="'+(-3.5*k)+'" y="'+Y(-134)+'" width="'+(7*k)+'" height="'+(4*k)+'" rx="'+(1*k)+'" fill="#9aa5c2"/>';
  }
  if(k_==='jumpsuit'){
    out+='<path d="M'+(-11*k)+','+sy+' L0,'+Y(-166)+' L'+(11*k)+','+sy+'" fill="none" stroke="#c76a10" stroke-width="'+(3*k)+'" stroke-linejoin="round"/><rect x="'+(sh*.2)+'" y="'+Y(-150)+'" width="'+(15*k)+'" height="'+(9*k)+'" rx="'+(1.5*k)+'" fill="#ffffff" opacity=".9"/>';
  }
  if(k_==='plain'){
    out+='<ellipse cx="0" cy="'+(sy+1*k)+'" rx="'+(10.5*k)+'" ry="'+(6.5*k)+'" fill="'+skinD+'"/><path d="M'+(-10.5*k)+','+(sy+1*k)+' Q0,'+(sy+13*k)+' '+(10.5*k)+','+(sy+1*k)+'" stroke="'+Td+'" stroke-width="'+(2.4*k)+'" fill="none" stroke-linecap="round"/>';
  }
  /* head group */
  var hx=g==='elder'?2.5*k:0;
  out+='<g transform="translate('+hx+','+headY+') scale('+hsc+')">';
  out+='<ellipse cx="-29" cy="4" rx="5.5" ry="8" fill="'+skin+'"/><ellipse cx="29" cy="4" rx="5.5" ry="8" fill="'+skin+'"/>'+
       '<ellipse cx="-29" cy="5" rx="2.5" ry="4.5" fill="'+skinD+'" opacity=".6"/><ellipse cx="29" cy="5" rx="2.5" ry="4.5" fill="'+skinD+'" opacity=".6"/>';
  out+='<ellipse cx="0" cy="0" rx="29" ry="32" fill="'+skin+'"/>';
  out+='<path d="M-24,22 Q0,40 24,22 Q18,34 0,35 Q-18,34 -24,22Z" fill="'+skinD+'" opacity=".22"/>'; // jaw shade
  // cheeks
  out+='<ellipse cx="-17" cy="14" rx="6" ry="3.5" fill="#ff7a8a" opacity="'+(g==='elder'?.12:.24)+'"/><ellipse cx="17" cy="14" rx="6" ry="3.5" fill="#ff7a8a" opacity="'+(g==='elder'?.12:.24)+'"/>';
  // wrinkles
  if(g==='mid'||g==='elder'){
    var wo=g==='elder'?.4:.22;
    out+='<path d="M-14,-18 Q0,-22 14,-18 M-12,-13 Q0,-16 12,-13" stroke="'+shade(skin,.35)+'" stroke-width="1.4" fill="none" opacity="'+wo+'" stroke-linecap="round"/>'+
         '<path d="M-22,-2 L-27,-5 M-22,2 L-27,3 M22,-2 L27,-5 M22,2 L27,3 M-9,12 Q-12,18 -9,24 M9,12 Q12,18 9,24" stroke="'+shade(skin,.35)+'" stroke-width="1.3" fill="none" opacity="'+wo+'" stroke-linecap="round"/>';
  }
  // eyes
  var es=g==='baby'?1.35:g==='child'?1.2:1,ey=g==='baby'?2:-1;
  [-11,11].forEach(function(x){
    if(s.blink){out+='<path d="M'+(x-7*es)+','+(ey+1)+' Q'+x+','+(ey+5*es)+' '+(x+7*es)+','+(ey+1)+'" stroke="'+shade(skin,.5)+'" stroke-width="2.4" fill="none" stroke-linecap="round"/>';return;}
    out+='<g><ellipse cx="'+x+'" cy="'+ey+'" rx="'+(6.6*es)+'" ry="'+(5.8*es)+'" fill="#fbfbfd"/><circle cx="'+x+'" cy="'+ey+'" r="'+(3.9*es)+'" fill="'+s.eye+'"/><circle cx="'+x+'" cy="'+ey+'" r="'+(2*es)+'" fill="#120c08"/><circle cx="'+(x+1.4)+'" cy="'+(ey-1.6)+'" r="'+(1.1*es)+'" fill="#fff"/></g>';
    out+='<path d="M'+(x-7.4*es)+','+(ey-1.5)+' Q'+x+','+(ey-8.2*es)+' '+(x+7.4*es)+','+(ey-1.5)+'" stroke="'+shade(skin,.45)+'" stroke-width="1.5" fill="none" opacity=".55"/>';
  });
  if(s.tired)out+='<path d="M-17,'+(ey+7)+' Q-11,'+(ey+10)+' -5,'+(ey+7)+' M17,'+(ey+7)+' Q11,'+(ey+10)+' 5,'+(ey+7)+'" stroke="#4a3a6a" stroke-width="2" fill="none" opacity=".3" stroke-linecap="round"/>';
  // brows
  var bc=shade(hairCol,.1);
  if(g==='baby'){/* babies barely have brows */}else{
    var by=-14-(s.expr==='happy'?2:0);
    if(s.expr==='sad')out+='<path d="M-18,'+(by+2)+' L-5,'+(by-3)+' M18,'+(by+2)+' L5,'+(by-3)+'" stroke="'+bc+'" stroke-width="2.8" stroke-linecap="round" fill="none"/>';
    else out+='<path d="M-17,'+by+' Q-11,'+(by-3.5)+' -5,'+by+' M17,'+by+' Q11,'+(by-3.5)+' 5,'+by+'" stroke="'+bc+'" stroke-width="2.8" stroke-linecap="round" fill="none"/>';
  }
  // nose + mouth
  out+='<path d="M-2.5,9 Q0,13.5 3.5,10.5" stroke="'+shade(skin,.3)+'" stroke-width="2" fill="none" stroke-linecap="round"/>';
  var mY=g==='baby'?18:19;
  if(s.expr==='happy')out+='<path d="M-9,'+mY+' Q0,'+(mY+9)+' 9,'+mY+' Q0,'+(mY+3)+' -9,'+mY+'Z" fill="#7a2a2a"/><path d="M-6.5,'+(mY+1.6)+' Q0,'+(mY+5)+' 6.5,'+(mY+1.6)+'" stroke="#fbfbfd" stroke-width="2.4" fill="none"/>';
  else if(s.expr==='neutral')out+='<path d="M-6,'+(mY+2)+' L6,'+(mY+2)+'" stroke="'+shade(skin,.5)+'" stroke-width="2.6" stroke-linecap="round"/>';
  else out+='<path d="M-8,'+(mY+5)+' Q0,'+(mY-2)+' 8,'+(mY+5)+'" stroke="'+shade(skin,.5)+'" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  if(s.freckles)out+=[[-17,8],[-12,11],[-21,12],[17,8],[12,11],[21,12],[-5,8],[5,8]].map(function(p){return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="1.1" fill="'+shade(skin,.38)+'" opacity=".7"/>'}).join('');
  // facial hair
  if(s.age>=16&&s.facial!=='none'){
    var fh=shade(hairCol,.05);
    if(s.facial==='stubble')out+='<path d="M-26,6 Q-28,36 0,40 Q28,36 26,6 Q20,30 0,32 Q-20,30 -26,6Z" fill="'+fh+'" opacity=".35"/>';
    if(s.facial==='mustache')out+='<path d="M-11,14 Q-6,10 0,13 Q6,10 11,14 Q6,18 0,16 Q-6,18 -11,14Z" fill="'+fh+'"/>';
    if(s.facial==='goatee')out+='<path d="M-11,14 Q-6,10 0,13 Q6,10 11,14 Q6,18 0,16 Q-6,18 -11,14Z" fill="'+fh+'"/><path d="M-9,26 Q0,24 9,26 Q8,40 0,42 Q-8,40 -9,26Z" fill="'+fh+'"/>';
    if(s.facial==='beard')out+='<path d="M-28,4 Q-30,38 0,43 Q30,38 28,4 Q22,24 12,24 Q0,20 -12,24 Q-22,24 -28,4Z" fill="'+fh+'"/><path d="M-11,14 Q-6,10 0,13 Q6,10 11,14 Q6,18 0,16 Q-6,18 -11,14Z" fill="'+fh+'"/>';
  }
  out+=hairPaths(s.hairStyle,hairCol,'front');
  // glasses
  if(s.glasses!=='none'){
    var gc=s.glasses==='shades'?'#14141c':'#2b2d42';
    if(s.glasses==='round')out+='<g fill="rgba(255,255,255,.1)" stroke="'+gc+'" stroke-width="2.4"><circle cx="-11" cy="'+ey+'" r="'+(9.5*es)+'"/><circle cx="11" cy="'+ey+'" r="'+(9.5*es)+'"/></g><path d="M'+(-11+9.5*es)+','+ey+' Q0,'+(ey-3)+' '+(11-9.5*es)+','+ey+' M'+(-11-9.5*es)+','+ey+' L-29,'+(ey-2)+' M'+(11+9.5*es)+','+ey+' L29,'+(ey-2)+'" stroke="'+gc+'" stroke-width="2.2" fill="none"/>';
    if(s.glasses==='square')out+='<g fill="rgba(255,255,255,.1)" stroke="'+gc+'" stroke-width="2.4"><rect x="-21" y="'+(ey-8)+'" width="20" height="15" rx="3.5"/><rect x="1" y="'+(ey-8)+'" width="20" height="15" rx="3.5"/></g><path d="M-1,'+(ey-2)+' L1,'+(ey-2)+' M-21,'+(ey-3)+' L-29,'+(ey-4)+' M21,'+(ey-3)+' L29,'+(ey-4)+'" stroke="'+gc+'" stroke-width="2.2" fill="none"/>';
    if(s.glasses==='shades')out+='<g fill="'+gc+'"><rect x="-22" y="'+(ey-7)+'" width="21" height="14" rx="5"/><rect x="1" y="'+(ey-7)+'" width="21" height="14" rx="5"/></g><path d="M-1,'+(ey-3)+' L1,'+(ey-3)+' M-22,'+(ey-3)+' L-29,'+(ey-4)+' M22,'+(ey-3)+' L29,'+(ey-4)+'" stroke="'+gc+'" stroke-width="2.4" fill="none"/><path d="M-18,'+(ey-4)+' L-12,'+(ey-4)+' M4,'+(ey-4)+' L10,'+(ey-4)+'" stroke="#fff" stroke-width="1.6" opacity=".35" stroke-linecap="round"/>';
  }
  // headwear
  if(s.headwear==='beanie'){
    var bn=s.outfitColor;
    out+='<path d="M-32,-8 C-36,-52 36,-52 32,-8 Z" fill="'+bn+'"/><rect x="-33" y="-16" width="66" height="11" rx="5" fill="'+shade(bn,.18)+'"/><circle cx="0" cy="-46" r="6.5" fill="'+tint(bn,.25)+'"/>';
  }
  if(s.headwear==='cap'){
    var cp=s.outfitColor;
    out+='<path d="M-31,-10 C-34,-48 34,-48 31,-10 Z" fill="'+cp+'"/><path d="M-6,-12 Q28,-20 46,-8 Q22,-2 -6,-8Z" fill="'+shade(cp,.22)+'"/><circle cx="0" cy="-42" r="2.4" fill="'+shade(cp,.3)+'"/>';
  }
  if(s.headwear==='headphones'){
    out+='<path d="M-33,2 C-36,-52 36,-52 33,2" stroke="#22262e" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="-40" y="-6" width="12" height="22" rx="6" fill="#2e333d"/><rect x="28" y="-6" width="12" height="22" rx="6" fill="#2e333d"/>';
  }
  out+='</g>'; // head
  out+='</g>'; // breath
  var lean=g==='elder'?'rotate(2.2)':'';
  return '<g transform="scale('+ht+') '+lean+'">'+out+'</g>';
}

export type FigureView = "body" | "fit" | "bust" | "head";

// "body" is one fixed frame for every age and height (so a baby is small and a tall adult is tall);
// "fit" crops tightly to this particular figure.
export const BODY_FRAME = { x: -84, y: -320, w: 168, h: 332 };

// The viewBox that frames the figure for each use: the whole body (Life scene, customizer),
// head and shoulders, or just the face (list avatars). It follows the head, so kids and
// elders are framed correctly too.
export function figureBox(s: Pick<FigureState, "age" | "height">, view: FigureView): string {
  const G = GK[group(s.age)];
  const ht = s.height === "short" ? 0.93 : s.height === "tall" ? 1.07 : 1;
  const k = G.k;
  const r = 32 * G.hs * k * 1.16 * ht;
  const headY = (-188 * k - 31 * G.hs * k * 1.16) * ht;
  if (view === "head") {
    const half = r * 1.42;
    return `${-half} ${headY - half * 1.02} ${half * 2} ${half * 2}`;
  }
  if (view === "bust") {
    const half = r * 1.95;
    return `${-half} ${headY - r * 1.4} ${half * 2} ${half * 2}`;
  }
  if (view === "body") return `${BODY_FRAME.x} ${BODY_FRAME.y} ${BODY_FRAME.w} ${BODY_FRAME.h}`;
  const top = headY - r * 2.05;
  const h = -top + 10;
  const w = h * 0.62;
  return `${-w / 2} ${top} ${w} ${h}`;
}

export function figureHeight(s: Pick<FigureState, "age" | "height">): number {
  const G = GK[group(s.age)];
  const ht = s.height === "short" ? 0.93 : s.height === "tall" ? 1.07 : 1;
  const r = 32 * G.hs * G.k * 1.16 * ht;
  const headY = (-188 * G.k - 31 * G.hs * G.k * 1.16) * ht;
  return -(headY - r * 1.5) + 10;
}
