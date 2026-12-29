// Servidor autoritativo: salas, mazmorra, combate. Los clientes solo envían entradas.
const http=require('http'),fs=require('fs'),os=require('os'),{WebSocketServer}=require('ws');
const W=960,H=576,DT=1/30,rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
// vida, velocidad, arma inicial, recarga de habilidad
const CLASSES=[[150,170,0,7],[90,180,2,8],[95,230,4,6],[110,190,5,10]];
// nombre, cuerpo a cuerpo, daño, cadencia, alcance
const WEAPONS=[['Martillo de brasas',1,30,.6,85],['Hojas gemelas',1,14,.25,70],['Báculo del vacío',0,19,.45,450],['Orbe errante',0,10,.16,340],['Arco de cuervo',0,26,.55,700],['Inyector',0,12,.28,500],['Cañón de ascuas',0,34,.85,420,1],['Guadaña lunar',1,34,.55,110],['Látigo de espinas',1,18,.34,145],['Trabuco de relojero',0,11,.7,280,0,5],['Lanza de tormenta',0,24,.5,600,0,1,1]];
const ITEMS=[['Colmillo','+20% daño',p=>p.dmg*=1.2],['Botas de niebla','+12% velocidad',p=>p.spd*=1.12],['Corazón férreo','+30 de vida',p=>{p.max+=30;p.hp+=30}],['Reloj roto','-18% recarga',p=>p.cdr*=.82],['Ojo de cuervo','+15% crítico',p=>p.crit+=.15],['Brasa viva','Tus golpes queman',p=>p.burn=1],['Escarcha','Tus golpes ralentizan',p=>p.chill=1],['Sanguijuela','Robas 1 de vida por golpe',p=>p.leech++],['Gatillo','+20% cadencia',p=>p.rate*=.83],['Prisma','+1 proyectil o más arco',p=>p.multi++],['Pólvora negra','Sinergia: los quemados explotan',p=>p.boom=1],['Corona maldita','MALDITO: +50% daño, -30 de vida',p=>{p.dmg*=1.5;p.max-=30;p.hp=Math.max(1,Math.min(p.hp,p.max))}],['Corazón del eclipse','LEGENDARIA: +60 vida y robo',p=>{p.max+=60;p.hp+=60;p.leech+=2}],['Aguja glacial','Sinergia: +50% a ralentizados',p=>p.shatter=1]];
// vida, velocidad, radio, conducta
const ENEMIES=[[40,85,14,'chase'],[30,55,13,'shoot'],[65,60,17,'charge'],[55,40,16,'spread'],[60,70,18,'split'],[35,120,12,'orbit'],[28,135,12,'bomb'],[70,35,17,'summon'],[18,130,8,'chase']];
let eid=0;const rooms=new Map(),send=(ws,m)=>ws.readyState===1&&ws.send(JSON.stringify(m));
let link=null;const PORT=+process.env.PORT||3000;
const lan=()=>'http://'+(Object.values(os.networkInterfaces()).flat().find(i=>i.family==='IPv4'&&!i.internal)?.address||'localhost')+':'+PORT;
let linkMsg='';const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const say=m=>{linkMsg=m;console.log(m);rooms.forEach(g=>g.state==='lobby'&&lobby(g));};
const probe=url=>new Promise(r=>{const q=require('https').get(url,s=>{s.resume();r(s.statusCode===200)}).on('error',()=>r(false));q.setTimeout(6000,()=>q.destroy(new Error('t')));});
async function attempt(cmd,args,re){
  const c=require('child_process').spawn(cmd,args,{stdio:['ignore','pipe','pipe']});let url=null,dead=false,ok=false;
  const read=d=>{const m=String(d).match(re);if(m){url=m[0];if(ok)link=url;}};
  c.stdout.on('data',read);c.stderr.on('data',read);c.on('error',()=>dead=true);
  c.on('exit',()=>{dead=true;if(ok){link=null;say('El enlace se ha cortado, creando otro…');setTimeout(online,3000);}});
  process.once('exit',()=>c.kill());
  for(let i=0;i<30&&!url&&!dead;i++)await sleep(1000);
  for(let i=0;i<6&&url&&!dead;i++){await sleep(4000);if(await probe(url)){ok=true;link=url;say('Enlace comprobado: '+url);return true;}}
  c.kill();return false;}
async function online(){
  say('Creando enlace de internet (puede tardar un minuto)…');
  if(await attempt('ssh',['-T','-o','BatchMode=yes','-o','StrictHostKeyChecking=accept-new','-o','ServerAliveInterval=30','-o','ExitOnForwardFailure=yes','-R','80:localhost:'+PORT,'nokey@localhost.run'],/https:\/\/[a-z0-9-]+\.lhr\.life/))return;
  say('Probando otro servicio…');
  try{const {bin,install}=require('cloudflared');if(!fs.existsSync(bin))await install(bin);
    if(await attempt(bin,['tunnel','--no-autoupdate','--protocol','http2','--url','http://localhost:'+PORT],/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/))return;
  }catch(e){console.log(e.message)}
  say('No se pudo crear el enlace de internet. Usad Tailscale o la misma wifi.');}
