const {D}=require('./public/data');
const rnd=a=>a[Math.random()*a.length|0],near=(a,x,y,r=58)=>Math.hypot(a.x-x,a.y-y)<r;
// tipo, nombres, sprite, color, presupuesto, paciencia, gustos
const KIND=[['Goblin',['Grik','Mugg'],'gob','#7ccf5a',[12,45],40,[0,1,3,5,7]],['Dragona',['Ignara','Vhar'],'dra','#d9603a',[90,280],35,[2,4,6,8]],['Fantasma',['Ulm','Sira'],'gho','#9fd8ff',[0,0],60,[0,2,5,6]],['Vampiro',['Lucan','Mirela'],'vam','#a0304a',[35,110],40,[1,2,9]]];
const EVENTS=['Día tranquilo','Feria de pociones','Recaudador (alquiler doble)','Luna llena'];
const newShop=()=>({coins:60,rep:10,day:1,time:0,debt:0,event:EVENTS[0],mats:{hierba:6,seta:4,mineral:4,esencia:0},store:[],shelf:[0,1,2,3,4,5].map(()=>({item:null,mult:1})),recipe:[0,3,5],work:[0,0,0],up:[0,0,0,0],visits:{},order:{i:0,n:2,pay:45},supply:0,plan:0});
const STATIONS=[...[0,1,2].map(i=>({k:'work',i,x:110+i*150,y:100})),{k:'supply',x:580,y:100},{k:'ledger',x:720,y:100},{k:'exit',x:880,y:100},...[0,1,2,3,4,5].map(i=>({k:'shelf',i,x:150+i*110+(i>2?60:0),y:240})),{k:'counter',x:480,y:390},{k:'store',x:860,y:420}];
const station=(S,p)=>STATIONS.find(s=>near(p,s.x,s.y)&&!(s.k==='shelf'&&s.i>2&&!S.up[0]));
function interact(g,p,key){const S=g.shop,s=station(S,p);if(!s)return;
  if(s.k==='shelf'){const h=S.shelf[s.i];if(key==='r')h.mult=h.mult>=2?.5:h.mult+.25;
    else if(p.hand!=null&&h.item==null){h.item=p.hand;p.hand=null;}else if(p.hand==null){p.hand=h.item;h.item=null;}}
  if(s.k==='store'&&key==='e'){if(p.hand!=null){S.store.push(p.hand);p.hand=null;}else if(S.store.length)p.hand=S.store.pop();}
  if(s.k==='work'&&key==='r'){const l=D.PROD.map((q,i)=>i).filter(i=>D.PROD[i][1]===s.i);S.recipe[s.i]=l[(l.indexOf(S.recipe[s.i])+1)%l.length];S.work[s.i]=0;}
  if(s.k==='supply'){const m=Object.keys(D.MAT);if(key==='r')S.supply=(S.supply+1)%4;else{const k=m[S.supply];if(S.coins>=D.MAT[k][1]){S.coins-=D.MAT[k][1];S.mats[k]++;}}}
  if(s.k==='ledger'){if(key==='r')S.plan=(S.plan+1)%4;else if(!S.up[S.plan]&&S.coins>=D.UP[S.plan][1]){S.coins-=D.UP[S.plan][1];S.up[S.plan]=1;g.msg='Mejora: '+D.UP[S.plan][0];}}
  if(s.k==='counter'){const c=g.clients.find(c=>c.state==='pay');if(!c)return;const K=KIND[c.kind];
    if(key==='r'){if(c.kind===0&&Math.random()<.5){c.offer=c.price;g.msg=c.name+': «Vale, vale, precio entero»';}else{S.store.push(c.item);c.state='leave';S.rep--;g.msg=c.name+' se marcha; el producto va al almacén';}return;}
    const regular=(S.visits[c.name]||0)>=3;S.visits[c.name]=(S.visits[c.name]||0)+1;c.state='leave';S.rep+=1;
    if(c.item===S.order.i&&--S.order.n<=0){S.coins+=S.order.pay;S.rep+=3;g.msg2='¡Encargo cumplido! +'+S.order.pay;const i=rnd([0,1,3,5,7,9]);S.order={i,n:2+(S.day>3),pay:D.PROD[i][3]*3};}
    if(c.kind===2){S.mats.esencia+=1;S.rep+=2;g.msg=c.name+' paga con un recuerdo (+1 esencia)';}
    else{const got=Math.round(c.offer*(regular?1.15:1));S.coins+=got;g.msg=K[0]+' '+c.name+' paga '+got+(regular?' (cliente habitual)':'');}}
}
function tickShop(g,dt){const S=g.shop,on=g.players.filter(p=>!p.off);
  S.work.forEach((w,i)=>{const R=D.PROD[S.recipe[i]],cooks=on.filter(p=>p.in.hold&&p.hand==null&&near(p,STATIONS[i].x,STATIONS[i].y));
    if(!cooks.length||!Object.entries(R[2]).every(([m,n])=>S.mats[m]>=n))return;
    S.work[i]+=dt*cooks.length*(S.up[1]?2:1)/3;
    if(S.work[i]>=1){for(const [m,n] of Object.entries(R[2]))S.mats[m]-=n;S.work[i]=0;cooks[0].hand=S.recipe[i];g.msg=R[0]+' fabricado';}});
  S.time+=dt;const night=S.time>100;
  if(S.time>150){const rent=(15+S.day*5)*(S.event===EVENTS[2]?2:1);S.coins-=rent;S.debt=S.coins<0?S.debt+1:0;S.day++;S.time=0;S.event=rnd(EVENTS);g.msg='Alquiler pagado: '+rent+'. Hoy: '+S.event;
    if(S.debt>=3){g.shop=newShop();g.msg='Bancarrota. Heredáis la tienda otra vez';}g.clients=[];g.dirty=true;return;}
  g.next-=dt;
  if(g.next<=0&&g.clients.length<4){g.next=Math.max(5,14-S.rep/5);const kind=rnd(night||S.event===EVENTS[3]?[0,1,2,3,3]:[0,0,0,1,2]),K=KIND[kind];
    g.clients.push({id:++g.nid,kind,name:rnd(K[1]),x:480,y:560,state:'look',wait:K[5]*(S.up[2]?1.3:1),budget:K[4][0]+Math.random()*(K[4][1]-K[4][0])+S.rep/2,say:'',think:2});}
  let queue=0;
  for(const c of g.clients){const K=KIND[c.kind];let tx=c.x,ty=c.y;
    if(c.state==='look'){const i=S.shelf.findIndex((h,i)=>h.item!=null&&K[6].includes(h.item)&&(i<3||S.up[0]));
      tx=i<0?300+c.id%4*100:STATIONS[6+i].x;ty=300;c.wait-=dt;c.say='Busco '+K[6].slice(0,2).map(n=>D.PROD[n][0]).join(' o ');
      if(i>=0&&near(c,tx,ty,8)&&(c.think-=dt)<0){const h=S.shelf[i],P=D.PROD[h.item],fair=S.event===EVENTS[1]&&h.item===0?1.5:1,price=Math.round(P[3]*h.mult);
        if(c.kind===1&&P[4]<2){c.say='¿Esta baratija?';c.think=4;c.wait-=8;}
        else if(c.kind!==2&&price>c.budget*fair){c.say='¡Carísimo!';c.state='leave';S.rep--;}
        else{c.item=h.item;h.item=null;c.price=price;c.offer=c.kind===0?Math.round(price*.7):price;c.state='pay';c.wait=K[5];}}
      if(c.wait<0){c.say='No tenéis nada para mí';c.state='leave';S.rep--;}}
    else if(c.state==='pay'){tx=480+queue++*60;ty=450;c.wait-=dt;c.say=(c.kind===2?'Te cambio un recuerdo':'Ofrezco '+c.offer)+' por '+D.PROD[c.item][0];
      if(c.wait<0){S.store.push(c.item);c.state='leave';S.rep-=2;c.say='¡Me voy!';}}
    else{tx=480;ty=580;}
    const d=Math.hypot(tx-c.x,ty-c.y),v=Math.min(d,90*dt);if(d){c.x+=(tx-c.x)/d*v;c.y+=(ty-c.y)/d*v;}}
  g.clients=g.clients.filter(c=>!(c.state==='leave'&&c.y>570));S.rep=Math.max(0,Math.min(60,S.rep));
}
module.exports={newShop,interact,tickShop,station,STATIONS,KIND};
