// Servidor autoritativo: salas, mazmorra, combate. Los clientes solo envían entradas.
const http=require('http'),fs=require('fs'),os=require('os'),{WebSocketServer}=require('ws');
const W=960,H=576,DT=1/30,rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
// vida, velocidad, arma inicial, recarga de habilidad
const CLASSES=[[150,170,0,7],[90,180,2,8],[95,230,4,6],[110,190,5,10]];
// nombre, cuerpo a cuerpo, daño, cadencia, alcance
const WEAPONS=[['Martillo de brasas',1,30,.6,85],['Hojas gemelas',1,14,.25,70],['Báculo del vacío',0,19,.45,450],['Orbe errante',0,10,.16,340],['Arco de cuervo',0,26,.55,700],['Inyector',0,12,.28,500]];
const ITEMS=[['Colmillo','+20% daño',p=>p.dmg*=1.2],['Botas de niebla','+12% velocidad',p=>p.spd*=1.12],['Corazón férreo','+30 de vida',p=>{p.max+=30;p.hp+=30}],['Reloj roto','-18% recarga',p=>p.cdr*=.82],['Ojo de cuervo','+15% crítico',p=>p.crit+=.15],['Brasa viva','Tus golpes queman',p=>p.burn=1],['Escarcha','Tus golpes ralentizan',p=>p.chill=1],['Sanguijuela','Robas 1 de vida por golpe',p=>p.leech++],['Gatillo','+20% cadencia',p=>p.rate*=.83],['Prisma','+1 proyectil o más arco',p=>p.multi++],['Pólvora negra','Sinergia: los quemados explotan',p=>p.boom=1],['Aguja glacial','Sinergia: +50% a ralentizados',p=>p.shatter=1]];
// vida, velocidad, radio, conducta
const ENEMIES=[[40,85,14,'chase'],[30,55,13,'shoot'],[65,60,17,'charge'],[55,40,16,'spread'],[60,70,18,'split'],[35,120,12,'orbit'],[28,135,12,'bomb'],[70,35,17,'summon'],[18,130,8,'chase']];
const rooms=new Map(),send=(ws,m)=>ws.readyState===1&&ws.send(JSON.stringify(m));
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
const lobby=g=>g.players.forEach(p=>send(p.ws,{t:'lobby',code:g.code,you:p.id,url:link,st:linkMsg,lan:lan(),host:g.players[0].id,list:g.players.map(q=>({id:q.id,name:q.name,cls:q.cls}))}));

function dungeon(g){
  const cells={'0,0':{type:'inicio',clear:true,x:0,y:0}},list=[cells['0,0']];
  while(list.length<8){const c=pick(list),[dx,dy]=pick([[1,0],[-1,0],[0,1],[0,-1]]),k=(c.x+dx)+','+(c.y+dy);
    if(!cells[k])list.push(cells[k]={type:'combate',x:c.x+dx,y:c.y+dy});}
  const far=list.slice(1).sort((a,b)=>Math.abs(b.x)+Math.abs(b.y)-Math.abs(a.x)-Math.abs(a.y));
  far[0].type='jefe';far[1].type='tesoro';far[2].type='santuario';
  g.cells=cells;enter(g,cells['0,0']);
}
function spawn(g,type,x,y){const [hp,spd,r,ai]=ENEMIES[type],m=(1+.35*g.floor)*(.6+.4*g.players.length);
  g.enemies.push({type,x,y,r,ai,spd,hp:hp*m,max:hp*m,t:rnd(1,2.5),stun:.8,slow:0,burn:0,dash:0,a:0,phase:1});}
