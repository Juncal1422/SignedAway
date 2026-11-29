const TAU = Math.PI * 2;
const INK = 0x171522;
const SILVER = 0xbcbfc4;
const EDGE = 0xf7ead3;
const IRON = 0x585968;
const CLOTH = [0x313131, 0x606060, 0x929292, 0xd3d3d3];

function points(p, path, color, width = 1) {
  for (let i = 1; i < path.length; i++) p.line(...path[i-1], ...path[i], color, width);
}

function plate(p, start, end, width, color = IRON) {
  const dx = end[0]-start[0], dy = end[1]-start[1];
  const length = Math.hypot(dx,dy) || 1;
  const side = [-dy/length*width,dx/length*width];
  const a = [start[0]+side[0],start[1]+side[1]], b = [start[0]-side[0],start[1]-side[1]];
  const c = [end[0]-side[0]*0.62,end[1]-side[1]*0.62], d = [end[0]+side[0]*0.62,end[1]+side[1]*0.62];
  p.poly([a,b,c,d],color,INK);
  p.line(...b,...c,SILVER);
}

export function knight(p, frame, facing) {
  const angle = facing*TAU/8;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const run = frame >= 10 && frame <= 23;
  const swing = frame >= 50 && frame < 60;
  const cast = frame >= 26 && frame < 36;
  const dash = frame >= 36 && frame < 44;
  const hurt = frame >= 44 && frame < 50;
  const lunge = frame >= 60 && frame < 72;
  const kickback = frame >= 72 && frame < 84;
  const stomp = frame >= 84;
  const cycle = run ? (frame-10)*TAU/14 : frame*TAU/10;
  const stride = run ? Math.sin(cycle) : dash ? 0.65 : 0;
  const stroke = Math.sin(Math.PI * ((frame-60+24)%12)/11);
  const lean = dash ? 87 : run ? 50 : lunge ? 63*stroke : kickback ? -43*stroke : hurt ? -25 : 0;
  const tilt = lean*Math.PI/180;
  const pelvis = dash ? 41 : 36 - (run ? Math.abs(Math.cos(cycle))*2 : 0);
  const project = (side, forward, up) => [31 + dx*(forward-(dash ? 4 : 0))-dy*side, pelvis+dy*forward*0.56+dx*side*0.56-up];
  const body = (side, distance, front=0) => project(side, front+Math.sin(tilt)*distance, Math.cos(tilt)*distance);
  const hip = body(0,0);
  const helmet = body(0,19);
  const [hx,hy] = helmet;
  const shoulders = body(0,10);
  const wind = dash ? 18 : run ? 10 : 4;
  const flap = Math.sin(cycle)*3;
  const cloak = [body(-8,9),body(7,10),project(7,-wind,1),project(2,-wind-5,-1+flap),
    project(-2,-wind-2,-4),project(-8,-wind,2)];
  const drawCape = () => {
    p.poly(cloak,CLOTH[0],INK);
    p.poly([cloak[0],cloak[1],cloak[3],cloak[4]],CLOTH[1]);
    points(p,[cloak[0],project(-3,-wind*0.58,5),cloak[4]],CLOTH[2],2);
    points(p,[cloak[1],project(3,-wind*0.6,4),cloak[3]],CLOTH[3]);
  };
  if (dy >= 0) drawCape();
  for (const side of (dx < 0 ? [1,-1] : [-1,1])) {
    const step = side*stride;
    const knee = project(side*4,step*7+(lunge ? 3 : 0),-7);
    const foot = project(side*5,step*13,-17+Math.max(0,step)*7+(side===1 && stomp ? 9*stroke : 0));
    plate(p,body(side*4,0),knee,3.5);
    plate(p,knee,foot,2.7,0x777987);
    const toe = [foot[0]+dx*4,foot[1]+dy*2.5];
    p.line(...foot,...toe,INK,5);
    p.line(foot[0],foot[1]-1,toe[0],toe[1]-1,IRON,2);
  }
  p.poly([body(-7,10),body(7,10),body(5,1),body(3,-3),body(-5,-2)],IRON,INK);
  p.poly([body(-5,9),body(5,9),body(3,3),body(-3,2)],SILVER);
  p.poly([body(0,9),body(5,9),body(3,3)],0x828591);
  p.line(...body(-5,2),...body(4,1),INK,3);
  p.dot(...hip,EDGE);
  if (dy < 0) drawCape();
  for (const side of [-1,1]) {
    const shoulder = body(side*6,10);
    const wield = side === 1 && (swing || cast || lunge || kickback);
    const progress = swing ? (frame-50)/9 : cast ? (frame-26)/9 : stroke;
    const reach = wield ? (kickback ? 10-7*stroke : 5+12*Math.sin(Math.PI*progress)) : -side*stride*7;
    const hand = project(side*(wield ? 7 : 8),reach,wield ? 7+progress*4 : 2);
    plate(p,shoulder,hand,2.5);
    p.oval(...shoulder,4,3,SILVER,INK);
    p.oval(...hand,2.6,2.1,IRON,INK);
    if (wield && (swing || lunge)) {
      const arc = angle + (swing ? (progress-0.46)*2.7 : 0);
      const ux = Math.cos(arc), uy = Math.sin(arc)*0.68;
      const tip = [hand[0]+ux*15,hand[1]+uy*15];
      p.poly([hand,[hand[0]+ux*4-uy*3,hand[1]+uy*4+ux*3],tip,[hand[0]+uy*2,hand[1]-ux*2]],SILVER,INK);
      p.line(...hand,...tip,EDGE);
    }
  }
  p.poly([[hx-7,hy+3],[hx-7,hy-3],[hx+dx*4,hy-10],[hx+7,hy-1],[hx+7,hy+4],[hx+2,hy+8],[hx-4,hy+7]],IRON,INK);
  p.poly([[hx-5,hy-3],[hx+dx*4,hy-8],[hx+5,hy-2],[hx+2,hy],[hx-4,hy+1]],SILVER);
  if (dy > -0.4) {
    p.line(hx-4+dx*2,hy+2,hx+4+dx*2,hy+1+dy,INK,2);
    p.dot(hx+dx*3,hy+1,EDGE);
    p.line(hx+dx*2,hy+3,hx+dx*2,hy+6,0x383542);
  } else {
    p.line(hx,hy-2,hx+dx*2,hy+6,0x383542,2);
  }
  p.dot(...shoulders,EDGE);
}

