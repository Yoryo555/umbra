// Simulación autoritativa: estelas, lazos, hilos y sombras
const W=960,H=576,R=(a,b)=>a+Math.random()*(b-a),any=a=>a[Math.random()*a.length|0],dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// vida, velocidad, radio
const FOES=[[30,75,12],[50,150,15],[60,55,17],[40,40,15],[55,45,19],[35,95,12],[500,55,42],[750,35,44],[1000,60,46]];
const BOONS=[['Mecha larga','La estela dura un 40% más',p=>p.len*=1.4],['Cera viva','Los lazos hacen +35% de daño',p=>p.dmg*=1.35],['Hilo candente','Tu hilo quema el doble',p=>p.thread*=2],['Paso de ascua','+12% de velocidad',p=>p.spd*=1.12],['Lazo de escarcha','Los lazos congelan',p=>p.freeze+=1.5],['Aceite bendito','Atrapar 2 o más sombras te repone aceite',p=>p.heal+=9],['Brasero','Los lazos dejan fuego en el suelo',p=>p.fire++],['Chispazo','Tu esquiva quema alrededor',p=>p.spark+=30],['Farol ancho','Más luz e hilo más largo',p=>p.light*=1.3],['Eco','Cada lazo estalla dos veces',p=>p.echo++],['Vela negra','MALDITA: lazos x2, aceite máximo -30',p=>{p.dmg*=2;p.max-=30;p.oil=Math.min(p.oil,p.max)}],['Ojo hueco','MALDITA: +30% velocidad, menos luz',p=>{p.spd*=1.3;p.light*=.7}]];
const cr=(ax,ay,bx,by)=>ax*by-ay*bx;
function cross(a,b,c,d){const rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],k=cr(rx,ry,sx,sy);if(!k)return;const t=cr(c[0]-a[0],c[1]-a[1],sx,sy)/k,u=cr(c[0]-a[0],c[1]-a[1],rx,ry)/k;if(t>=0&&t<=1&&u>=0&&u<=1)return[a[0]+rx*t,a[1]+ry*t];}
const inside=(o,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>o.y)!==(P[j][1]>o.y)&&o.x<(P[j][0]-P[i][0])*(o.y-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
const segd=(o,a,b)=>{const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((o.x-a.x)*x+(o.y-a.y)*y)/(x*x+y*y||1)));return Math.hypot(o.x-a.x-x*t,o.y-a.y-y*t)};
function spawn(g,type,x,y){const [hp,spd,r]=FOES[type],m=(1+g.night*.45)*(.7+.3*g.players.length);
  g.foes.push({id:++g.id,type,x:x??R(60,900),y:y??any([R(50,120),R(450,530)]),hp:hp*m,max:hp*m,spd,r,t:R(1,3),born:1,ice:0,dash:0,a:0,hit:0});}
function wave(g){for(let i=0;i<3+g.night*2+g.depth+g.players.length;i++)spawn(g,Math.random()*Math.min(6,2+g.depth+g.night*2)|0);}
function room(g,type){g.type=type;g.foes=[];g.orbs=[];g.fires=[];g.drops=[];g.portals=[];g.echo=[];g.cleared=false;g.waves=type==='élite'?2:1;
  g.event=type==='combate'&&Math.random()<.35?any(['Luna negra','Lluvia de aceite','Frenesí']):'';
  g.players.forEach((p,i)=>{p.x=420+i*40;p.y=300;p.trail=[];p.lamp=null;p.inv=1.5;});
  if(type==='jefe')spawn(g,6+g.night,480,110);else if(type!=='fuente'){wave(g);if(type==='élite')g.foes.forEach(f=>{f.hp=f.max*=1.5});}
  else g.players.forEach(p=>{p.oil=p.max;p.down=false});
  g.msg=type==='jefe'?['La Reina Polilla','El Relojero Ciego','El Eclipse'][g.night]+': rodéalo con un lazo':type==='fuente'?'Fuente de aceite: la luz vuelve':g.event;}
function newRun(g){Object.assign(g,{state:'game',night:0,depth:0,id:0,rooms:0,bosses:0,ev:[],time:0});
  g.players.forEach(p=>Object.assign(p,{oil:100,max:100,len:p.kind===0?3.2:2.4,dmg:40,thread:p.kind===2?56:28,spd:190,freeze:p.kind===1?1.2:0,heal:p.kind===3?8:0,fire:0,spark:0,light:1,echo:0,down:false,dash:0,dcd:0,offer:null,boons:[],best:0}));room(g,'combate');}