function enter(g,c,from){
  g.room=c;g.loot=[];g.enemies=[];g.shots=[];g.traps=[];
  g.players.forEach((p,i)=>{p.x=from?W/2-from[0]*(W/2-70)+(i%2)*30-15:W/2+i*40-60;p.y=from?H/2-from[1]*(H/2-70)+(i>>1)*30-15:H/2;p.inv=1;});
  if(c.clear)return;
  if(c.type==='combate')for(let i=0;i<3+g.floor+g.players.length;i++)spawn(g,Math.random()*Math.min(8,4+g.floor*2)|0,rnd(150,W-150),rnd(120,H-120));
  if(c.type==='combate'&&Math.random()<.5){const e=g.enemies[0];e.elite=1;e.hp=e.max*=3;e.r*=1.4;}
  else if(c.type==='jefe'){const hp=(900+500*g.floor)*(.5+.5*g.players.length);
    g.enemies.push({type:9+g.floor,x:W/2,y:H/3,r:42,ai:'boss',spd:55+g.floor*10,hp,max:hp,t:2,stun:0,slow:0,burn:0,dash:0,a:0,phase:1});g.ev.push('jefe');}
  else{c.clear=true;
    if(c.type==='tesoro'){offer(g);g.ev.push('cofre');}
    else{const good=Math.random()<.6;g.players.forEach(p=>p.hp=good?p.max:Math.max(1,p.hp-25));g.msg=good?'El santuario os restaura':'El santuario exige sangre';if(!good)offer(g);}}
}
function offer(g){g.players.forEach(p=>{
  const o=[...ITEMS.keys()].sort(()=>Math.random()-.5).slice(0,2).map(i=>({i,n:ITEMS[i][0],d:ITEMS[i][1]}));
  const w=pick([...WEAPONS.keys()].filter(i=>i!==p.weapon));o.push({w,n:WEAPONS[w][0],d:'Cambia tu arma'});
  p.offers.push(o);send(p.ws,{t:'offer',o:p.offers[0]});});}
function equip(p){const [hp,spd,wp]=CLASSES[p.cls],m=p.meta;
    Object.assign(p,{hp:hp+m.vida*10,max:hp+m.vida*10,spd,weapon:wp,dmg:1+m.fuerza*.05,cdr:1,rate:1,crit:.08,burn:0,chill:0,leech:0,multi:0,boom:0,shatter:0,cd:0,skill:0,dash:0,dcd:0,inv:0,rev:0,acd:0,down:false,items:[],offers:[]});}
function start(g){g.state='game';g.floor=0;g.kills=0;g.ev=[];g.msg='';g.loot=[];g.players.forEach(equip);
  dungeon(g);all(g,{t:'start'});}
function hit(g,p,e,d,isBoom){
  if(e.hp<=0)return;const c=Math.random()<p.crit;d*=p.dmg*(c?2:1)*(p.shatter&&e.slow>0?1.5:1);
  e.hp-=d;if(p.burn)e.burn=3;if(p.chill)e.slow=2;p.hp=Math.min(p.max,p.hp+p.leech);g.ev.push([c?'crit':'hit',e.x|0,e.y|0,Math.round(d)]);
  if(e.hp<=0){g.kills++;g.ev.push(['muerte',e.x|0,e.y|0]);if(e.elite||Math.random()<.15)g.loot.push({x:e.x,y:e.y});
    if(e.ai==='split')for(let i=-1;i<2;i+=2)spawn(g,8,e.x+i*20,e.y);
    if(p.boom&&e.burn>0&&!isBoom)g.enemies.forEach(o=>dist(o,e)<90&&hit(g,p,o,25,true));}
}
const hurt=(g,p,d)=>{if(p.down||p.inv>0)return;p.hp-=d;p.inv=.6;g.ev.push(['daño',p.x|0,p.y|0]);if(p.hp<=0){p.hp=0;p.down=true;p.rev=0;}};
const fire=(g,x,y,a,v,d,owner,life)=>g.shots.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,d,owner,life});
function ability(g,p){g.ev.push(['habilidad',p.x|0,p.y|0]);
  if(p.cls===0)g.enemies.forEach(e=>{if(dist(p,e)<150){if(e.ai!=='boss')e.stun=1.8;hit(g,p,e,35);}});
  if(p.cls===1)g.enemies.forEach(e=>{if(dist(p,e)<230){e.slow=4;hit(g,p,e,28);}});
  if(p.cls===2)g.traps.push({x:p.x,y:p.y,o:p});
  if(p.cls===3)g.players.forEach(q=>{if(dist(p,q)<200){if(q.down){q.down=false;q.hp=q.max*.3;}else q.hp=Math.min(q.max,q.hp+45);q.inv=1;}});}
