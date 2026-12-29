Object.assign(ART,{gob:'....aaaa a..aaaaa aa.aaaaa .aaaaeka ..aaaaaa ...aakkk ..gbbbbg .a.bbbbg .a.bbbbb ....bbb. ...kkk..',
dra:'.g...... .gg..aaa ..gaaaaa ...aekaa b..aaaaa bb..akak bbb.aaaa bbaaaccc .baaaccc ..aaaccc ..aa.aaa .kk..kk.',
gho:'.....ccc ...ccccc ..cccccc ..cckkcc ..cckkcc ..cccccc .ccccckk .ccccccc .ccccccc cccccccc c.cc.cc.',
vam:'.....kkk ...kkkkk ...kdddd r..kdrkd rr..dddd rrr..ddm rrkkkkmm rrkkkkmr rrkkkkkm r.kkkkkk ....kk..'});
const MK=window.D;
const box=(c,x,y,w,h)=>{C.fillStyle=c;C.fillRect(x,y,w,h)};
const smooth=(k,o)=>{const v=view[k]||(view[k]={x:o.x,y:o.y});if(Math.hypot(o.x-v.x,o.y-v.y)>120){v.x=o.x;v.y=o.y}v.x+=(o.x-v.x)*.35;v.y+=(o.y-v.y)*.35;return v};
const glow=(x,y,r,c)=>{const g=C.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'#0000');C.fillStyle=g;C.fillRect(x-r,y-r,r*2,r*2)};
function item(i,x,y){const c=MK.PROD[i][5];glow(x,y,16,c+'66');if(i===3){box('#cfd6e6',x-2,y-11,4,15);box('#8a5a3a',x-6,y+4,12,3)}else if(i===4){box(c,x-8,y-8,16,14);box('#fff5',x-2,y-8,4,14)}else if(i===5){box('#5a3a2a',x-10,y,20,8);box(c,x-8,y-3,16,4)}else{box('#e8e0d0',x-3,y-10,6,5);box(c,x-7,y-5,14,13);box('#fff8',x-5,y-3,3,6)}}
function furniture(x,y,w,c){box('#0006',x-w/2+4,y+14,w,10);box(c,x-w/2,y-18,w,36);box('#fff3',x-w/2,y-18,w,5);box('#0005',x-w/2,y+8,w,10);for(let i=x-w/2+6;i<x+w/2;i+=18)box('#0003',i,y-10,2,26)}
function drawShop(t){const H=S.shop;
  for(let y=0;y<576;y+=24)for(let x=-(y%48?40:0);x<960;x+=96){box((x*7+y*3)%5?'#5b3a2c':'#64412f',x,y,94,22);box('#3a241d',x+8,y+11,2,2)}
  box('#33202c',0,0,960,56);for(let x=40;x<960;x+=160){box('#ffd98a',x,12,28,30);box('#33202c',x+13,12,3,30);if(H.time>100)box('#1a1c4acc',x,12,28,30)}
  if(H.up[2]){box('#8a2f4a',300,310,360,200);box('#c9954a',312,322,336,3);box('#c9954a',312,495,336,3)}
  box('#2a1a14',440,548,80,28);text('Entrada',480,544);
  ['Alquimia','Forja','Cocina'].forEach((n,i)=>{const x=110+i*150;furniture(x,100,84,['#4d3b6b','#6b3b30','#6b5a30'][i]);glow(x,92,40,['#8f7bff88','#ff7a3a88','#ffd27a88'][i]);item(H.recipe[i],x,86);text(n+': '+MK.PROD[H.recipe[i]][0],x,136);
    text(Object.entries(MK.PROD[H.recipe[i]][2]).map(([m,q])=>q+' '+m).join(', '),x,151,'#cbb',11);if(H.work[i]){box('#000',x-30,62,60,7);box('#7ee0c2',x-30,62,60*H.work[i],7)}});
  const mat=Object.values(MK.MAT)[H.supply];furniture(580,100,80,'#7a5a34');text('Proveedor: '+mat[0]+' '+mat[1],580,136);
  furniture(720,100,80,'#4a3040');box('#f3e3c3',702,86,36,22);text(MK.UP[H.plan][0],720,136,'#f3e3c3',11);text(H.up[H.plan]?'comprada':MK.UP[H.plan][1]+' monedas',720,151,'#ffd27a',11);
  box('#1b1020',850,58,60,70);glow(880,94,50,'#7ee0c277');text('Expedición',880,148,'#7ee0c2');
  H.shelf.forEach((h,i)=>{if(i>2&&!H.up[0])return;const x=150+i*110+(i>2?60:0);furniture(x,240,90,'#8a5a36');if(h.item!=null){item(h.item,x,226);text(Math.round(MK.PROD[h.item][3]*h.mult),x,258,'#ffd27a')}else text('vacía',x,252,'#d9c3a0',11)});
  furniture(480,390,200,'#70452c');box('#c9954a',520,364,30,22);text('Mostrador',440,394);
  furniture(860,420,90,'#5a4636');text('Almacén ('+H.store.length+')',860,456);
  for(const c of S.clients){const v=smooth('c'+c.id,c),K=[['gob','#7ccf5a'],['dra','#d9603a'],['gho','#9fd8ff'],['vam','#a0304a']][c.kind];C.globalAlpha=c.kind===2?.75:1;sprite(K[0],v.x,v.y+Math.sin(t/200+c.id)*2,c.kind===1?3.4:2.7,K[1]);C.globalAlpha=1;
    text(c.name,v.x,v.y+34,K[1]);text(c.say,v.x,v.y-32-(c.id%3)*12);if(c.state!=='leave'){box('#000',v.x-20,v.y-27,40,3);box('#ffd27a',v.x-20,v.y-27,Math.max(0,Math.min(40,c.wait)),3)}}
  for(const [x,y] of [[200,180],[480,330],[760,200]])glow(x,y,170,'#ffb35c22');
  if(H.time>100)box('#0a0c3a44',0,0,960,576);}

