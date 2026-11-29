import { attackAppearance, drawMotif } from '../art/attackEffects.js';
import { PLAYER_FACING_FRAMES } from '../art/playerFrames.js';
// Un proyectil es también un volumen persistente o instantáneo. Solo los
// proyectiles móviles comprueban bloqueo contra muros. Los daños periódicos
// conservan un reloj por objetivo para evitar el daño por fotograma.
export class Projectile {
  constructor(scene, options) {
    this.scene = scene;
    this.hostile = Boolean(options.hostile);
    this.owner = options.owner;
    this.kind = options.kind ?? 'bolt';
    this.angleRadians = options.angle ?? 0;
    this.speed = options.speed ?? 0;
    this.spell = options.spell;
    this.look = this.hostile || !this.owner?.build ? null : attackAppearance(this.owner.build);
    this.target = options.target;
    this.delay = options.delay ?? 0;
    this.swings = 0;
    this.damage = options.damage * (this.spell?.damageScale ?? 1);
    this.baseDamage = options.damage;
    this.affinity = this.hostile ? {} : (this.owner?.build?.affinity ?? {});
    this.damage *= this.affinity.damageScale ?? 1;
    this.lifetime = options.lifetime ?? 320;
    this.remainingPierce = options.pierce ?? 0;
    this.remainingPierce += this.affinity.pierce ?? 0;
    this.bounces = options.bounces ?? 0;
    this.radius = options.radius ?? 0;
    this.currentRadius = this.radius;
    this.hitInterval = options.hitInterval ?? Infinity;
    this.spreadRadians = options.spreadRadians ?? Math.PI * 2;
    this.color = options.color;
    this.frame = options.frame ?? 0;
    this.hitTimes = new Map();
    this.age = 0;
    this.active = true;
    this.isMobile = this.speed > 0;
    this.sprite = scene.add.image(options.x, options.y, 'projectiles', this.frame * 8)
      .setDepth(this.hostile ? 8 : 10)
      .setScale(this.hostile ? 0.285 : 0.35);
    this.sprite.setRotation(this.angleRadians);
    if (this.kind === 'clone') this.sprite.setTexture(this.owner.art, this.owner.facing*PLAYER_FACING_FRAMES).setRotation(0).setAlpha(0.64);
    if (scene.canTint && this.owner?.build?.hybridId && !this.hostile) this.sprite.setTint(this.color);
    if (scene.canTint && this.hostile) this.sprite.setTint(0xffb0ac);
    if (this.hostile && this.owner?.signFrame !== undefined) {
      this.sigil = scene.add.image(options.x, options.y, 'zodiac', this.owner.signFrame)
        .setDisplaySize(this.isMobile ? 8 : 13, this.isMobile ? 8 : 13).setDepth(9);
    }
    this.wake = this.isMobile || this.kind === 'clone' ? scene.add.graphics().setDepth(9) : null;
    this.glow = scene.add.image(options.x, options.y, 'element-glow')
      .setDepth(3).setBlendMode(1).setAlpha(this.hostile ? 0.28 : 0.58);
    if (scene.canTint) this.glow.setTint(this.color);
    if (this.radius > 0) {
      this.zone = scene.add.graphics().setDepth(4);
      if (!this.isMobile) this.sprite.setVisible(false);
    }
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  drawWake(pose) {
    this.wake.clear();
    const x = this.x;
    const y = this.y;
    const vx = Math.cos(this.angleRadians);
    const vy = Math.sin(this.angleRadians);
    const length = Math.min(this.age * this.speed / 1000, this.hostile ? 9 : 17);
    const color = this.hostile ? 0xff6576 : this.color;
    this.wake.lineStyle(1, color, 0.58).lineBetween(x - vx * 4, y - vy * 4, x - vx * length, y - vy * length);
    if (this.hostile) {
      this.wake.lineStyle(0.8, color, 0.95).strokeCircle(x, y, 5);
    } else if (this.look) {
      const { motif, core, inherited, accent } = this.look;
      const radius = this.kind.endsWith('wave') ? 6 : (inherited ? 4.5 : 3.2);
      this.wake.lineStyle(2.4, color, 0.68).lineBetween(x, y, x-vx*length, y-vy*length);
      this.wake.lineStyle(1, core, 0.9).lineBetween(x+vx*3, y+vy*3, x-vx*length*0.7, y-vy*length*0.7);
      for (let i = 0; i < (inherited ? 5 : 3); i++) {
        const distance = i * 3.2 + pose * 0.24;
        const rise = Math.sin(i*1.6 + this.age/48) * radius;
        drawMotif(this.wake, motif, x-vx*distance-vy*rise, y-vy*distance+vx*rise,
          this.angleRadians + i * 0.28, 2.7-i*0.26, i%2 ? core : color, 0.88-i*0.12);
      }
      if (inherited) drawMotif(this.wake, accent, x+vx*4, y+vy*4, this.angleRadians, 4.5, core, 0.82);
      if ((inherited && accent === 'orbit') || this.kind === 'explosive') {
        this.wake.lineStyle(1, core, 0.66).beginPath()
          .arc(x, y, radius+1, this.age/48, this.age/48+3.4).strokePath();
      }
    }
  }

  update(delta) {
    this.age += delta;
    if (this.age >= this.lifetime) {
      if (this.spell?.explosion && this.isMobile) this.explode(this.spell.explosion);
      this.destroy();
      return;
    }
    if (this.isMobile) {
      const steps = Math.ceil(this.speed * delta / 5000) || 1;
      for (let step = 0; step < steps && this.active; step++) {
        this.move(delta / steps);
        if (this.active) this.checkHits();
      }
    }
    if (!this.active) return;
    if (this.kind === 'blaze') this.sprite.setPosition(this.owner.x, this.owner.y);
    if (this.kind === 'clone') this.updateClone(delta);
    if (!this.active) return;
    this.sigil?.setPosition(this.x, this.y);
    this.glow.setPosition(this.x, this.y);
    const pose = Math.floor(this.age / 30) % 8;
    if (this.kind !== 'clone') this.sprite.setFrame(this.frame * 8 + pose);
    if (this.wake) this.drawWake(pose);
    if (this.zone) this.drawZone();
    if (!this.isMobile && !['blaze', 'clone'].includes(this.kind)) this.checkHits();
  }

  checkHits() {
    const targets = this.target ? [this.target] : this.hostile ? [this.scene.player] : this.scene.enemies;
    for (const target of targets) {
      if (!this.active || !target.alive || !this.canHit(target)) continue;
      if (this.spell?.explosion && this.isMobile) {
        this.explode(this.spell.explosion);
        this.destroy();
        return;
      }
      if (!this.hit(target)) continue;
      this.hitTimes.set(target, this.age);
      if (this.isMobile && this.remainingPierce-- <= 0) this.destroy();
    }
  }

  hit(target) {
    const bonus = this.affinity.chaos && this.scene.random() < this.affinity.chaos ? 1.5 : 1;
    if (!target.takeDamage(this.damage * bonus)) return false;
    this.scene.spark(target.x, target.y, this.color);
    if (this.look) this.scene.attackImpact(target.x, target.y, this.angleRadians, this.color, this.look);
    if (this.hostile) return true;
    const spell = this.spell;
    if (this.affinity.burn && target.alive) target.applyBurn(this.damage * this.affinity.burn);
    if (this.affinity.poison && target.alive) target.applyPoison(this.damage * this.affinity.poison, 4, 500);
    if (this.affinity.pull && target.alive) target.pullToward(this.owner, this.affinity.pull);
    if (this.affinity.slow && target.alive) target.applySlow(this.affinity.slow);
    if (spell?.slow && target.alive) target.applySlow(spell.slow, spell.slowTime);
    if (spell?.stun && target.alive) target.stunRemaining = Math.max(spell.stun, target.stunRemaining ?? 0);
    if (spell?.push && target.alive) target.push(this.angleRadians, spell.push);
    if (this.affinity.chain) this.scene.chainDamage(target, this.damage * this.affinity.chain, 1, this.color);
    if (spell?.splash || spell?.afterglow || spell?.echo) {
      const radius = spell.splash ?? (spell.afterglow ? 11 : 8);
      const x = target.x, y = target.y;
      this.scene.addProjectile({ owner: this.owner, x, y, radius, damage: this.baseDamage * 0.28,
        kind: 'impact', lifetime: 165, color: this.color, frame: this.frame, delay: spell.echo ? 130 : spell.afterglow ? 65 : 0 });
    }
    return true;
  }

  explode(radius) {
    this.scene.addProjectile({
      owner: this.owner, x: this.x, y: this.y, kind: 'impact', damage: this.baseDamage,
      radius, lifetime: 200, color: this.color, frame: this.frame, spell: this.spell,
    });
  }

  updateClone(delta) {
    const enemy = this.target;
    if (!enemy.alive) {
      this.destroy();
      return;
    }
    const angle = Math.atan2(enemy.y - this.y, enemy.x - this.x);
    this.angleRadians = angle;
    const gap = Math.hypot(enemy.x - this.x, enemy.y - this.y);
    const facing = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    if (gap > 15) {
      const distance = Math.min(gap-13, delta*0.6);
      this.sprite.setPosition(this.x + Math.cos(angle)*distance, this.y + Math.sin(angle)*distance);
      this.sprite.setFrame(facing*PLAYER_FACING_FRAMES + 10 + Math.floor(this.age/32)%16);
      return;
    }
    this.sprite.setFrame(facing*PLAYER_FACING_FRAMES + 50 + Math.min(9, Math.floor((this.age-(this.lastSwing ?? this.age))/12)));
    if (this.age < (this.nextSwing ?? 0)) return;
    this.lastSwing = this.age;
    this.nextSwing = this.age+120;
    this.angleRadians = angle;
    this.hit(enemy);
    if (++this.swings === 3) this.lifetime = Math.min(this.age+90,this.lifetime);
  }

  move(delta) {
    const distance = this.speed * delta / 1000;
    const x = this.x + Math.cos(this.angleRadians) * distance;
    const y = this.y + Math.sin(this.angleRadians) * distance;
    if (!this.scene.blocked(x, y, 2)) this.sprite.setPosition(x, y);
    else if (this.bounces-- <= 0) {
      if (this.spell?.explosion) this.explode(this.spell.explosion);
      this.destroy();
    } else {
      const hitX = this.scene.blocked(x, this.y, 2);
      const hitY = this.scene.blocked(this.x, y, 2);
      if (hitX || !hitY) this.angleRadians = Math.PI - this.angleRadians;
      if (hitY || !hitX) this.angleRadians = -this.angleRadians;
      this.sprite.setRotation(this.angleRadians);
    }
  }

  canHit(target) {
    if (this.age < this.delay) return false;
    const dx = target.x - this.x, dy = target.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > (this.radius || 5) + target.radius) return false;
    if (this.spreadRadians < Math.PI*2) {
      const angle = Math.atan2(dy, dx) - this.angleRadians;
      if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > this.spreadRadians/2 + Math.atan2(target.radius, distance)) return false;
    }
    return !this.hitTimes.has(target) || this.age - this.hitTimes.get(target) >= this.hitInterval;
  }

  drawZone() {
    this.zone.clear();
    const radius = this.currentRadius;
    if (this.hostile) {
      this.zone.fillStyle(0xe14d62, 0.30).fillCircle(this.x, this.y, radius);
      this.zone.lineStyle(2, 0xff6678, 0.95).strokeCircle(this.x, this.y, radius);
      this.zone.lineStyle(1, 0xfde2ba, 0.44);
      for (let step = -Math.floor(radius / 7); step <= Math.floor(radius / 7); step++) {
        const offset = step * 7;
        const extent = Math.sqrt(radius ** 2 - offset ** 2) * 0.84;
        const diagonal = Math.SQRT1_2;
        this.zone.lineBetween(this.x + (offset - extent) * diagonal, this.y + (offset + extent) * diagonal,
          this.x + (offset + extent) * diagonal, this.y + (offset - extent) * diagonal);
      }
    } else {
      const progress = Math.min(1, this.age / this.lifetime);
      const { core, motif, inherited, accent } = this.look;
      const alpha = 1-progress*0.85;
      const reach = radius * (0.45 + 0.55 * Math.min(1, progress*2.4));
      if (this.kind === 'spear' || this.kind === 'claw') {
        const rays = this.kind === 'spear' ? [0] : [-0.4,0.4];
        for (const offset of rays) {
          const a = this.angleRadians + offset*(1-progress);
          const x = this.x+Math.cos(a)*reach, y = this.y+Math.sin(a)*reach;
          this.zone.lineStyle(4,this.color,alpha).lineBetween(this.x,this.y,x,y);
          this.zone.lineStyle(1,core,alpha).lineBetween(this.x,this.y,x,y);
          this.zone.lineStyle(1.5,this.color,alpha).beginPath().arc(this.x,this.y,Math.max(1,reach-3),a-0.19,a+0.19).strokePath();
          drawMotif(this.zone, motif, x, y, a, 5, core, alpha);
        }
      } else {
        const cracks = this.kind === 'quake', flames = this.kind === 'blaze' || this.kind === 'burst';
        for (let i=0;i<9;i++) {
          const a = i*Math.PI*2/9 + (cracks ? 0 : this.age/430);
          const c = Math.cos(a), s = Math.sin(a);
          const r = reach * (0.78+0.22*Math.sin(i*8.3+this.age/120));
          const x = this.x + c*r, y = this.y+s*r;
          if (cracks) {
            this.zone.lineStyle(2,this.color,alpha).beginPath().moveTo(this.x+c*5,this.y+s*5)
              .lineTo(this.x+c*r*0.48-s*3,this.y+s*r*0.48+c*3).lineTo(x,y).strokePath();
          } else if (flames) {
            this.zone.fillStyle(this.color,alpha).fillTriangle(x-s*3,y+c*3,x+s*3,y-c*3,x+c*5,y+s*5-4);
            this.zone.fillStyle(core,alpha).fillCircle(x,y,1.2);
          } else {
            this.zone.lineStyle(1.5,this.color,alpha).lineBetween(x-c*5,y-s*5,x,y);
          }
          if (inherited || i%2 === 0) drawMotif(this.zone, i%2 ? accent : motif, x, y, a, 2+i%2, core, alpha);
        }
      }
    }
  }

  destroy() {
    if (!this.active) return;
    this.active = false;
    this.sprite.destroy();
    this.glow.destroy();
    this.sigil?.destroy();
    this.zone?.destroy();
    this.wake?.destroy();
  }
}
