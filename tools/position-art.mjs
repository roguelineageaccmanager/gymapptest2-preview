// Rebuild the transparent position sprites with node tools/position-art.mjs.
// Orthographic exercise plates. All geometry is in viewBox units.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { CATALOG } from '../js/domain/catalog.js';
import { exerciseId } from '../js/domain/exercises.js';
import { setupAttachments, setupPositions } from '../js/domain/attachments.js';
import { getGuideMedia } from '../js/domain/guide-media.js';

const ink='#1c2024', steel='#dadcdf', rubber='#505459', pad='#83878b', skin='#fff';
const path=(d,fill=skin,w=1.6)=>`<path d="${d}" fill="${fill}" stroke-width="${w}"/>`;
const line=(d,w=1.25)=>path(d,'none',w);
const group=(transform,s)=>`<g transform="${transform}">${s}</g>`;
const place=(x,y,s,angle=0,k=1)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${k})`,s);
const mirror=s=>s+group('scale(-1 1)',s);
const oval=(x,y,rx,ry,c)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
const rect=(x,y,w,h,c,r=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const beam=(d,w=9,c=steel)=>line(d,w+3)+`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const plate=(x,y)=>oval(x+5,y,16,27,rubber)+oval(x,y,16,27,pad)+oval(x,y,11,21,rubber)+oval(x,y,5,7,steel);
const stack=(x,y)=>place(x,y,rect(-15,0,30,199,steel)+rect(-10,6,20,183,'#f3f3f3')+
  line('M-5 8V186M5 8V186')+oval(0,10,7,7,pad)+Array.from({length:11},(_,i)=>rect(-17,112+i*7,34,7,rubber)+oval(0,116+i*7,1.7,1.7,steel)).join(''));
