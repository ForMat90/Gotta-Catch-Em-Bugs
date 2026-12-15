// Gotta Catch 'Em Bugs: the walkable pixel-art map of the Hunt page (drawing and input only).
const T = 16, W = 24, H = 14;

const ZONES = {
  ovunque:     {name:"PRATO", accent:"#a6e22e", floor:["#5fb84a","#57ad43"], detail:"#7fd15c", dark:"#2f6b2a"},
  rete:        {name:"RETE", accent:"#4fd8ff", floor:["#0b1430","#0d1838"], detail:"#173163", dark:"#06091a"},
  memoria:     {name:"MEMORIA", accent:"#ffd166", floor:["#0f5132","#11583a"], detail:"#2f8a4f", dark:"#08301d"},
  logica:      {name:"LOGICA", accent:"#b794ff", floor:["#2b2540","#2f2946"], detail:"#3f3760", dark:"#17131f"},
  interfaccia: {name:"INTERFACCIA", accent:"#ff6b9a", floor:["#1d2742","#202b48"], detail:"#2c3a62", dark:"#11182c"},
  concorrenza: {name:"CONCORRENZA", accent:"#34d399", floor:["#0c1f24","#0e2429"], detail:"#17414a", dark:"#061215"},
  grotta:      {name:"GROTTA", accent:"#f472b6", floor:["#2a2433","#2d2737"], detail:"#3b3347", dark:"#120e18"},
  caos:        {name:"CAOS", accent:"#ff5a36", floor:["#1a0b0b","#1f0d0c"], detail:"#4a1612", dark:"#0d0505"},
};

/* deterministic random */
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const hash = (x,y,s=0)=>{let h=x*374761393+y*668265263+s*982451653;h=(h^h>>>13)*1274126177;return((h^h>>>16)>>>0)/4294967296};

/* map: 0 floor, 1 tall grass, 2 obstacle */
function buildMap(key){
  if(key==="grotta"){ // a rocky clearing with the cave at the top (tiles 3)
    const m=Array.from({length:H},()=>Array(W).fill(0));
    for(let x=0;x<W;x++){m[0][x]=2;m[1][x]=2;m[H-1][x]=2}
    for(let y=0;y<H;y++){m[y][0]=2;m[y][W-1]=2}
    m[1][11]=3;m[1][12]=3;
    m[H-1][2]=4; // the door back to the world map
    for(const [x,y] of [[4,4],[5,4],[7,7],[16,5],[18,8],[19,8],[3,9],[14,10],[9,4],[20,3],[6,11],[17,11]])m[y][x]=2;
    return m;
  }
  const r = mulberry([...key].reduce((a,c)=>a*31+c.charCodeAt(0),7));
  const m = Array.from({length:H},()=>Array(W).fill(0));
  for(let x=0;x<W;x++){m[0][x]=2;m[H-1][x]=2}
  for(let y=0;y<H;y++){m[y][0]=2;m[y][W-1]=2}
  for(let i=0;i<7;i++){ // grass blobs
    const cx=2+Math.floor(r()*(W-4)), cy=2+Math.floor(r()*(H-4)), rw=2+r()*3.5, rh=1.5+r()*2.2;
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
      const d=((x-cx)/rw)**2+((y-cy)/rh)**2; if(d<1+(hash(x,y,i)-.5)*.5)m[y][x]=1;
    }
  }
  for(let i=0;i<14;i++){ // obstacles
    const x=1+Math.floor(r()*(W-2)), y=1+Math.floor(r()*(H-2));
    if(m[y][x]===0&&!(x<5&&y>H-5))m[y][x]=2;
  }
  for(let y=H-4;y<H-1;y++)for(let x=1;x<5;x++)m[y][x]=0; // spawn
  m[H-1][2]=4; // the door back to the world map, in the bottom wall next to the spawn
  return m;
}

/* ---------- static background per zone ---------- */
let zoneKey="ovunque", Z=ZONES.ovunque, MAP=buildMap("ovunque"), bg=null, ctx=null, rustle={x:-1,y:-1,t:0}, moving=false, anim=0;
const P={x:2,y:H-3,px:2*T,py:(H-3)*T,dir:"down"};
function px(c,x,y,w=1,h=1,col){c.fillStyle=col;c.fillRect(x,y,w,h)}

