(()=>{
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d');
ctx.imageSmoothingEnabled=false;
const W=480,H=270,T=16,MW=60,MH=42;

// Embedded transparent sprite, portrait & map sheets
const SPRITE_URI = "assets/sprites.png";
const PORTRAIT_URI = "assets/portraits.png";
const MAPS_URI = "assets/Maps.png";

const spriteImg=new Image(),portraitImg=new Image(),mapsImg=new Image(),groundImg=new Image();
let assetsReady=0;
[spriteImg,portraitImg,mapsImg,groundImg].forEach(im=>im.onload=()=>{assetsReady++;updateAllPreviews();});
spriteImg.src=SPRITE_URI;
portraitImg.src=PORTRAIT_URI;
mapsImg.src=MAPS_URI;
groundImg.src="assets/ground_tiles.png";

// Exact sprite & portrait frame maps
const CHAR_FRAMES=[
  {xs:[0,17,34,51],w:17,pCols:[0,64],pRows:[0,64],expr:{cheer:[1,0],focus:[0,0],wink:[1,1]}},
  {xs:[71,88,105,122],w:17,pCols:[132,197],pRows:[0,64,128,192,256],expr:{cheer:[1,0],focus:[0,1],wink:[0,2]}},
  {xs:[140,157,173,190],w:17,pCols:[266,331],pRows:[0,64,128,192,256],expr:{cheer:[1,0],focus:[0,1],wink:[0,2]}},
  {xs:[207,223,239,255],w:16,pCols:[397,462],pRows:[0,64,128,192,256],expr:{cheer:[1,0],focus:[1,2],wink:[0,2]}}
];
const DIR_ROW={down:0,right:1,up:2,left:3};
const ROW_Y=[2,34,66,98];
const ROW_H=[32,32,32,33];

let player={
  x:8*T,y:10*T,
  charIdx:3,
  color:'#8e70d6',
  expr:'cheer',   // 'cheer' | 'focus' | 'wink'
  dir:'down',     // 'up' | 'down' | 'left' | 'right'
  previewDir:'down',
  walkPhase:0,
  moving:false,
  name:'Adventurer',
  speed:1.6
};

let started=false,dialog=false,paused=false,muted=false;
let questStarted=false,lantern=false,memDone=false,catchDone=false,caveDone=false,mazeDone=false;
let keys={},joy={x:0,y:0},pointer=null,toastTimer=0,worldObjects=[],decorations=[];

// Audio Engine
let audioCtx=null;
function tone(freq=520,dur=0.1,type='triangle',vol=0.06){
  if(muted)return;
  try{
    if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=type;o.frequency.value=freq;
    g.gain.setValueAtTime(vol,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001,audioCtx.currentTime+dur);
    o.connect(g);g.connect(audioCtx.destination);
    o.start();o.stop(audioCtx.currentTime+dur);
  }catch(e){}
}

// Build map & zone identities
const map=Array.from({length:MH},(_,y)=>Array.from({length:MW},(_,x)=>(x<2||y<2||x>=MW-2||y>=MH-2)?1:0));
function path(x1,y1,x2,y2){for(let y=Math.min(y1,y2);y<=Math.max(y1,y2);y++)for(let x=Math.min(x1,x2);x<=Math.max(x1,x2);x++)if(map[y]&&map[y][x]!==1)map[y][x]=2;}
path(3,10,17,10);path(17,10,17,23);path(17,23,29,23);path(29,15,29,23);path(29,15,40,15);path(40,8,40,15);path(40,8,50,8);path(50,8,50,16);path(50,16,55,16);path(55,16,55,27);path(55,27,57,27);

for(let y=21;y<=26;y++)for(let x=25;x<=33;x++)if(map[y][x]===0&&(Math.hypot((x-29)/1.18,(y-23.5)/0.92)<4.25))map[y][x]=3;

let seed=42;
function rand(){seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296;}
for(let y=2;y<MH-2;y++){
  for(let x=2;x<MW-2;x++){
    if(map[y][x]===0&&rand()<0.055){
      const kind=rand()<0.55?'flower':(rand()<0.8?'tuft':'bush');
      const col=kind==='flower'?(['#ff8fb1','#ffe07d','#9be7ff','#d6a8ff'][Math.floor(rand()*4)]):null;
      decorations.push({x,y,kind,col,ox:2+rand()*8,oy:3+rand()*8});
    }
  }
}

function add(type,x,y,solid=true,label=''){worldObjects.push({type,x:x*T,y:y*T,solid,label});}
add('npc',17,9,true,'Penjaga Hutan');
add('lantern',11,10,false,'Lentera Kecil');
add('altar',40,8,true,'Altar Memory Forest');
add('lake',29,23,true,'Starry Lake');
add('cave',50,16,true,'Crystal Cave');
add('maze',55,16,true,'Lost Gift Maze');
add('castle',55,27,true,'Birthday Castle');

// Biome field: wilayah besar dengan batas organik yang halus dan stabil.
// Noise berfrekuensi rendah mencegah biome pecah menjadi kotak-kotak kecil.
function biomeNoise(x,y){
  return (Math.sin(x*0.16+y*0.11)*0.48 + Math.sin(x*0.075-y*0.13)*0.32 + Math.cos(x*0.21+y*0.055)*0.20);
}
function ellipseField(x,y,cx,cy,rx,ry){
  const n=biomeNoise(x,y)*0.035;
  return Math.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2)-1+n;
}
function biomeKeyAt(tx,ty){
  const x=tx+0.5,y=ty+0.5;
  // Area dipisahkan dengan prioritas yang konsisten; forest menjadi dasar map.
  if(ellipseField(x,y,52.0,33.0,9.5,7.0)<0) return 'castle';
  if(ellipseField(x,y,53.0,20.5,7.3,7.7)<0) return 'maze';
  if(ellipseField(x,y,46.0,8.8,10.0,8.0)<0) return 'cave';
  if(ellipseField(x,y,25.0,27.0,16.0,8.2)<0) return 'lake';
  return 'forest';
}
function getZoneInfo(tx,ty){
  const k=biomeKeyAt(tx,ty);
  const info={
    forest:{name:'🌿 EMERALD FOREST',tint:'#9ef2b2',bg:'#203d2e'},
    lake:{name:'💧 AZURE STARRY LAKE',tint:'#8ee3ff',bg:'#183b50'},
    cave:{name:'🔮 VIOLET CRYSTAL CAVE',tint:'#e6a8ff',bg:'#29203e'},
    maze:{name:'🌀 MYSTIC LABYRINTH',tint:'#ffc17b',bg:'#392638'},
    castle:{name:'✨ LUMINOUS CASTLE GROUNDS',tint:'#ffe699',bg:'#344331'}
  };
  return {...info[k],key:k};
}

// buildFoliage dipanggil setelah TREE_ATLAS dan foliage diinisialisasi.

let lastZoneName='';
function updateHUD(){
  const tx=Math.floor((player.x+6)/T),ty=Math.floor((player.y+8)/T);
  const z=getZoneInfo(tx,ty);
  $('zoneLabel').textContent=z.name;
  $('zoneLabel').style.color=z.tint;
  if(z.name!==lastZoneName&&started){
    lastZoneName=z.name;
    tone(580,0.08,'sine',0.035);
  }
  const frags=(memDone?1:0)+(catchDone?1:0)+(caveDone?1:0)+(mazeDone?1:0)+(gameFinished?1:0);
  $('fragHud').textContent=`★ ${frags}/5`;
}

function toast(t){$('toast').textContent=t;$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity=0,2400);}
function say(badge,who,msg,after,portraitChar=null){
  dialog=true;
  $('speakerBadge').textContent=badge;
  $('speakerName').textContent=who;
  $('dialogText').textContent=msg;
  const dp=$('dialogPortrait');
  if(portraitChar!==null){
    dp.classList.remove('hidden');
    drawPortraitToCanvas(dp,portraitChar,'cheer','#8e70d6');
  }else{
    dp.classList.remove('hidden');
    drawPortraitToCanvas(dp,player.charIdx,player.expr,player.color);
  }
  $('dialogue').classList.remove('hidden');
  $('nextDialog').onclick=()=>{$('dialogue').classList.add('hidden');dialog=false;if(after)after();};
}
function near(){let best=null,d0=27;for(const o of worldObjects){if(o.type==='empty')continue;let d=Math.hypot(player.x-o.x,player.y-o.y);if(d<d0){best=o;d0=d;}}return best;}
function quest(t){$('quest').textContent=t;}
function anyPanelOpen(){
  return paused||!$('invPanel').classList.contains('hidden')||!$('pausePanel').classList.contains('hidden')||
    !$('memoryPanel').classList.contains('hidden')||!$('catchPanel').classList.contains('hidden')||
    !$('cavePanel').classList.contains('hidden')||!$('mazePanel').classList.contains('hidden')||
    !$('castlePanel').classList.contains('hidden');
}