const svg=(body,view='-160 0 320 320')=>`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="${view}" stroke="${ink}" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

// Tapered limbs with separate muscle contours and a round joint.
function limb([x,y],[u,v],r=10,fore=false){
  const length=Math.hypot(u-x,v-y);
  const a=fore ? .56 : .82;
  return group(`translate(${x} ${y}) rotate(${Math.atan2(v-y,u-x)*180/Math.PI}) scale(${length/60} ${r/10})`,
    `<g vector-effect="non-scaling-stroke">`+
    path(`M0 -9 Q16 -14 34 -9 L59 ${-9*a} Q68 0 59 ${9*a} Q44 ${7*a} 26 10 Q7 14 -3 8 Q-12 0 0 -9Z`)+
    path('M4 8 Q14 8 23 4 L44 6 Q17 12 4 8','#d2d4d6',0)+line('M7 -6 Q16 -9 29 -6 M14 6 Q26 6 36 2',1.1)+'</g>');
}
const shorts=path('M-23 -4 Q0 0 23 -4 L28 18 L5 23 L0 14 L-5 23 L-28 18Z',rubber)+line('M-20 1Q0 6 20 1');
function torso(back=false){
  const side=back ? line('M1 -83Q10 -75 29 -75 M2 -74Q6 -50 24 -57 M22 -53L9 -28 M3 -35L2 -15') :
    line('M1 -72 Q19 -81 30 -69 M1 -70L2 -56 Q15 -48 27 -57 M3 -46Q10 -50 16 -45 M3 -36Q10 -39 15 -35 M3 -25Q8 -28 13 -24 M21 -47L16 -38 M18 -32L12 -18');
  return path('M-11 -98L-12 -84L-32 -77 Q-47 -71 -37 -52L-30 -54Q-20 -32 -21 -8Q0 2 21 -8Q20 -32 30 -54L37 -52Q47 -71 32 -77L12 -84L11 -98Z')+
    mirror(side+path('M29 -75 Q40 -69 35 -59L28 -55Q35 -62 29 -75','#c6c8ca',0))+
    path('M-14 -104Q-16 -123 0 -123Q16 -123 14 -104L12 -96Q7 -85 0 -85Q-7 -85 -12 -96Z')+
    (back ? line('M-9 -93Q0 -96 9 -93') : line('M-11 -104Q-15 -109 -14 -101L-11 -99M10 -99L12 -106'))+
    shorts;
}

// The same finger wrap is used on the machine and in the magnified selector.
function hand(angle,under=false){
  const fingers=[-10,-5,0,5].map((x,i)=>rect(x,under?-6:-10+(i===3?2:0),5,under?13:12,skin,2.4)).join('');
  return group('rotate('+angle+')',
    rect(-10,-6,20,19,skin,5)+rect(-19,-5,38,10,rubber,3)+line('M-17 -2H-12M12 -2H17')+
    (under ? fingers+path('M-10 5Q-10 14 2 13L9 9L10 0Q7 -3 4 4L-1 6Z') :
      path('M-10 7L-10 -3Q-7 -7 -4 -2L0 5Z')+fingers+line('M-5 6L5 5M-6 10L0 9')));
}
function gripPose(name,g){
  const wide=/^wide/.test(g),close=/^close/.test(g),under=/underhand/i.test(g);
  const dip=name.includes('dip'), vertical=/pulldown|pull up|traction/.test(name);
  const angle=g==='angled'?-33:g==='semiUnderhand'?33:/neutral/i.test(g)||dip||g==='close'?79:0;
  const span=wide?85:close?34:under?43:angle===79?50:63;
  return {angle,span,under,dip,vertical,wide,close};
}
function detail(p){
  const gap=p.wide?69:p.close?26:44;
  const handle=p.angle===0 ? beam('M-94 0H94',9,rubber) :
    mirror(beam(`M${gap} 0v-37h20`,7));
  return svg(place(0,0,handle+mirror(
    path(`M${gap-11} 9l-7 32 26 4 3 -36Z`)+place(gap,0,hand(p.angle,p.under),0,1.32))),'-102 -102 204 204');
}

// Oblique view keeps the near elbow in silhouette, including short row pulls.
function horizontal(name,p,finish){
  const row=/row|pec deck|shrug/.test(name), fly=name.includes('pec deck');
  const tbar=name.includes('t bar'), cable=name==='seated cable row';
  const loaded=/plate loaded|iso lateral/.test(name);
  const tilt=tbar?-34:name.includes('incline')?24:name.includes('decline')?-9:5;
  const reach=fly?(finish?4:92):name.includes('shrug')?(finish?79:92):(row!==finish?94:42);
  const spread=fly&&finish?104:p.span;
  const h=name.includes('high row')?-40:name.includes('low row')?32:
    name.includes('incline')?-34:name.includes('decline')?27:tbar?62:cable?14:0;
  const sx=49+Math.sin(tilt*Math.PI/180)*63, sy=178-Math.cos(tilt*Math.PI/180)*65;
  const target=i=>[sx-reach+i*spread*.46,sy+h*(reach/94)+i*spread*.24];
  const frame=beam('M-137 278L-85 258H121L75 285H-112M53 282V195')+
    (tbar?beam('M9 269L13 176L-14 129')+place(1,151,rect(-9,-32,18,64,rubber,5),-34):
      rect(9,188,88,15,rubber,6)+place(row?14:81,159,rect(-8,-70,16,87,pad,6),tilt))+
    (loaded?beam('M-85 258V36L-9 50H24')+plate(-97,finish?80:111):
      tbar?'':stack(-121,66)+beam('M-111 73L-89 36L-9 50H96L103 267'));
  function side(i){
    const [x,y]=target(i);
    const arm=[sx+i*23,sy+i*7];
    const elbow=[reach>70?(arm[0]+x)/2+4:arm[0]+(row?28:12),reach>70?(arm[1]+y)/2+13:arm[1]+43];
    const lever=tbar||cable?'':beam(`M${-49+i*40} ${name.includes('low')?258:43+i*7}L${x} ${y}`,7);
    return lever+limb(arm,elbow,10)+limb(elbow,[x,y],8,true)+place(x,y,hand(p.angle,p.under),0,.76);
  }
  function leg(i){
    const hip=[49+i*12,181+i*6],knee=[(tbar?38:-8)+i*17,198+i*8];
    const foot=[(cable?-78:tbar?65:-12)+i*17,252+i*9];
    return limb(hip,knee,14)+limb(knee,foot,10,true)+
      place(...foot,path('M-6 -4L-19 6Q-27 13 -15 13H6L6 -3Z'));
  }
  const link=cable||tbar?beam(`M-105 265L${sx-reach} ${sy+h*reach/94}`,cable?2:9)+
    beam('M'+target(-1).join(' ')+'L'+target(1).join(' '),7,rubber)+
    (cable?rect(-88,223,13,48,pad):plate(sx-reach-17,sy+h*reach/94+25)):'';
  return svg(frame+link+leg(-1)+leg(1)+side(-1)+place(49,178,group('scale(.8 1)',torso()),tilt)+side(1));
}

function upper(name,g,finish){
  const p=gripPose(name,g), {angle,span,under,dip,vertical}=p;

  const overhead=/shoulder|viking/.test(name), assisted=name.includes('assisted'), loaded=/plate loaded|iso lateral|viking/.test(name);
  const cable=name==='lat pulldown'||name==='seated cable row';
  if(!vertical&&!overhead&&!dip)return horizontal(name,p,finish);
  const base=vertical ? (assisted&&finish?151:221) : overhead?210:dip?(finish?157:187):188;
  const hx=span;
  const hy=vertical?(assisted?47:finish?138:44):overhead?(finish?30:128):192;
  const shoulder=[33,base-65], grip=[hx,hy];
  const elbow=vertical?[finish?71:46,assisted&&finish?100:finish?base-23:base-121]:
    overhead?[finish?48:85,finish?89:161]:[finish?40:76,finish?147:155];
  let machine=mirror(beam('M12 289H122L103 272V64',8)+oval(103,64,6,6,pad))+
    beam('M-110 286H110M0 286V197')+rect(-39,base-88,78,97,pad,9)+rect(-43,base+8,86,13,rubber,5);
  if(!loaded)machine+=stack(-123,76);
  if(assisted)machine+=mirror(beam('M104 264V26H42V46')+rect(74,249,48,9,pad));
  if(vertical||overhead)machine+=beam('M-101 65L-80 17H80L101 65');
  if(cable&&vertical)machine+=line('M-124 85L-90 17H0V'+(hy-9),2.6)+oval(0,17,7,7,pad);
  if(loaded)machine+=mirror(plate(115,finish?109:140)+beam('M98 65L115 '+(finish?109:140),6));
  const legs=mirror(limb([16,base+8],[30,base+29],13)+limb([30,base+29],[33,base+79],9,true)+
    path(`M27 ${base+76}q-2 14 2 15h19q3 -4 -6 -8l-5 -7Z`));
  const body=legs+place(0,base,torso(vertical));
  const arms=mirror(limb(shoulder,elbow,10)+limb(elbow,grip,8,true));
  let hardware=mirror(beam(`M103 ${dip?230:64}L${hx} ${hy}`,7)+oval(103,dip?230:64,5,5,rubber));
  if(cable||assisted&&vertical){
    hardware=vertical?beam(`M-109 ${hy+10}l18 -10H91l18 10`,7,rubber)+oval(0,hy,5,5,pad):
      line(`M0 283V${hy}`,3)+beam(`M-81 ${hy}H81`,7,rubber);
  }
  const hands=mirror(place(hx,hy,hand(angle,under),0,.76));
  return svg(machine+hardware+body+arms+hands);
}

const shoe=path('M-8 22Q-12 13 -10 3L-13 -12Q-14 -27 0 -29Q14 -29 12 -15L9 7L8 22Q0 28 -8 22Z')+
  line('M-11 -12Q0 -17 11 -12M-7 -7L7 -5M-6 -1L6 1M-6 5H6M-8 16Q0 12 8 16');
function press(name,g,finish,zoom){
  const gap=g==='feetWide'?48:g==='feetNarrow'?15:31;
  const height=g==='feetHigh'?-27:g==='feetLow'?27:0;
  const board=rect(-76,-63,152,126,pad,8)+rect(-72,-59,144,118,rubber,6)+
    Array.from({length:11},(_,i)=>line('M-65 '+(i*10-50)+'h130',1)).join('');
  const feet=mirror(place(gap,height,shoe,gap/4));
  if(zoom)return svg(board+feet,'-85 -85 170 170');
  const incline=name!=='leg press';
  const anchor=finish?[-92,incline?101:187]:[-55,incline?135:187];
  const pitch=incline?-39:0;
  const machine=beam('M-138 278H133L106 253H-104L-138 278M74 262V212L125 109',10)+
    beam(incline?'M-137 136L13 272M-98 97L56 235':'M-129 249H75M-120 268H75',7)+
    (incline?plate(anchor[0]-18,anchor[1]+47):stack(131,63))+
    rect(17,212,83,16,rubber,5)+place(79,212,rect(-6,-108,17,115,pad,6),25);
  const footplate=place(...anchor,group('scale(.47 .72) skewY(16)',board),pitch);
  function leg(i){
    const a=pitch*Math.PI/180;
    const px=i*gap*.47,py=(height+12+i*gap*.28)*.72;
    const ankle=[anchor[0]+px*Math.cos(a)-py*Math.sin(a)+9,anchor[1]+px*Math.sin(a)+py*Math.cos(a)+4];
    const hip=[54+i*10,200+i*6];
    const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],d=Math.hypot(dx,dy);
    const bend=Math.sqrt(Math.max(100,82*82-d*d/4));
    const knee=[hip[0]+dx/2-dy*bend/d,hip[1]+dy/2+dx*bend/d];
    return limb(hip,knee,14)+limb(knee,ankle,10,true)+place(...ankle,
      path('M7 6L-6 10Q-13 9 -12 2L-15 -24Q-12 -30 -7 -23L1 -8L8 -5Z')+
      line('M-10 -13L-5 -14 M-9 -9L-3 -10'),pitch);
  }
  return svg(machine+beam(`M${anchor[0]} ${anchor[1]}v${incline?43:62}`,8)+footplate+leg(-1)+place(55,199,group('scale(.81 1)',torso()),25)+leg(1)+
    beam('M74 216H108V200',7)+limb([104,149],[106,183],9)+limb([106,183],[88,215],7,true)+place(88,215,hand(0),0,.64));
}

function extension(name,finish){
  const single=name.startsWith('single'), loaded=name.includes('plate loaded');
  const frame=beam('M-121 289H125M29 285V169H102L121 282M-26 174H92L113 56',10)+
    rect(-42,157,120,17,rubber,6)+place(71,150,rect(-9,-115,20,118,pad,7),14)+
    (loaded?plate(104,195):stack(123,86));
  const upperBody=limb([32,78],[13,112],9)+limb([13,112],[18,148],7,true)+place(18,148,hand(0),0,.7)+
    place(48,144,group('skewX(-11) scale(.8 1)',torso()),0,1.02)+
    beam('M40 166H83V143',6)+limb([87,77],[86,111],9)+limb([86,111],[64,150],7,true)+place(64,150,hand(0),0,.68);
  const lower=(x,y,lift)=>{
    const angle=lift?87:0;
    return limb([x+72,y],[x,y],14)+place(x,y,
      limb([0,0],[0,70],10,true)+path('M-6 68Q-10 73 -27 78Q-34 83 -25 85H4Q10 82 5 69Z')+line('M-23 80Q-13 80 -6 76'),angle);
  };
  return svg(frame+upperBody+lower(-33,139,finish&&!single)+lower(-12,150,finish)+
    place(-12,150,group(`rotate(${finish?87:0})`,beam('M0 0L10 53L-10 57',7))+oval(0,0,7,7,pad)+
      place(finish?-58:-10,finish?-7:57,beam('M-21 -11L0 0',17,rubber)+oval(0,0,9,10,pad)+oval(0,0,4,4,steel))));
}

const browser=await chromium.launch({channel:process.env.GYM_TEST_BROWSER_CHANNEL||'chrome'});
const page=await browser.newPage();
async function save(url,markup,size){
  const filename=new URL(url);
  if(!filename.pathname.includes('/positions/'))throw Error(url);
  fs.mkdirSync(new URL('./',filename),{recursive:true});
  const data=await page.evaluate(async ({markup,size})=>{
    const img=new Image();
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    canvas.getContext('2d').drawImage(img,0,0,size,size);
    return canvas.toDataURL('image/webp',.94).split(',')[1];
  },{markup,size});
  fs.writeFileSync(filename,Buffer.from(data,'base64'));
}
try{
  for(const entry of CATALOG){
    const name=exerciseId(entry.name);
    const fixed={'narrow stance leg press':'feetNarrow','wide stance leg press':'feetWide'}[name];
    const ext=name.endsWith('leg extension');
    for(const a of [undefined,...setupAttachments(name).slice(1)]){
      for(const grip of ext||fixed?[undefined]:setupPositions(name,a,entry.unilateral)){
        const art=getGuideMedia('exercise',name,a,grip);
        const feet=fixed||grip?.startsWith('feet');
        const pose=end=>ext?extension(name,end):feet?press(name,fixed||grip,end):upper(name,grip,end);
        await save(art.images[0],pose(false),480);
        await save(art.images[1],pose(true),480);
        await save(art.thumbnail,pose(false),160);
        if(art.closeup)await save(art.closeup,feet?press(name,grip,false,true):detail(gripPose(name,grip)),192);
      }
    }
  }
}finally{await browser.close();}
