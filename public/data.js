// Datos compartidos por servidor y cliente
(function(o){o.D={
MAT:{hierba:['Hierba lunar',4],seta:['Seta umbría',5],mineral:['Mineral',7],esencia:['Esencia',22]},
// nombre, taller (0 alquimia, 1 forja, 2 cocina; -1 solo expedición), receta, precio base, calidad, color
PROD:[['Poción',0,{hierba:2},18,1,'#ff6b81'],['Veneno',0,{seta:2},24,1,'#8fdc5a'],['Elixir',0,{hierba:2,esencia:1},65,2,'#b98cff'],['Daga',1,{mineral:2},32,1,'#cfd6e6'],['Armadura',1,{mineral:4},70,2,'#8aa0c0'],['Estofado',2,{seta:1,hierba:1},17,1,'#e0a04f'],['Reliquia',-1,{},180,3,'#ffd24a'],['Hidromiel',2,{hierba:2},22,1,'#ffc04f'],['Amuleto',1,{mineral:2,esencia:1},90,2,'#7ee0c2'],['Antídoto',0,{seta:1,hierba:1},28,1,'#7fd0ff']],
UP:[['Más estanterías',120],['Talleres rápidos',90],['Decoración cálida',70],['Mapa de la cripta',160]]};
})(typeof module!=='undefined'?module.exports:window);
