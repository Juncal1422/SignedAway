import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { ELEMENTS, ZODIAC_SIGNS } from '../src/data/zodiacData.js';
import { ALL_ELEMENTS } from '../src/data/elementalPowers.js';
import { attackAppearance, SPELL_ELEMENTS, SPELL_FRAMES } from '../src/art/attackEffects.js';
import { knight, foe, missile, spellEffect } from './art/combatSprites.js';
import { encodeIndexed } from './art/indexedPng.js';
import { PLAYER_COLUMNS, PLAYER_FACING_FRAMES } from '../src/art/playerFrames.js';

const output = fileURLToPath(new URL('../public/assets/', import.meta.url));
const force = process.argv.includes('--force');
const size = 64;
const ink = 0x151725;
const pale = 0xffefd3;
const metal = 0xc2ced0;
const TAU = Math.PI * 2;

function save(name, image) {
  const path = resolve(output, name);
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, encodeIndexed(image) ?? PNG.sync.write(image, { filterType: 0, deflateStrategy: 0, deflateLevel: 9 }), { flag: force ? 'w' : 'wx' });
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

function atlas(name, columns, rows, draw, native = false) {
  const image = new PNG({ width: size * columns, height: size * rows });
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const pixel = pen(image, column, row);
    draw(native ? pixel : designPen(pixel), column, row);
  }
  save(name, image);
}

atlas('sprites/player.png', PLAYER_COLUMNS, 16, (p, column, row) =>
  knight(p, (row * PLAYER_COLUMNS + column) % PLAYER_FACING_FRAMES, Math.floor(row / 2)), true);
atlas('sprites/enemies.png', 20, 36, (p, pose, row) =>
  foe(p, Math.floor(row / 3), pose, row % 3, false, blend), true);
atlas('sprites/bosses.png', 20, 12, (p, pose, sign) => foe(p, sign, pose, 0, true, blend), true);
atlas('sprites/projectiles.png', 8, 40, (p, pose, row) => {
  const sign = (row-16)%12;
  const color = row<16 ? [0xff8d77,0xddaa63,0xdba6ff,0x83c7f5][Math.floor(row/4)] :
    ELEMENTS[ZODIAC_SIGNS[sign].element].color;
  missile(p, pose, row, sign, color, blend);
}, true);
atlas('sprites/spells.png', SPELL_FRAMES*3, SPELL_ELEMENTS.length, (p, column, row) => {
  const element = SPELL_ELEMENTS[row];
  spellEffect(p, column%SPELL_FRAMES, Math.floor(column/SPELL_FRAMES),
    attackAppearance({element, spell:{}}).motif, ALL_ELEMENTS[element].color, blend);
}, true);

const stonePalettes = [
  [0x2b1d24,0x44303b,0xab6e5e,0xff945e],
  [0x222b25,0x394338,0x8b9b70,0xe0d291],
  [0x232438,0x343750,0x959cc4,0xe7bdff],
  [0x1c3038,0x304652,0x76a0ac,0x8cf5f4],
];