function hurt(g,p,d){if(p.down||p.inv>0)return;p.oil-=d;p.inv=.8;p.trail=[];g.ev.push(['daño',p.x|0,p.y|0]);if(p.oil<=0){p.oil=0;p.down=true;p.rev=0;p.lamp=null;}}
function harm(g,f,d){f.hp-=d;f.hit=.12;}
function burst(g,p,P,again){const got=g.foes.filter(f=>inside(f,P)),n=got.length;got.forEach(f=>{harm(g,f,p.dmg*(1+.35*(n-1)));f.ice=f.type<6?p.freeze:0;});
  g.orbs=g.orbs.filter(o=>!inside(o,P));p.best=Math.max(p.best,n);
  g.players.forEach(q=>{if(q.down&&q!==p&&inside(q,P)){q.down=false;q.oil=q.max*.5;q.inv=2;g.ev.push(['revive',q.x|0,q.y|0]);}});
  if(n>1&&p.heal)(p.kind===3?g.players:[p]).forEach(q=>{if(!q.down)q.oil=Math.min(q.max,q.oil+p.heal)});
  if(p.fire){const c=P.reduce((a,v)=>[a[0]+v[0]/P.length,a[1]+v[1]/P.length],[0,0]);g.fires.push({x:c[0],y:c[1],t:2+p.fire});}
  g.ev.push(['lazo',n,0,P.filter((v,i)=>i%2===0).map(v=>[v[0]|0,v[1]|0])]);if(!again)for(let i=0;i<p.echo;i++)g.echo.push({p,P,t:.5*(i+1)});}
function trail(g,p){const T=p.trail,n=[p.x,p.y],l=T[T.length-1];while(T.length&&g.time-T[0][2]>p.len)T.shift();if(l&&Math.hypot(n[0]-l[0],n[1]-l[1])<7)return;
  if(l)for(let i=0;i<T.length-4;i++){const x=cross(l,n,T[i],T[i+1]);if(x){const P=[x,...T.slice(i+1)];let a=0;P.forEach((v,j)=>{const w=P[(j+1)%P.length];a+=v[0]*w[1]-w[0]*v[1]});if(Math.abs(a)>1800){burst(g,p,P);p.trail=[[...n,g.time]];return;}}}
  T.push([...n,g.time]);}
