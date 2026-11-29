import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { ELEMENTS, ZODIAC_SIGNS } from '../src/data/zodiacData.js';
import { PLAYER_COLUMNS, PLAYER_FACING_FRAMES } from '../src/art/playerFrames.js';

const output = fileURLToPath(new URL('../public/assets/', import.meta.url));
const force = process.argv.includes('--force');
const size = 64;
const ink = 0x151725;
const pale = 0xffefd3;
const skin = 0xd9a48f;
const metal = 0xc2ced0;
const TAU = Math.PI * 2;

function save(name, image) {
  const path = resolve(output, name);
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, PNG.sync.write(image, { filterType: 0, deflateStrategy: 0, deflateLevel: 9 }), { flag: force ? 'w' : 'wx' });
    console.log(`Generado ${name} (${image.width}×${image.height})`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.log(`Conservado ${name}`);
  }
}

function blend(left, right, amount) {
  const channel = (shift) => Math.round(((left >> shift) & 255) * (1 - amount) + ((right >> shift) & 255) * amount);
  return channel(16) << 16 | channel(8) << 8 | channel(0);
}

// Todos los trazos se rasterizan directamente en la rejilla de 64, con
// recorte por celda para que las siluetas de una pose no invadan la siguiente.
function pen(image, column, row) {
  function dot(x, y, color, alpha = 255) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const index = ((row * size + y) * image.width + column * size + x) * 4;
    image.data[index] = color >> 16;
    image.data[index + 1] = color >> 8 & 255;
    image.data[index + 2] = color & 255;
    image.data[index + 3] = alpha;
  }

  function rect(x, y, width, height, color, alpha = 255) {
    for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) dot(x + dx, y + dy, color, alpha);
  }

  function line(x0, y0, x1, y1, color, width = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      rect(x0 + (x1 - x0) * t - (width - 1) / 2, y0 + (y1 - y0) * t - (width - 1) / 2, width, width, color);
    }
  }

  function poly(points, color, edge = null) {
    const low = Math.floor(Math.min(...points.map((point) => point[1])));
    const high = Math.ceil(Math.max(...points.map((point) => point[1])));
    for (let y = low; y <= high; y++) {
      const crossing = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay > y + 0.5) !== (by > y + 0.5)) crossing.push(ax + (bx - ax) * (y + 0.5 - ay) / (by - ay));
      }
      crossing.sort((a, b) => a - b);
      for (let i = 0; i < crossing.length; i += 2) {
        for (let x = Math.ceil(crossing[i]); x < crossing[i + 1]; x++) dot(x, y, color);
      }
    }
    if (edge !== null) points.forEach(([x, y], index) => {
      const [ex, ey] = points[(index + 1) % points.length];
      line(x, y, ex, ey, edge);
    });
  }

  function oval(x, y, rx, ry, color, edge = null) {
    for (let dy = -Math.ceil(ry); dy <= ry; dy++) {
      for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
        const distance = Math.hypot(dx / rx, dy / ry);
        if (distance <= 1) dot(x + dx, y + dy, edge !== null && distance > 0.78 ? edge : color);
      }
    }
  }
  return { dot, rect, line, poly, oval };
}

// Las siluetas comparten proporciones de diseño. Los contornos, facetas y
// costuras se muestrean sobre los 64 píxeles físicos de cada celda.
function designPen(p) {
  return {
    rect: (x,y,w,h,...style) => p.rect(2*x,2*y,2*w,2*h,...style),
    dot: (x,y,...style) => p.dot(2*x,2*y,...style),
    line: (x,y,u,v,c,w=0.75) => p.line(2*x,2*y,2*u,2*v,c,Math.max(1,Math.round(w*2))),
    oval: (x,y,a,b,...style) => p.oval(2*x,2*y,2*a,2*b,...style),
    poly: (points,...style) => p.poly(points.map(([x,y]) => [2*x,2*y]),...style),
  };
}

function atlas(name, columns, rows, draw) {
  const image = new PNG({ width: size * columns, height: size * rows });
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) draw(designPen(pen(image, column, row)), column, row);
  save(name, image);
}

