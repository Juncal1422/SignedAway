import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { ELEMENTS, ZODIAC_SIGNS } from '../src/data/zodiacData.js';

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

const cloaks = [0xce654d, 0x70996d, 0x83a7c7, 0x58b2b3, 0xd69a58, 0x87ab67,
  0xb39ad1, 0x527cb7, 0xc07d9d, 0x91a77f, 0x84bddc, 0x729ac2];

atlas('sprites/player.png', 60, 12, (p, frame, sign) => {
  const cloth = cloaks[sign], shade = blend(cloth, ink, 0.55), light = blend(cloth, pale, 0.52);
  const gait = frame < 10 ? frame / 10 : (frame - 10) / 16;
  const wave = Math.sin(gait * TAU);
  const run = frame >= 10 && frame < 26, cast = frame >= 26 && frame < 36;
  const dash = frame >= 36 && frame < 44, hurt = frame >= 44 && frame < 50;
  const slash = frame >= 50;
  const action = cast ? (frame-26)/9 : slash ? (frame-50)/9 : 0;
  const step = run ? wave * 4.4 : 0;
  const recoil = hurt ? Math.sin((frame-43)/7*Math.PI) : 0;
  const lunge = dash ? Math.sin((frame-35)/9*Math.PI)*4 : 0;
  const x = 15 + lunge - recoil*2.8 + Math.sin(action*Math.PI*2-1)*Number(cast || slash);
  const y = 13 + (run ? -Math.abs(Math.cos(gait*TAU))*1.5 : wave*0.42) + recoil + lunge/3;
  const tip = 7 - lunge + wave*1.8, hem = y + 10 - lunge;
  // Capa de viaje abierta, forro de otro tono y broche de hombro.
  p.poly([[x-3,y-2],[x+2,y],[x-1,y+8],[tip+2,hem+2],[tip-3,hem],[tip,hem-2],[x-6,y+2]],shade,ink);
  p.poly([[x-4,y],[x-3,y+3],[tip+1,hem],[tip-1,hem-1]],cloth);
  p.line(tip-2,hem,tip+2,hem+1.5,light,0.5);
  for (const side of [-1,1]) {
    const kneeX = x + side*step*0.52 + 1;
    const toe = 15 + side*step - lunge*0.65;
    const foot = 26 - (run ? Math.max(0,side*Math.cos(gait*TAU))*2.4 : 0);
    p.line(x+side,y+6,kneeX,y+9,side<0?ink:0x606077,2.3);
    p.line(kneeX,y+9,toe,foot,0x423b4a,2);
    p.line(toe-0.6,foot,toe+1.7,foot+0.3,ink,1.5);
    p.line(kneeX-0.4,y+9,kneeX+0.5,y+9.4,metal,0.5);
  }
  p.poly([[x-3,y-2],[x+3,y-2],[x+4,y+1],[x+2,y+5],[x+3,y+8],[x-1,y+7],[x-4,y+8],[x-3,y+3]],cloth,ink);
  p.line(x-2,y,x+2,y+4,0x6c4d47,1.2);
  p.line(x-3,y+4.4,x+2,y+5,metal,0.5);
  p.rect(x+1,y+4.5,1,1,0xf8c171);
  const crest = sign % 3;
  p.poly([[x-5,y-3],[x-5.5,y-5.5],[x-3-crest,y-8.5],[x+0.5,y-9.1],[x+4,y-7.2],[x+4.6,y-4],[x+2,y-1.7],[x-2,y-1]],shade,ink);
  p.poly([[x-4,y-5],[x-3,y-7.4],[x+0.8,y-8.4],[x+3.7,y-6.6],[x+1.8,y-6.8]],light);
  p.poly([[x-0.6,y-4.5],[x+4.3,y-5.4],[x+4,y-3.6],[x+2.2,y-2.5],[x,y-3]],skin);
  p.line(x+1.2,y-4.3,x+3.5,y-4.8,ink,0.5);
  p.dot(x+3,y-4.2,pale);
  p.poly([[x-4,y-2.8],[x+2,y-1.8],[x+1,y],[x-2,y-0.4],[tip,hem-3],[tip-1.4,hem-4.3]],light);
  const arm = action*Math.PI*1.55-1.1;
  const handX = x+(cast||slash?4+3*Math.sin(arm):3.5+step*0.37);
  const handY = y+(cast||slash?2-2.5*Math.cos(arm):3.4);
  p.line(x+2,y-0.8,handX,handY,shade,2.2);
  p.oval(x+2.4,y-1,2.1,1.25,metal,ink);
  p.line(handX-0.7,handY+0.2,handX+0.5,handY-0.2,skin,1.3);
  if (slash) {
    const angle = -2.2 + action*3.3;
    const dx=Math.cos(angle), dy=Math.sin(angle);
    p.poly([[handX,handY],[handX+4*dx-dy,handY+4*dy+dx],[handX+8*dx,handY+8*dy],[handX+4*dx+dy,handY+4*dy-dx]],metal,ink);
    p.line(handX+2*dx,handY+2*dy,handX+8*dx,handY+8*dy,pale,0.5);
  } else if (cast) {
    const power = ELEMENTS[ZODIAC_SIGNS[sign].element].color;
    for(let i=0;i<4;i++) {
      const theta=action*5+i*Math.PI/2, r=1.5+Math.sin(action*Math.PI)*2.2;
      p.line(handX+Math.cos(theta)*r,handY+Math.sin(theta)*r,handX+Math.cos(theta)*(r+1),handY+Math.sin(theta)*(r+1),power,0.5);
    }
  }
});