function threads(g){const up=g.players.filter(p=>!p.down&&!p.off),out=[];up.forEach((p,i)=>{if(p.lamp&&dist(p,p.lamp)<300*p.light)out.push([p,p.lamp,p.thread]);up.slice(i+1).forEach(q=>{if(dist(p,q)<300*p.light)out.push([p,q,(p.thread+q.thread)*.75])})});return out;}
function tick(g,dt){g.time+=dt;const on=g.players.filter(p=>!p.off),up=on.filter(p=>!p.down);if(!on.length)return;
  for(const p of on){const i=p.in;p.inv-=dt;p.dcd-=dt;p.dash-=dt;const press=p.press;p.press={};
    if(p.down){const near=up.some(q=>dist(p,q)<40);p.rev=near?p.rev+dt:0;if(p.rev>2.5){p.down=false;p.oil=p.max*.35;p.inv=2;}continue;}
    const x=Math.sign(+i.x||0),y=Math.sign(+i.y||0),l=Math.hypot(x,y)||1;p.moving=!!(x||y);
    if(press.dash&&p.dcd<=0){p.dash=.16;p.dcd=.9;p.inv=Math.max(p.inv,.3);g.ev.push(['esquiva',p.x|0,p.y|0]);if(p.spark)g.foes.forEach(f=>dist(p,f)<90&&harm(g,f,p.spark));}
    if(press.plant)p.lamp=p.lamp&&dist(p,p.lamp)<50?null:{x:p.x,y:p.y};
    const v=p.spd*(p.dash>0?3.3:1)*dt;p.x=Math.max(24,Math.min(W-24,p.x+x/l*v));p.y=Math.max(40,Math.min(H-24,p.y+y/l*v));trail(g,p);}
  for(const [a,b,d] of threads(g))for(const f of g.foes)if(f.type!==4&&segd(f,a,b)<f.r+5)harm(g,f,d*dt*(f.type>5?.3:1));
  g.echo=g.echo.filter(e=>{if((e.t-=dt)>0)return true;burst(g,e.p,e.P,true);return false});
  g.fires=g.fires.filter(z=>{g.foes.forEach(f=>f.type!==4&&dist(f,z)<50&&harm(g,f,22*dt));return(z.t-=dt)>0});
  const fast=g.event==='Frenesí'?1.35:1;
  for(const f of g.foes){f.hit-=dt;if((f.born-=dt)>0||!up.length)continue;if((f.ice-=dt)>0)continue;f.t-=dt;
    const p=up.reduce((a,b)=>dist(f,b)<dist(f,a)?b:a);let a=Math.atan2(p.y-f.y,p.x-f.x),v=f.spd*fast;
    if(f.type===1&&p.moving)v=0;if(f.type===3&&dist(f,p)<230)a+=Math.PI;if(f.type===0)a+=Math.sin(g.time*4+f.id);
    if(f.type===5&&p.trail.length>5){const m=p.trail[p.trail.length>>1],q={x:m[0],y:m[1]};a=Math.atan2(q.y-f.y,q.x-f.x);if(dist(f,q)<14)p.trail=[];}
    if(f.dash>0){f.dash-=dt;a=f.a;v=380;}
    f.x=Math.max(20,Math.min(W-20,f.x+Math.cos(a)*v*dt));f.y=Math.max(36,Math.min(H-20,f.y+Math.sin(a)*v*dt));
    const orb=(b,s=170)=>g.orbs.push({x:f.x,y:f.y,vx:Math.cos(b)*s,vy:Math.sin(b)*s,t:5});
    if(f.t<=0){f.t=f.type>5?1.8:R(2,3.2);if(f.type===2){f.dash=.55;f.a=a;}if(f.type===3)orb(a);
      if(f.type===6){if(g.foes.length<7)for(let k=0;k<2;k++)spawn(g,0,f.x+R(-40,40),f.y+30);f.dash=.6;f.a=a;}
      if(f.type===7)for(let k=0;k<12;k++)orb(k*.524+g.time,140);
      if(f.type===8){for(let k=-2;k<3;k++)orb(a+k*.22,230);if(Math.random()<.4){f.x=R(150,800);f.y=R(100,470);f.born=.8;}else if(g.foes.length<6)spawn(g,any([1,4,5]));}}
    if(dist(f,p)<f.r+10)hurt(g,p,f.type>5?28:16);}
  g.orbs=g.orbs.filter(o=>{o.x+=o.vx*dt;o.y+=o.vy*dt;const p=up.find(p=>dist(o,p)<14);if(p&&p.inv<=0){hurt(g,p,14);return false}return(o.t-=dt)>0});
  g.foes=g.foes.filter(f=>{if(f.hp>0)return true;g.ev.push(['muerte',f.x|0,f.y|0]);if(Math.random()<(g.event==='Lluvia de aceite'?.7:.18))g.drops.push({x:f.x,y:f.y});return false});
  g.drops=g.drops.filter(d=>{const p=up.find(p=>dist(p,d)<26);if(p){p.oil=Math.min(p.max,p.oil+15);g.ev.push(['aceite',d.x|0,d.y|0]);}return!p});
  if(!up.length)return end(g,false);
  if(!g.foes.length&&!g.cleared){if(--g.waves>0)return wave(g);g.cleared=true;g.orbs=[];g.rooms++;
    if(g.type==='jefe'){g.bosses++;if(g.night===2)return end(g,true);}
    if(g.type!=='fuente')on.forEach(p=>{const k=[...BOONS.keys()].sort(()=>Math.random()-.5).slice(0,3);p.offer=k;});}
  if(g.cleared&&!on.some(p=>p.offer)){
    if(!g.portals.length){const t=g.type==='jefe'?['fuente']:g.depth>=3?['jefe']:['combate',any(['élite','fuente','combate'])];g.portals=t.map((t2,i)=>({type:t2,x:480+(i-(t.length-1)/2)*300,y:100,fill:0}));}
    for(const o of g.portals){const n=up.filter(p=>dist(p,o)<40).length;o.fill=n?o.fill+dt*(n/up.length):0;
      if(o.fill>1){if(g.type==='jefe'){g.night++;g.depth=0;}else g.depth++;return room(g,o.type);}}}}
function pickBoon(g,p,i){const k=p.offer?.[i];if(k==null)return;BOONS[k][2](p);p.boons.push(BOONS[k][0]);p.offer=null;}
function end(g,win){g.state='lobby';g.result={win,rooms:g.rooms,sparks:g.rooms*3+g.bosses*15+(win?30:0),best:g.players.map(p=>[p.name,p.best])};}
function snapshot(g){return{t:'s',night:g.night,depth:g.depth,type:g.type,event:g.event,msg:g.msg,cleared:g.cleared,
  p:g.players.filter(p=>!p.off).map(p=>({id:p.id,n:p.name,k:p.kind,x:p.x|0,y:p.y|0,oil:p.oil|0,max:p.max,down:p.down,rev:p.rev,inv:p.inv>0,light:p.light,spd:p.spd,len:p.len,boons:p.boons,lamp:p.lamp,trail:p.trail.map(v=>[v[0]|0,v[1]|0])})),
  f:g.foes.map(f=>[f.id,f.type,f.x|0,f.y|0,f.r,f.hp/f.max,f.hit>0?1:0,f.born>0?1:0,f.ice>0?1:0]),th:threads(g).map(([a,b])=>[a.x|0,a.y|0,b.x|0,b.y|0]),
  o:g.orbs.map(o=>[o.x|0,o.y|0]),d:g.drops.map(o=>[o.x|0,o.y|0]),z:g.fires.map(o=>[o.x|0,o.y|0]),po:g.portals,ev:g.ev.splice(0)};}
module.exports={newRun,tick,pickBoon,snapshot,BOONS,burst,spawn};