atlas('sprites/player.png', PLAYER_COLUMNS, 16, (p, column, row) => {
  const facing = Math.floor(row / 2);
  const frame = (row * PLAYER_COLUMNS + column) % PLAYER_FACING_FRAMES;
  // Proyección de la zancada y las extremidades sobre dos ejes del suelo.
  const angle = facing * TAU / 8, dx = Math.cos(angle), dy = Math.sin(angle);
  const walk = frame >= 10 && frame < 26, dash = frame >= 36 && frame < 44;
  const hurt = frame >= 44 && frame < 50, slash = frame >= 50 && frame < 60, cast = frame >= 26 && frame < 36;
  const lunge = frame >= 60 && frame < 72;
  const kickback = frame >= 72 && frame < 84;
  const stomp = frame >= 84;
  const phase = (walk ? (frame - 10) / 16 : frame / 10) * TAU;
  const motion = (lunge || kickback || stomp) ? (frame % 12) / 11 : 0;
  const drive = Math.sin(motion * Math.PI);
  const swing = walk ? Math.sin(phase) : 0;
  const recoil = hurt ? -2.3 * Math.sin((frame-43)*Math.PI/7) : 0;
  const thrust = dash ? 3.4*Math.sin((frame-35)*Math.PI/9) : lunge ? 3*drive : kickback ? -2.3*drive : recoil;
  const lean = dash ? 11 : walk ? 8.5 + Math.cos(phase*2)*1.35 : lunge ? 11*drive : kickback ? -9*drive : stomp ? 2*drive : 0;
  const lift = walk ? -1.7*Math.abs(Math.cos(phase)) : stomp ? -2.6*drive : dash ? -1.4 : 0.35*Math.sin(phase);
  const cx = 16 + dx*(thrust-0.2*lean), cy = 14.6 + dy*thrust*0.65 + lift;
  const point = (side,forward,height) => {
    const tilt = Math.max(0,(12-height)/20)*lean;
    return [cx - side*dy + (forward+tilt)*dx, cy + (side*dx + (forward+tilt)*dy)*0.55 + height];
  };
  const poly = (points,color) => p.poly(points.map(args => point(...args)),color,ink);
  const cloth=0xc47c6a, dark=0x71495b, light=0xf2c3a0;
  const sides = dx >= 0 ? [-1,1] : [1,-1];
  for (const side of sides) {
    const extension = dash ? 3.9 : lunge ? 6*drive : kickback ? -4*drive : 0;
    const stride = side*(swing*6.6+extension);
    const knee = point(side*2,stride*0.55,7.8);
    const footHeight = 12-Math.max(0,side*swing)*4-(side>0 && stomp ? 3*drive : 0);
    const foot = point(side*2,stride,footHeight);
    p.line(...point(side,0,4),...knee,0x514d63,2.5);
    p.line(...knee,...foot,ink,2.2);
    p.line(...foot,...point(side*2,stride+1.5,footHeight),0x75675f,1.4);
  }
  const cape = () => {
    const wind = (dash ? 9 : walk ? 5 : lunge ? 7*drive : kickback ? -4*drive : 2) + Math.sin(phase)*1.7;
    poly([[-3,-1,-3],[3,-1,-3],[4,-wind,4],[2,-wind-2,8+Math.sin(phase)*2],[-1,-wind,7.8],[-4,-wind-1,8]],dark);
    p.line(...point(-2,-1,-2),...point(-3,-wind,6.5),cloth,1.3);
    p.line(...point(0,-2,0),...point(1,-wind-1,7),light,0.5);
  };
  if (dy>=0) cape();
  const [bodyX,bodyY] = point(0,0,1);
  p.oval(bodyX,bodyY,3.4+Math.abs(dy),4.3,cloth,ink);
  poly([[-3,-1,-3],[3,-1,-3],[3,1,3],[-3,1,3]],cloth);
  p.line(...point(-3,1.2,3),...point(3,1.2,3),0x685347,1.2);
  const progress = slash ? (frame-50)/9 : cast ? (frame-26)/9 : 0;
  for(const side of sides) {
    const lead = side===1 && (cast||slash||lunge||kickback);
    const hand = point(side*(lead ? 3+Math.cos(progress*Math.PI)*2 : 3),lead ? (lunge ? 3+6*drive : kickback ? 5-4*drive : 2+5*Math.sin(progress*Math.PI)) : -side*swing*4.2,lead ? -drive*2 : 3);
    p.line(...point(side*2,0,-2),...hand,dark,2.1);
    p.oval(...hand,1.1,1.2,skin);
    if(lead && slash) {
      const a=angle+(progress-0.5)*2.7;
      p.line(...hand,hand[0]+7*Math.cos(a),hand[1]+6*Math.sin(a)-1,metal,1.5);
    }
    if(lead && cast) p.oval(hand[0]+dx*2,hand[1]+dy*2,1+Math.sin(progress*Math.PI)*1.6,1.6,light,pale);
  }
  if(dy<0) cape();
  const [hx,hy] = point(0,0,-6);
  p.oval(hx,hy,4.8,5.2,dark,ink);
  p.poly([[hx-4,(hy+6)-7],[hx-2,(hy+6)-10],[hx+1,(hy+6)-10.6],[hx+3.6,(hy+6)-8.4],[hx,(hy+6)-8.9]],cloth);
  if(dy>=-0.1) {
    const fx=hx+dx*2.5, fy=(hy+6)-5+dy;
    p.oval(fx,fy,2.1+Math.abs(dy)*1.4,2.2,skin,ink);
    p.line(fx-1.3,fy-0.7,fx+1.3,fy-0.7,ink,0.6);
    p.dot(fx+dx,fy-0.4,pale);
  } else {
    p.line(hx+dx,(hy+6)-9,hx+dx*2-1,(hy+6)-4,cloth,0.7);
    p.line(hx+dx*2-1,(hy+6)-4,hx,(hy+6)-2,light,0.5);
  }
  p.line(...point(-3,0,-1),...point(2,0,-0.3),light,1);
});