const monsterColors = [0xcf735b, 0xa49b68, 0x9f9fcd, 0x62aab9];
function bossRegalia(p, variant, x, y, pose, shine, element) {
  const wave = Math.sin(pose * TAU / 10) * 1.7;
  switch (variant) {
    case 0:
      p.poly([[x-8,y-6],[x-12,y-9],[x-13,y-13],[x-9,y-12],[x-5,y-9]], shine, ink);
      p.poly([[x+5,y-8],[x+11,y-13],[x+12,y-10],[x+9,y-6]], shine, ink);
      break;
    case 1:
      p.oval(x-8, y, 5.6, 4.8, element, shine);
      p.oval(x+8, y, 5.6, 4.8, element, shine);
      break;
    case 2:
      p.oval(x-7, y-9+wave, 3.5, 5, element, shine);
      p.oval(x+8, y-8-wave, 3.5, 5, shine, ink);
      break;
    case 3:
      p.oval(x, y+1, 12.8, 8.5, element, shine);
      p.line(x-11,y-1,x-8,y-5,ink,2);
      p.line(x+7,y-5,x+11,y-1,shine,2);
      break;
    case 4:
      for (let spoke = 0; spoke < 10; spoke++) {
        const angle = spoke * TAU / 10;
        p.line(x + Math.cos(angle) * 6, y-4 + Math.sin(angle) * 6,
          x + Math.cos(angle) * (10 + spoke % 2), y-4 + Math.sin(angle) * (9 + wave / 2), shine, 2);
      }
      break;
    case 5:
      p.line(x-7,y+5,x-11,y+10,element,2);
      p.line(x-7,y+5,x-13,y+1,shine);
      p.line(x+6,y-5,x+10,y-13,element,2);
      p.dot(x+10,y-13,pale);
      break;
    case 6:
      for (const side of [-1, 1]) {
        p.poly([[x + 5 * side,y-1],[x + 12 * side,y-7+wave],[x + 10 * side,y+4],[x + 7 * side,y+8]], shine, ink);
      }
      break;
    case 7:
      p.line(x-5,y+5,x-11,y-1,element,3);
      p.line(x-11,y-1,x-10,y-8+wave,shine,2);
      p.line(x-10,y-8+wave,x-5,y-11,element,2);
      p.line(x-5,y-11,x-3,y-9,pale);
      break;
    case 8:
      p.oval(x+7,y-2,6.6,11.4,element,shine);
      p.line(x+6,y-12,x+6,y+8,pale);
      break;
    case 9:
      p.poly([[x-11,y+4],[x-11,y-3],[x-8,y-9],[x-5,y-5],[x-4,y+5]], element, shine);
      p.poly([[x+6,y+4],[x+7,y-5],[x+11,y-10],[x+13,y+3]], element, shine);
      break;
    case 10:
      p.oval(x-8,y+3+wave,5.5,6.5,element,shine);
      p.line(x-10,y-4+wave,x-6,y-4+wave,pale);
      break;
    case 11:
      p.poly([[x-4,y+2],[x-12,y-7],[x-10,y+4],[x-14,y+10+wave],[x-6,y+9]], shine, ink);
      p.line(x+5,y-4,x+11,y-8-wave,element,2);
      break;
  }
}