function interact(){
 if(!started||dialog||anyPanelOpen())return;
 const o=near();
 if(!o){toast('Dekati objek lebih dekat lalu tekan AKSI / Spasi / E.');return;}
 if(o.type==='npc'){
  if(!questStarted){
    say('🧙','Penjaga Hutan','Selamat datang, '+player.name+'! Ambil lentera kecil di dekat jalan setapak. Cahaya itu akan membimbingmu.',()=>{questStarted=true;quest('MISI: Temukan lentera kecil');},1);
  }else{
    say('🧙','Penjaga Hutan','Ikuti jalan setapak. Altar hutan, danau biru, gua kristal ungu, dan labirin menyimpan 5 Star Fragment.',null,1);
  }
 }
 if(o.type==='lantern'&&!lantern){
  lantern=true;o.type='empty';o.solid=false;tone(660,0.18);
  quest('MISI: Bangunkan altar di timur');
  say('🏮','Lentera Kecil','Cahaya hangat memenuhi lentera. Kini arah cahaya mengikuti langkahmu dan altar bisa diaktifkan.',()=>toast('Lentera diperoleh!'));
 }
 if(o.type==='altar'){if(!lantern)say('🗿','Altar Kuno','Altar ini redup. Kau membutuhkan lentera.');else if(!memDone)startMemory();else say('🗿','Altar Kuno','Enam pasangan simbol telah membangunkan cahaya hutan. Lanjutkan ke danau biru.');}
 if(o.type==='lake'){if(!memDone)say('💧','Starry Lake','Air danau masih berkabut. Selesaikan Memory Forest di altar terlebih dahulu.');else if(!catchDone)startCatch();else say('💧','Starry Lake','Bintang-bintang danau kini bersinar tenang di lenteramu.');}
 if(o.type==='cave'){if(!catchDone)say('🔮','Pintu Crystal Cave','Kristal penjaga belum merespons. Kumpulkan bintang di Starry Lake terlebih dahulu.');else if(!caveDone)startCave();else say('🔮','Crystal Cave','Gema kristal ungu telah membuka jalan menuju labirin.');}
 if(o.type==='maze'){if(!caveDone)say('🌀','Gerbang Labirin','Gerbang masih tertutup. Selesaikan ujian Crystal Cave terlebih dahulu.');else if(!mazeDone)startMaze();else say('🌀','Gerbang Labirin','Labirin misterius sudah takluk. Kastil penuh cahaya menanti di selatan.');}
 if(o.type==='castle'){if(!mazeDone)say('🏰','Birthday Castle','Gerbang kastil masih bersegel. Temukan jalan melewati Lost Gift Maze terlebih dahulu.');else startCastle();}
}

function blocked(px,py){
  let tx=Math.floor(px/T),ty=Math.floor(py/T);
  if(!map[ty]||map[ty][tx]===1||map[ty][tx]===3)return true;
  return worldObjects.some(o=>o.solid&&Math.abs(px-(o.x+8))<11&&Math.abs(py-(o.y+8))<11) || foliage.some(t=>t.solid&&Math.abs(px-(t.x*T+8))<8&&Math.abs(py-(t.y*T+13))<7);
}

// Render portrait with the selected facial expression.
function drawPortraitToCanvas(targetCanvas,charIdx,expr,color){
  const c=targetCanvas.getContext('2d');
  c.imageSmoothingEnabled=false;
  c.clearRect(0,0,64,64);
  const cfg=CHAR_FRAMES[charIdx]||CHAR_FRAMES[3];
  const [col,row]=cfg.expr[expr]||cfg.expr.cheer;
  const sx=cfg.pCols[col]??cfg.pCols[0];
  const sy=cfg.pRows[row]??cfg.pRows[0];
  if(portraitImg.complete&&portraitImg.naturalWidth>0){
    c.drawImage(portraitImg,sx,sy,64,64,0,0,64,64);
  }
  // Accent kecil pada portrait mengikuti ekspresi yang dipilih.
  if(expr==='wink'){
    c.fillStyle='#ffe885';c.fillRect(52,8,4,4);c.fillRect(50,10,8,1.5);c.fillRect(53.5,6,1.5,8);
  }else if(expr==='focus'){
    c.fillStyle='#8ee3ff';c.fillRect(51,9,6,2);
  }
  // Warna pilihan dipakai sebagai aksen bingkai, tanpa mengubah warna asli sprite.
  c.strokeStyle=color||'#8e70d6';c.lineWidth=2;c.strokeRect(1,1,62,62);
}