function drawFloor(c,x,y){
  const X=x*T,Y=y*T,n=hash(x,y,3);
  px(c,X,Y,T,T,Z.floor[(x+y)&1]);
  if(zoneKey==="ovunque"){
    if(n<.25){px(c,X+3,Y+5,1,2,Z.detail);px(c,X+4,Y+4,1,2,Z.detail)}
    if(n>.9){px(c,X+9,Y+9,2,2,"#fff");px(c,X+10,Y+8,1,1,"#ffd24a")}
    else if(n>.83){px(c,X+11,Y+10,2,2,"#ff7aa2");px(c,X+11,Y+10,1,1,"#ffe0ea")}
  }else if(zoneKey==="rete"){
    px(c,X,Y+T-1,T,1,Z.detail);px(c,X+T-1,Y,1,T,Z.detail);
    if(n>.88){px(c,X+7,Y+7,2,2,"#4fd8ff")}
  }else if(zoneKey==="memoria"){
    if(n<.35)px(c,X,Y+5+(n*10|0),T,1,Z.detail);
    if(n>.8){px(c,X+4,Y+4,1,8,Z.detail);px(c,X+4,Y+11,6,1,Z.detail);px(c,X+9,Y+10,3,3,"#d9b44a")}
  }else if(zoneKey==="logica"){
    px(c,X,Y,T,1,Z.detail);px(c,X,Y,1,T,Z.detail);
    if(n>.7)px(c,X+5,Y+5,6,6,"#352d52");
  }else if(zoneKey==="interfaccia"){
    if(n<.5){px(c,X+2,Y+2,12,12,Z.detail);px(c,X+2,Y+2,12,2,"#3a4c80")}
  }else if(zoneKey==="concorrenza"){
    px(c,X+3,Y,1,T,Z.detail);px(c,X+11,Y,1,T,Z.detail);
    if(n>.85)px(c,X+2,Y+6,3,3,"#34d399");
  }else if(zoneKey==="grotta"){
    if(n<.3)px(c,X+3+(n*20|0)%8,Y+9,2,1,Z.detail);
    if(n>.85){px(c,X+8,Y+5,3,2,"#4a405a");px(c,X+9,Y+4,1,1,"#5b5070")}
    if(y>=6&&y<=8&&x>=10&&x<=13)px(c,X,Y,T,T,"#332b40");
  }else if(zoneKey==="caos"){
    if(n<.3){px(c,X+2,Y+8,6,1,Z.detail);px(c,X+7,Y+8,1,5,Z.detail);px(c,X+7,Y+12,7,1,Z.detail)}
    if(n>.9){px(c,X+5,Y+4,3,1,"#3a0f0b");px(c,X+7,Y+5,2,1,"#3a0f0b");px(c,X+9,Y+6,3,1,"#3a0f0b")}
  }
}

function drawObstacle(c,x,y){
  const X=x*T,Y=y*T,n=hash(x,y,9);
  if(zoneKey==="ovunque"){
    px(c,X+6,Y+10,4,5,"#6b4226");px(c,X+6,Y+10,1,5,"#4a2c18");
    px(c,X+2,Y+2,12,9,"#2e8b3c");px(c,X+1,Y+4,14,5,"#2e8b3c");px(c,X+4,Y+1,8,2,"#2e8b3c");
    px(c,X+4,Y+3,4,3,"#47b356");px(c,X+3,Y+9,10,2,"#1f6b2c");
  }else if(zoneKey==="rete"){
    px(c,X+1,Y+3,14,11,"#1b2340");px(c,X+1,Y+3,14,2,"#2c3866");px(c,X+1,Y+13,14,1,"#05070f");
    for(let i=0;i<4;i++)px(c,X+3+i*3,Y+8,2,2,"#0b0f1f");
    px(c,X+4,Y+1,1,2,"#7a88b8");px(c,X+11,Y+1,1,2,"#7a88b8");
  }else if(zoneKey==="memoria"){
    px(c,X+2,Y+2,12,12,"#16181d");px(c,X+2,Y+2,12,1,"#2b2f38");
    for(let i=0;i<5;i++){px(c,X+1,Y+3+i*2,1,1,"#c8a24a");px(c,X+14,Y+3+i*2,1,1,"#c8a24a")}
    px(c,X+4,Y+6,8,1,"#3a3f4a");px(c,X+4,Y+8,5,1,"#3a3f4a");
  }else if(zoneKey==="logica"){
    px(c,X+1,Y+1,14,14,"#5b4a8c");px(c,X+2,Y+2,12,12,"#47396f");px(c,X+4,Y+4,8,8,"#6e5aa8");
    px(c,X+5,Y+5,2,2,"#cdb8ff");
  }else if(zoneKey==="interfaccia"){
    px(c,X+1,Y+2,14,12,"#e8eef7");px(c,X+1,Y+2,14,3,"#4c6ef5");
    px(c,X+11,Y+3,1,1,"#ff6b6b");px(c,X+13,Y+3,1,1,"#ffd43b");
    px(c,X+3,Y+7,10,1,"#adb5c7");px(c,X+3,Y+9,7,1,"#adb5c7");px(c,X+8,Y+11,5,2,"#a6e22e");
  }else if(zoneKey==="concorrenza"){ // padlock (mutex)
    px(c,X+4,Y+2,8,2,"#9aa5b8");px(c,X+4,Y+2,2,6,"#9aa5b8");px(c,X+10,Y+2,2,6,"#9aa5b8");
    px(c,X+2,Y+7,12,8,"#e0a526");px(c,X+2,Y+7,12,2,"#f5c542");px(c,X+7,Y+10,2,3,"#3a2a05");
  }else if(zoneKey==="grotta"){
    if(y<=1){px(c,X,Y,T,T,"#1c1724");px(c,X,Y+12,T,4,"#3a3148");px(c,X+(n*10|0),Y+3,3,6,"#2a2236");return}
    px(c,X+2,Y+5,12,10,"#4a405a");px(c,X+3,Y+3,9,4,"#5b5070");px(c,X+4,Y+4,4,2,"#6d6185");px(c,X+2,Y+14,12,1,"#120e18");
  }else{
    px(c,X+2,Y+3,12,11,"#231313");px(c,X+2,Y+3,12,1,"#3d1d1a");
    px(c,X+5,Y+6,4,4,"#120808");px(c,X+9,Y+9,3,1,"#5a1a12");
  }
}