const hides = [0xbb675e,0x88956c,0x9291cc,0x5f9ca2,0xdd9753,0x8cae7a,
  0xb99ac4,0x7866a4,0xb87960,0x9ca5a4,0x7eb3c7,0x6bb6a4];

function zodiacBeast(p, sign, pose, role, boss=false) {
  const phase = TAU * pose/10;
  const stride = pose<10 ? Math.sin(phase) : 0;
  const strike = pose>=10 && pose<16 ? Math.sin((pose-10)/6*Math.PI) : 0;
  const recoil = pose>=16 ? (20-pose)/4 : 0;
  const x = 15.4 + 1.9*strike-1.8*recoil;
  const y = 16.6 - Math.abs(stride)*0.9 + recoil;
  const hide = hides[sign], deep = blend(hide,ink,0.50), lit = blend(hide,pale,0.48);
  const gold = boss ? 0xf3cb80 : lit;
  const oval = (u,v,a,b,c,e=ink) => p.oval(x+u,y+v,a,b,c,e);
  const line = (a,b,c,d,t,w=1) => p.line(x+a,y+b,x+c,y+d,t,w);
  const poly = (pts,c,e=ink) => p.poly(pts.map(([u,v])=>[x+u,y+v]),c,e);
  const eye = (u,v) => { oval(u,v,1.15,0.9,ink);p.dot(x+u+0.5,y+v-0.2,pale); };
  const legs = (length=7) => {
    for(const [i,u] of [-5,-3,3,5].entries()) {
      const s = stride * (i%2 ? 1 : -1);
      line(u,2,u+s*1.4,5,deep,2.3);
      line(u+s*1.4,5,u+s*2.1-0.7,length,ink,1.7);
    }
  };
  switch(sign) {
    case 0: // Carnero lanudo con cuerno en espiral
      legs(8); oval(-2,0,7.5,5.5,hide);
      for(let i=0;i<5;i++) oval(-7+i*2.2,-3.4+Math.cos(i),2.4,2.5,lit,hide);
      poly([[2,-5],[7,-5],[11,-1],[10,1],[6,1],[3,-1]],deep);
      oval(3,-5,3.7,3.7,gold); oval(3.7,-4.7,1.9,2,deep);eye(7.4,-3);break;
    case 1: // Uro bajo de testuz blindada
      legs(8);poly([[-10,-3],[-7,-7],[0,-6],[5,-3],[8,3],[5,5],[-5,5],[-9,2]],hide);
      oval(6,-1,4.7,4,deep);poly([[5,-3],[10,-5],[12,-9],[12,-4],[9,0]],gold);
      poly([[2,-4],[2,-9],[0,-11],[4,-9],[5,-4]],lit);eye(7,-1);oval(9,1.5,2.5,1.4,hide);break;
    case 2: // Dos máscaras suspendidas unidas por una cinta
      for(const side of [-1,1]) {
        const h=side*stride*1.7;
        poly([[side*5-3,-6+h],[side*5+3,-7+h],[side*5+4,-2+h],[side*5,2+h],[side*5-3,-1+h]],side>0?lit:hide);
        eye(side*5+0.8,-3+h);
        poly([[side*5-2,1+h],[side*5+1,1+h],[side*6,6+h],[side*3,10+h],[side*4,5+h]],deep);
      }
      line(-4,2,0,4,lit);line(0,4,4,1,lit);break;
    case 3: // Cangrejo ancho, pinzas articuladas
      for(const s of [-1,1]) {
        for(let j=0;j<3;j++) {line(s*4,j,s*(9+j),j+1+stride,deep,1.5);line(s*(9+j),j+1+stride,s*(10+j),j+4,lit);}
        const v=-4-strike*2+s*stride;
        oval(s*9,v,3.6,2.8,hide);poly([[s*9,v],[s*12,v-4],[s*12,v-1],[s*10,v+1]],gold);
      }
      oval(0,0,6.8,4.4,hide);line(-4,-2,3,-3,lit);eye(-2,-3);eye(2,-3);break;
    case 4: // Felino con melena radial y cola alta
      legs(8);line(-5,1,-10,-2,deep,2);line(-10,-2,-11,-6+stride,hide,1.7);oval(-11,-7+stride,1.7,2.2,lit);
      oval(-2,0,6.7,3.8,hide);
      for(let i=0;i<10;i++){const a=i*TAU/10;
        poly([[4,-3],[4+7*Math.cos(a),-3+7*Math.sin(a)],[4+5*Math.cos(a+0.6),-3+5*Math.sin(a+0.6)]],i%2?deep:hide);}
      oval(5,-3,3.6,3.2,lit);eye(6,-4);break;
    case 5: // Espíritu vegetal en forma de campana
      for(const s of [-1,1]) {
        line(0,2,s*3,7,deep,2);line(s*3,7,s*(5+stride),9,lit);
        poly([[s*2,-1],[s*8,-4-stride],[s*6,0],[s*3,2]],hide);
      }
      poly([[0,-9],[4,-5],[3,-1],[7,5],[2,4],[0,6],[-2,4],[-7,5],[-3,-1],[-4,-5]],hide);
      poly([[-2,-8],[-5,-11],[-2,-11],[0,-9],[2,-13],[4,-12],[2,-8]],lit);eye(1,-5);break;
    case 6: // Balanza alada, dos platillos oscilan bajo el travesaño
      poly([[0,-9],[3,-5],[2,3],[0,8],[-2,3],[-3,-5]],lit);
      line(-9,-4-stride,9,-4+stride,gold,1.5);
      for(const s of [-1,1]) {
        const top=-4+s*stride;
        line(s*8,top,s*11,top+6,lit,0.6);line(s*8,top,s*5,top+6,lit,0.6);
        poly([[s*12,top+6],[s*5,top+6],[s*7,top+8],[s*10,top+8]],hide);
      }eye(0,-4);break;
    case 7: // Escorpión de cola segmentada
      for(let i=0;i<4;i++) {line(-3+i*2,1,-6+i*2,5+stride,lit);line(-6+i*2,5+stride,-4+i*2,6+stride,deep);}
      for(const [u,v,r] of [[-5,0,3],[-8,-2,2.5],[-10,-5,2],[-9,-8,1.8],[-6,-10,1.6]]) oval(u,v+stride,r,r,hide);
      poly([[-7,-11+stride],[-3,-11+stride],[-2,-7+stride]],gold);
      oval(0,1,5.8,3.4,deep);oval(5,0,3,2.7,hide);eye(6,-1);
      for(const h of [-2,2])poly([[6,h],[10+strike,h-2],[9,h],[12,h+1],[8,h+2]],lit);break;
    case 8: // Centauro arquero
      legs(9);oval(-3,2,6.4,3.4,hide);poly([[1,2],[0,-4],[3,-7],[6,-3],[4,2]],deep);
      oval(3,-7,2.9,3.2,lit);eye(4,-7);
      line(3,-3,8,-3-strike,lit,1.4);line(8,-9,11,-3,hide,1.6);line(11,-3,8,4,hide,1.6);
      line(8,-9,6-strike,-3,metal,0.5);line(6-strike,-3,8,4,metal,0.5);break;
    case 9: // Cabra marina de cola enroscada
      oval(-5,3,4.7,4.8,deep);oval(-5,3,2,2,lit);
      poly([[-7,4],[-2,5],[1,2],[2,-3],[5,-5],[6,0],[4,5],[0,8],[-6,8]],hide);
      oval(4,-4,3.7,3.4,lit);poly([[2,-6],[-1,-10],[-2,-13],[1,-11],[4,-6]],gold);
      poly([[5,-7],[5,-12],[7,-14],[7,-8]],lit);eye(6,-5);line(5,-1,4,2,deep,1.5);break;
    case 10: // Ánfora flotante, asas abiertas y chorro inferior
      for(const s of [-1,1]) {oval(s*4,-3,3.5,4.4,lit);oval(s*5,-3,1.7,2.6,ink);}
      poly([[-4,-9],[4,-9],[3,-6],[5,-3],[4,2],[1,5],[-2,4],[-5,0],[-5,-4],[-3,-6]],hide);
      line(-4,-8,4,-8,gold,1.5);line(-3,-2,3,-2,lit);
      for(let i=0;i<3;i++) {line(-1+i,4,i-2+stride,7+i,0x71c9db);p.dot(x+i-2+stride,y+9+i,pale);}break;
    case 11: // Dos peces nadan en sentidos opuestos
      for(const s of [-1,1]) {
        const v=s*(3.7+stride);
        poly([[-s*4,v],[-s*10,v-3],[-s*8,v],[-s*10,v+3]],lit);
        oval(s*1.4,v,5.7,2.8,s>0?hide:deep);
        poly([[-s*2,v-1],[s,v-5],[s*2,v-2]],lit);eye(s*4.6,v-0.4);
      }break;
  }
  // El equipo secundario distingue el papel sin ocultar la anatomía.
  if(boss) {
    const h = -12.3 + 0.65*stride;
    for(const [u,r] of [[-4,1.2],[0,1.7],[4,1.2]]) poly([[u,h-r],[u+r,h],[u,h+r],[u-r,h]],gold);
  } else if(role===1) {
    line(4,5,9,2-strike,metal,1.3);line(8,0,10,4,deep,1.4);
  } else if(role===2) {
    const a=phase*0.6;
    oval(8*Math.cos(a),-5+3*Math.sin(a),1.7,1.7,pale,lit);
  }
}
atlas('sprites/enemies.png',20,36,(p,pose,row)=>zodiacBeast(p,Math.floor(row/3),pose,row%3));
atlas('sprites/bosses.png',20,12,(p,pose,sign)=>zodiacBeast(p,sign,pose,0,true));