// Render 4-way animated character sprite with walk swing, idle bob, ground shadow and directional lantern.
function drawSpriteCharacter(targetCtx,cx,cy,p,now,scale=0.68,showLantern=true){
  const bob=p.moving?Math.abs(Math.sin(p.walkPhase))*1.35:Math.sin(now/420)*0.55;
  const stride=p.moving?Math.sin(p.walkPhase):0;
  const tilt=p.moving?stride*0.025:0;
  // Bayangan tetap menempel pada titik kaki, tidak ikut terangkat saat idle bob.
  targetCtx.fillStyle='#090a14a6';
  targetCtx.beginPath();
  targetCtx.ellipse(cx+6,cy+15,6.6-(bob*0.25),2.6,0,0,Math.PI*2);
  targetCtx.fill();

  const cfg=CHAR_FRAMES[p.charIdx]||CHAR_FRAMES[3];
  const rIdx=DIR_ROW[p.dir]??0;
  const frameIdx=p.moving?(Math.floor(p.walkPhase/1.15)%4):0;
  const sx=cfg.xs[frameIdx], sy=ROW_Y[rIdx], sw=cfg.w, sh=ROW_H[rIdx];
  const dw=Math.round(sw*scale), dh=Math.round(sh*scale);
  const drawX=Math.round(cx+6-dw/2), drawY=Math.round(cy+15-dh-bob);

  if(showLantern&&lantern&&p.dir==='up') drawDirectionalLantern(targetCtx,cx,drawY,p.dir,now,true);
  targetCtx.save();
  targetCtx.translate(drawX+dw/2,drawY+dh/2);
  targetCtx.rotate(tilt);
  targetCtx.translate(-(drawX+dw/2),-(drawY+dh/2));
  if(spriteImg.complete&&spriteImg.naturalWidth>0){
    targetCtx.drawImage(spriteImg,sx,sy,sw,sh,drawX,drawY,dw,dh);
  }else{
    targetCtx.fillStyle=p.color||'#8e70d6';
    targetCtx.fillRect(cx+1,drawY+6,10,9);
  }
  // Ekspresi tetap tersinkron; sprite karakter memakai aksen halus karena atlas badan tidak punya frame ekspresi terpisah.
  if(p.dir!=='up'&&p.expr==='focus'){
    const exX=drawX+(p.dir==='left'?2:(p.dir==='right'?dw-5:Math.floor(dw/2)-1));
    targetCtx.fillStyle='#9be8ff';targetCtx.fillRect(exX,drawY+Math.round(dh*0.34)-2,3,1);
  }else if(p.dir!=='up'&&p.expr==='wink'){
    const exX=drawX+(p.dir==='left'?2:(p.dir==='right'?dw-5:Math.floor(dw/2)-1));
    targetCtx.fillStyle='#ffe885';targetCtx.fillRect(exX,drawY+Math.round(dh*0.34),2,2);
  }
  targetCtx.restore();
  if(showLantern&&lantern&&p.dir!=='up') drawDirectionalLantern(targetCtx,cx,drawY,p.dir,now,false);
}

function drawDirectionalLantern(targetCtx,cx,drawY,dir,now,behind){
  const flicker=Math.sin(now/170)*0.8;
  let lx=cx+6,ly=drawY+12,beamX=0,beamY=0;
  if(dir==='left'){lx=cx-3;ly=drawY+12;beamX=-12;beamY=2;}
  else if(dir==='right'){lx=cx+13;ly=drawY+12;beamX=12;beamY=2;}
  else if(dir==='up'){lx=cx+11;ly=drawY+9;beamX=0;beamY=-13;}
  else{lx=cx+12;ly=drawY+13;beamX=0;beamY=12;}

  // Directional light cone + warm halo
  const gx=lx+1.5+beamX*0.55,gy=ly+2+beamY*0.55;
  const radius=22+flicker;
  const grad=targetCtx.createRadialGradient(gx,gy,1,gx,gy,radius);
  grad.addColorStop(0,'rgba(255,232,135,0.36)');
  grad.addColorStop(0.55,'rgba(255,205,105,0.14)');
  grad.addColorStop(1,'rgba(255,205,105,0)');
  targetCtx.fillStyle=grad;
  targetCtx.beginPath();targetCtx.arc(gx,gy,radius,0,Math.PI*2);targetCtx.fill();

  // Lantern body
  targetCtx.fillStyle='#78552b';targetCtx.fillRect(lx,ly-1,3,1);
  targetCtx.fillStyle='#ffd966';targetCtx.fillRect(lx,ly,3,4);
  targetCtx.fillStyle='#fffbe0';targetCtx.fillRect(lx+1,ly+1,1.2,2);
}

function updateAllPreviews(){
  const charNames=['Scarlet','Vespera','Mira','Arka'];
  const exprNames={cheer:'Ceria',focus:'Fokus',wink:'Semangat'};
  const cap=`${charNames[player.charIdx]||'Petualang'} · ${exprNames[player.expr]||'Ceria'}`;
  $('previewCaption').textContent=cap;
  $('pauseCaption').textContent=cap;
  drawPortraitToCanvas($('hudPortrait'),player.charIdx,player.expr,player.color);
  drawPortraitToCanvas($('creatorPortrait'),player.charIdx,player.expr,player.color);
  drawPortraitToCanvas($('pausePortrait'),player.charIdx,player.expr,player.color);
  document.querySelectorAll('.charBtn').forEach(b=>b.classList.toggle('active',Number(b.dataset.char)===player.charIdx));
  document.querySelectorAll('.exprBtn,.pauseExprBtn').forEach(b=>b.classList.toggle('active',b.dataset.expr===player.expr));
}

function renderPreviewSprites(now){
  if(!$('creator').classList.contains('hidden')){
    const c=$('creatorSprite').getContext('2d');
    c.imageSmoothingEnabled=false;c.clearRect(0,0,28,36);
    const pDemo={...player,dir:player.previewDir,moving:true,walkPhase:now/145};
    drawSpriteCharacter(c,8,16,pDemo,now,0.92,false);
  }
  if(!$('pausePanel').classList.contains('hidden')){
    const c=$('pauseSprite').getContext('2d');
    c.imageSmoothingEnabled=false;c.clearRect(0,0,28,36);
    const pDemo={...player,moving:false,walkPhase:0};
    drawSpriteCharacter(c,8,16,pDemo,now,0.92,lantern);
  }
}

