import { PLAYER_FACING_FRAMES, PLAYER_POSES } from '../art/playerFrames.js';

import { ALL_ELEMENTS } from '../data/elementalPowers.js';

// Solo los cuatro tonos neutros de tela reciben el filtro elemental.
const fabric = new Map([[0x313131,0.27],[0x606060,0.55],[0x929292,0.94],[0xd3d3d3,1.42]]);
export function preparePlayerArt(scene, element) {
  const key = 'traveller-' + element;
  if (scene.textures.exists(key)) return key;
  const image = scene.textures.get('player').getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cloth = ALL_ELEMENTS[element].color;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const data = pixels.data;
    const tone = fabric.get(data[i] << 16 | data[i+1] << 8 | data[i+2]);
    if (!tone) continue;
    for (let j=0; j<3; j++) {
      const channel = cloth >> (16-8*j) & 255;
      data[i+j] = tone <= 1 ? channel*tone : channel+(255-channel)*(tone-1);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  scene.textures.addSpriteSheet(key, canvas, { frameWidth: 64, frameHeight: 64 });
  for (let facing=0; facing<8; facing++) {
    for (const [pose,[first,last,frameRate,repeat]] of Object.entries(PLAYER_POSES)) {
      scene.anims.create({key: key+'-'+facing+'-'+pose, frameRate, repeat,
        frames: scene.anims.generateFrameNumbers(key,{start: facing*PLAYER_FACING_FRAMES+first, end: facing*PLAYER_FACING_FRAMES+last})});
    }
  }
  return key;
}