function shard(p, x, y, radius, color, highlight, skew = 0) {
  p.poly([[x - radius, y], [x + skew, y - radius * 0.62], [x + radius, y], [x - skew, y + radius * 0.62]], color);
  p.line(x - radius + 1, y, x + radius - 1, y, highlight);
}

const spells = ['ember', 'shield', 'razor', 'flare', 'flare', 'stonewave', 'bomb', 'needle', 'meteor', 'trap', 'windwave', 'frost'];
atlas('sprites/projectiles.png', 8, 40, (p, phase, index) => {
  const boss = index >= 28;
  const hostile = index < 16;
  const sign = ZODIAC_SIGNS[boss ? index - 28 : index - 16];
  const color = hostile ? [0xff886f, 0xe6a575, 0xeab3f0, 0xa7c5f7][Math.floor(index / 4)] : ELEMENTS[sign.element].color;
  const low = blend(color, ink, 0.36);
  const high = blend(color, pale, 0.77);
  const type = hostile ? ['needle', 'orb', 'razor', 'ring'][index % 4] : spells[boss ? index - 28 : index - 16];
  const drift = Math.sin(phase * TAU / 8) * 1.55;
  switch (type) {
    case 'ember':
      p.poly([[3, 18], [11, 16], [6, 13 + drift], [17, 15], [22, 12], [27, 16], [25, 19], [16, 21], [10, 20]], low);
      p.poly([[10, 18], [21, 14], [26, 16], [23, 19]], color);
      p.line(16, 18, 24, 16, high);
      break;
    case 'needle':
      p.poly([[3, 16], [17, 14], [24, 14], [29, 16], [24, 18], [9, 17]], color);
      p.line(10, 16, 27, 16, high);
      p.dot(7 - phase, 17 + drift, low);
      break;
    case 'razor':
    case 'boomerang': {
      const bend = type === 'razor' ? 4 : 7;
      p.poly([[8, 14 - bend], [23, 11], [25, 15], [22, 20], [8, 17 + bend], [18, 16]], color);
      p.line(14, 10 - bend / 2, 23, 11, high);
      p.line(23, 11, 25, 15, high);
      p.line(25, 15, 22, 20, low);
      break;
    }
    case 'meteor':
      p.poly([[2, 10 + drift], [14, 13], [8, 20], [24, 23], [29, 16], [22, 10]], low);
      p.oval(22, 16, 6.5, 5.5, color);
      p.oval(23, 15, 3.5, 3.5, high);
      p.line(10, 16 + drift, 18, 17, color);
      break;
    case 'orb':
      p.oval(17, 16, 6.5, 6.5, low);
      shard(p, 18, 16, 6, color, high, drift);
      p.line(15, 12, 19, 11, high);
      p.dot(19, 20, high);
      break;
    case 'ring':
      for (let i = 0; i < 8; i++) {
        const angle = (i + phase / 4) * TAU / 8;
        p.oval(16 + Math.cos(angle) * 7, 16 + Math.sin(angle) * 7, 2.2, 1.6, i % 2 ? color : high);
      }
      break;
    case 'shield':
      p.poly([[12,7],[22,10],[21,17],[16,24],[11,18]],low,high);
      p.line(16,10,16,20,color);
      break;
    case 'wave':
      for(let i=0;i<3;i++) p.poly([[4+i*3,21-i*2],[12+i*3,17-i*2],[17+i*3,10-i],[21+i*3,11-i],[19+i*3,15-i],[21+i*3,18-i]],i===1?high:color);
      break;
    case 'flare':
      p.poly([[4,23],[15,17],[21,8],[26,6],[23,13],[16,20]],color,high);
      break;
    case 'stonewave':
      for (let i=0;i<4;i++) {
        const x = 6+i*5, y = 17+Math.sin(i+phase/2)*3;
        p.poly([[x-3,y+4],[x-1,y-3],[x+2,y-4],[x+4,y],[x+2,y+4]],i%2?color:low);
        p.line(x-1,y-2,x+2,y-3,high);
      }
      break;
    case 'windwave':
      for (let i=0;i<3;i++) {
        const y=10+i*5;
        p.poly([[3+i*3,y],[21+i,y+drift],[29-i,y+2],[20+i,y+3]],i===1?high:color);
      }
      break;
    case 'bomb':
      p.oval(19,16,6,6,low,color);
      p.oval(21,14,2.8,2.4,color,high);
      p.line(8,17+drift,13,17,high);
      break;
    case 'frost':
      shard(p,19,16,9,color,high,3);
      p.poly([[14,16],[19,11],[24,16],[19,20]],high);
      for(let i=0;i<4;i++) p.dot(4+2*i,12+((phase+i*3)%9),color);
      break;
    case 'totem':
      p.poly([[10, 22], [12, 16], [12, 10], [17, 7], [21, 11], [23, 23], [18, 25]], low, ink);
      p.line(14, 12, 18, 9, high);
      p.line(15, 15, 18, 15 + drift, color);
      p.dot(17, 12 + drift, pale);
      break;
    case 'trap':
      p.poly([[8, 16], [16, 8], [24, 16], [16, 24]], color, high);
      shard(p, 16, 16, 5 + drift, low, high);
      break;
    default:
      for (let i = 0; i < 3; i++) {
        const length = type === 'shield' ? 6 + i * 2 : 8 + i * 2;
        p.line(8 + i * 2, 17 - i * 3, 8 + i * 2 + length, 16 - i * 3 + drift, i === 1 ? high : color);
        p.line(17 + i * 2, 17 + i, 20 + i * 2, 18 + i, low);
      }
  }
  const theta=phase*TAU/8;
  p.line(12+Math.cos(theta)*2,13+Math.sin(theta)*2,15+Math.cos(theta)*2,12+Math.sin(theta)*2,high,0.5);
  for (let i = 0; i < 3; i++) {
    p.dot(4 + i * 3 - phase, 14 + ((i * 3 + phase) % 7), i % 2 ? high : low);
  }
});