// Maps.png atlas: bounding rectangles are measured from the supplied 1024x1024 PNG.
const TREE_ATLAS={
  green:[[2,2,96,95],[98,1,160,112],[259,3,95,110],[356,5,64,108],[420,7,65,109]],
  autumn:[[4,119,96,95],[100,118,160,111],[261,120,95,110],[358,121,64,108],[422,123,48,77]],
  snow:[[4,240,96,94],[100,240,160,107],[261,241,95,107],[359,242,64,108],[423,244,48,77]],
  spring:[[4,371,96,95],[100,370,160,111],[261,372,95,110],[357,373,64,108],[421,375,64,109]],
  shrubs:{
    green:[[425,70,64,42],[425,0,64,64]],
    autumn:[[425,168,64,64],[425,205,64,48]],
    snow:[[425,290,64,64],[425,326,64,45]],
    spring:[[425,410,64,64],[425,445,64,43]]
  }
};
const foliage=[];
function biomeFoliagePalette(x,y){
  const k=biomeKeyAt(x,y);
  return ({forest:'green',lake:'green',cave:'snow',maze:'autumn',castle:'spring'})[k];
}
function buildFoliage(){
  let rseed=20261216;
  const rnd=()=>{rseed=(rseed*1664525+1013904223)>>>0;return rseed/4294967296;};
  const safe=[{x:8,y:10},{x:17,y:9},{x:11,y:10},{x:40,y:8},{x:29,y:23},{x:50,y:16},{x:55,y:16},{x:55,y:27}];
  const candidates=[];
  // Broad, staggered spacing creates organic woodland clearings instead of rows.
  for(let gy=3;gy<MH-3;gy+=3.8){
    for(let gx=3;gx<MW-3;gx+=4.0){
      candidates.push({x:gx+0.4+rnd()*3.0,y:gy+0.3+rnd()*3.0,priority:rnd()});
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority);
  for(const c of candidates){
    const x=Math.round(c.x),y=Math.round(c.y);
    if(x<3||y<3||x>=MW-3||y>=MH-3||map[y][x]!==0)continue;
    if(safe.some(p=>Math.hypot(p.x-x,p.y-y)<4.0))continue;
    let nearPath=false;
    for(let yy=Math.max(0,y-2);yy<=Math.min(MH-1,y+2);yy++)
      for(let xx=Math.max(0,x-2);xx<=Math.min(MW-1,x+2);xx++)
        if(map[yy][xx]===2||map[yy][xx]===3)nearPath=true;
    if(nearPath)continue;
    const season=biomeFoliagePalette(x,y),isBush=rnd()<0.38;
    const choices=isBush?TREE_ATLAS.shrubs[season]:TREE_ATLAS[season];
    const pick=choices[Math.floor(rnd()*choices.length)];
    const big=!isBush&&pick[2]>120;
    foliage.push({x:x+(rnd()-.5)*.3,y:y+(rnd()-.5)*.3,sx:pick[0],sy:pick[1],sw:pick[2],sh:pick[3],
      scale:isBush?0.30:(big?0.34:0.38),solid:!isBush&&rnd()<0.58,season,variant:Math.floor(rnd()*3)});
  }
  // Smaller undergrowth uses the same seasonal palette as its biome.
  for(let i=0;i<120;i++){
    const x=3+rnd()*(MW-6),y=3+rnd()*(MH-6),ix=Math.floor(x),iy=Math.floor(y);
    if(map[iy]?.[ix]!==0)continue;
    if(safe.some(p=>Math.hypot(p.x-x,p.y-y)<3.0))continue;
    if(foliage.some(t=>Math.hypot(t.x-x,t.y-y)<2.0))continue;
    const season=biomeFoliagePalette(ix,iy),pick=TREE_ATLAS.shrubs[season][Math.floor(rnd()*TREE_ATLAS.shrubs[season].length)];
    foliage.push({x,y,sx:pick[0],sy:pick[1],sw:pick[2],sh:pick[3],scale:0.22,solid:false,season,variant:Math.floor(rnd()*3)});
  }
}
// Semua dependensi vegetasi (TREE_ATLAS, foliage, map, getZoneInfo) kini siap.
buildFoliage();
function drawFoliageItem(t,camX,camY){
  if(!mapsImg.complete||!mapsImg.naturalWidth)return;
  const dw=Math.round(t.sw*t.scale),dh=Math.round(t.sh*t.scale);
  const anchorX=t.x*T+T/2-camX,anchorY=t.y*T+T-camY;
  ctx.drawImage(mapsImg,t.sx,t.sy,t.sw,t.sh,Math.round(anchorX-dw/2),Math.round(anchorY-dh),dw,dh);
}
function drawWorldTree(px,py,zoneName){
  // Pohon batas map menggunakan variasi atlas musiman yang sama.
  if(!mapsImg.complete||!mapsImg.naturalWidth)return;
  const season=zoneName.includes('CAVE')?'snow':zoneName.includes('LABYRINTH')?'autumn':zoneName.includes('CASTLE')?'spring':'green';
  const a=TREE_ATLAS[season][1];
  ctx.drawImage(mapsImg,a[0],a[1],a[2],a[3],px-14,py-24,44,38);
}

function draw(){
 const now=performance.now();
 ctx.clearRect(0,0,W,H);
 let camX=Math.max(0,Math.min(MW*T-W,player.x-W/2));
 let camY=Math.max(0,Math.min(MH*T-H,player.y-H/2));

 for(let y=Math.floor(camY/T);y<Math.floor(camY/T)+H/T+2;y++){
  for(let x=Math.floor(camX/T);x<Math.floor(camX/T)+W/T+2;x++){
   let v=map[y]?.[x]??1,px=x*T-camX,py=y*T-camY;
   const z=getZoneInfo(x,y),k=z.key;
   const palettes={
    forest:['#244a36','#2a513b','#315a40'],lake:['#1b4055','#20485e','#28536a'],
    cave:['#29213d','#302545','#382b50'],maze:['#382737','#422d3b','#493143'],
    castle:['#354b35','#3d563a','#466141']
   };
   const pal=palettes[k],variant=(Math.floor(x*13+y*7+Math.sin(x*2.1+y)*3)%3+3)%3;
   if(v===3){
     // Air danau dengan pola riak halus dan variasi warna, bukan blok polos.
     ctx.fillStyle=((x+y)%3===0)?'#174b70':'#1b5a7b';ctx.fillRect(px,py,T,T);
     ctx.fillStyle='rgba(133,220,255,.72)';
     const wave=Math.sin(now/430+x*0.7+y*0.4)*2;
     ctx.fillRect(px+3+wave,py+5,5,1);ctx.fillRect(px+8-wave,py+11,4,1);
     if((x*7+y*11)%9===0){ctx.fillStyle='rgba(211,246,255,.35)';ctx.fillRect(px+2,py+2,2,1);}
   }else if(v===2){
     const pathColor=k==='castle'?'#9b8b9e':k==='cave'?'#6d5b88':k==='maze'?'#866477':'#82738b';
     ctx.fillStyle=pathColor;ctx.fillRect(px,py,T,T);
     ctx.fillStyle='rgba(245,225,255,.22)';
     if((x+y)%2===0)ctx.fillRect(px+3,py+4,2,2);
     ctx.fillRect(px+11,py+11,1,1);
     ctx.fillStyle='rgba(28,20,38,.18)';ctx.fillRect(px,py+14,T,2);
   }else if(v===1){
     drawWorldTree(px,py,z.name);
   }else{
     // Sprite tile base: eight hand-authored pixel variants per biome.
     const rowIndex=({forest:0,lake:1,cave:2,maze:3,castle:4})[k];
     const tileVariant=((Math.floor(x/2)*73856093 ^ Math.floor(y/2)*19349663)>>>0)%8;
     if(groundImg.complete&&groundImg.naturalWidth){
       ctx.drawImage(groundImg,tileVariant*T,rowIndex*T,T,T,px,py,T,T);
     }else{ctx.fillStyle=pal[variant];ctx.fillRect(px,py,T,T);}
     // Procedural dressing layered over the sprite tile; deterministic per world coordinate.
     const hash=((x*374761393+y*668265263+rowIndex*1442695041)>>>0);
     const detail=(hash%100);
     if(k==='forest'&&detail<10){
       ctx.fillStyle='rgba(104,151,78,.75)';ctx.fillRect(px+2+(hash%8),py+7+((hash>>>4)%6),2,1);
       if(detail<6){ctx.fillStyle='rgba(157,174,102,.8)';ctx.fillRect(px+5+(hash%5),py+4+((hash>>>7)%7),1,1);}
     }else if(k==='lake'&&detail<9){
       ctx.fillStyle='rgba(113,190,204,.48)';ctx.fillRect(px+2+(hash%8),py+4+((hash>>>5)%8),3+(hash%3),1);
     }else if(k==='cave'&&detail<9){
       ctx.fillStyle='rgba(170,127,221,.7)';ctx.fillRect(px+3+(hash%8),py+4+((hash>>>5)%7),1,2);
       ctx.fillStyle='rgba(218,190,255,.55)';ctx.fillRect(px+5+(hash%6),py+5+((hash>>>8)%6),1,1);
     }else if(k==='maze'&&detail<10){
       ctx.fillStyle='rgba(170,101,65,.7)';ctx.fillRect(px+3+(hash%8),py+8+((hash>>>5)%5),2,1);
     }else if(k==='castle'&&detail<9){
       ctx.fillStyle='rgba(142,169,91,.75)';ctx.fillRect(px+3+(hash%8),py+5+((hash>>>5)%7),2,1);
     }
     // Sparse highlights break repetition without making the ground noisy.
     if(detail===43||detail===77){ctx.fillStyle='rgba(238,231,190,.55)';ctx.fillRect(px+2+(hash%11),py+2+((hash>>>9)%11),1,1);}
   }
   // Organic edge tint: soft fringe where biome fields meet.
   let edge=false;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(biomeKeyAt(x+dx,y+dy)!==k)edge=true;
   if(edge&&v===0){ctx.fillStyle=k==='cave'?'rgba(174,135,224,.10)':k==='lake'?'rgba(110,190,205,.10)':k==='maze'?'rgba(219,151,105,.09)':k==='castle'?'rgba(202,211,137,.10)':'rgba(117,174,113,.10)';ctx.fillRect(px,py,T,T);}
  }
 }
 // Vegetasi tersebar di seluruh area map; hanya render yang masuk viewport.
 for(const t of foliage){
  const ax=t.x*T-camX,ay=t.y*T-camY;
  if(ax<-90||ay<-90||ax>W+90||ay>H+90)continue;
  if(t.y*T+T/2<=player.y)drawFoliageItem(t,camX,camY);
 }
 // Decorations
 for(const d of decorations){
  const dx=d.x*T-camX,dy=d.y*T-camY;
  if(dx<-16||dy<-16||dx>W+16||dy>H+16)continue;
  ctx.fillStyle='#00000044';ctx.fillRect(dx+d.ox-1,dy+d.oy+4,6,2);
  if(d.kind==='flower'){
    const sway=Math.sin(now/400+d.x)*1.2;
    ctx.fillStyle='#469c5b';ctx.fillRect(dx+d.ox+1,dy+d.oy+1,2,4);
    ctx.fillStyle=d.col;ctx.fillRect(dx+d.ox+sway,dy+d.oy-1,4,3);
  }else if(d.kind==='bush'){
    const dk=biomeKeyAt(d.x,d.y),bc=dk==='cave'?'#65527d':dk==='maze'?'#8b563f':dk==='castle'?'#66834c':dk==='lake'?'#397b78':'#2d6347';ctx.fillStyle=bc;ctx.fillRect(dx+d.ox-2,dy+d.oy,8,5);
    ctx.fillStyle=dk==='cave'?'#a18ac0':dk==='maze'?'#bd7954':dk==='castle'?'#9ab86a':dk==='lake'?'#66aaa0':'#4a8f68';ctx.fillRect(dx+d.ox-1,dy+d.oy-1,6,3);
  }else{
    const dk=biomeKeyAt(d.x,d.y);ctx.fillStyle=dk==='cave'?'#8e79aa':dk==='maze'?'#c17a55':dk==='castle'?'#8eae62':dk==='lake'?'#4f9b9b':'#549e6b';ctx.fillRect(dx+d.ox,dy+d.oy+1,1.5,3);ctx.fillRect(dx+d.ox+3,dy+d.oy,1.5,4);
  }
 }

 // Interactive world objects
 const activeObj=near();
 for(const o of worldObjects){
  if(o.type==='empty')continue;
  let x=o.x-camX,y=o.y-camY;
  ctx.fillStyle='#0c0c1888';ctx.beginPath();ctx.ellipse(x+8,y+15,7.5,2.8,0,0,Math.PI*2);ctx.fill();

  if(o.type==='npc'){
   // Render Penjaga Hutan using Character 1 (purple) sprite!
   const npcState={charIdx:1,dir:'down',moving:false,walkPhase:0,color:'#6b4fa3',expr:'cheer'};
   drawSpriteCharacter(ctx,x+2,y,npcState,now,0.68,false);
  }
  if(o.type==='lantern'){
   const g=Math.sin(now/240)*1.5;
   ctx.fillStyle='#f4d477';ctx.fillRect(x+5,y+4+g,6,8);
   ctx.fillStyle='#fff6bd';ctx.fillRect(x+7,y+6+g,2,4);
  }
  if(o.type==='altar'){
   ctx.fillStyle='#5c4a78';ctx.fillRect(x+1,y+6,14,10);
   ctx.fillStyle=memDone?'#ffe28a':'#c5a4ed';ctx.fillRect(x+4,y+2,8,5);
  }
  if(o.type==='lake'){
   ctx.fillStyle='#24628f';ctx.fillRect(x,y+3,16,12);
   ctx.fillStyle=catchDone?'#ffe58f':'#9be5ff';ctx.fillRect(x+3,y+5,4,2);ctx.fillRect(x+10,y+10,3,2);
  }
  if(o.type==='cave'){
   ctx.fillStyle='#3b2b5e';ctx.fillRect(x,y+2,16,14);
   ctx.fillStyle=caveDone?'#ffe58f':'#c78cff';ctx.fillRect(x+5,y+4,6,9);
   ctx.fillStyle='#f6e6ff';ctx.fillRect(x+7,y+6,2,5);
  }
  if(o.type==='maze'){
   ctx.fillStyle='#593f5c';ctx.fillRect(x+1,y+5,14,11);
   ctx.fillStyle=mazeDone?'#ffe58f':'#d99cff';ctx.fillRect(x+4,y+2,8,5);
  }
  if(o.type==='castle'){
   ctx.fillStyle='#6c5394';ctx.fillRect(x-3,y+4,22,13);
   ctx.fillStyle='#a88be0';ctx.fillRect(x,y,5,10);ctx.fillRect(x+7,y-4,5,14);ctx.fillRect(x+15,y,5,10);
   ctx.fillStyle='#ffe48f';ctx.fillRect(x+8,y+9,4,8);
   ctx.fillStyle='#fff7cc';ctx.fillRect(x+1,y+5,3,3);ctx.fillRect(x+16,y+5,3,3);
  }

  if(activeObj===o){
   const by=y-9+Math.sin(now/180)*2.2;
   ctx.fillStyle='#ffe885';ctx.fillRect(x+5.5,by,5,5);
  }
 }

 drawSpriteCharacter(ctx,player.x-camX,player.y-camY,player,now,0.68,true);
 // Pohon yang berada di depan karakter digambar setelahnya (depth sorting sederhana berbasis Y).
 for(const t of foliage){
  if(t.y*T+T/2>player.y){
    const ax=t.x*T-camX,ay=t.y*T-camY;
    if(ax<-90||ay<-90||ax>W+90||ay>H+90)continue;
    drawFoliageItem(t,camX,camY);
  }
 }
 renderPreviewSprites(now);
 updateHUD();
 requestAnimationFrame(draw);
}

function move(){
 if(!started||dialog||anyPanelOpen()){player.moving=false;return;}
 let dx=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0)+joy.x;
 let dy=(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0)+joy.y;
 let l=Math.hypot(dx,dy);
 if(l>0.08){
  if(l>1){dx/=l;dy/=l;}
  player.moving=true;
  player.walkPhase+=0.22;
  if(Math.abs(dx)>Math.abs(dy))player.dir=dx>0?'right':'left';
  else player.dir=dy>0?'down':'up';
  let nx=player.x+dx*player.speed,ny=player.y+dy*player.speed;
  if(!blocked(nx+5,player.y+8))player.x=nx;
  if(!blocked(player.x+5,ny+8))player.y=ny;
 }else{
  player.moving=false;
 }
}
function loop(){move();requestAnimationFrame(loop);}