const all=(g,m)=>g.players.forEach(p=>send(p.ws,m));
const lobby=g=>g.players.forEach(p=>send(p.ws,{t:'lobby',code:g.code,you:p.id,diff:g.diff,url:link,st:linkMsg,lan:lan(),host:g.players[0].id,list:g.players.map(q=>({id:q.id,name:q.name,cls:q.cls}))}));

function dungeon(g){
  const cells={'0,0':{type:'inicio',clear:true,x:0,y:0}},list=[cells['0,0']];
  while(list.length<12){const c=pick(list),[dx,dy]=pick([[1,0],[-1,0],[0,1],[0,-1]]),k=(c.x+dx)+','+(c.y+dy);
    if(!cells[k])list.push(cells[k]={type:'combate',x:c.x+dx,y:c.y+dy});}
  const far=list.slice(1).sort((a,b)=>Math.abs(b.x)+Math.abs(b.y)-Math.abs(a.x)-Math.abs(a.y));
  far[0].type='jefe';far[1].type='tesoro';far[2].type='santuario';far[3].type='tienda';far[4].type='runas';far[5].type='forja';far[6].type='prisionero';
  for(const c of list.filter(c=>c.type!=='jefe').sort(()=>Math.random()-.5)){const d=[[1,0],[-1,0],[0,1],[0,-1]].find(([x,y])=>!cells[(c.x+x)+','+(c.y+y)]);
    if(d){cells[(c.x+d[0])+','+(c.y+d[1])]={type:'secreta',hidden:true,x:c.x+d[0],y:c.y+d[1]};break;}}
  g.cells=cells;enter(g,cells['0,0']);
}
function spawn(g,type,x,y){const [hp,spd,r,ai]=ENEMIES[type],m=1.5*(1+.35*g.floor)*(.6+.4*g.players.length)*(1+g.diff*.5);
  g.enemies.push({id:++eid,type,x,y,r,ai,spd,hp:hp*m,max:hp*m,t:rnd(1,2.5),stun:.8,slow:0,burn:0,dash:0,a:0,phase:1});}
function enter(g,c,from){
  g.room=c;g.loot=[];g.nodes=c.done?[]:Array.from({length:Math.random()*4|0},()=>({x:rnd(100,860)|0,y:rnd(90,490)|0,m:pick(['hierba','seta','mineral'])}));c.done=1;g.enemies=[];g.shots=[];g.traps=[];g.meteors=[];g.evn='';g.dc=.6;
  g.players.forEach((p,i)=>{p.x=from?W/2-from[0]*(W/2-110)+(i%2)*30-15:W/2+i*40-60;p.y=from?H/2-from[1]*(H/2-110)+(i>>1)*30-15:H/2;p.inv=1;});
  if(c.clear)return;
  if(c.type==='combate'){for(let i=0;i<5+g.floor*2+g.players.length;i++)spawn(g,Math.random()*Math.min(8,4+g.floor*2)|0,rnd(150,W-150),rnd(120,H-120));
    if(Math.random()<.8){const e=g.enemies[0];e.elite=1;e.hp=e.max*=3;e.r*=1.4;}
    if(Math.random()<.4){g.evn=pick(['Lluvia de meteoros','Niebla espesa','Luna de sangre','Emboscada']);g.wave=1;g.mt=1;if(g.evn==='Luna de sangre')g.enemies.forEach(e=>e.spd*=1.35);}}
  else if(c.type==='jefe'){const hp=(1500+900*g.floor)*(.5+.5*g.players.length)*(1+g.diff*.5);
    g.enemies.push({id:++eid,type:9+g.floor,x:W/2,y:H/3,r:42,ai:'boss',spd:55+g.floor*10,hp,max:hp,t:2,stun:0,slow:0,burn:0,dash:0,a:0,phase:1});g.ev.push('jefe');}
  else{c.clear=true;
    if(c.type==='tesoro'){offer(g);g.ev.push('cofre');}
    else if(c.type==='tienda'){offer(g,true);g.msg='La mercader Nix abre su puesto';}
    else if(c.type==='secreta'){g.players.forEach(p=>p.gold+=40);offer(g);g.msg='Tesoro oculto: +40 de oro';}
    else if(c.type==='forja')g.msg='Orrin: «Trae oro y te afilo el arma»';
    else if(c.type==='prisionero')g.msg='Teo: «¡Eh! ¡Sacadme de aquí!»';
    else if(c.type==='runas'){g.runes=[0,0];g.msg='Encended las dos runas a la vez';}
    else{const good=Math.random()<.6;g.players.forEach(p=>p.hp=good?p.max:Math.max(1,p.hp-25));g.msg=good?'El santuario os restaura':'El santuario exige sangre';if(!good)offer(g);}}
}
function offer(g,shop,who=g.players){who.forEach(p=>{
  const o=[...ITEMS.keys()].sort(()=>Math.random()-.5).slice(0,2).map(i=>({i,n:ITEMS[i][0],d:ITEMS[i][1]}));
  const w=pick([...WEAPONS.keys()].filter(i=>i!==p.weapon));o.push({w,n:WEAPONS[w][0],d:'Cambia tu arma'});
  if(shop){o.forEach(x=>x.price=25);o.push({skip:1,n:'No comprar',d:'Guarda tu oro'});}p.offers.push(o);if(p.offers.length===1)sendOffer(p);});}