function shopFrame(t,dt){const H=S.shop;drawShop(t);C.textAlign='center';
  for(const p of S.p){const q=view[p.id]||(view[p.id]={x:p.x,y:p.y});if(p.id===me){const x=(keys.d||0)-(keys.a||0),y=(keys.s||0)-(keys.w||0),l=Math.hypot(x,y)||1;q.x=Math.max(30,Math.min(930,q.x+x/l*200*dt));q.y=Math.max(60,Math.min(540,q.y+y/l*200*dt));}
    const k=p.id===me?.12:.35;if(Math.hypot(p.x-q.x,p.y-q.y)>120){q.x=p.x;q.y=p.y}q.x+=(p.x-q.x)*k;q.y+=(p.y-q.y)*k;
    sprite('h'+p.c,q.x,q.y,2.6,CL[p.c][1],Math.hypot(p.x-q.x,p.y-q.y)>3?Math.round(Math.sin(t/60))*3:0);if(p.hand!=null)item(p.hand,q.x,q.y-36);text(p.n,q.x,q.y+36,CL[p.c][1],12)}
  text('Día '+H.day+(H.time>100?' (noche)':'')+' · '+H.event+'   Monedas '+H.coins+'   Reputación '+H.rep+(H.debt?'   DEUDA '+H.debt+'/3':''),480,20,'#ffd27a',15);
  text(Object.entries(H.mats).map(([m,n])=>m+' '+n).join('   ')+'   |   Encargo: '+H.order.n+' × '+MK.PROD[H.order.i][0]+' (+'+H.order.pay+')',480,42,'#f3e3c3',13);
  text(S.msg,480,522,'#7ee0c2',15);text('E usar (mantener: fabricar) · R receta, precio o rechazar · Lo que lleves en la mano a la expedición te da una ventaja',480,568,'#bbb',11)}