// Creator & Pause controls
function beginAdventure(e){
 if(e){e.preventDefault();e.stopPropagation();}
 const intro=$('intro'),creator=$('creator');
 if(intro.classList.contains('hidden'))return;
 intro.classList.add('hidden');
 creator.classList.remove('hidden');
 try{updateAllPreviews();}catch(err){console.error('Character preview:',err);}
 try{tone(520,0.1);}catch(err){console.warn('Audio unavailable:',err);}
}
const beginButton=$('begin');
beginButton.type='button';
beginButton.style.touchAction='manipulation';
beginButton.addEventListener('click',beginAdventure);
beginButton.addEventListener('pointerup',beginAdventure);
document.querySelectorAll('.charBtn').forEach(b=>b.onclick=()=>{player.charIdx=Number(b.dataset.char);updateAllPreviews();tone(580,0.06);});
document.querySelectorAll('.swatch').forEach(b=>b.onclick=()=>{player.color=b.dataset.color;document.querySelectorAll('.swatch').forEach(x=>x.style.outline='none');b.style.outline='2px solid white';updateAllPreviews();tone(600,0.06);});
document.querySelectorAll('.exprBtn,.pauseExprBtn').forEach(b=>b.onclick=()=>{player.expr=b.dataset.expr;updateAllPreviews();tone(640,0.06);});
document.querySelectorAll('.dirMiniBtn').forEach(b=>b.onclick=()=>{player.previewDir=b.dataset.pdir;document.querySelectorAll('.dirMiniBtn').forEach(x=>x.classList.remove('active'));b.classList.add('active');tone(500,0.05);});
$('enterWorld').onclick=()=>{player.name=$('playerName').value.trim()||'Adventurer';$('creator').classList.add('hidden');started=true;updateAllPreviews();tone(680,0.14);toast('Selamat menjelajah, '+player.name+'!');};
$('action').addEventListener('pointerdown',e=>{e.preventDefault();interact();});