const clean=m=>{const n=(v,t)=>Math.max(0,Math.min(t,v|0));return{vida:n(m?.vida,5),fuerza:n(m?.fuerza,5),celeridad:n(m?.celeridad,3),impetu:n(m?.impetu,3),fortuna:n(m?.fortuna,3),talentos:[0,1,2,3].map(i=>!!m?.talentos?.[i]),montura:[1,2].includes(m?.montura)?m.montura:0,arma:Number.isInteger(m?.arma)&&WEAPONS[m.arma]?m.arma:-1};};
function perks(p){const m=p.meta,t=m.talentos[p.cls];p.cdr=(1-m.celeridad*.05)*(t&&p.cls===1?.75:1);p.ug=1+m.impetu*.15;p.gold=m.fortuna*10;p.n=p.idle=p.ch=p.riding=p.mcd=0;p.mo=m.montura;p.rs=t&&p.cls===3?2:1;
  if(m.arma>=0)p.weapon=m.arma;if(t&&p.cls===0){p.max+=30;p.hp+=30;}if(t&&p.cls===2)p.crit+=.2;}
function equip(p){const [hp,spd,wp]=CLASSES[p.cls],m=p.meta;
    Object.assign(p,{hp:hp+m.vida*10,max:hp+m.vida*10,spd,weapon:wp,dmg:1+m.fuerza*.05,cdr:1,rate:1,crit:.08,burn:0,chill:0,leech:0,multi:0,boom:0,shatter:0,cd:0,skill:0,dash:0,dcd:0,inv:0,rev:0,acd:0,ult:0,gold:0,dealt:0,revs:0,down:false,items:[],offers:[]});perks(p);}
function start(g){g.state='game';g.floor=0;g.kills=0;g.ev=[];g.msg='';g.loot=[];g.players.forEach(equip);g.bag={hierba:0,seta:0,mineral:0,esencia:0};g.players.forEach(p=>{if(p.hand!=null){BUFF[p.hand](p);p.items.push(D.PROD[p.hand][0]);p.hand=null;}});
  dungeon(g);all(g,{t:'start'});}
function hit(g,p,e,d,isBoom){
  if(e.hp<=0)return;const c=Math.random()<p.crit;d*=p.dmg*(c?2:1)*(p.shatter&&e.slow>0?1.5:1);
  if(e.slow>0&&e.by&&e.by!==p.id){d*=1.6;e.slow=0;p.ult+=8;g.ev.push(['combo',e.x|0,e.y|0]);}
  p.dealt+=Math.min(d,e.hp);p.ult=Math.min(100,p.ult+d*.12*p.ug);e.flash=.1;if(e.ai!=='boss'){const k=ang(p,e);e.x+=Math.cos(k)*7;e.y+=Math.sin(k)*7;}
  e.hp-=d;if(p.burn)e.burn=3;if(p.chill){e.slow=2;e.by=p.id;}p.hp=Math.min(p.max,p.hp+p.leech);g.ev.push([c?'crit':'hit',e.x|0,e.y|0,Math.round(d)]);
  if(e.hp<=0){g.kills++;g.ev.push(['muerte',e.x|0,e.y|0]);drop(g,e);if(e.elite||Math.random()<.15)g.loot.push({x:e.x,y:e.y});
    if(e.ai==='split')for(let i=-1;i<2;i+=2)spawn(g,8,e.x+i*20,e.y);
    if(p.boom&&e.burn>0&&!isBoom)g.enemies.forEach(o=>dist(o,e)<90&&hit(g,p,o,25,true));}
}
const hurt=(g,p,d)=>{if(p.down||p.inv>0)return;p.hp-=d*(1+g.diff*.3)*(p.riding&&p.mo===1?.7:1);p.inv=.45;if(p.riding&&--p.mhp<=0){p.riding=0;p.mcd=10;}g.ev.push(['daño',p.x|0,p.y|0]);if(p.hp<=0){p.hp=0;p.down=true;p.rev=0;}};
const fire=(g,x,y,a,v,d,owner,life,boom)=>g.shots.push({boom,x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,d,owner,life});
function ability(g,p){g.ev.push(['habilidad',p.x|0,p.y|0]);
  if(p.cls===0)g.enemies.forEach(e=>{if(dist(p,e)<150){if(e.ai!=='boss')e.stun=1.8;hit(g,p,e,35);}});
  if(p.cls===1)g.enemies.forEach(e=>{if(dist(p,e)<230){hit(g,p,e,28);e.slow=4;e.by=p.id;}});
  if(p.cls===2)g.traps.push({x:p.x,y:p.y,o:p});
  if(p.cls===3)g.players.forEach(q=>{if(dist(p,q)<200){if(q.down){q.down=false;q.hp=q.max*.3;}else q.hp=Math.min(q.max,q.hp+45);q.inv=1;}});}