const heraldry = [
  ['horn',0xd2775e], ['horn',0xaaa570], ['twin',0xb6a4dd], ['shell',0x81c5b5],
  ['mane',0xefaf69], ['veil',0x99ba82], ['scale',0xcba7cf], ['sting',0x9182c1],
  ['bow',0xdf896f], ['crown',0xa5a288], ['vessel',0x86bddb], ['fin',0x78c8c1],
];

export function foe(p, sign, frame, role, boss, mix) {
  const [emblem, base] = heraldry[sign];
  const fabric = mix(base,INK,0.67);
  const bone = mix(base,EDGE,0.55);
  const highlight = boss ? mix(base,0xffcc80,0.65) : bone;
  const stride = frame < 10 ? Math.sin(frame*TAU/10) : 0;
  const attack = frame >= 10 && frame < 16 ? Math.sin((frame-10)*Math.PI/6) : 0;
  const hurt = frame >= 16 ? (20-frame)/4 : 0;
  const x = 30+attack*4-hurt*5;
  const y = 32-Math.abs(stride)*2+hurt*3;
  const light = boss || role === 2;
  const skeletal = [2,6,8].includes(sign);
  const skirt = [5,9,10,11].includes(sign) || role === 2;
  const broad = [1,3,4].includes(sign);
  const span = broad ? 15 : 10;
  const head = [x+2,y-16];

  for (const side of [-1,1]) {
    const knee = [x+side*6+stride*side*4,y+12];
    const boot = [x+side*9+stride*side*6,y+24-Math.max(0,stride*side)*4];
    if (skeletal) {
      p.line(x+side*4,y+4,...knee,bone,2);
      p.line(...knee,...boot,bone,2);
      p.oval(...knee,2,2,base,INK);
    } else {
      plate(p,[x+side*4,y+5],knee,4,fabric);
      plate(p,knee,boot,3,base);
    }
    p.line(boot[0]-1,boot[1],boot[0]+4,boot[1],INK,3);
  }
  if (skirt || boss) {
    p.poly([[x-8,y-9],[x+7,y-10],[x+10,y+7],[x+span+4,y+22],[x+4,y+19],[x-4,y+24],
      [x-span-6-attack*3,y+21+stride*2],[x-10,y+2]],fabric,INK);
    for (let i=-2;i<=2;i++) {
      const offset=i*4;
      p.poly([[x+offset*0.6,y-4],[x+offset+stride*3,y+19],[x+offset-3,y+18]],mix(fabric,base,0.26));
    }
  }
  p.poly([[x-span,y-8],[x-4,y-12],[x+9,y-12],[x+span,y-5],[x+6,y+9],[x-6,y+9]],fabric,INK);
  if (skeletal) {
    p.line(x,y-10,x,y+8,bone,3);
    for (let i=0;i<4;i++) points(p,[[x-7+i,y-8+i*3],[x,y-5+i*3],[x+8-i,y-8+i*3]],bone,2);
  } else {
    for (let i=0;i<3;i++) {
      const v=y-9+i*5;
      p.poly([[x-span+3+i*2,v],[x+span-4-i*2,v],[x+5,v+6],[x-5,v+6]],mix(base,fabric,i*0.22),INK);
      p.line(x-5,v,x+5,v,highlight);
    }
  }
  for (const side of [-1,1]) {
    const shoulder = [x+side*(span-3),y-6];
    const elbow = [x+side*(span+1),y+2+stride*side*3];
    const hand = [x+side*(span+2+attack*6),y+10-attack*12];
    plate(p,shoulder,elbow,broad ? 4 : 3,base);
    plate(p,elbow,hand,2.8,fabric);
    p.poly([[shoulder[0]-5,shoulder[1]],[shoulder[0],shoulder[1]-5],[shoulder[0]+5,shoulder[1]],[shoulder[0],shoulder[1]+3]],base,INK);
    if (side===1) {
      if (role === 0) p.poly([hand,[hand[0]+8,hand[1]-5],[hand[0]+4,hand[1]+5],[hand[0]-2,hand[1]+4]],bone,INK);
      if (role === 1) {
        points(p,[[hand[0]-2,hand[1]-9],[hand[0]+4,hand[1]-2],[hand[0]+4,hand[1]+3],[hand[0]-3,hand[1]+9]],base,2);
        p.line(hand[0]-2,hand[1]-9,hand[0]-3,hand[1]+9,bone);
      }
      if (light) {
        const tip=hand[1]-13-attack*5;
        p.line(hand[0],tip,hand[0]+1,hand[1]+11,bone,2);
        p.oval(hand[0],tip,3+attack*2,3+attack,base,highlight);
      }
    }
  }
  const [hx,hy] = head;
  p.poly([[hx-7,hy+3],[hx-6,hy-5],[hx-3,hy-8],[hx+5,hy-7],[hx+8,hy-2],[hx+6,hy+5],[hx+2,hy+8],[hx-5,hy+5]],skeletal ? bone : base,INK);
  p.line(hx-4,hy+1,hx+5,hy,INK,3);
  p.dot(hx+3,hy,EDGE);

  switch (emblem) {
    case 'horn':
      for (const side of [-1,1]) {
        const outer=sign===1 ? 16 : 12;
        points(p,[[hx+side*4,hy-4],[hx+side*10,hy-7],[hx+side*outer,hy-15],[hx+side*(outer-4),hy-17]],highlight,3);
      }
      break;
    case 'twin':
      p.oval(hx-11,hy-1+stride*3,4,5,bone,INK);
      p.dot(hx-10,hy-2+stride*3,INK);
      break;
    case 'shell':
      for(const side of [-1,1]) {
        const clawX=x+side*(18+attack*4);
        p.poly([[clawX-5,y+10],[clawX-7,y],[clawX-4,y-4],[clawX,y+2],[clawX+5,y-3],[clawX+7,y+5],[clawX+3,y+11]],base,INK);
      }
      break;
    case 'mane':
      for(let i=0;i<7;i++) {
        const a=(i/6)*Math.PI;
        p.poly([[hx,hy],[hx+Math.cos(a)*13,hy-Math.sin(a)*13],[hx+Math.cos(a+0.25)*10,hy-Math.sin(a+0.25)*10]],highlight,INK);
      }
      break;
    case 'veil':
    case 'crown':
      points(p,[[hx-9,hy-2],[hx-7,hy-11],[hx-3,hy-8],[hx,hy-14],[hx+4,hy-8],[hx+8,hy-13],[hx+9,hy-2]],highlight,2);
      break;
    case 'scale':
      p.line(hx-17,hy-5,hx+16,hy-5+stride*3,highlight,2);
      for(const side of [-1,1]) {
        p.line(hx+side*15,hy-4,hx+side*17,hy+5,bone);
        p.oval(hx+side*17,hy+6,4,2,base,INK);
      }
      break;
    case 'sting': {
      const tail = [[x-8,y+11],[x-18,y+1],[x-20,y-10],[x-15,y-17],[x-8+attack*9,y-14]];
      points(p,tail,INK,5); points(p,tail,base,3);
      p.poly([tail.at(-1),[x-5+attack*9,y-9],[x-3+attack*9,y-15]],highlight);
      break;
    }
    case 'bow':
      p.poly([[hx-4,hy-5],[hx-12,hy-16],[hx-10,hy-5],[hx-4,hy-1]],highlight,INK);
      p.line(x+7,y+9,x+24,y-4-attack*7,highlight,2);
      break;
    case 'vessel':
      p.poly([[hx-9,hy-10],[hx+9,hy-10],[hx+6,hy-4],[hx+3,hy+4],[hx-3,hy+4],[hx-6,hy-4]],base,INK);
      p.line(hx-6,hy-7,hx+6,hy-7,highlight,2);
      break;
    case 'fin':
      for(const side of [-1,1]) p.poly([[x+side*8,y],[x+side*20,y-7+stride*4],[x+side*16,y+6],[x+side*21,y+10],[x+side*7,y+10]],base,INK);
      break;
  }

  if (boss) {
    for (let i=0;i<5;i++) {
      const a=(-2.9+i*0.63);
      const u=x+Math.cos(a)*21, v=y-4+Math.sin(a)*22;
      p.poly([[u,v-4],[u+2,v],[u,v+4],[u-2,v]],highlight,INK);
    }
  }
}

