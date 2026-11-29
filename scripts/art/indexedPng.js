import { deflateSync } from 'node:zlib';
import Crc from 'pngjs/lib/crc.js';

function chunk(type, data) {
  const tag = Buffer.from(type);
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length);
  tag.copy(output, 4);
  data.copy(output, 8);
  output.writeUInt32BE(Crc.crc32(output.subarray(4, -4)) >>> 0, output.length - 4);
  return output;
}

// Las hojas de pixel art comparten colores exactos. Guardar un índice por
// píxel conserva todo el detalle y reduce el peso del lanzador.
export function encodeIndexed({ width, height, data }) {
  const colors = new Map();
  const rows = Buffer.alloc((width + 1) * height);
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const offset=(y*width+x)*4;
      const color=data.readUInt32BE(offset);
      if (!colors.has(color)) {
        if (colors.size===256) return null;
        colors.set(color, colors.size);
      }
      rows[y*(width+1)+x+1]=colors.get(color);
    }
  }
  const rgb = Buffer.alloc(colors.size*3);
  const alpha = Buffer.alloc(colors.size);
  for (const [color,index] of colors) {
    rgb[index*3]=color>>>24;
    rgb[index*3+1]=color>>>16;
    rgb[index*3+2]=color>>>8;
    alpha[index]=color;
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height,4);
  header[8]=8;
  header[9]=3;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',header), chunk('PLTE',rgb), chunk('tRNS',alpha),
    chunk('IDAT',deflateSync(rows,{level:9})), chunk('IEND',Buffer.alloc(0)),
  ]);
}