function ultimate(g,p){g.ev.push(['ulti',p.x|0,p.y|0]);
  if(p.cls===0){p.inv=4;g.enemies.forEach(e=>{if(dist(p,e)<260){if(e.ai!=='boss')e.stun=2.5;hit(g,p,e,150);}});}
  if(p.cls===1)g.enemies.forEach(e=>{hit(g,p,e,90);e.slow=5;e.by=p.id;});
  if(p.cls===2)for(let k=0;k<28;k++)fire(g,p.x,p.y,k*6.283/28,600,40,p,1.2);
  if(p.cls===3)g.players.forEach(q=>{if(!q.off){q.down=false;q.hp=q.max;q.inv=3;}});
  p.ult=0;}
function talk(g,p){const c=g.room;
  if(c.type==='tienda'&&!p.offers.length)offer(g,true,[p]);
  if(c.type==='forja'){if(p.gold>=30){p.gold-=30;p.dmg*=1.15;g.msg='Orrin templa el arma de '+p.name+': +15% de daño';}else g.msg='Orrin: «Vuelve con 30 de oro»';}
  if(c.type==='santuario'){c.seen??={};if(!c.seen[p.id]){c.seen[p.id]=1;p.hp=Math.min(p.max,p.hp+30);}g.msg=['Vela: «El sol no murió. Lo enterraron»','Vela: «Escuchad los engranajes antes de entrar»','Vela: «Nadie baja solo dos veces»'][g.floor];}
  if(c.type==='prisionero'&&!c.freed){c.freed=true;offer(g);g.msg='Teo: «Libre al fin. Tomad, os lo habéis ganado»';}}
const DIRS=[[1,0],[-1,0],[0,1],[0,-1]],SPEED=[1.45,1.2,1.3];
const CARDS=[['El Sol','Vida al máximo',p=>p.hp=p.max],['La Fuerza','+20% de daño',p=>p.dmg*=1.2],['La Estrella','+30 de vida máxima',p=>{p.max+=30;p.hp+=30}],['La Rueda','+60 de oro',p=>p.gold+=60],['La Luna','+12% de crítico',p=>p.crit+=.12],['La Torre','Pierdes 35 de vida',p=>p.hp=Math.max(1,p.hp-35)]];
const sendOffer=p=>{const o=p.offers[0];send(p.ws,{t:'offer',o,sw:o.sw,st:o.st});};
function shuffleTime(g){g.players.forEach(p=>{if(p.off)return;const deck=[...[0,1,2,3,4].sort(()=>Math.random()-.5).slice(0,3),5].sort(()=>Math.random()-.5),st=deck.map(i=>CARDS[i][0]);
  const sw=Array.from({length:8},()=>{const x=Math.random()*4|0,y=(x+1+(Math.random()*3|0))%4;[deck[x],deck[y]]=[deck[y],deck[x]];return[x,y]});
  const o=deck.map(i=>({card:i,n:CARDS[i][0],d:CARDS[i][1]}));o.st=st;o.sw=sw;p.offers.push(o);if(p.offers.length===1)sendOffer(p);});}
function take(g,p,i){const o=p.offers?.[0]?.[i];if(!o)return;
  if(o.price>p.gold){g.msg=p.name+' no tiene oro suficiente';return sendOffer(p);}p.gold-=o.price||0;p.offers.shift();
  if(o.card!=null){CARDS[o.card][2](p);g.msg=p.name+' saca '+o.n+': '+o.d;}else if(o.skip){}else if(o.w!=null)p.weapon=o.w;else{ITEMS[o.i][2](p);p.items.push(o.n);}
  if(p.offers[0])sendOffer(p);}
const crackDir=g=>DIRS.find(([x,y])=>g.cells[(g.room.x+x)+','+(g.room.y+y)]?.hidden);
function crack(g,p){const k=crackDir(g);if(!k||Math.hypot(p.x-(W/2+k[0]*(W/2-30)),p.y-(H/2+k[1]*(H/2-30)))>90)return;
  const n=g.cells[(g.room.x+k[0])+','+(g.room.y+k[1])];n.hp=(n.hp??3)-1;g.ev.push(['hit',p.x|0,p.y|0]);if(n.hp<=0){n.hidden=false;g.msg='¡Una sala secreta!';g.ev.push('cofre');}}
const MARKET=require('./shop'),{D}=require('./public/data');
const BUFF=[p=>{p.max+=30;p.hp+=30},p=>p.burn=1,p=>p.ult=100,p=>p.dmg*=1.25,p=>{p.max+=60;p.hp+=60},p=>p.leech++,p=>p.dmg*=1.5,p=>p.rate*=.82,p=>p.crit+=.2,p=>p.chill=1];
function load(v){const s=MARKET.newShop();if(!v)return s;const n=(x,d,max)=>Number.isFinite(x)?Math.max(0,Math.min(max,x)):d,ok=i=>Number.isInteger(i)&&!!D.PROD[i];
  s.coins=n(v.coins,60,1e6);s.rep=n(v.rep,10,60);s.day=n(v.day,1,999)||1;for(const k in s.mats)s.mats[k]=n(v.mats?.[k],s.mats[k],999);if(Array.isArray(v.store))s.store=v.store.filter(ok).slice(0,200);
  s.up=s.up.map((_,i)=>v.up?.[i]?1:0);s.shelf.forEach((h,i)=>{if(ok(v.shelf?.[i]?.item))h.item=v.shelf[i].item;});return s;}