const missileKinds = ['fire','stone','arc','water','fire','stone','orb','needle','fire','stone','arc','water'];
const hostileKinds = ['needle','orb','arc','stone'];

function at(x,y,r,a) {
  return [x+Math.cos(a)*r,y+Math.sin(a)*r];
}

function star(p,x,y,r,rotation,color,spikes) {
  const shape = Array.from({length:spikes*2}, (_, i) => at(x,y,i%2 ? r*0.26 : r,rotation+i*Math.PI/spikes));
  p.poly(shape,color);
}

// Barrido de dos curvas con anchura variable y extremos finos.
function crescent(p,x,y,r,a,extent,width,color) {
  const outer=[], inner=[];
  for (let i=0;i<=16;i++) {
    const t=i/16;
    outer.push(at(x,y,r,a+t*extent));
    inner.unshift(at(x,y,r-width*Math.sin(Math.PI*t),a+t*extent));
  }
  p.poly([...outer,...inner],color);
}

export function missile(p, phase, row, sign, color, mix) {
  const kind = row<16 ? hostileKinds[row%4] : missileKinds[sign];
  const core=mix(color,0xffffff,0.79), dark=mix(color,INK,0.38);
  const pulse=phase*TAU/8;
  const wave=Math.sin(pulse);
  const x=32, y=32;
  if (kind==='arc') {
    crescent(p,x-2,y,24,-1.2,2.4,10,color);
    crescent(p,x-2,y,22,-1.12,2.24,3.5,core);
    crescent(p,x-14,y+wave*3,19,-0.8,1.6,4,dark);
  } else if (kind==='stone') {
    for (let i=0;i<4;i++) {
      const cx=14+12*i, cy=y+Math.sin(pulse+i)*5;
      p.poly([[cx-8,cy+3],[cx-3,cy-6],[cx+3,cy-8],[cx+8,cy],[cx+3,cy+5]], i%2 ? color : dark,INK);
      p.line(cx-3,cy-6,cx+3,cy-8,core,2);
    }
  } else if (kind==='needle') {
    p.poly([[5,32+wave*3],[39,26],[58,32],[39,37],[16,35]],color);
    p.line(20,32,55,32,core,3);
    star(p,37,32,6,pulse,core,4);
  } else {
    const water=kind==='water';
    const fire=kind==='fire';
    const radius=9+wave*2;
    for(let i=0;i<4;i++) {
      const h=(i-1.5)*4;
      const tail=6+i*4+Math.sin(pulse+i)*5;
      p.poly([[tail,y+h],[x-4,y+h-5],[x+12,y+h*0.45],[x-4,y+h+4]],i===1?color:dark);
    }
    p.oval(x+8,y,radius,water?10:7, color);
    p.oval(x+10,y-1,radius*0.67,5,core);
    if(!fire&&!water) crescent(p,x+6,y,16,pulse,3.1,4,core);
    if(water) p.oval(x-6,y+8,3,3,color);
  }
  for(let i=0;i<6;i++) {
    const fx=8+i*6+Math.cos(pulse+i)*4, fy=y+Math.sin(i*4+pulse)*(11-i);
    p.dot(fx,fy,i%3?color:core);
  }
}

