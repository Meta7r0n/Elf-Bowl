/* Optional development tool. Rebuild the original clubhouse poster from the
 * actual game sprite functions. Run with @napi-rs/canvas installed/on NODE_PATH:
 *   node tools/render-keyart.cjs
 * The shipped WebP requires no runtime dependency or network.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
const window={};
const context=vm.createContext({window,document:{createElement:()=>createCanvas(1,1)},console,Math});
vm.runInContext(fs.readFileSync(path.join(root,'lodge.js'),'utf8'),context);
const source=fs.readFileSync(path.join(root,'graphics.js'),'utf8');
const key="return {draw, invalidate(){cacheKey='';layers=[];}};";
const poster=String.raw`
    function renderKeyArt(g,w,h) {
      const W=1200,H=1000;
      g.save();g.scale(w/W,h/H);g.lineCap='round';g.lineJoin='round';
      g.fillStyle=shade(g,0,0,0,H,[[0,'#122d38'],[.38,'#234a52'],[.68,'#557c79'],[1,'#d4e3d3']]);
      g.fillRect(0,0,W,H);
      // Aurora, scattered winter stars and a cold moon.
      for(let j=0;j<4;j++){
        g.beginPath();g.moveTo(-50,120+j*23);
        g.bezierCurveTo(245,46+j*48,481,292-j*10,812,100+j*32);
        g.quadraticCurveTo(1012,29+j*41,1250,91+j*27);
        g.lineTo(1250,151+j*35);
        g.bezierCurveTo(1010,99+j*34,853,162+j*22,710,220+j*19);
        g.bezierCurveTo(460,322+j*13,175,165+j*24,-50,213+j*8);g.closePath();
        g.fillStyle=['#96bd9240','#77ad9e26','#6c9f9320','#c9d8a017'][j];g.fill();
      }
      for(let i=0;i<74;i++){
        const x=(i*271+37)%W,y=(i*157+41)%400;
        ell(g,x,y,i%7===0?2.3:1.3,i%7===0?2.3:1.3,'#ebdfbc82');
      }
      ell(g,1030,195,79,79,'#f5dd9e15');ell(g,1030,195,61,61,'#f0d9a4');
      ell(g,1051,177,53,53,'#365e66');
      poly(g,[[-30,415],[179,218],[347,434],[540,263],[745,448],[1031,259],[1230,478],[1230,780],[-30,780]],'#2c555f');
      poly(g,[[92,340],[179,218],[271,337],[185,296],[155,322]],'#9bb9b2');
      poly(g,[[935,335],[1031,259],[1123,368],[1032,327],[1000,347]],'#b5ccc0');
      g.beginPath();g.moveTo(0,510);g.quadraticCurveTo(300,444,560,526);
      g.quadraticCurveTo(880,465,1200,532);g.lineTo(1200,1000);g.lineTo(0,1000);g.closePath();
      g.fillStyle='#aecac3';g.fill();
      for(let j=0;j<12;j++){
        const xx=j*111-38,yy=560+(j%3)*20;
        pine(g,xx,yy,100+(j%4)*29,true);
      }
      cabin(g,103,650,136,'#896850');
      cabin(g,1052,616,190,'#8a6a53');
      pine(g,74,785,297);pine(g,1130,747,272);
      // A broad maple lane and glowing lodge lights behind the cast.
      poly(g,[[108,1000],[563,590],[772,590],[1190,1000]],'#c89560','#775a43',4);
      for(let i=1;i<9;i++){
        const a=563+(772-563)*i/9,b=108+(1190-108)*i/9;
        line(g,[[a,590],[b,1000]],'#90684499',3);
      }
      // Original art from the game: a tired Santa and a gaggle of his own
      // ragged sprites. They are not recreated reference-game artwork.
      function actor(id,x,y,s,tilt,attitude){
        const col=TOYS[id%TOYS.length],pin={id,standing:true,fallAge:0,gag:attitude||null,wobblePhase:0};
        shadowAt(g,x,y,s,.40,.09,.24);
        g.save();g.translate(x,y);g.scale(s,s);g.rotate(tilt);
        arms(g,pin,45+id*7,col,false);
        g.drawImage(toyBody(id,false),-.44,-1.37,.88,1.43);
        face(g,pin,45+id*7,false);
        cap(g,col,(id%2===0?-.08:.09),0);
        g.restore();
      }
      // Large foreground portraits stay below the title's clear sky.
      santaPortrait(g,364,596,283,'frustrated');
      actor(3,848,858,278,.06,'dance');
      actor(2,1037,906,253,-.08,null);
      actor(1,583,999,305,-.09,'dance');
      actor(0,793,1035,344,.045,null);
      // Familiar polished-but-scuffed bowling ball, cropped like poster art.
      shadowAt(g,288,976,175,.86,.20,.28);
      ballImage(g,290,909,112,.68);
      for(let i=0;i<32;i++){
        const xx=(i*293+119)%W,yy=(i*167+79)%H;
        ell(g,xx,yy,2+(i%3),2+(i%3),'#f1ebd588');
      }
      // Print-like grain, deterministic and very light.
      for(let i=0;i<2700;i++){
        const xx=(i*563+47)%W,yy=(i*347+19)%H;
        g.fillStyle=i%2?'#192c3520':'#ffeaba16';g.fillRect(xx,yy,1+(i%3),1);
      }
      g.restore();
    }
    return {draw, invalidate(){cacheKey='';layers=[];}, renderKeyArt};
`;
if(!source.includes(key))throw Error('Renderer build hook was not found.');
vm.runInContext(source.replace(key,poster),context,{filename:'graphics.js'});
const canvas=createCanvas(1200,1000),g=canvas.getContext('2d');
const r=window.NorthPoleGraphics.createRenderer(g,{halfW:1.55,gutterW:.42,headPinZ:17,pitZ:20.6},{});
r.renderKeyArt(g,canvas.width,canvas.height);
const out=path.join(root,'assets','lodge-keyart.webp');
fs.writeFileSync(out,canvas.encodeSync('webp',86));
console.log('Rendered '+out+' ('+fs.statSync(out).size+' bytes)');