function renderBG(){
  bg=document.createElement("canvas");bg.width=W*T;bg.height=H*T;
  const c=bg.getContext("2d");c.imageSmoothingEnabled=false;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)drawFloor(c,x,y);
  if(zoneKey==="rete"){ // cables between routers
    c.globalAlpha=.6;
    for(let y=1;y<H-1;y+=3)px(c,T,y*T+8,(W-2)*T,1,"#1f4f8a");
    c.globalAlpha=1;
  }
  if(zoneKey==="memoria"){ // gold edge connector at the bottom
    for(let x=0;x<W*T;x+=4)px(c,x,(H-1)*T+6,3,10,"#d9b44a");
  }
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(MAP[y][x]===2&&!(zoneKey==="memoria"&&y===H-1))drawObstacle(c,x,y);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(MAP[y][x]===4){ // exit door: wooden door with a green arrow
    const X=x*T,Y=y*T;px(c,X,Y,T,T,"#1a1c2c");px(c,X+2,Y+1,12,15,"#8a5a2b");px(c,X+3,Y+2,10,13,"#a8713a");
    px(c,X+11,Y+8,2,2,"#ffd166");px(c,X+5,Y+5,2,6,"#a6e22e");px(c,X+4,Y+6,4,1,"#a6e22e");px(c,X+3,Y+7,6,1,"#a6e22e");
  }
  if(zoneKey==="grotta"){ // the cave mouth
    const X=10*T,Y=0;px(c,X-T,Y,6*T,2*T,"#2a2236");px(c,X,Y,4*T,2*T,"#3a3148");px(c,X+4,Y+4,4*T-8,2*T-4,"#5b5070");
    px(c,X+10,Y+8,4*T-20,2*T-8,"#07050a");px(c,X+14,Y+6,4*T-28,4,"#07050a");
    for(let i=0;i<6;i++)px(c,X+12+i*7,Y+8,2,3+(i%3),"#3a3148");
  }
}

/* ---------- animated tall grass ---------- */
function drawGrass(x,y,t,front){
  const X=x*T,Y=y*T,n=hash(x,y,5),rust=(rustle.x===x&&rustle.y===y)?Math.max(0,1-(t-rustle.t)/350):0;
  const sway=Math.round(Math.sin(t/420+x*.7+y*.3)*1+rust*Math.sin(t/30)*2);
  if(zoneKey==="ovunque"){
    const cols=["#2f7d32","#3f9c3f","#58c24e"];
    for(let i=0;i<4;i++){
      const bx=X+1+i*4,by=front?Y+8:Y+2;
      if(front){px(ctx,bx+sway,by,2,6,cols[i%2]);px(ctx,bx+1+sway,by-1,1,1,cols[2])}
      else{px(ctx,bx+sway,by,2,12,cols[(i+1)%2]);px(ctx,bx+sway+1,by-1,1,2,cols[2]);px(ctx,bx+2+sway,by+3,1,8,"#24622a")}
    }
  }else if(zoneKey==="rete"){
    const glow=(Math.sin(t/300+n*9)+1)/2;
    for(let i=0;i<5;i++){
      const bx=X+1+i*3+sway,top=front?Y+8:Y+3+(i%2);
      px(ctx,bx,top,1,front?6:11,"#1e6fb0");
      px(ctx,bx,top-1,1,1,glow>.5?"#bff4ff":"#4fd8ff");
    }
  }else if(zoneKey==="memoria"){
    for(let i=0;i<4;i++){
      const bx=X+1+i*4,top=front?Y+9:Y+3;
      px(ctx,bx,top,3,front?5:11,"#c9a03e");px(ctx,bx,top,1,front?5:11,"#f3d27a");
    }
    const sh=((t/12+x*16)%160)-20; if(!front&&sh>X&&sh<X+T)px(ctx,sh,Y+3,1,11,"#fff6");
  }else if(zoneKey==="logica"){
    for(let i=0;i<3;i++)for(let j=0;j<(front?1:3);j++){
      const on=hash(x*3+i,y*3+j,Math.floor(t/400))>.6;
      px(ctx,X+2+i*5,(front?Y+9:Y+2)+j*5,3,3,on?"#cdb8ff":"#6e5aa8");
    }
  }else if(zoneKey==="interfaccia"){
    const cols=["#ff6b9a","#ffd43b","#69db7c","#4dabf7"];
    for(let i=0;i<4;i++){
      const bx=X+1+i*4,top=(front?Y+9:Y+2)+((i+Math.floor(t/250))%2);
      px(ctx,bx+sway,top,3,front?4:10,cols[(i+x+y)%4]);
    }
    if(!front&&n>.7){px(ctx,X+10,Y+3,1,6,"#fff");px(ctx,X+11,Y+4,1,4,"#fff");px(ctx,X+12,Y+5,1,2,"#fff")}
  }else if(zoneKey==="concorrenza"){ // threads racing up and down
    const cols=["#34d399","#60a5fa","#f472b6"];
    for(let i=0;i<4;i++){
      const bx=X+1+i*4,len=front?6:12,top=front?Y+8:Y+2,off=Math.floor((t/60+i*5+x*3)%len);
      px(ctx,bx,top,2,len,"#123a40");px(ctx,bx,top+off,2,3,cols[(i+y)%3]);
    }
  }else{
    const fl=hash(x,y,Math.floor(t/120))>.5;
    for(let i=0;i<4;i++){
      const bx=X+1+i*4+sway,top=front?Y+8:Y+2+(i%2);
      px(ctx,bx,top,2,front?6:12,fl?"#c2331e":"#8f2214");
      px(ctx,bx,top-1,2,1,fl?"#ffb347":"#ff5a36");
    }
    if(!front&&hash(x,y,Math.floor(t/90))>.93){px(ctx,X+6,Y,2,2,"#fff3b0");px(ctx,X+4,Y+2,1,1,"#ffb347")}
  }
}

