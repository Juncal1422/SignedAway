// Cada fila contiene las 60 poses de una orientación, en sentido horario desde el este.
const cloaks = [0xce654d, 0x70996d, 0x83a7c7, 0x58b2b3, 0xd69a58, 0x87ab67,
  0xb39ad1, 0x527cb7, 0xc07d9d, 0x91a77f, 0x84bddc, 0x729ac2];
const poses = {
  idle: [0, 9, 10, -1], walk: [10, 25, 26, -1], attack: [26, 35, 48, 0],
  dash: [36, 43, 56, 0], hurt: [44, 49, 26, 0], slash: [50, 59, 48, 0],
};

export function preparePlayerArt(scene, signIndex) {
  const key = 'traveller-' + signIndex;
  if (scene.textures.exists(key)) return key;
  const image = scene.textures.get('player').getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const palette = new Map([[0xc47c6a, 1], [0x71495b, 0.58], [0xf2c3a0, 1.55]]);
  const cloth = cloaks[signIndex];
  for (let i = 0; i < pixels.data.length; i += 4) {
    const data = pixels.data;
    const tone = palette.get(data[i] << 16 | data[i+1] << 8 | data[i+2]);
    if (!tone) continue;
    for (let j=0; j<3; j++) {
      const channel = cloth >> (16-8*j) & 255;
      data[i+j] = tone <= 1 ? channel*tone : channel+(255-channel)*(tone-1);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  scene.textures.addSpriteSheet(key, canvas, { frameWidth: 64, frameHeight: 64 });
  for (let facing=0; facing<8; facing++) {
    for (const [pose,[first,last,frameRate,repeat]] of Object.entries(poses)) {
      scene.anims.create({key: key+'-'+facing+'-'+pose, frameRate, repeat,
        frames: scene.anims.generateFrameNumbers(key,{start: facing*60+first, end: facing*60+last})});
    }
  }
  return key;
}