atlas('tilesets/gothic_dungeon_tileset.png', 58, 4, (p, tile, biome) => {
  const [ground,face,edge,magic] = stonePalettes[biome];
  const outline = blend(ground,ink,0.62);
  const light = blend(face,edge,0.43);
  if (tile>=10 || tile===2) {
    const value=Math.max(0,tile-10), mask=value%16, variant=Math.floor(value/16);
    const left=mask&8 ? 0 : 1.6, right=mask&2 ? 32 : 30.4;
    const top=mask&1 ? 0 : 2, bottom=mask&4 ? 32 : 24;
    p.rect(0,0,32,32,outline);
    p.rect(left,top,right-left,31-top,face);
    p.rect(left,top,right-left,bottom-top,light);
    const points=[[left,top],[right-0.5,top],[right-0.5,bottom-1],[left,bottom-1]];
    if (!(mask&1)) p.line(...points[0],...points[1],edge,1);
    if (!(mask&2)) p.line(...points[1],...points[2],face,1);
    if (!(mask&8)) p.line(...points[3],...points[0],edge,0.7);
    for (let course=0;course<3;course++) {
      const y=7+course*8;
      if(y>=bottom) break;
      p.line(left,y,right-0.5,y,face,0.8);
      const joint=4+(variant*7+course*13)%24;
      p.line(joint,y,joint+1,Math.min(bottom-1,y+7),face,0.7);
      p.line(left,y+1,Math.max(left,joint-1),y+1,blend(light,edge,0.2),0.5);
    }
    if(!(mask&4)) {
      p.rect(left,23.5,right-left,1,edge);
      p.rect(left,29.5,right-left,1.5,outline);
      const x=8+variant*8;
      p.poly([[x-4,27],[x,24.5],[x+4,27],[x,29]],outline);
      p.line(x-2,27,x+2,27,blend(face,magic,0.48),0.5);
    }
    return;
  }
  if(tile===5) {
    p.poly([[2,30],[2,16],[6,9],[16,2],[26,9],[30,16],[30,30]],face,ink);
    p.poly([[7,29],[7,16],[16,8],[25,16],[25,29]],ink,edge);
    p.poly([[11,30],[11,17],[16,12],[21,17],[21,30]],outline);
    for(const x of [4,28]) p.line(x,18,x,27,magic,0.8);
    p.line(3,30,29,30,edge);
    return;
  }
  p.rect(0,0,32,32,ground);
  if(tile>=8) {
    p.rect(0,0,32,32,face);
    const du=tile-8;
    for(let i=0;i<5;i++){
      const y=3+i*6, h=2+du*2;
      p.line(0,y,9,y+h,outline,2);
      p.line(9,y+h,21,y-1,outline,2);
      p.line(21,y-1,31,y+h,outline,2);
      p.line(10,y+h-1,20,y-1,blend(face,magic,du ? 0.68 : 0.27),0.8);
    }
    return;
  }

  const joint=9+tile*7%13;
  p.line(0,joint,31,joint,outline,0.7);
  p.line(joint,0,joint,joint,outline,0.7);
  p.line(31-joint,joint,31-joint,31,outline,0.7);
  for(let i=0;i<17;i++) {
    const x=(i*17+tile*9)%31, y=(i*7+i*i*3+tile*5)%31;
    p.line(x,y,x+i%3,y+0.5,blend(ground,edge,i%4===0?0.2:0.09),0.5);
  }
  if(tile===3) {
    p.line(12,2,16,12,outline);p.line(16,12,11,19,outline);p.line(11,19,15,29,outline);
  } else if(tile===4 || tile===7) {
    p.poly([[3,16],[16,3],[28,16],[16,29]],face,edge);
    p.poly([[6,16],[16,6],[25,16],[16,26]],outline);
    p.poly([[12,16],[16,10],[20,16],[16,22]],magic);
  } else if(tile===6) {
    for(let i=0;i<4;i++) { const x=5+i*7,y=8+(i*9)%18; p.poly([[x-2,y],[x+1,y-2],[x+3,y],[x,y+2]],face,outline); }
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
  p.poly([[9,2],[23,2],[30,9],[30,23],[23,30],[9,30],[2,23],[2,9]],ink,metal);
  p.poly([[10,4],[22,4],[28,10],[28,22],[22,28],[10,28],[4,22],[4,10]],enamel,color);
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
  ['panel', 0x201f2a, 0x83746f], ['button', 0x393044, 0xb19986],
]) {
  atlas(`ui/${name}_nineslice.png`, 1, 1, (p) => {
    p.rect(0,0,32,32,ink);
    p.rect(0.5,0.5,31,31,border);
    p.rect(1.5,1.5,29,29,fill);
    p.line(2,1,29,1,blend(border,pale,0.30),0.5);
    p.line(1,2,1,29,blend(border,fill,0.44),0.5);
    p.line(30,2,30,29,blend(border,fill,0.44),0.5);
    p.line(2,30,29,30,blend(fill,ink,0.55),0.5);
    for (const [x,y] of [[1,1],[30,1],[1,30],[30,30]]) p.dot(x,y,0xf0c894);
  });
}