/* ---------- player sprite (original) ---------- */
const PAL={k:"#1a1c2c",h:"#a6e22e",H:"#6fa31a",s:"#f4c39b",e:"#1a1c2c",b:"#3b5dc9",d:"#29366f",w:"#ffffff",p:"#333c57",o:"#ffcd75"};
const mirror=r=>r+[...r].reverse().join("");
const DOWN=["........",".....kkk","....khhh","...khhhh","..kkkHHH","...kssss","...kseks","...kssss","....kkks","...kbbbk","..kbbbwb","..ksbbbb","..kkdddd","...kpppp","...kppk.","...kkk.."].map(mirror);
const UP=["........",".....kkk","....khhh","...khhhh","...khhhh","...kHhhh","...kHHhh","...kssss","....kkks","...kbbbk","..kbbbbb","..ksbbbb","..kkdddd","...kpppp","...kppk.","...kkk.."].map(mirror);
const SIDE=["................","......kkkk......",".....khhhhk.....","....khhhhhhk....","....kHHHHHHkkkk.","....khhsssssk...","....khssssesk...","....kksssssk....",".....kkkkkk.....",".....kbbbbk.....","....kbbwbbbk....","....kbbsbbbk....","....kddddddk....",".....kppppk.....",".....kpkkpk.....",".....kk..kk....."];
const SIDE_W1=[...SIDE.slice(0,14),"....kpk..kpk....","....kk....kk...."];
const SIDE_W2=[...SIDE.slice(0,14),".....kppppk.....","......kkkk......"];
function walkV(rows,f){ // lift one leg
  if(!f)return rows; const r=rows.map(x=>[...x]);
  const half=f===1?[0,8]:[8,16];
  for(let c=half[0];c<half[1];c++){r[14][c]=r[15][c];r[15][c]="."}
  return r.map(a=>a.join(""));
}
function drawRows(rows,X,Y,flip,clipH=16){
  for(let y=0;y<clipH;y++)for(let x=0;x<16;x++){
    const ch=rows[y][flip?15-x:x]; if(ch!=="."&&PAL[ch])px(ctx,X+x,Y+y,1,1,PAL[ch]);
  }
}
/** The same tester, drawn on any canvas (used by the world map). frame: 0 standing, 1-2 walking. */
export function drawTester(c,X,Y,dir,frame){
  const rows=dir==="down"?walkV(DOWN,frame):dir==="up"?walkV(UP,frame):frame===0?SIDE:frame===1?SIDE_W1:SIDE_W2, flip=dir==="left";
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){const ch=rows[y][flip?15-x:x];if(ch!=="."&&PAL[ch]){c.fillStyle=PAL[ch];c.fillRect(X+x,Y+y,1,1)}}
}
function playerRows(){
  const f=moving?(Math.floor(anim/6)%2)+1:0;
  if(P.dir==="down")return walkV(DOWN,f);
  if(P.dir==="up")return walkV(UP,f);
  return f===0?SIDE:f===1?SIDE_W1:SIDE_W2;
}


/* ---------- capture scene drawing ---------- */
export function pixelBug(c,cx,cy,color,s,flash){
  const col=flash?"#ffffff":color, ink="#1a1c2c";
  const dot=(x,y,cl)=>{c.fillStyle=cl;c.fillRect(cx+x*s,cy+y*s,s,s)};
  for(let y=-11;y<=11;y++)for(let x=-9;x<=9;x++){const d=(x/9)**2+((y-2)/10)**2;if(d<=1)dot(x,y+4,d>.78?ink:col)}
  for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const d=(x*x+y*y)/36;if(d<=1)dot(x,y-9,d>.7?ink:col)}
  if(!flash){dot(-2,-10,"#fff");dot(-3,-10,"#fff");dot(2,-10,"#fff");dot(3,-10,"#fff");dot(-2,-9,ink);dot(3,-9,ink)}
  for(const [x,y] of [[-4,-16],[-5,-17],[-6,-18],[4,-16],[5,-17],[6,-18]])dot(x,y,"#e6ecff");
  dot(-7,-19,col);dot(7,-19,col);
  for(const yy of [0,4,8])for(const sg of [-1,1]){dot(sg*10,yy,"#e6ecff");dot(sg*11,yy+1,"#e6ecff");dot(sg*12,yy+2,"#e6ecff")}
  for(let y=-4;y<=14;y++)dot(0,y,"#0004");
}
function bigRows(c,rows,X,Y,s){for(let y=0;y<16;y++)for(let x=0;x<16;x++){const ch=rows[y][x];if(ch!=="."&&PAL[ch]){c.fillStyle=PAL[ch];c.fillRect(X+x*s,Y+y*s,s,s)}}}
function tool(c,x,y,r,kind,rot){ // original capture tools: a net and a debugger chip
  c.save();c.translate(x,y);c.rotate(rot||0);
  if(kind==="net"){
    c.strokeStyle="#bff4ff";c.lineWidth=1.5;c.beginPath();c.arc(0,0,r,0,7);c.stroke();
    c.beginPath();for(let i=-r+3;i<r;i+=4){const h=Math.sqrt(r*r-i*i);c.moveTo(i,-h);c.lineTo(i,h);c.moveTo(-h,i);c.lineTo(h,i)}c.stroke();
    c.fillStyle="#4fd8ff";for(const [dx,dy] of [[-r,0],[r,0],[0,-r],[0,r]])c.fillRect(dx-1.5,dy-1.5,3,3);
  }else{
    c.fillStyle="#1a1c2c";c.fillRect(-r-1,-r-1,r*2+2,r*2+2);
    c.fillStyle="#a6e22e";c.fillRect(-r+1,-r+1,r*2-2,r*2-2);
    c.fillStyle="#1a1c2c";for(let i=-r+3;i<r-1;i+=4){c.fillRect(i,-r-3,2,2);c.fillRect(i,r+1,2,2);c.fillRect(-r-3,i,2,2);c.fillRect(r+1,i,2,2)}
    c.font='bold 9px "JetBrains Mono",monospace';c.textAlign="center";c.textBaseline="middle";c.fillText("{}",0,1);c.textAlign="start";c.textBaseline="alphabetic";
  }
  c.restore();
}
function box(c,x,y,w,h){c.fillStyle="#1a1c2c";c.fillRect(x-2,y-2,w+4,h+4);c.fillStyle="#f4f1e6";c.fillRect(x,y,w,h)}
const FONT=(n)=>`${n}px "Press Start 2P", monospace`;