function tick(g){
  const alive=g.players.filter(p=>!p.down);
  for(const p of g.players){const i={...p.in};p.in.dash=p.in.skill=p.in.alt=0;p.acd-=DT;p.inv-=DT;p.cd-=DT;p.skill-=DT;p.dcd-=DT;p.dash-=DT;
    if(p.down){const near=alive.some(q=>dist(p,q)<50);p.rev=near?p.rev+DT:0;if(p.rev>2.5){p.down=false;p.hp=p.max*.4;p.inv=2;}continue;}
    let mx=Math.sign(+i.mx||0),my=Math.sign(+i.my||0),l=Math.hypot(mx,my)||1;const a=+i.a||0;
    if(i.dash&&p.dcd<=0){p.dash=.18;p.inv=Math.max(p.inv,.35);p.dcd=1.1*p.cdr;g.ev.push('esquiva');}
    const s=p.spd*(p.dash>0?3.2:1)*DT;p.x=Math.max(30,Math.min(W-30,p.x+mx/l*s));p.y=Math.max(30,Math.min(H-30,p.y+my/l*s));
    if(i.skill&&p.skill<=0){p.skill=CLASSES[p.cls][3]*p.cdr;ability(g,p);}
    if(i.alt&&p.acd<=0){p.acd=4*p.cdr;const [,melee,d,,range]=WEAPONS[p.weapon];g.ev.push(['especial',p.x|0,p.y|0]);
      if(melee)g.enemies.forEach(e=>{if(dist(p,e)<range*1.6+e.r)hit(g,p,e,d*2);});
      else for(let k=-3;k<=3;k++)fire(g,p.x,p.y,a+k*.17,560,d,p,range/520);}
    if(i.fire&&p.cd<=0){const [,melee,d,cd,range]=WEAPONS[p.weapon];p.cd=cd*p.rate;g.ev.push([melee?'tajo':'disparo',p.x|0,p.y|0,+a.toFixed(2)]);
      if(melee)g.enemies.forEach(e=>{const df=Math.atan2(Math.sin(ang(p,e)-a),Math.cos(ang(p,e)-a));if(dist(p,e)<range+e.r&&Math.abs(df)<1.1+p.multi*.3)hit(g,p,e,d);});
      else for(let k=0;k<=p.multi;k++)fire(g,p.x,p.y,a+(k-p.multi/2)*.16,520,d,p,range/520);}}
  for(const e of g.enemies){e.t-=DT;e.stun-=DT;e.slow-=DT;
    if(e.burn>0){e.burn-=DT;e.hp-=8*DT;if(e.hp<=0){g.kills++;g.ev.push(['muerte',e.x|0,e.y|0]);}}
    if(e.stun>0||!alive.length)continue;
    const p=alive.reduce((b,q)=>dist(e,q)<dist(e,b)?q:b),a=ang(e,p),d=dist(e,p),k=e.slow>0?.45:1;let dir=a,v=e.spd;
    if(['shoot','spread','summon'].includes(e.ai)&&d<220)dir=a+Math.PI;
    if(e.ai==='orbit'&&d<150)dir=a+1.5;
    if(e.dash>0){e.dash-=DT;dir=e.a;v=420;}else if(e.ai==='charge'&&e.t<.6)v=0;
    e.x=Math.max(30,Math.min(W-30,e.x+Math.cos(dir)*v*k*DT));e.y=Math.max(30,Math.min(H-30,e.y+Math.sin(dir)*v*k*DT));
    const shoot=(ag,sp=220)=>fire(g,e.x,e.y,ag,sp,12+g.floor*3,null,5),ring=(n,o=0)=>{for(let j=0;j<n;j++)shoot(o+j*6.283/n,170)};
    if(e.t<=0){e.t=rnd(1.6,2.6);
      if(e.ai==='shoot'||e.ai==='orbit')shoot(a);
      if(e.ai==='spread')[-.3,0,.3].forEach(o=>shoot(a+o));
      if(e.ai==='charge'){e.dash=.5;e.a=a;}
      if(e.ai==='summon'&&g.enemies.length<14)spawn(g,8,e.x,e.y+25);
      if(e.ai==='boss'){const f=e.phase;
        if(e.type===9){Math.random()<.5?(e.dash=.7,e.a=a):ring(10+f*4);}
        if(e.type===10){for(let j=-f-1;j<=f+1;j++)shoot(a+j*.18,260);if(g.enemies.length<4+f)spawn(g,5,e.x,e.y);}
        if(e.type===11){e.a+=.4;ring(12+f*4,e.a);e.t=1.4-f*.25;}}}
    if(e.ai==='boss'&&e.phase===1&&e.hp<e.max/2){e.phase=2;e.spd*=1.4;g.ev.push('jefe');}
    if(d<e.r+13){hurt(g,p,e.ai==='bomb'?30:14+g.floor*3);if(e.ai==='bomb'){e.hp=0;g.ev.push(['muerte',e.x|0,e.y|0]);}}}
  g.shots=g.shots.filter(s=>{s.x+=s.vx*DT;s.y+=s.vy*DT;s.life-=DT;
    if(s.owner){const e=g.enemies.find(e=>e.hp>0&&dist(s,e)<e.r+5);if(e){hit(g,s.owner,e,s.d);return false;}}
    else{const p=alive.find(p=>dist(s,p)<15);if(p&&p.inv<=0){hurt(g,p,s.d);return false;}}
    return s.life>0&&s.x>0&&s.x<W&&s.y>0&&s.y<H;});
  g.traps=g.traps.filter(t=>{if(!g.enemies.some(e=>dist(t,e)<e.r+20))return true;g.enemies.forEach(e=>{if(dist(t,e)<100){e.slow=3;hit(g,t.o,e,60);}});g.ev.push(['habilidad',t.x|0,t.y|0]);return false;});
  g.enemies=g.enemies.filter(e=>e.hp>0);
  g.loot=g.loot.filter(h=>{const p=alive.find(p=>p.hp<p.max&&dist(p,h)<24);if(p){p.hp=Math.min(p.max,p.hp+20);g.ev.push('cura');}return !p;});
  const c=g.room;
  if(!c.clear&&!g.enemies.length){c.clear=true;g.shots=[];
    if(c.type==='jefe'){offer(g);if(g.floor===2)return end(g,true);g.floor++;g.msg='Descendéis a otro bioma';dungeon(g);}
    else if(Math.random()<.3)offer(g);}
  if(g.players.every(p=>p.down))return end(g,false);
  if(g.room.clear)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=g.cells[(g.room.x+dx)+','+(g.room.y+dy)];
    if(n&&alive.some(p=>Math.hypot(p.x-(W/2+dx*(W/2-30)),p.y-(H/2+dy*(H/2-30)))<30)){g.msg='';enter(g,n,[dx,dy]);break;}}
}
function end(g,win){g.state='lobby';all(g,{t:'end',win,kills:g.kills,essence:Math.ceil(g.kills/5)+g.floor*10+(win?30:0)});lobby(g);}
function snapshot(g){const r=g.room;return{t:'s',floor:g.floor,msg:g.msg,type:r.type,clear:!!r.clear,
  doors:[[1,0],[-1,0],[0,1],[0,-1]].filter(([x,y])=>g.cells[(r.x+x)+','+(r.y+y)]),
  map:Object.values(g.cells).map(c=>[c.x,c.y,c.type,c===r?1:0]),
  p:g.players.map(p=>({id:p.id,n:p.name,c:p.cls,x:p.x|0,y:p.y|0,hp:Math.ceil(p.hp),max:p.max|0,down:p.down,rev:p.rev,inv:p.inv>0,cd:Math.max(0,p.skill),s:p.spd,acd:Math.max(0,p.acd),w:WEAPONS[p.weapon][0],items:p.items})),
  e:g.enemies.map(e=>[e.type,e.x|0,e.y|0,e.hp/e.max,e.r,e.slow>0?1:e.burn>0?2:e.elite?3:0,(e.ai==='charge'&&e.t<.6)||(e.ai==='boss'&&e.t<.5)?1:0]),h:g.loot.map(h=>[h.x|0,h.y|0]),
  b:g.shots.map(s=>[s.x|0,s.y|0,s.owner?1:0]),tr:g.traps.map(t=>[t.x|0,t.y|0]),ev:g.ev.splice(0)};}