const stonePalettes = [
  [0x30232a, 0x57353a, 0x8f625f, 0x6c3030, 0xd36242],
  [0x28302a, 0x46553f, 0x859176, 0x4b6247, 0x98aa6b],
  [0x2a293b, 0x434963, 0x878ba6, 0x424e71, 0x99b8ed],
  [0x21323c, 0x365363, 0x7099a0, 0x255363, 0x65b5c3],
];
// La máscara conecta las cornisas entre celdas. La cara vertical solo
// aparece bajo un borde libre, también en los obstáculos del centro.
function drawWall(p, biome, mask, variant) {
  const [base,top,edge,face] = [
    [0x2e2930,0x655554,0xb19380,0x493c3f],
    [0x33372f,0x69715e,0xb5b296,0x474d42],
    [0x313440,0x727a89,0xbfc6c8,0x495261],
    [0x283a40,0x586e72,0x9fb8b6,0x39545a],
  ][biome];
  const north = mask&1, east = mask&2, south = mask&4, west = mask&8;
  const left = west ? 0 : 1.5, right = east ? 32 : 30.5;
  const back = north ? 0 : 1.5, front = south ? 32 : 24;
  p.rect(0,0,32,32,ink);
  p.rect(left,back,right-left,32-back,face);
  p.rect(left,back,right-left,front-back,top);
  const seam=blend(top,base,0.62), glint=blend(top,edge,0.34);
  // Dos hiladas desplazadas. Las juntas tienen grosor suficiente al jugar
  // en una ventana de 960 px; los cantos interiores son más suaves.
  for(const [i,y] of [0,11,22].entries()) {
    if(y>=front-1) continue;
    const high = Math.max(back,y), low = Math.min(front,y+11);
    const joint = 4+(variant*7+i*11+biome*3)%22;
    for(const [j,[a,b]] of [[left,joint],[joint,right]].entries()) {
      const slab=blend(top, j===i%2?edge:base,0.09 + variant*0.025);
      p.rect(a,high,b-a,low-high,slab);
      p.rect(a,high,b-a,1,glint);
    }
    p.rect(joint-0.5,high,1,low-high,seam);
    p.rect(left,low-1,right-left,1,seam);
    if(low-high>5){
      const u=left+3+(variant+i*7)%11, v=high+3;
      if(biome===0) p.poly([[u,v],[u+5,v-1],[u+8,v],[u+3,v+1.4]],seam,null);
      if(biome===1) {p.oval(u,v,2.5,1.3,0x626b50);p.oval(u+2,v+1,2,1,0x798265);}
      if(biome===2) p.line(u,v+2,u+6,v-1,glint,1);
      if(biome===3) {p.line(u,v,u+3,v+1,glint);p.line(u+3,v+1,u+6,v,glint);}
    }
  }
  if(!north) p.rect(left,back,right-left,1,edge);
  if(!west) p.rect(left,back,1,front-back,glint);
  if(!east) p.rect(right-1,back,1,front-back,base);
  if(!south) {
    p.rect(left,front-1.5,right-left,1.5,edge);
    p.rect(left,front,right-left,1,base);
    const joint=7+variant*7;
    p.line(joint,front+1,joint,29,base);
    p.rect(left,30,right-left,2,base);
  }
}