function creature(p, kind, row, pose, boss = false, variant = 0) {
  const element = monsterColors[row];
  const armor = blend(element, ink, 0.35);
  const shine = blend(element, pale, 0.49);
  const phase = pose * TAU / 10;
  const walk = pose < 10 ? 2.7 * Math.sin(phase) : 0;
  const strike = pose >= 10 && pose < 16 ? Math.sin((pose-10)/6*Math.PI)*4.7 : 0;
  const lean = pose >= 16 ? -2.8*(20-pose)/4 : strike / 2;
  const body = boss ? 8 : kind === 0 ? (row === 1 ? 7 : 6) : 5;
  const y = 15 - (pose < 10 ? Math.abs(Math.cos(phase))*1.1 : 0);
  const x = 15 + lean;
  if (boss) bossRegalia(p, variant, x, y, pose, shine, element);
  if (kind === 2 && row === 2) {
    p.poly([[x, y - 10], [x + 7, y - 1], [x + 3, y + 7], [x - 4, y + 10], [x - 8, y + 2]], armor, ink);
    p.line(x - 7, y + 2, x + 7, y - 2, shine);
    p.line(x - 6, y + 5, x + 3, y + 5, element);
  } else {
    p.line(x - 3, y + 4, x - 4 - walk, y + 10, ink, 3);
    p.line(x + 3, y + 4, x + 4 + walk, y + 9, armor, 3);
    p.poly([[x - body - 2, y + 3], [x - body, y - 3], [x, y - 8], [x + body - 1, y - 5],
      [x + body, y + 5], [x + 1, y + 9], [x - body, y + 7]], armor, ink);
    p.poly([[x - body + 1, y - 2], [x, y - 5], [x + body - 1, y - 3], [x + body - 3, y + 2], [x - 4, y + 4]], element, null);
    p.line(x - body, y, x - body - 1, y + 5, shine);
    p.line(x - 4, y + 4, x + 4, y + 4, ink);
  }
  const crest = boss ? variant % 3 : kind;
  if (crest === 0) {
    p.poly([[x - 6, y - 5], [x - 9, y - 9], [x - 8, y - 13], [x - 4, y - 8],
      [x + 4, y - 8], [x + 8, y - 11], [x + 6, y - 5]], shine, ink);
  } else if (crest === 1) {
    p.poly([[x - 5, y - 6], [x - 7, y - 12], [x - 1, y - 9], [x + 2, y - 13], [x + 7, y - 8], [x + 5, y - 5]], element, ink);
  } else {
    p.poly([[x - 5, y - 7], [x - 2, y - 12], [x + 4, y - 10], [x + 6, y - 6]], shine, ink);
  }
  p.rect(x - 3, y - 5, 7, 3, ink);
  p.rect(x + 1, y - 4, 3, 1, pale);
  if (kind === 0) {
    p.line(x + 5, y + 2, x + 8 + strike, y - 5, ink, 3);
    p.line(x + 6, y + 1, x + 9 + strike, y - 7, metal);
    p.dot(x + 8 + strike, y - 7, pale);
  } else if (kind === 1) {
    p.line(x + 4, y, x + 10 + strike, y - 1, ink, 3);
    p.line(x + 4, y, x + 12 + strike, y - 1, shine);
    p.line(x + 9, y - 5, x + 10, y + 3, element);
  } else {
    const orbit = (pose % 4) * Math.PI / 2;
    p.oval(x + 8 + Math.cos(orbit) * 3, y - 1 + Math.sin(orbit) * 4, 2.5, 2.5, shine, ink);
    p.dot(x + 8 + Math.cos(orbit) * 3, y - 1 + Math.sin(orbit) * 4, pale);
  }
  if (boss) {
    const trim = [0xebbd82, 0xbac6ab, 0xddb4dc, 0xb1e3e3][row];
    p.line(x - body + 1, y + 5, x + body - 1, y + 5, trim);
    p.line(x - body + 3, y + 6, x + 1, y + 8, element);
    p.dot(x + 2, y - 2, trim);
  }
  // Material del peto y junturas visibles a resolución nativa.
  for (let i=0;i<3;i++) {
    const sx=x-3+i*1.9, sy=y+0.8+Math.sin(phase+i)*0.42;
    if(row===0) p.line(sx,sy,sx+1.1,sy-1.5,0xffae65,0.5);
    if(row===1) p.poly([[sx,sy-1],[sx+1.3,sy-0.5],[sx+0.4,sy+1.5]],shine);
    if(row===2) p.line(sx-1,sy+1,sx+1,sy-1,0xd2c7ff,0.5);
    if(row===3) p.oval(sx,sy,1.1,0.75,armor,shine);
  }
  if (pose >= 16) p.line(x - 7, y + 4, x + 6, y - 8, pale);
}
const biomeOrder = ['fire', 'earth', 'air', 'water'];
atlas('sprites/enemies.png', 20, 12, (p, pose, index) => creature(p, index % 3, Math.floor(index / 3), pose));
atlas('sprites/bosses.png', 20, 12, (p, pose, index) => {
  const sign = ZODIAC_SIGNS[index];
  creature(p, [0, 0, 1, 2, 0, 2, 1, 0, 1, 0, 2, 2][index], biomeOrder.indexOf(sign.element), pose, true, index);
});