function market(g){const on=g.players.filter(p=>!p.off);if(!on.length)return;
  for(const p of on){const i={...p.in};p.in.use=p.in.ult=0;const x=Math.sign(+i.mx||0),y=Math.sign(+i.my||0),l=Math.hypot(x,y)||1;p.x=Math.max(30,Math.min(930,p.x+x/l*200*DT));p.y=Math.max(60,Math.min(540,p.y+y/l*200*DT));
    if(!i.use&&!i.ult)continue;if(i.use&&MARKET.station(g.shop,p)?.k==='exit'){if(on.every(o=>MARKET.station(g.shop,o)?.k==='exit'))return start(g);g.msg='Reuníos todos en la puerta de expedición';}else MARKET.interact(g,p,i.use?'e':'r');}
  MARKET.tickShop(g,DT);if(g.msg2){g.msg=g.msg2;g.msg2='';}
  all(g,{t:'shop',clear:true,msg:g.msg,shop:g.shop,clients:g.clients,p:on.map(p=>({id:p.id,n:p.name,c:p.cls,x:p.x|0,y:p.y|0,hand:p.hand}))});}
function drop(g,e){if(Math.random()<.3)g.bag[pick(['hierba','seta','mineral'])]++;if(e.elite||e.ai==='boss')g.bag.esencia++;}
function deposit(g,win,safe){const S=g.shop,all=win||safe;for(const k in g.bag)S.mats[k]+=all?g.bag[k]:g.bag[k]>>1;if(win)S.store.push(6);S.coins+=g.players.reduce((a,p)=>a+(p.gold|0),0)>>(all?0:1);
  g.clients=[];g.next=4;g.players.forEach((p,i)=>{p.x=820+i*25;p.y=165;p.hand=null;p.in={};});g.msg=win?'¡Reliquia en el almacén!':safe?'Botín a salvo':'Se pierde la mitad del botín';}