const ZONE_OF={"":"ovunque",NETWORK:"rete",MEMORY:"memoria",LOGIC:"logica",UI:"interfaccia",CHAOS:"caos",CONCURRENCY:"concorrenza"};
const DIRS={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const KEYMAP={w:"up",arrowup:"up",s:"down",arrowdown:"down",a:"left",arrowleft:"left",d:"right",arrowright:"right"};
const tween=(ms,fn)=>new Promise(res=>{const t0=performance.now();const f=n=>{const p=Math.min(1,(n-t0)/ms);fn(p);p<1?requestAnimationFrame(f):res()};requestAnimationFrame(f)});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The walkable map of the Hunt page. It only draws: every encounter still goes through
 * onEncounter(), i.e. the same POST /api/encounters as the "Cerca nell'erba alta" button.
 */
export function createHuntMap({ onEncounter, h, cave = null, onExit = null }) {
  const wrap = h("div", { class: "huntmap", id: "hunt-map", testid: "hunt-map" });
  const cv = h("canvas", { width: W*T, height: H*T, class: "huntmap-map", "aria-label": "Mappa della caccia: muoviti con WASD, le frecce o toccando un punto" });
  const fx = h("canvas", { width: W*T, height: H*T, class: "huntmap-fx" });
  const hud = h("div", { class: "huntmap-hud" });
  const pad = h("div", { class: "huntmap-pad", "aria-label": "Croce direzionale" },
    ...[["up","▲","u"],["left","◀","l"],["right","▶","r"],["down","▼","d"]].map(([d,t,c])=>h("button",{type:"button",class:c,"data-d":d,"aria-label":d},t)));
  const screen = h("div", { class: "huntmap-screen" }, cv, fx, hud);
  wrap.append(screen, pad);
  ctx = cv.getContext("2d"); const fctx = fx.getContext("2d");
  ctx.imageSmoothingEnabled = false; fctx.imageSmoothingEnabled = false;
  try { document.fonts.load(FONT(8)); } catch {}

  let swarmBox = null, caveState = { open: false, sign: "" }, signAt = 0;
  const clearSwarm = () => { swarm = 0; swarmBox?.remove(); swarmBox = null; fctx.clearRect(0,0,fx.width,fx.height); };
  let keys = new Set(), path = [], locked = false, sinceEnc = 0, scene = null, swarm = 0, tries = 3, alive = true;

  const setHud = () => { hud.textContent = ""; hud.append(`ZONA `, h("em", {}, Z.name)); };
  function setZone(type) {
    zoneKey = ZONE_OF[type || ""] || "ovunque"; Z = ZONES[zoneKey]; MAP = buildMap(zoneKey); renderBG();
    P.x = 2; P.y = H-3; P.px = P.x*T; P.py = P.y*T; P.dir = "down"; path = []; sinceEnc = 0;
    wrap.style.setProperty("--zone", Z.accent); wrap.dataset.zone = type || ""; setHud();
  }
  const free = (x,y) => x>=0 && y>=0 && x<W && y<H && MAP[y][x] !== 2 && (MAP[y][x] !== 3 || caveState.open);
  function arrived() {
    if (MAP[P.y][P.x] === 4) { path = []; keys.clear(); P.y--; P.py = P.y*T; P.dir = "up"; onExit?.(); return; }
    if (MAP[P.y][P.x] === 3) { path = []; keys.clear(); P.y++; P.py = P.y*T; cave?.onEnter(); return; }
    if (MAP[P.y][P.x] !== 1) return;
    rustle = { x: P.x, y: P.y, t: performance.now() }; sinceEnc++;
    if (sinceEnc > 2 && Math.random() < 0.14) { sinceEnc = 0; path = []; keys.clear(); onEncounter(); }
  }
  function nextDir() {
    // In the Caos zone up and down come out swapped (the pad under the map too).
    const flip = { up: "down", down: "up" };
    for (const k of [...keys].reverse()) if (KEYMAP[k]) return zoneKey === "caos" && flip[KEYMAP[k]] ? flip[KEYMAP[k]] : KEYMAP[k];
    if (path.length) { const [nx,ny] = path.shift(); return Object.keys(DIRS).find(d => P.x+DIRS[d][0]===nx && P.y+DIRS[d][1]===ny); }
    if (caveAfterPath) { caveAfterPath = false; if (P.x===11 && P.y===2) return "up"; }
    return null;
  }
  function update() {
    wrap.dataset.pos = `${P.x},${P.y}`; // where the tester stands (column,row): handy for tests
    if (locked || wrap.hidden) { moving = false; return; }
    const tx = P.x*T, ty = P.y*T;
    if (P.px !== tx || P.py !== ty) {
      P.px += Math.sign(tx-P.px)*Math.min(2,Math.abs(tx-P.px)); P.py += Math.sign(ty-P.py)*Math.min(2,Math.abs(ty-P.py));
      anim++; if (P.px===tx && P.py===ty) arrived(); return;
    }
    const d = nextDir();
    if (d) { P.dir = d; const [dx,dy] = DIRS[d]; if (free(P.x+dx,P.y+dy)) { P.x+=dx; P.y+=dy; moving = true; } else { if (MAP[P.y+dy]?.[P.x+dx] === 3) signAt = performance.now(); moving = false; } }
    else moving = false;
  }
  function playerRows() {
    const f = moving ? (Math.floor(anim/6)%2)+1 : 0;
    if (P.dir === "down") return walkV(DOWN,f);
    if (P.dir === "up") return walkV(UP,f);
    return f===0 ? SIDE : f===1 ? SIDE_W1 : SIDE_W2;
  }
  function drawMap(t) {
    ctx.drawImage(bg,0,0);
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) if (MAP[y][x]===1) drawGrass(x,y,t,false);
    const bob = moving && (Math.floor(anim/6)%2) ? 1 : 0, inGrass = MAP[P.y][P.x]===1 && P.px===P.x*T && P.py===P.y*T;
    ctx.globalAlpha=.3; px(ctx,P.px+4,P.py+14,8,2,"#000"); ctx.globalAlpha=1;
    drawRows(playerRows(),P.px,P.py-2-bob,P.dir==="left");
    if (inGrass) drawGrass(P.x,P.y,t,true);
    { ctx.font=FONT(6); const w=ctx.measureText("MONDO").width+8, x0=2*T+8-w/2, y0=(H-1)*T-12;
      px(ctx,x0-1,y0-1,w+2,11,"#1a1c2c"); px(ctx,x0,y0,w,9,"#f4f1e6"); ctx.fillStyle="#1a1c2c"; ctx.fillText("MONDO",x0+4,y0+7.5); }
    if (zoneKey==="caos" && Math.random()<.08) px(ctx,Math.random()*W*T|0,Math.random()*H*T|0,2,2,"#ffe08a");
    if (zoneKey==="grotta") {
      const g=(Math.sin(t/300)+1)/2;
      if (caveState.open) { ctx.globalAlpha=.25+.35*g; px(ctx,10*T+12,10,4*T-24,2*T-12,"#f472b6"); ctx.globalAlpha=1;
        for (let i=0;i<8;i++) px(ctx,10*T+8+((i*13+t/30)%(4*T-16)),24-((t/20+i*9)%20),2,2,"#f9a8d4"); }
      else for (let i=0;i<4;i++) px(ctx,10*T+6,6+i*7,4*T-12,2,i%2?"#111":"#ffd43b");
      if (caveState.sign && signAt && t-signAt < 2800) {
        ctx.font=FONT(7); const msg=caveState.sign.toUpperCase(), w=Math.min(W*T-12, ctx.measureText(msg).width+16), x0=(W*T-w)/2;
        px(ctx,x0-2,46,w+4,24,"#1a1c2c"); px(ctx,x0,48,w,20,"#f4f1e6"); ctx.fillStyle="#1a1c2c"; ctx.fillText(msg,x0+8,61,w-16);
      }
    }
    if (zoneKey==="rete") for (let y=1;y<H-1;y+=3) px(ctx,((t/8+y*57)%((W-2)*T))+T|0,y*T+7,3,3,"#4fd8ff");
  }
  function drawSwarm(t) { // "Ci hai beccato!": a cloud of bugs over the map
    fctx.clearRect(0,0,fx.width,fx.height);
    const cols=["#e11d48","#f59e0b","#a855f7","#22c55e"];
    for (let i=0;i<14;i++) pixelBug(fctx, 30+(i*26)%330+Math.sin(t/90+i)*5, 40+((i*37)%140)+Math.cos(t/70+i)*4, cols[i%4], 1, false);
    fctx.font = FONT(12); fctx.textAlign = "center"; fctx.fillStyle = "#1a1c2c"; fctx.fillText("CI HAI BECCATO!", fx.width/2+2, 116);
    fctx.fillStyle = "#fde68a"; fctx.fillText("CI HAI BECCATO!", fx.width/2, 114); fctx.textAlign = "start";
  }
  function drawScene(t) {
    const c=fctx,FW=fx.width,FH=fx.height,st=scene,age=t-st.t0;
    c.fillStyle=Z.dark;c.fillRect(0,0,FW,FH);
    c.fillStyle=Z.floor[0];c.fillRect(0,FH*.42,FW,FH);
    if(st.legendary){
      for(let i=0;i<14;i++){const x=i*29+8,hh=14+(i*37)%30;c.fillStyle="#241d2e";c.beginPath();c.moveTo(x-9,0);c.lineTo(x+9,0);c.lineTo(x,hh);c.fill()}
      for(let i=0;i<7;i++){const x=20+i*55,y=FH*.42+6+(i*17)%30;c.fillStyle=i%2?"#f472b6":"#a78bfa";c.globalAlpha=.5+.3*Math.sin(age/350+i);
        c.beginPath();c.moveTo(x,y-10);c.lineTo(x+4,y);c.lineTo(x,y+3);c.lineTo(x-4,y);c.fill()}
      c.globalAlpha=1;
    }
    for(let i=0;i<40;i++){c.fillStyle=Z.detail;c.fillRect((i*53+(age/40|0))%FW,FH*.42+((i*37)%120),i%3?2:4,2)}
    for(let i=0;i<24;i++){c.fillStyle=Z.accent;c.globalAlpha=.15+.15*Math.sin(age/400+i);c.fillRect((i*71)%FW,(i*29)%(FH*.4),2,2)}
    c.globalAlpha=1;
    const intro=reduced()?1:Math.min(1,age/600), ex=280-(1-intro)*260, px0=86+(1-intro)*300;
    c.fillStyle=Z.detail;c.beginPath();c.ellipse(ex,92,62,14,0,0,7);c.fill();
    c.fillStyle="#0003";c.beginPath();c.ellipse(ex,94,48,9,0,0,7);c.fill();
    c.fillStyle=Z.detail;c.beginPath();c.ellipse(px0+20,206,78,16,0,0,7);c.fill();
    if(st.bugVisible){const dx=st.runAway?(t-st.runAway)/3:0,hop=Math.round(Math.sin(age/220)*1.5),fl=st.flash&&Math.floor(age/60)%2;
      if(st.legendary){
        c.strokeStyle="#f472b6";c.lineWidth=2;c.setLineDash([5,5]);c.lineDashOffset=-age/40;c.beginPath();c.arc(ex+dx,56,40,0,7);c.stroke();c.setLineDash([]);
        const gl=Math.random()<.08?(Math.random()*8-4)|0:0;
        if(gl){c.globalAlpha=.5;pixelBug(c,ex+dx+gl*2,58+hop,"#4fd8ff",2,false);c.globalAlpha=1}
        pixelBug(c,ex+dx-gl,58+hop,st.color,2,fl);
      } else pixelBug(c,ex+dx,58+hop,st.color,2,fl);}
    bigRows(c,UP,px0-20,138,5);
    if(st.ballPos)tool(c,st.ballPos.x,st.ballPos.y,8,st.kind,st.ballPos.rot);
    if(st.stars)for(let i=0;i<5;i++){const a=i*1.256+age/300,rr=18+((t-st.stars)/20%10);c.fillStyle="#ffe066";c.fillRect(ex+Math.cos(a)*rr,80+Math.sin(a)*rr*.5,3,3)}
    c.globalAlpha=Math.min(1,Math.max(0,(age-400)/300));
    c.font=FONT(8);const nameW=c.measureText(st.name.toUpperCase()).width,lvW=c.measureText("Lv"+st.level).width;
    c.font=FONT(6);const subW=c.measureText(st.sub.toUpperCase()).width;
    const bw=Math.min(FW-28,Math.max(150,nameW+lvW+34,subW+20));
    box(c,14,14,bw,40);c.fillStyle="#1a1c2c";c.font=FONT(8);c.fillText(st.name.toUpperCase(),22,30);
    c.fillText("Lv"+st.level,14+bw-8-lvW,30);c.font=FONT(6);c.fillStyle="#5a6178";c.fillText(st.sub.toUpperCase(),22,46);
    box(c,218,150,152,40);c.fillStyle="#1a1c2c";c.font=FONT(8);c.fillText("TESTER",226,166);
    const max=st.legendary?1:3;
    for(let i=0;i<max;i++){c.fillStyle=i<tries?"#a6e22e":"#c9ccd6";c.beginPath();c.arc(234+i*14,180,4,0,7);c.fill();c.strokeStyle="#1a1c2c";c.stroke()}
    c.fillStyle="#5a6178";c.font=FONT(7);c.fillText(st.legendary?"UN SOLO TENTATIVO":"TENTATIVI",st.legendary?250:280,183);c.globalAlpha=1;
  }
  function frame(t) {
    if (!wrap.isConnected && wrap.dataset.mounted) { alive = false; unbind(); return; }
    if (wrap.isConnected) wrap.dataset.mounted = "1";
    update(); drawMap(t);
    hud.hidden = !!scene;
    if (scene) drawScene(t); else if (swarm) drawSwarm(t);
    if (alive) requestAnimationFrame(frame);
  }

  /* input: only while the Hunt page is on screen */
  const typing = (e) => e.target.closest?.("input, textarea, select, [contenteditable]");
  const onDown = (e) => { const k = e.key.toLowerCase(); if (!KEYMAP[k] || typing(e) || locked || wrap.hidden) return; keys.add(k); path = []; e.preventDefault(); };
  const onUp = (e) => keys.delete(e.key.toLowerCase());
  const onBlur = () => keys.clear();
  addEventListener("keydown", onDown); addEventListener("keyup", onUp); addEventListener("blur", onBlur);
  function unbind() { removeEventListener("keydown", onDown); removeEventListener("keyup", onUp); removeEventListener("blur", onBlur); }
  function routeTo(gx, gy) {
    if (!free(gx,gy)) return null;
    const prev = new Map(), q = [[P.x,P.y]], k = (x,y) => x+","+y; prev.set(k(P.x,P.y), null);
    while (q.length) { const [x,y] = q.shift(); if (x===gx && y===gy) break;
      for (const [dx,dy] of Object.values(DIRS)) { const nx=x+dx, ny=y+dy; if (free(nx,ny) && !prev.has(k(nx,ny))) { prev.set(k(nx,ny),[x,y]); q.push([nx,ny]); } } }
    if (!prev.has(k(gx,gy))) return null;
    const out = []; let c = [gx,gy]; while (c && !(c[0]===P.x && c[1]===P.y)) { out.unshift(c); c = prev.get(k(c[0],c[1])); }
    return out;
  }
  cv.addEventListener("pointerdown", (e) => {
    if (locked || e.pointerType === "touch") return; // on phones you move with the pad under the map
    const r = cv.getBoundingClientRect();
    const gx = Math.floor((e.clientX-r.left)/r.width*W), gy = Math.floor((e.clientY-r.top)/r.height*H);
    if (MAP[gy]?.[gx] === 3) { goCave(); return; }
    const out = routeTo(gx, gy); if (out) path = out;
  });
  let caveAfterPath = false;
  function goCave() { // walk in front of the cave, then one step up (in, or bump into the sign)
    if (locked) return; const out = routeTo(11, 2); if (!out) return;
    path = out; caveAfterPath = true; if (!out.length) { path = [[11,1]]; caveAfterPath = false; }
  }
  pad.querySelectorAll("button").forEach((b) => {
    const k = { up:"arrowup", down:"arrowdown", left:"arrowleft", right:"arrowright" }[b.dataset.d];
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!locked) { keys.add(k); path = []; } });
    ["pointerup","pointerleave","pointercancel"].forEach((ev) => b.addEventListener(ev, () => keys.delete(k)));
  });

  if (cave) { setZone(""); zoneKey = "grotta"; Z = ZONES.grotta; MAP = buildMap("grotta"); renderBG(); P.x = 11; P.y = H-3; P.px = P.x*T; P.py = P.y*T; wrap.style.setProperty("--zone", Z.accent); setHud(); }
  else setZone("");
  requestAnimationFrame(frame);

  return {
    el: wrap,
    screen,
    setZone,
    lock() { locked = true; keys.clear(); path = []; clearSwarm(); },
    /** Flashes, circuits lighting up and the screen breaking into lines (about 1.4 s). */
    async intro() {
      locked = true; keys.clear(); path = []; clearSwarm(); scene = null;
      if (reduced()) return;
      const FW = fx.width, FH = fx.height;
      const traces = Array.from({ length: 18 }, (_, i) => {
        const side = i%4, x = side===0?0:side===1?FW:Math.random()*FW, y = side===2?0:side===3?FH:Math.random()*FH;
        return { x, y, dir: side===0?[1,0]:side===1?[-1,0]:side===2?[0,1]:[0,-1], seg: [], len: 0, turn: 6+Math.random()*20 };
      });
      await tween(1400, (p) => {
        const t = p*1400; fctx.clearRect(0,0,FW,FH);
        if (t < 420) { if (Math.floor(t/70)%2===0) { fctx.fillStyle="#fff"; fctx.fillRect(0,0,FW,FH); } }
        else if (t < 1050) {
          fctx.fillStyle="#000a"; fctx.fillRect(0,0,FW,FH);
          for (const tr of traces) {
            for (let s=0;s<3;s++) { tr.x+=tr.dir[0]*2; tr.y+=tr.dir[1]*2; tr.len+=2; tr.seg.push([tr.x,tr.y]);
              if (tr.len > tr.turn) { tr.len=0; tr.turn=8+Math.random()*24; const toC=[Math.sign(FW/2-tr.x),Math.sign(FH/2-tr.y)]; tr.dir = tr.dir[0]?[0,toC[1]||1]:[toC[0]||1,0]; } }
            fctx.fillStyle = Z.accent; for (const [x,y] of tr.seg) fctx.fillRect(x|0,y|0,2,2);
            fctx.fillStyle = "#fff"; fctx.fillRect((tr.x|0)-1,(tr.y|0)-1,4,4);
          }
        } else {
          const q = (t-1050)/350, bars = 14, bh = FH/bars;
          for (let i=0;i<bars;i++) { const w=FW*q, x=i%2?FW-w:0; fctx.fillStyle="#000"; fctx.fillRect(x,i*bh,w,bh+1); }
        }
      });
    },
    /** The capture scene for an encounter returned by the API. */
    /** Cave mode: whether the cave is open, and the sign shown when it is not. */
    setCave(state) { caveState = { ...caveState, ...state }; },
    goCave,
    showScene(enc, sub, legendary = false) {
      if (legendary) tries = 1;
      scene = { legendary, id: enc.id, t0: performance.now(), name: enc.species.name, level: enc.level, color: enc.species.color || "#a3e635", sub, bugVisible: true };
    },
    setTries(n) { tries = Math.max(0, Math.min(3, Number(n) || 0)); },
    /** Plays a throw; result is the API answer to the catch. */
    async throw(kind, result) {
      const st = scene; if (!st) return; st.kind = kind;
      const ex = 280, ey = 70;
      if (!reduced()) {
        await tween(520, (p) => { st.ballPos = { x: 110+(ex-110)*p, y: 150+(ey-150)*p-Math.sin(p*Math.PI)*90, rot: p*12 }; });
        st.flash = true; await wait(380); st.flash = false; st.bugVisible = false;
        await tween(260, (p) => { st.ballPos = { x: ex, y: ey+p*22, rot: 0 }; });
        const shakes = result.caught ? 3 : 1 + Math.floor(Math.random()*2);
        for (let i=0;i<shakes;i++) { await wait(240); await tween(300, (p) => { st.ballPos.rot = Math.sin(p*Math.PI*2)*.5; }); }
        await wait(250);
      }
      if (result.caught) { st.stars = performance.now(); return; }
      st.ballPos = null; st.bugVisible = true;
      if (result.status === "FLED") { st.runAway = performance.now(); await wait(700); st.bugVisible = false; }
    },
    /** Back to the map. */
    close(id) { if (id && scene?.id !== id) return; scene = null; locked = false; fctx.clearRect(0,0,fx.width,fx.height); },
    /** The swarm stays over the map (handy for a screenshot) until "Scaccia i bug". */
    swarm(message, onClear) {
      scene = null; locked = true; swarm = performance.now();
      const btn = h("button", { type: "button", class: "btn btn-primary", id: "swarm-clear", testid: "swarm-clear" }, "Scaccia i bug");
      swarmBox = h("div", { class: "huntmap-swarm", id: "swarm", testid: "swarm", role: "status" },
        h("p", { class: "huntmap-say", id: "swarm-message" }, message), btn);
      btn.addEventListener("click", () => { clearSwarm(); locked = false; onClear?.(); });
      screen.append(swarmBox); btn.focus({ preventScroll: true });
    },
  };
}