// Inventory
function openInv(){
 if(!started||dialog)return;
 const items=[
  {ok:lantern,icon:'🏮',title:'Lentera Hutan',desc:'Menerangi jalan mengikuti arah & mengaktifkan Altar Memory Forest.'},
  {ok:memDone,icon:'✦',title:'Fragment 1 · Hutan',desc:'Diperoleh dari Memory Forest.'},
  {ok:catchDone,icon:'✦',title:'Fragment 2 · Danau',desc:'Diperoleh dari Starry Lake.'},
  {ok:caveDone,icon:'✦',title:'Fragment 3 · Gua',desc:'Diperoleh dari Crystal Cave.'},
  {ok:mazeDone,icon:'✦',title:'Fragment 4 · Labirin',desc:'Diperoleh dari Lost Gift Maze.'},
  {ok:gameFinished,icon:'👑',title:'Fragment 5 · Kastil',desc:'Mahkota cahaya Birthday Castle.'}
 ];
 $('invList').innerHTML=items.map(it=>`<div class="invSlot ${it.ok?'owned':''}"><div class="invTitle">${it.ok?it.icon:'🔒'} ${it.title}</div><div class="invDesc">${it.ok?it.desc:'Belum diperoleh'}</div></div>`).join('');
 $('invPanel').classList.remove('hidden');tone(540,0.08);
}
$('btnInv').onclick=openInv;
$('closeInv').onclick=()=>$('invPanel').classList.add('hidden');

// Mute & Pause
$('btnMute').onclick=()=>{muted=!muted;$('btnMute').textContent=muted?'🔇':'🔊';if(!muted)tone(620,0.08);};
function togglePause(){
 if(!started)return;
 paused=!paused;
 $('pausePanel').classList.toggle('hidden',!paused);
 updateAllPreviews();
 tone(paused?360:540,0.08);
}
$('btnPause').onclick=togglePause;
$('resumeGame').onclick=()=>{paused=false;$('pausePanel').classList.add('hidden');};
$('restartAll').onclick=()=>location.reload();

window.addEventListener('keydown',e=>{
 if(document.activeElement===$('playerName'))return;
 if(e.key==='Escape'&&started){togglePause();return;}
 keys[e.key]=true;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
 if(e.key===' '||e.key==='Enter'||e.key==='e'||e.key==='E')interact();
});
window.addEventListener('keyup',e=>keys[e.key]=false);

const stick=$('stick'),nub=$('nub');
function setJoy(e){let r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=r.width*.32,l=Math.hypot(dx,dy);if(l>max){dx*=max/l;dy*=max/l;}joy.x=dx/max;joy.y=dy/max;nub.style.transform=`translate(${dx}px,${dy}px)`;}
stick.addEventListener('pointerdown',e=>{pointer=e.pointerId;stick.setPointerCapture(pointer);setJoy(e);});
stick.addEventListener('pointermove',e=>{if(pointer===e.pointerId)setJoy(e);});
function resetJoy(){pointer=null;joy={x:0,y:0};nub.style.transform='translate(0,0)';}
stick.addEventListener('pointerup',resetJoy);stick.addEventListener('pointercancel',resetJoy);

// 1. MEMORY FOREST
const memSymbols=['🌙','🍄','🦋','🌸','🌿','🔮','🌙','🍄','🦋','🌸','🌿','🔮'];
let memFirst=null,memLock=false,memPairs=0,memMoves=0,memCombo=0,memPreviewTimer=null;
function startMemory(){
  $('memoryPanel').classList.remove('hidden');clearTimeout(memPreviewTimer);
  let arr=memSymbols.slice().sort(()=>Math.random()-.5);
  $('memoryGrid').innerHTML='';memFirst=null;memLock=true;memPairs=0;memMoves=0;memCombo=0;
  $('memoryStatus').textContent='Hafalkan posisi simbol sebentar...';
  const btns=[];
  arr.forEach((s)=>{
    let b=document.createElement('button');b.className='mem';b.textContent=s;b.dataset.s=s;
    b.onclick=()=>{
      if(memLock||b.textContent!=='?'||b.classList.contains('matched'))return;
      tone(440+memCombo*60,0.07);b.textContent=s;
      if(!memFirst){memFirst=b;return;}
      memLock=true;memMoves++;
      if(memFirst.dataset.s===s){
        memPairs++;memCombo++;tone(660+memCombo*55,0.12);
        memFirst.classList.add('matched');b.classList.add('matched');
        memFirst.disabled=true;b.disabled=true;memFirst=null;memLock=false;
        $('memoryStatus').textContent=`Pasangan: ${memPairs}/6 · Langkah: ${memMoves} · Combo: ${memCombo}x`;
        if(memPairs===6){memDone=true;quest('MISI: Kumpulkan 15 poin bintang di Starry Lake');toast('✦ Star Fragment 1/5 diperoleh!');setTimeout(()=>$('memoryPanel').classList.add('hidden'),950);}
      }else{
        memCombo=0;$('memoryStatus').textContent=`Pasangan: ${memPairs}/6 · Langkah: ${memMoves} · Combo: 0x`;
        let first=memFirst;setTimeout(()=>{first.textContent='?';b.textContent='?';memFirst=null;memLock=false;},600);
      }
    };
    $('memoryGrid').appendChild(b);btns.push(b);
  });
  memPreviewTimer=setTimeout(()=>{btns.forEach(b=>b.textContent='?');memLock=false;$('memoryStatus').textContent='Pasangan: 0/6 · Langkah: 0 · Combo: 0x';},1350);
}
$('resetMemory').onclick=startMemory;
$('closeMemory').onclick=()=>{clearTimeout(memPreviewTimer);$('memoryPanel').classList.add('hidden');};