function tick(g){
  const who=g.players.filter(p=>!p.off&&p.offers.length);g.hold=who.map(p=>p.name).join(', ');g.dc-=DT;
  if(who.length){g.wait=(g.wait||0)+DT;if(g.wait<30)return;who.forEach(p=>take(g,p,Math.max(0,p.offers[0].findIndex(o=>o.skip))));}g.wait=0;
  const alive=g.players.filter(p=>!p.down&&!p.off);
  for(const p of g.players){const i={...p.in};p.in.dash=p.in.skill=p.in.alt=p.in.ult=p.in.use=p.in.mount=0;if(p.off)continue;p.acd-=DT;p.inv-=DT;p.cd-=DT;p.skill-=DT;p.dcd-=DT;p.dash-=DT;
    if(p.down){const near=alive.some(q=>dist(p,q)<50);p.rev=near?p.rev+DT*Math.max(...alive.filter(q=>dist(p,q)<50).map(q=>q.rs)):0;if(p.rev>2.5){alive.find(q=>dist(p,q)<50).revs++;p.down=false;p.hp=p.max*.4;p.inv=2;}continue;}
    let mx=Math.sign(+i.mx||0),my=Math.sign(+i.my||0),l=Math.hypot(mx,my)||1;const a=p.a=+i.a||0;
    if(i.use&&Math.hypot(p.x-W/2,p.y-200)<80)talk(g,p);
    p.mcd-=DT;if(i.mount&&p.mcd<=0){p.riding^=1;p.mhp=3;p.mcd=1;}
    if(i.dash&&p.dcd<=0){p.dash=.18;p.inv=Math.max(p.inv,.35);p.dcd=1.1*p.cdr*(p.riding&&p.mo===2?.45:1);g.ev.push('esquiva');}
    const s=p.spd*(p.dash>0?3.2:1)*(p.riding?SPEED[p.mo]:1)*DT;p.x=Math.max(30,Math.min(W-30,p.x+mx/l*s));p.y=Math.max(30,Math.min(H-30,p.y+my/l*s));
    if(i.skill&&p.skill<=0){p.skill=CLASSES[p.cls][3]*p.cdr;ability(g,p);}
    if(i.ult&&p.ult>=100)ultimate(g,p);
    if(i.alt&&p.acd<=0){p.acd=4*p.cdr;const [,melee,d,,range]=WEAPONS[p.weapon];g.ev.push(['especial',p.x|0,p.y|0]);
      if(melee)g.enemies.forEach(e=>{if(dist(p,e)<range*1.6+e.r)hit(g,p,e,d*2);});
      else for(let k=-3;k<=3;k++)fire(g,p.x,p.y,a+k*.17,560,d,p,range/520);}
    p.idle+=DT;if(p.idle>1)p.n=0;
    if(i.c)p.ch=Math.min(1,p.ch+DT);else{if(p.ch>=1){const [,melee,d,,range]=WEAPONS[p.weapon];g.ev.push(['especial',p.x|0,p.y|0]);
      if(melee)g.enemies.forEach(e=>{if(dist(p,e)<range*1.8+e.r)hit(g,p,e,d*3.5);});else fire(g,p.x,p.y,a,700,d*3.5,p,1,1);}p.ch=0;}
    if(i.fire&&!i.c&&p.cd<=0){const [,melee,d0,cd,range,boom,count=1,pierce]=WEAPONS[p.weapon],d=p.n===2?d0*1.8:d0;if(p.n===2)g.ev.push(['remate',p.x|0,p.y|0]);p.n=(p.n+1)%3;p.idle=0;p.cd=cd*p.rate;crack(g,p);g.ev.push([melee?'tajo':'disparo',p.x|0,p.y|0,+a.toFixed(2)]);
      if(melee)g.enemies.forEach(e=>{const df=Math.atan2(Math.sin(ang(p,e)-a),Math.cos(ang(p,e)-a));if(dist(p,e)<range+e.r&&Math.abs(df)<1.1+p.multi*.3)hit(g,p,e,d);});
      else for(let k=0;k<p.multi+count;k++){fire(g,p.x,p.y,a+(k-(p.multi+count-1)/2)*.16,520,d,p,range/520,boom);if(pierce)g.shots.at(-1).seen=new Set();}}}
  for(const e of g.enemies){e.t-=DT;e.flash-=DT;e.stun-=DT;e.slow-=DT;
    if(e.burn>0){e.burn-=DT;e.hp-=8*DT;if(e.hp<=0){g.kills++;g.ev.push(['muerte',e.x|0,e.y|0]);}}
    if(e.stun>0||!alive.length)continue;
    const p=alive.reduce((b,q)=>dist(e,q)<dist(e,b)?q:b),a=ang(e,p),d=dist(e,p),k=e.slow>0?.45:1;let dir=a,v=e.spd;
    if(['shoot','spread','summon'].includes(e.ai)&&d<220)dir=a+Math.PI;
    if(e.ai==='orbit'&&d<150)dir=a+1.5;
    if(e.dash>0){e.dash-=DT;dir=e.a;v=420;}else if(e.ai==='charge'&&e.t<.6)v=0;
    e.x=Math.max(30,Math.min(W-30,e.x+Math.cos(dir)*v*k*DT));e.y=Math.max(30,Math.min(H-30,e.y+Math.sin(dir)*v*k*DT));
    const shoot=(ag,sp=220)=>fire(g,e.x,e.y,ag,sp,16+g.floor*4,null,5),ring=(n,o=0)=>{for(let j=0;j<n;j++)shoot(o+j*6.283/n,170)};
    if(e.t<=0){e.t=rnd(1.1,2);
      if(e.ai==='shoot'||e.ai==='orbit')shoot(a);
      if(e.ai==='spread')[-.3,0,.3].forEach(o=>shoot(a+o));
      if(e.ai==='charge'){e.dash=.5;e.a=a;}
      if(e.ai==='summon'&&g.enemies.length<14)spawn(g,8,e.x,e.y+25);
      if(e.ai==='boss'){const f=e.phase;
        if(e.type===9){Math.random()<.5?(e.dash=.7,e.a=a):ring(10+f*4);}
        if(e.type===10){for(let j=-f-1;j<=f+1;j++)shoot(a+j*.18,260);if(g.enemies.length<4+f)spawn(g,5,e.x,e.y);}
        if(e.type===11){e.a+=.4;ring(12+f*4,e.a);e.t=1.4-f*.25;}}}
    if(e.ai==='boss'&&e.phase===1&&e.hp<e.max/2){e.phase=2;e.spd*=1.4;g.ev.push('jefe');}
    if(d<e.r+13){hurt(g,p,e.ai==='bomb'?45:20+g.floor*5);if(e.ai==='bomb'){e.hp=0;g.ev.push(['muerte',e.x|0,e.y|0]);}}}
  g.shots=g.shots.filter(s=>{s.x+=s.vx*DT;s.y+=s.vy*DT;s.life-=DT;
    if(s.owner){const e=g.enemies.find(e=>e.hp>0&&!s.seen?.has(e.id)&&dist(s,e)<e.r+5);if(e){hit(g,s.owner,e,s.d);if(s.boom){g.enemies.forEach(o=>o!==e&&dist(o,e)<80&&hit(g,s.owner,o,s.d*.6));g.ev.push(['especial',e.x|0,e.y|0]);}if(!s.seen)return false;s.seen.add(e.id);}}
    else{const p=alive.find(p=>dist(s,p)<15);if(p&&p.inv<=0){hurt(g,p,s.d);return false;}}
    return s.life>0&&s.x>0&&s.x<W&&s.y>0&&s.y<H;});
  g.traps=g.traps.filter(t=>{if(!g.enemies.some(e=>dist(t,e)<e.r+20))return true;g.enemies.forEach(e=>{if(dist(t,e)<100){hit(g,t.o,e,60);e.slow=3;e.by=t.o.id;}});g.ev.push(['habilidad',t.x|0,t.y|0]);return false;});
  g.enemies.forEach(e=>e.hp<=0&&g.players.forEach(p=>p.gold+=(e.elite?10:3)*(g.evn==='Luna de sangre'?2:1)));
  g.enemies=g.enemies.filter(e=>e.hp>0);
  g.nodes=g.nodes.filter(n=>{if(!alive.some(p=>dist(p,n)<28))return true;g.bag[n.m]+=2;g.ev.push('cura');return false;});
  g.loot=g.loot.filter(h=>{const p=alive.find(p=>p.hp<p.max&&dist(p,h)<24);if(p){p.hp=Math.min(p.max,p.hp+20);g.ev.push('cura');}return !p;});
  if(g.room.type==='runas'&&!g.room.solved){const solo=g.players.filter(p=>!p.off).length<2;
    g.runes=g.runes.map((t,i)=>alive.some(p=>Math.hypot(p.x-(i?760:200),p.y-288)<34)?(solo?4:.15):t-DT);
    if(g.runes.every(t=>t>0)){g.room.solved=true;offer(g);g.msg='Las runas ceden';g.ev.push('cofre');}}
  const c=g.room;
  if(g.evn==='Lluvia de meteoros'&&!c.clear&&(g.mt-=DT)<=0&&alive.length){g.mt=.7;const p=pick(alive);g.meteors.push({x:p.x,y:p.y,t:1});}
  g.meteors=g.meteors.filter(m=>{if((m.t-=DT)>0)return true;alive.forEach(p=>dist(p,m)<55&&hurt(g,p,28));g.ev.push(['especial',m.x|0,m.y|0]);return false;});
  if(g.evn==='Emboscada'&&g.wave&&!c.clear&&!g.enemies.length){g.wave=0;for(let i=0;i<5;i++)spawn(g,Math.random()*8|0,rnd(150,W-150),rnd(120,H-120));g.msg='¡Emboscada!';}
  if(!c.clear&&!g.enemies.length){c.clear=true;g.shots=[];
    if(c.type==='jefe'){offer(g);if(g.floor===2)return end(g,true);g.floor++;g.msg='Descendéis a otro bioma';dungeon(g);}
    else{const r=Math.random();if(r<.4)shuffleTime(g);else if(r<.6)offer(g);}}
  if(g.players.some(p=>!p.off)&&g.players.every(p=>p.down||p.off))return end(g,false);
  if(g.room.clear)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=g.cells[(g.room.x+dx)+','+(g.room.y+dy)];
    if(n&&!n.hidden&&g.dc<=0&&alive.some(p=>Math.hypot(p.x-(W/2+dx*(W/2-30)),p.y-(H/2+dy*(H/2-30)))<30)){g.msg='';enter(g,n,[dx,dy]);break;}}
}
function end(g,win,safe){g.state='shop';deposit(g,win,safe);all(g,{t:'end',safe,stats:g.players.map(p=>[p.name,Math.round(p.dealt),p.revs]),win,kills:g.kills,essence:Math.round((Math.ceil(g.kills/5)+g.floor*10+(win?30:0))*(1+g.diff*.5)),bosses:g.floor+(win?1:0)});g.players=g.players.filter(p=>!p.off);lobby(g);}
function snapshot(g){const r=g.room;return{t:'s',bag:g.bag,nodes:g.nodes,floor:g.floor,msg:g.msg,type:r.type,clear:!!r.clear,
  doors:[[1,0],[-1,0],[0,1],[0,-1]].filter(([x,y])=>{const n=g.cells[(r.x+x)+','+(r.y+y)];return n&&!n.hidden}),cr:crackDir(g)||0,evn:g.evn,hold:g.hold,met:g.meteors.map(m=>[m.x|0,m.y|0,m.t]),
  map:Object.values(g.cells).filter(c=>!c.hidden).map(c=>[c.x,c.y,c.type,c===r?1:0]),
  p:g.players.map(p=>({id:p.id,n:p.name,c:p.cls,x:p.x|0,y:p.y|0,hp:Math.ceil(p.hp),max:p.max|0,down:p.down,rev:p.rev,inv:p.inv>0,cd:Math.max(0,p.skill),s:p.spd*(p.riding?SPEED[p.mo]:1),m:p.riding?p.mo:-1,a:p.a||0,wi:p.weapon,sw:Math.max(0,p.cd),ch:p.ch,ult:p.ult|0,gold:p.gold,acd:Math.max(0,p.acd),w:WEAPONS[p.weapon][0],items:p.items})),
  e:g.enemies.map(e=>[e.type,e.x|0,e.y|0,e.hp/e.max,e.r,e.slow>0?1:e.burn>0?2:e.elite?3:0,(e.ai==='charge'&&e.t<.6)||(e.ai==='boss'&&e.t<.5)?1:0,e.id,e.flash>0?1:0]),h:g.loot.map(h=>[h.x|0,h.y|0]),
  b:g.shots.map(s=>[s.x|0,s.y|0,s.owner?1:0,s.vx|0,s.vy|0]),ru:g.room.type==='runas'?g.runes.map(t=>g.room.solved||t>0?1:0):0,tr:g.traps.map(t=>[t.x|0,t.y|0]),ev:g.ev.splice(0)};}