export function spellEffect(p, frame, mode, motif, color, mix) {
  const t=frame/11;
  if(frame===11) return;
  const core=mix(color,0xffffff,0.83);
  const rim=mix(color,INK,0.28+Math.floor(t*4)*0.09);
  const radius=7+24*Math.sin(t*Math.PI/2);
  const x=32,y=32;
  if(mode===1) {
    if(frame<5) {
      star(p,x,y,7+Math.sin((frame+1)*0.65)*18,t, color,9);
      star(p,x,y,6+Math.sin((frame+1)*0.7)*11,-t, core,5);
    }
    const count=motif==='bolt'? 7 : 11;
    for(let i=0;i<count;i++) {
      const angle=i*TAU/count+t*0.48;
      const [sx,sy]=at(x,y,radius*(0.7+0.3*Math.sin(i*7)),angle);
      star(p,sx,sy,(1-t)*(i%3+3)+1,angle,i%3 ? color : core,4);
    }
  } else if(mode===2) {
    // Tres niveles de espiral, lenguas de fuego o cristales según la afinidad.
    for(let i=0;i<4;i++) {
      const height=52-i*9;
      const size=18-i*3+t*4;
      const spin=t*5+i*0.75;
      crescent(p,x,height,size,spin,3.3,4*(1-t)+1,rim);
      crescent(p,x,height,size-2,spin+0.6,2,3*(1-t)+1,color);
      if (motif==='ember'||motif==='shard'||motif==='bolt') {
        const u=x+Math.cos(spin)*size*0.72;
        p.poly([[u-5,height+4],[u+2,height+4],[u+5,height],[u+2,height-9-i*2]],color);
        p.line(u+1,height+2,u+2,height-5,core);
      }
    }
  } else {
    for(let i=0;i<3;i++) crescent(p,x,y,radius-i*3,t*3+i*1.9,2.3,6*(1-t)+1,i===1?core:color);
    for(let i=0;i<5;i++) {
      const a=t*6+i*TAU/5;
      const [u,v]=at(x,y,radius,a);
      star(p,u,v,4*(1-t)+1,a,color,4);
    }
  }
}
