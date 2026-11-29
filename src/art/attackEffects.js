import { ALL_ELEMENTS } from '../data/elementalPowers.js';

export const SPELL_FRAMES = 12;
export const SPELL_ELEMENTS = Object.keys(ALL_ELEMENTS);

const elements = {
  fire: ['ember', 0xffe6a8], earth: ['shard', 0xe4ebac], air: ['ribbon', 0xeae8ff], water: ['droplet', 0xd6fdff],
  magma: ['ember', 0xffc878], plasma: ['orbit', 0xffe5ff], electricity: ['bolt', 0xfff9ac],
  storm: ['bolt', 0xaaf6ff], poison: ['droplet', 0xe7ff8f], sand: ['dust', 0xffdeb2],
  obsidian: ['shard', 0xfadfff], metal: ['shard', 0xf0fcff], light: ['ray', 0xffffed],
  life: ['leaf', 0xedffd0], magnetism: ['orbit', 0xffb7bb], energy: ['ray', 0xd4fff9],
  gravity: ['orbit', 0xe4d6ff], chaos: ['bolt', 0xffddc1], miasma: ['dust', 0xffcaa4],
  gas: ['dust', 0xd5ffdb], time: ['clock', 0xcaefff], crystal: ['shard', 0xffddf8],
};

export function attackAppearance(build) {
  const [motif, core] = elements[build.element];
  const { spell } = build;
  const accent = spell.echo ? 'orbit' : spell.splash ? 'droplet' :
    spell.extraPierce ? 'ray' : spell.push || spell.recoil ? 'ribbon' :
    spell.stun ? 'bolt' : spell.slow ? 'clock' : spell.afterglow ? 'ember' : 'shard';
  return { element: build.element, motif, core, accent, inherited: Boolean(build.fusionSignId) };
}

export function drawMotif(graphics, motif, x, y, angle, size, color, alpha) {
  const u = Math.cos(angle) * size;
  const v = Math.sin(angle) * size;
  const leftX = x - v * 0.4, leftY = y + u * 0.4;
  const rightX = x + v * 0.4, rightY = y - u * 0.4;
  graphics.fillStyle(color, alpha).lineStyle(1, color, alpha);
  switch (motif) {
    case 'ember':
    case 'leaf':
    case 'shard':
      graphics.fillTriangle(leftX, leftY, rightX, rightY, x + u, y + v);
      if (motif !== 'ember') graphics.fillTriangle(leftX, leftY, rightX, rightY, x - u * 0.5, y - v * 0.5);
      break;
    case 'bolt':
      graphics.beginPath().moveTo(x-u,y-v).lineTo(leftX,leftY).lineTo(rightX,rightY).lineTo(x+u,y+v).strokePath();
      break;
    case 'droplet':
      graphics.fillCircle(x, y, size * 0.44).fillCircle(x-u*0.75, y-v*0.75, size * 0.22);
      break;
    case 'orbit':
    case 'ribbon':
      graphics.beginPath().arc(x, y, size, angle, angle + (motif === 'orbit' ? 2.8 : 1.5)).strokePath();
      break;
    case 'clock':
      graphics.lineBetween(x, y, x+u, y+v).lineBetween(x, y, leftX, leftY);
      break;
    case 'ray':
      graphics.lineBetween(x-u,y-v,x+u,y+v).lineBetween(leftX,leftY,rightX,rightY);
      break;
    default:
      graphics.fillRect(x, y, size*0.45, size*0.45).fillRect(x-u, y-v, size*0.28, size*0.28);
  }
}