function shard(p, x, y, radius, color, highlight, skew = 0) {
  p.poly([[x - radius, y], [x + skew, y - radius * 0.62], [x + radius, y], [x - skew, y + radius * 0.62]], color);
  p.line(x - radius + 1, y, x + radius - 1, y, highlight);
}

const spells = ['ember', 'shield', 'razor', 'wave', 'flare', 'totem', 'boomerang', 'needle', 'meteor', 'trap', 'ring', 'orb'];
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
atlas('tilesets/gothic_dungeon_tileset.png', 10, 4, (p, tile, biome) => {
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
  if (tile === 2) {
    p.rect(0, 0, 32, 25, dark);
    p.rect(1, 1, 30, 1, trim);
    p.rect(0, 2, 1, 23, trim);
    p.rect(0, 25, 32, 3, seam);
    p.rect(0, 28, 32, 4, ink);
    if (biome === 0) {
      // Arcos de basalto con aberturas que dejan ver la fragua.
      p.poly([[1,22],[1,10],[6,5],[12,5],[15,10],[15,22]],seam,trim);
      p.poly([[3,21],[3,12],[7,8],[10,8],[13,12],[13,21]],ink);
      p.poly([[17,22],[17,10],[22,5],[27,5],[30,10],[30,22]],seam,trim);
      for(const x of [6,10,21,25]) {
        p.line(x,12,x,20,terrain,1.4);
        p.line(x,16,x,20,energy,0.5);
      }
    } else if (biome === 1) {
      for(const [x,y,w] of [[1,4,11],[14,3,16],[2,13,17],[21,14,9]]) {
        p.poly([[x,y+2],[x+2,y],[x+w,y+1],[x+w-1,y+7],[x+2,y+8]],dark,seam);
        p.line(x+2,y+1,x+w-1,y+2,trim,0.5);
      }
      p.line(18,1,13,11,energy,0.8);p.line(13,11,16,16,terrain);
    } else if (biome === 2) {
      for(const x of [3,14,25]) {
        p.poly([[x,21],[x,5],[x+2,2],[x+4,5],[x+4,21]],trim,seam);
        p.line(x+2,5,x+2,21,dark,0.7);
      }
      p.line(0,22,31,22,trim);
    } else {
      for(const x of [4,14,24]) {
        p.poly([[x-2,7],[x+2,4],[x+6,7],[x+5,15],[x+2,20],[x-1,16]],terrain,seam);
        p.line(x,8,x+2,6,trim,0.7);p.line(x+2,13,x+2,17,energy,0.5);
      }
    }
    return;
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