atlas('tilesets/gothic_dungeon_tileset.png', 58, 4, (p, tile, biome) => {
  if (tile >= 10 || tile === 2) {
    const variant = Math.max(0,tile-10);
    drawWall(p,biome,variant % 16, Math.floor(variant / 16));
    return;
  }
  const [floor, dark, trim, terrain, energy] = stonePalettes[biome];
  const seam = blend(floor, ink, 0.5);
  const dust = blend(floor, trim, 0.28);
  if (tile === 5) {
    p.poly([[4, 29], [4, 13], [8, 6], [14, 3], [20, 4], [26, 9], [28, 15], [28, 29]], dark, ink);
    p.poly([[9, 28], [9, 14], [13, 10], [19, 9], [23, 15], [23, 28]], ink, trim);
    p.line(6, 28, 26, 28, trim);
    p.dot(16, 7, energy);
    return;
  }
  p.rect(0, 0, 32, 32, tile >= 8 ? terrain : floor);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const grain = (x * 47 + y * 23 + x * y * 9 + tile * 91) % 85;
    if (grain < 5) p.dot(x, y, dust);
    else if (grain > 79) p.dot(x, y, seam);
  }
  // Filons de basalte, racines, incrustations et rides suivent le biome.
  for (let n=0;n<4;n++) {
    const x=3+(n*6+tile*3)%23, y=3+(n*9+tile*5)%24;
    const tint=blend(floor,energy,0.23);
    if(biome===0) p.poly([[x,y],[x+2,y-1],[x+4,y+0.5],[x+1,y+1]],tint);
    if(biome===1) {p.line(x,y,x+4,y+2,tint,0.5);p.line(x+2,y+1,x+3,y-0.5,tint,0.5);}
    if(biome===2) p.line(x,y,x+4,y-3,tint,0.5);
    if(biome===3) {p.line(x,y,x+2,y+0.5,tint,0.5);p.line(x+2,y+0.5,x+4,y-0.5,tint,0.5);}
  }
  if (tile >= 8) {
    const phase = tile - 8;
    const flow = phase ? energy : blend(energy, floor, 0.57);
    for (let i = 0; i < 4; i++) {
      if (biome === 0) {
        const y = 3 + i * 7;
        p.line(0, y + phase, 10, y + 4, flow);
        p.line(10, y + 4, 24, y + 1, flow);
        p.line(24, y + 1, 31, y + 4 - phase, flow);
      } else {
        const x = 2 + i * 5 + phase * 3;
        const y = 6 + i * 5;
        p.line(x, y, x + 9, y, flow);
        p.line(x + 9, y, x + 4, y + (biome === 2 ? 4 : 2), flow);
      }
    }
    return;
  }
  p.line(0, 31, 31, 31, seam);
  p.line(31, 0, 31, 31, seam);
  if (tile === 3) {
    p.line(7, 0, 13, 12, seam);
    p.line(13, 12, 11, 19, seam);
    p.line(11, 19, 18, 31, seam);
    p.line(12, 12, 19, 14, dust);
  } else if (tile === 4 || tile === 7) {
    p.poly([[5, 17], [16, 6], [27, 17], [16, 27]], dark, trim);
    shard(p, 16, 17, 6, energy, trim);
  } else if (tile === 6) {
    for (let i = 0; i < 5; i++) p.oval(4 + i * 5, 8 + (i * 11) % 18, 2.5, 1.3, dust, seam);
  } else if (biome === 2 || biome === 3) {
    p.line(4, 16, tile === 1 ? 26 : 15, 16, dust);
  }
});