setInterval(()=>rooms.forEach(g=>{if(g.state==='game'){try{tick(g);if(g.state==='game')all(g,snapshot(g));}catch(e){console.error(e);}}}),1000*DT);
const server=http.createServer((q,r)=>fs.readFile(__dirname+'/public/index.html',(e,d)=>{r.writeHead(e?500:200,{'content-type':'text/html; charset=utf-8'});r.end(d);}));
let nextId=1;
const wss=new WebSocketServer({server,maxPayload:4096});setInterval(()=>wss.clients.forEach(c=>c.ping()),25000);
wss.on('connection',ws=>{let g,p;
  ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m)return;
    if((m.t==='create'||m.t==='join')&&!g){
      let code=String(m.code||'').toUpperCase();
      if(m.t==='create'){do code=Math.random().toString(36).slice(2,7).toUpperCase();while(rooms.has(code));rooms.set(code,{code,players:[],state:'lobby'});}
      const r=rooms.get(code);if(!r||r.players.length>3)return send(ws,{t:'err',m:'La sala no existe o está llena'});
      const n=v=>Math.max(0,Math.min(5,v|0));g=r;
      p={ws,id:nextId++,name:String(m.name||'Errante').slice(0,12),cls:(m.cls|0)&3,meta:{vida:n(m.meta?.vida),fuerza:n(m.meta?.fuerza)},in:{}};g.players.push(p);lobby(g);if(g.state==='game'){equip(p);p.x=W/2;p.y=H/2;p.inv=3;send(ws,{t:'start'});g.msg=p.name+' se une a la expedición';}}
    else if(!g)return;
    else if(m.t==='cls'&&g.state==='lobby'){p.cls=(m.cls|0)&3;lobby(g);}
    else if(m.t==='start'&&g.state==='lobby'&&p===g.players[0])start(g);
    else if(m.t==='in')p.in={...m,dash:m.dash||p.in.dash,skill:m.skill||p.in.skill,alt:m.alt||p.in.alt};
    else if(m.t==='pick'&&p.offers?.[0]){const o=p.offers[0][m.i|0];if(!o)return;p.offers.shift();
      if(o.w!=null)p.weapon=o.w;else{ITEMS[o.i][2](p);p.items.push(o.n);}if(p.offers[0])send(ws,{t:'offer',o:p.offers[0]});}
  });
  ws.on('close',()=>{if(!g)return;g.players=g.players.filter(q=>q!==p);if(!g.players.length)rooms.delete(g.code);else if(g.state==='lobby')lobby(g);else g.msg=p.name+' se ha desconectado';});
});
server.on('error',e=>{console.log(e.code==='EADDRINUSE'?'El juego ya está abierto en otra ventana (puerto '+PORT+' ocupado)':e.message);process.exit(1)});
server.listen(PORT,()=>{console.log('Juega en http://localhost:'+PORT+'  |  En tu red: '+lan());
  if(process.argv.includes('--online')){online();const u='http://localhost:'+PORT;
    require('child_process').exec(process.platform==='win32'?'start "" '+u:(process.platform==='darwin'?'open ':'xdg-open ')+u);}});
