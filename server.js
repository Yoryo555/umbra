const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws'),G=require('./game');
const rooms=new Map(),send=(ws,m)=>ws.readyState===1&&ws.send(JSON.stringify(m)),all=(g,m)=>g.players.forEach(p=>send(p.ws,m));
const lobby=g=>g.players.forEach(p=>send(p.ws,{t:'lobby',code:g.code,you:p.id,host:g.players.find(q=>!q.off)?.id,list:g.players.map(q=>({id:q.id,name:q.name,kind:q.kind}))}));
const offer=p=>send(p.ws,{t:'offer',o:p.offer&&p.offer.map(k=>[G.BOONS[k][0],G.BOONS[k][1]])});
setInterval(()=>rooms.forEach(g=>{if(g.state!=='game')return;try{const had=g.players.map(p=>p.offer);G.tick(g,1/30);g.players.forEach((p,i)=>{if(p.offer!==had[i])offer(p)});
  if(g.state==='game')all(g,G.snapshot(g));else{all(g,{t:'end',...g.result});lobby(g);}}catch(e){console.error(e)}}),1000/30);
const server=http.createServer((q,r)=>fs.readFile(__dirname+'/public/index.html',(e,d)=>{r.writeHead(e?500:200,{'content-type':'text/html; charset=utf-8'});r.end(d)}));
let id=0;const wss=new WebSocketServer({server,maxPayload:2048});
wss.on('connection',ws=>{let g,p;ws.on('pong',()=>ws.dead=0);
  ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m)return;const kind=(m.kind|0)&3;
    if(!g){if(m.t==='back'){const r=rooms.get(m.code),o=r?.players.find(o=>o.token===m.token);if(!o)return send(ws,{t:'err',m:'La sesión ha caducado'});g=r;p=o;const old=p.ws;p.ws=ws;p.off=0;if(old!==ws)old.terminate();lobby(g);if(g.state==='game'){send(ws,{t:'start'});offer(p);}return;}
      if(m.t!=='create'&&m.t!=='join')return;let code=String(m.code||'').toUpperCase();
      if(m.t==='create'){do code=crypto.randomBytes(4).toString('hex').slice(0,5).toUpperCase();while(rooms.has(code));rooms.set(code,{code,players:[],state:'lobby'});}
      const r=rooms.get(code);if(!r||r.players.length>3||r.state!=='lobby')return send(ws,{t:'err',m:'La sala no existe, está llena o ya ha empezado'});
      g=r;p={id:++id,ws,token:crypto.randomUUID(),name:String(m.name||'Farolero').slice(0,12),kind,in:{},press:{}};g.players.push(p);send(ws,{t:'token',code,token:p.token});return lobby(g);}
    if(m.t==='in'){p.in=m;if(m.dash)p.press.dash=1;if(m.plant)p.press.plant=1;}
    else if(m.t==='kind'&&g.state==='lobby'){p.kind=kind;lobby(g);}
    else if(m.t==='start'&&g.state==='lobby'&&p===g.players.find(q=>!q.off)){G.newRun(g);all(g,{t:'start'});}
    else if(m.t==='pick'&&g.state==='game'){G.pickBoon(g,p,m.i|0);offer(p);}});
  ws.on('close',()=>{if(!g||p.ws!==ws)return;const r=g,q=p,since=q.off=Date.now();q.in={};q.offer=null;
    setTimeout(()=>{if(q.off!==since)return;r.players=r.players.filter(x=>x!==q);if(!r.players.length)rooms.delete(r.code);else lobby(r)},r.state==='game'?90000:8000);});});
setInterval(()=>wss.clients.forEach(c=>{if(c.dead)return c.terminate();c.dead=1;c.ping()}),10000);
server.listen(process.env.PORT||3000,()=>console.log('Umbra en http://localhost:'+server.address().port));