setInterval(()=>rooms.forEach(g=>{if(g.state==='shop'){try{market(g)}catch(e){console.error(e)}}
  else if(g.state==='game'){try{tick(g);if(g.state==='game')all(g,snapshot(g));}catch(e){console.error(e);}}}),1000*DT);
const server=http.createServer((q,r)=>{const f=['/data.js','/shop-view.js'].find(f=>q.url===f)||'/index.html';fs.readFile(__dirname+'/public'+f,(e,d)=>{r.writeHead(e?500:200,{'content-type':(f.endsWith('js')?'text/javascript':'text/html')+'; charset=utf-8'});r.end(d);})});
let nextId=1;
const wss=new WebSocketServer({server,maxPayload:32768});setInterval(()=>wss.clients.forEach(c=>{if(c.dead)return c.terminate();c.dead=1;c.ping();}),10000);
wss.on('connection',ws=>{let g,p;ws.on('pong',()=>ws.dead=0);
  ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m)return;
    if((m.t==='create'||m.t==='join')&&!g){
      let code=String(m.code||'').toUpperCase();
      if(m.t==='create'){do code=Math.random().toString(36).slice(2,7).toUpperCase();while(rooms.has(code));rooms.set(code,{code,players:[],state:'lobby',diff:0,saved:m.save});}
      const r=rooms.get(code);if(!r||r.players.length>3)return send(ws,{t:'err',m:'La sala no existe o está llena'});
      const n=v=>Math.max(0,Math.min(5,v|0));g=r;
      p={ws,id:nextId++,name:String(m.name||'Errante').slice(0,12),cls:(m.cls|0)&3,meta:clean(m.meta),in:{}};g.players.push(p);p.token=require('crypto').randomUUID();send(ws,{t:'token',code:g.code,token:p.token});lobby(g);if(g.state==='game'){equip(p);p.x=W/2;p.y=H/2;p.inv=3;send(ws,{t:'start'});g.msg=p.name+' se une a la expedición';}else if(g.state==='shop'){p.x=480;p.y=330;p.hand=null;send(ws,{t:'start'});}}
    else if(m.t==='back'&&!g){const r=rooms.get(String(m.code)),q=r?.players.find(q=>q.token===m.token);
      if(!q)return send(ws,{t:'err',m:'La sesión anterior ha caducado'});
      const old=q.ws;g=r;p=q;p.ws=ws;p.off=0;p.in={};if(old!==ws)old.terminate();lobby(g);if(g.state==='game'){send(ws,{t:'start'});if(p.offers[0])sendOffer(p);}else if(g.state==='shop')send(ws,{t:'start'});}
    else if(!g)return;
    else if(m.t==='ping'&&g.state==='game'&&!(Date.now()-p.lp<500)){p.lp=Date.now();g.ev.push(['ping',m.x|0,m.y|0,p.name]);}
    else if(m.t==='cls'&&g.state==='lobby'){p.cls=(m.cls|0)&3;lobby(g);}
    else if(m.t==='start'&&g.state==='lobby'&&p===g.players[0]){g.state='shop';g.shop=load(g.saved);g.clients=[];g.next=4;g.nid=0;g.msg='¡Abrimos la tienda!';g.players.forEach((q,i)=>{q.x=400+i*50;q.y=330;q.hand=null;q.in={};});all(g,{t:'start'});}
    else if(m.t==='home'&&g.state==='game'&&g.room.clear)end(g,false,true);
    else if(m.t==='meta'&&g.state!=='game')p.meta=clean(m.meta);
    else if(m.t==='diff'&&g.state==='lobby'&&p===g.players[0]){g.diff=Math.max(0,Math.min(2,m.d|0));lobby(g);}
    else if(m.t==='in')p.in={...m,dash:m.dash||p.in.dash,skill:m.skill||p.in.skill,alt:m.alt||p.in.alt,ult:m.ult||p.in.ult,use:m.use||p.in.use,mount:m.mount||p.in.mount};
    else if(m.t==='pick'&&g.state==='game')take(g,p,m.i|0);
  });
  ws.on('close',()=>{if(!g||p.ws!==ws)return;const r=g,q=p,since=q.off=Date.now();q.in={};r.msg=q.name+' se ha desconectado (90 s para volver)';
    setTimeout(()=>{if(q.off!==since)return;if(q.hand!=null&&r.shop)r.shop.store.push(q.hand);r.players=r.players.filter(x=>x!==q);if(!r.players.length)rooms.delete(r.code);else if(r.state==='lobby')lobby(r);},r.state==='lobby'?8000:90000);});
});
server.on('error',e=>{console.log(e.code==='EADDRINUSE'?'El juego ya está abierto en otra ventana (puerto '+PORT+' ocupado)':e.message);process.exit(1)});
server.listen(PORT,()=>{console.log('Juega en http://localhost:'+PORT+'  |  En tu red: '+lan());
  if(process.argv.includes('--online')){online();const u='http://localhost:'+PORT;
    require('child_process').exec(process.platform==='win32'?'start "" '+u:(process.platform==='darwin'?'open ':'xdg-open ')+u);}});