// Los sellos vinculan la selección, el bestiario y los ataques de los jefes.
// Trazos independientes evitan diagonales espurias entre astas y barras.
const seals = [
  [[[16,25],[15,16],[13,10],[10,8],[7,9],[6,12],[8,15]],[[16,25],[17,16],[19,10],[22,8],[25,9],[26,12],[24,15]]],
  [[[8,7],[10,11],[13,13],[19,13],[22,11],[24,7]]],
  [[[9,8],[14,10],[18,10],[23,8]],[[9,24],[14,22],[18,22],[23,24]],[[13,10],[13,22]],[[19,10],[19,22]]],
  [[[24,10],[20,8],[15,8],[10,10],[8,13]],[[8,22],[12,24],[17,24],[22,22],[24,19]]],
  [[[10,17],[13,15],[12,11],[13,8],[16,7],[19,8],[21,11],[20,15],[17,20],[17,23],[19,25],[23,24]]],
  [[[7,21],[7,10],[9,9],[11,11],[11,21],[11,12],[14,9],[16,11],[16,21],[16,12],[19,10],[21,12],[21,20],[23,24]],[[17,24],[22,21],[25,16],[24,13],[21,14]]],
  [[[7,19],[13,19],[11,16],[11,13],[13,10],[16,9],[19,10],[21,13],[21,16],[19,19],[25,19]],[[7,23],[25,23]]],
  [[[7,21],[7,10],[9,9],[11,11],[11,21],[11,12],[14,9],[16,11],[16,21],[16,12],[19,10],[21,12],[21,19],[23,22],[26,22]],[[24,19],[27,22],[24,24]]],
  [[[8,24],[24,8],[17,8]],[[24,8],[24,15]],[[10,15],[17,22]]],
  [[[6,12],[9,9],[12,12],[14,20],[16,12],[18,9],[20,10],[20,16],[17,23],[14,25]],[[19,19],[22,17],[25,18],[25,21],[23,23],[20,22],[18,20]]],
  [[[6,15],[11,11],[14,14],[18,10],[21,13],[26,9]],[[6,22],[11,18],[14,21],[18,17],[21,20],[26,16]]],
  [[[8,7],[12,11],[13,16],[12,21],[8,25]],[[24,7],[20,11],[19,16],[20,21],[24,25]],[[8,16],[24,16]]],
];
atlas('ui/icons_zodiac.png', 12, 1, (p, index) => {
  const color = ELEMENTS[ZODIAC_SIGNS[index].element].color;
  const enamel = blend(ink, color, 0.13);
  const gleam = blend(color,pale,0.68);
  p.oval(16,16,14.8,14.8,ink);
  p.oval(16,16,13.8,13.8,enamel,blend(color,ink,0.52));
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    p.line(16+Math.cos(a)*12,16+Math.sin(a)*12,16+Math.cos(a)*13,16+Math.sin(a)*13,metal,0.5);
  }
  for(const points of seals[index]) {
    for(let i=1;i<points.length;i++) p.line(...points[i-1],...points[i],gleam,1.35);
  }
  if(index===1) p.oval(16,18.5,6,6,enamel,gleam);
  if(index===3) {p.oval(11,14,3,3,enamel,gleam);p.oval(21,18,3,3,enamel,gleam);}
  if(index===4) p.oval(9.5,18.5,3,3,enamel,gleam);
});
for (const [name, fill, border] of [
  ['panel', 0x252637, 0x65687b], ['button', 0x333444, 0x85829c],
]) {
  atlas(`ui/${name}_nineslice.png`, 1, 1, (p) => {
    p.rect(0,0,32,32,ink);
    p.rect(0.5,0.5,31,31,border);
    p.rect(1.5,1.5,29,29,fill);
    p.line(2,1,29,1,blend(border,pale,0.30),0.5);
    p.line(2,30,29,30,blend(fill,ink,0.55),0.5);
    for (const [x,y] of [[1,1],[30,1],[1,30],[30,30]]) p.dot(x,y,0xf0c894);
  });
}