// 2. STARRY LAKE
let cctx=$('catchCanvas').getContext('2d'),catchActive=false,catchScore=0,catchTime=30,catchX=210,fallers=[],lastCatch=0,catchAnim=0,catchDir=0,catchCombo=0,catchFlash='';
function startCatch(){
  if(catchDone)return;$('catchPanel').classList.remove('hidden');$('retryCatch').classList.add('hidden');
  catchActive=true;catchScore=0;catchTime=30;catchX=210;fallers=[];catchCombo=0;catchFlash='';
  lastCatch=performance.now();cancelAnimationFrame(catchAnim);catchLoop(lastCatch);
}
function catchLoop(now){
  if(!catchActive)return;
  let dt=Math.min(.05,(now-lastCatch)/1000);lastCatch=now;catchTime-=dt;
  if(Math.random()<.062){const r=Math.random();fallers.push({x:14+Math.random()*392,y:-6,v:68+Math.random()*65,type:r<.24?'rock':(r<.42?'gold':'star')});}
  catchX+=catchDir*210*dt;catchX=Math.max(14,Math.min(406,catchX));
  cctx.clearRect(0,0,420,156);
  cctx.fillStyle=catchFlash==='bad'?'#3b1f33':catchFlash==='good'?'#1f455e':'#1b3554';cctx.fillRect(0,0,420,156);
  cctx.fillStyle='#6aa5c9';for(let i=0;i<14;i++)cctx.fillRect((i*43+now/38)%420,28+(i*17)%100,9,2);
  cctx.fillStyle='#e9c56e';cctx.fillRect(catchX-13,134,26,9);cctx.fillStyle='#fff2a8';cctx.fillRect(catchX-7,129,14,5);
  fallers.forEach(f=>{
    f.y+=f.v*dt;cctx.font='17px sans-serif';
    cctx.fillStyle=f.type==='rock'?'#9bb0c4':f.type==='gold'?'#ffd859':'#ffffff';
    cctx.fillText(f.type==='rock'?'●':f.type==='gold'?'🌟':'✦',f.x-7,f.y);
    if(f.y>122&&f.y<150&&Math.abs(f.x-catchX)<20&&!f.hit){
      f.hit=true;
      if(f.type==='rock'){catchTime=Math.max(0,catchTime-3);catchCombo=0;catchFlash='bad';tone(190,0.16,'sawtooth');setTimeout(()=>catchFlash='',150);}
      else{catchCombo++;const pts=(f.type==='gold'?2:1)+(catchCombo>0&&catchCombo%4===0?1:0);catchScore+=pts;if(f.type==='gold')catchTime=Math.min(35,catchTime+1.5);catchFlash='good';tone(540+catchCombo*35,0.09);setTimeout(()=>catchFlash='',120);}
    }
  });
  fallers=fallers.filter(f=>f.y<170&&!f.hit);
  $('catchStatus').textContent=`Poin ${catchScore}/15 · Waktu ${Math.ceil(catchTime)} · Combo ${catchCombo}x`;
  if(catchScore>=15){catchActive=false;catchDone=true;tone(780,0.22);$('catchPanel').classList.add('hidden');quest('MISI: Buka Crystal Cave');toast('✦ Star Fragment 2/5 diperoleh!');return;}
  if(catchTime<=0){catchActive=false;tone(220,0.25,'sawtooth');$('catchStatus').textContent=`Waktu habis! Poin terkumpul: ${catchScore}/15`;$('retryCatch').classList.remove('hidden');return;}
  catchAnim=requestAnimationFrame(catchLoop);
}
const catchCv=$('catchCanvas');
function moveBoatPointer(e){const r=catchCv.getBoundingClientRect();catchX=Math.max(14,Math.min(406,((e.clientX-r.left)/r.width)*420));}
catchCv.addEventListener('pointerdown',e=>{catchCv.setPointerCapture(e.pointerId);moveBoatPointer(e);});
catchCv.addEventListener('pointermove',e=>{if(e.buttons>0||e.pointerType==='touch')moveBoatPointer(e);});
$('catchLeft').onpointerdown=()=>catchDir=-1;$('catchRight').onpointerdown=()=>catchDir=1;
['catchLeft','catchRight'].forEach(id=>$(id).onpointerup=()=>catchDir=0);
$('retryCatch').onclick=startCatch;
$('closeCatch').onclick=()=>{catchActive=false;cancelAnimationFrame(catchAnim);$('catchPanel').classList.add('hidden');};

// 3. CRYSTAL CAVE
const crystalNotes=[392,493.88,587.33,783.99],patterns=[[0,2,1],[3,1,0,2],[2,0,3,1,2]];
let caveRound=0,caveSeq=[],caveEntry=[],caveShow=false;
function startCave(){if(caveDone)return;caveRound=0;$('cavePanel').classList.remove('hidden');beginCaveRound();}
function flashCrystal(idx,dur=380){
  const b=document.querySelector(`#crystalButtons button[data-c="${idx}"]`);if(!b)return;
  b.style.filter='brightness(2.1) drop-shadow(0 0 10px white)';tone(crystalNotes[idx],dur/1000,'sine',0.08);
  setTimeout(()=>b.style.filter='',dur);
}
function beginCaveRound(){
  caveSeq=patterns[caveRound].slice();caveEntry=[];caveShow=true;
  $('caveStatus').textContent=`Pola ${caveRound+1}/3 · Amati & dengarkan...`;
  document.querySelectorAll('#crystalButtons button').forEach(b=>b.disabled=true);$('replayCave').disabled=true;
  let i=0;
  function step(){
    if(i>=caveSeq.length){caveShow=false;document.querySelectorAll('#crystalButtons button').forEach(b=>b.disabled=false);$('replayCave').disabled=false;$('caveStatus').textContent=`Pola ${caveRound+1}/3 · Ulangi urutannya!`;return;}
    flashCrystal(caveSeq[i++],360);setTimeout(step,520);
  }
  setTimeout(step,400);
}
$('replayCave').onclick=()=>{if(!caveShow&&!caveDone)beginCaveRound();};
document.querySelectorAll('#crystalButtons button').forEach(b=>b.onclick=()=>{
  if(caveShow)return;let n=Number(b.dataset.c);flashCrystal(n,200);caveEntry.push(n);let idx=caveEntry.length-1;
  if(caveSeq[idx]!==n){caveShow=true;tone(180,0.2,'sawtooth');$('caveStatus').textContent='Kurang tepat, mengulang pola...';setTimeout(beginCaveRound,750);return;}
  if(caveEntry.length===caveSeq.length){caveRound++;if(caveRound===3){caveDone=true;tone(820,0.24);$('cavePanel').classList.add('hidden');quest('MISI: Temukan hadiah di Lost Gift Maze');toast('✦ Star Fragment 3/5 diperoleh!');}else{caveShow=true;$('caveStatus').textContent='Berhasil! Pola berikutnya...';setTimeout(beginCaveRound,800);}}
});
$('closeCave').onclick=()=>$('cavePanel').classList.add('hidden');

// 4. LOST GIFT MAZE
const mazeLayout=['###########','#S..#..K..#','###.#.###.#','#...#...#.#','#.#####.#.#','#.....#.#.#','#####.#.#.#','#.....#...#','#.#######.#','#.........G','###########'];
let mx=1,my=1,mazeStarted=false,hasMazeKey=false;
function drawMaze(){
  let g=$('mazeGrid');g.innerHTML='';g.style.gridTemplateColumns=`repeat(${mazeLayout[0].length},auto)`;
  for(let y=0;y<mazeLayout.length;y++)for(let x=0;x<mazeLayout[y].length;x++){
    let c=document.createElement('div');const tile=mazeLayout[y][x];
    const dist=Math.hypot(x-mx,y-my),isAdj=(Math.abs(x-mx)+Math.abs(y-my)===1)&&tile!=='#';
    const visible=dist<=3.4||tile==='G'||(tile==='K'&&!hasMazeKey);
    if(!visible)c.className='mazeCell mazeFog';
    else if(x===mx&&y===my){c.className='mazeCell mazePlayer';c.textContent='●';}
    else if(tile==='#')c.className='mazeCell mazeWall';
    else if(tile==='K'&&!hasMazeKey){c.className='mazeCell mazeKey';c.textContent='🔑';}
    else if(tile==='G'){c.className='mazeCell mazeGoal'+(hasMazeKey?' unlocked':'');c.textContent='🎁';}
    else c.className='mazeCell mazePath';
    if(isAdj){c.classList.add('mazeStep');c.onclick=()=>mazeMove(x-mx,y-my);}
    g.appendChild(c);
  }
}
function startMaze(){mx=1;my=1;hasMazeKey=false;mazeStarted=true;$('mazePanel').classList.remove('hidden');$('mazeStatus').textContent='Status: Cari Kunci Emas (🔑) dulu!';drawMaze();}
function mazeMove(dx,dy){
  if(!mazeStarted||mazeDone)return;let nx=mx+dx,ny=my+dy;
  if(mazeLayout[ny]?.[nx]==='#'){tone(170,0.08,'sawtooth');return;}
  mx=nx;my=ny;tone(460,0.05);
  if(mazeLayout[ny][nx]==='K'&&!hasMazeKey){hasMazeKey=true;tone(700,0.16);$('mazeStatus').textContent='Kunci Emas didapat! Sekarang menuju Peti Hadiah (🎁)!';toast('🔑 Kunci Emas ditemukan!');}
  drawMaze();
  if(mazeLayout[ny][nx]==='G'){
    if(!hasMazeKey){tone(210,0.14,'sawtooth');$('mazeStatus').textContent='Peti terkunci! Ambil Kunci Emas (🔑) di utara dulu.';return;}
    mazeDone=true;mazeStarted=false;tone(840,0.24);$('mazeStatus').textContent='Peti terbuka! Star Fragment ditemukan!';
    setTimeout(()=>$('mazePanel').classList.add('hidden'),650);
    quest('MISI: Buka segel di Birthday Castle');toast('✦ Star Fragment 4/5 diperoleh! Kastil menanti di selatan.');
  }
}
document.querySelectorAll('#mazePad button').forEach(b=>b.onclick=()=>{let d=b.dataset.dir;mazeMove(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0);});
$('resetMaze').onclick=startMaze;
$('closeMaze').onclick=()=>{$('mazePanel').classList.add('hidden');mazeStarted=false;};
document.addEventListener('keydown',e=>{if(mazeStarted){if(e.key==='ArrowUp'||e.key==='w')mazeMove(0,-1);if(e.key==='ArrowDown'||e.key==='s')mazeMove(0,1);if(e.key==='ArrowLeft'||e.key==='a')mazeMove(-1,0);if(e.key==='ArrowRight'||e.key==='d')mazeMove(1,0);}});

// 5. BIRTHDAY CASTLE
let gameFinished=false,lockState=[1,0,0,1,0];
const runeToggles=[[0,1,3],[1,2,4],[0,2,3,4]];
function renderCastleLock(){
  const row=$('castleLockRow');row.innerHTML='';let alignedCount=0;
  lockState.forEach((v,idx)=>{
    if(v===1)alignedCount++;
    const slot=document.createElement('div');slot.className='lockSlot'+(v===1?' aligned':'');
    slot.innerHTML=`<div>${v===1?'★':'☆'}</div><span>Cincin ${idx+1}</span>`;row.appendChild(slot);
  });
  $('castleStatus').textContent=`Cincin selaras: ${alignedCount}/5 · Selaraskan kelima cincin bintang!`;
  if(alignedCount===5&&!gameFinished){
    gameFinished=true;tone(880,0.3);
    $('castleDesc').classList.add('hidden');$('castleButtons').classList.add('hidden');$('castleStatus').classList.add('hidden');
    $('resetCastle').classList.add('hidden');$('closeCastle').classList.add('hidden');
    $('revealName').textContent=player.name.toUpperCase();$('birthdayReveal').classList.remove('hidden');
    quest('MISI SELESAI: Hadiah ulang tahun ditemukan!');toast('✦ Star Fragment 5/5 menyatu! Selamat ulang tahun!');launchConfetti();
  }
}
function startCastle(){
  $('castlePanel').classList.remove('hidden');
  if(gameFinished){$('castleDesc').classList.add('hidden');$('castleButtons').classList.add('hidden');$('castleStatus').classList.add('hidden');$('resetCastle').classList.add('hidden');$('closeCastle').classList.add('hidden');$('revealName').textContent=player.name.toUpperCase();$('birthdayReveal').classList.remove('hidden');return;}
  lockState=[1,0,0,1,0];
  $('castleDesc').classList.remove('hidden');$('castleButtons').classList.remove('hidden');$('castleStatus').classList.remove('hidden');$('resetCastle').classList.remove('hidden');$('closeCastle').classList.remove('hidden');$('birthdayReveal').classList.add('hidden');
  renderCastleLock();
}
document.querySelectorAll('#castleButtons button').forEach(b=>b.onclick=()=>{if(gameFinished)return;const r=Number(b.dataset.rune);runeToggles[r].forEach(idx=>{lockState[idx]=lockState[idx]?0:1;});tone(520+r*110,0.1);renderCastleLock();});
$('resetCastle').onclick=()=>{if(!gameFinished){lockState=[1,0,0,1,0];tone(340,0.1);renderCastleLock();}};
function launchConfetti(){
  const layer=$('confettiLayer');layer.innerHTML='';
  const colors=['#f6d77a','#c6a4ff','#83d8ed','#f39aaa','#ffffff'];
  for(let i=0;i<70;i++){
    const piece=document.createElement('i');piece.className='confettiPiece';
    piece.style.left=(Math.random()*100)+'%';piece.style.background=colors[Math.floor(Math.random()*colors.length)];
    piece.style.animationDelay=(Math.random()*1.4)+'s';piece.style.transform=`rotate(${Math.random()*180}deg)`;layer.appendChild(piece);
  }
}
$('closeCastle').onclick=()=>$('castlePanel').classList.add('hidden');
$('finishGame').onclick=()=>{$('castlePanel').classList.add('hidden');toast('Terima kasih sudah bermain Birthday Quest!');};

updateAllPreviews();
draw();loop();
})();
