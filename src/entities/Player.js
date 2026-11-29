import Phaser from 'phaser';
import { ZODIAC_SIGNS } from '../data/zodiacData.js';
import {
  ROOM_BOTTOM,
  ROOM_LEFT,
  ROOM_RIGHT,
  ROOM_TOP,
  terrainAt,
} from '../systems/MapGenerator.js';
import { affinityColor } from '../systems/GeneticSystem.js';

import { PLAYER_FACING_FRAMES } from '../art/playerFrames.js';
import { preparePlayerArt } from '../systems/playerArt.js';

const dashDuration = 120;
const dashSpeed = 414;
const movementKeys = {
  up: 'W',
  down: 'S',
  left: 'A',
  right: 'D',
  fire: 'J',
  dash: 'SPACE',
};

export class Player {
  constructor(scene, build, x, y) {
    this.scene = scene;
    this.build = build;
    this.stats = build.stats;
    this.spell = build.spell;
    this.health = build.stats.maxHealth;
    this.radius = 6;
    this.color = affinityColor(build.element);
    this.attackFrame =
      16 + ZODIAC_SIGNS.findIndex((sign) => sign.id === build.basicSignId);
    this.art = preparePlayerArt(
      scene,
      ZODIAC_SIGNS.findIndex((sign) => sign.id === build.signId),
    );
    this.facing = 2;
    this.alive = true;
    this.dashCooldown = 0;
    this.dashRemaining = 0;
    this.invulnerable = 0;
    this.castCooldown = 0;
    this.aimAngle = 0;
    this.trailTimer = 0;
    this.sprite = scene.add
      .sprite(x, y, this.art, this.facing * PLAYER_FACING_FRAMES)
      .setScale(0.37)
      .setDepth(12);
    this.shadow = scene.add
      .ellipse(x, y + 8, 15, 5, 0x090911, 0.72)
      .setDepth(3);
    this.playerTint = build.powers.length
      ? Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.IntegerToColor(0xffffff),
          Phaser.Display.Color.IntegerToColor(this.color),
          100,
          48,
        )
      : null;
    this.velocity = new Phaser.Math.Vector2();
    this.pointerWorld = new Phaser.Math.Vector2();
    this.keys = scene.input.keyboard.addKeys(movementKeys, true);
    this.arrows = scene.input.keyboard.createCursorKeys();
    // Un toque puede comenzar y terminar entre dos frames. Los eventos
    // guardan la acción hasta el siguiente paso de simulación.
    this.keys.dash.on('down', () => {
      if (!scene.modal) this.dashRequested = true;
    });
    this.keys.fire.on('down', () => {
      if (!scene.modal) this.castRequested = true;
    });
    scene.input.on('pointerdown', (pointer) => {
      if (!scene.modal && this.pointerInRoom(pointer))
        this.pointerCastRequested = true;
    });
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  setPosition(x, y) {
    this.sprite.setPosition(x, y);
    this.shadow.setPosition(x, y + 8);
    this.velocity.reset();
  }

  update(delta) {
    this.blazeRemaining = Math.max(0, (this.blazeRemaining ?? 0) - delta);
    this.actionTimer = Math.max(0, (this.actionTimer ?? 0) - delta);
    this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    this.invulnerable = Math.max(0, this.invulnerable - delta);
    this.castCooldown = Math.max(0, this.castCooldown - delta);
    const horizontal =
      Number(this.keys.right.isDown || this.arrows.right.isDown) -
      Number(this.keys.left.isDown || this.arrows.left.isDown);
    const vertical =
      Number(this.keys.down.isDown || this.arrows.down.isDown) -
      Number(this.keys.up.isDown || this.arrows.up.isDown);
    const moving = Boolean(horizontal || vertical);
    const moveAngle = moving ? Math.atan2(vertical, horizontal) : this.aimAngle;
    const pointer = this.scene.input.activePointer;
    const heldMouse = pointer.leftButtonDown() && this.pointerInRoom(pointer);
    const mouseCasting = heldMouse || this.pointerCastRequested;
    const casting = mouseCasting || this.keys.fire.isDown || this.castRequested;
    this.pointerCastRequested = false;
    this.castRequested = false;
    if (mouseCasting) {
      this.scene.cameras.main.getWorldPoint(
        pointer.x,
        pointer.y,
        this.pointerWorld,
      );
      this.aimAngle = Math.atan2(
        this.pointerWorld.y - this.y,
        this.pointerWorld.x - this.x,
      );
    } else if (moving) {
      this.aimAngle = moveAngle;
    }

    const dashRequested = this.dashRequested;
    this.dashRequested = false;
    if (dashRequested && this.dashCooldown === 0 && !this.attackMotion) {
      this.dashRemaining = dashDuration;
      this.dashTargets = new Set();
      this.face(moveAngle);
      this.playAction('dash', dashDuration);
      this.dashCooldown = this.stats.dashCooldown;
      this.invulnerable = Math.max(this.invulnerable, dashDuration + 22);
      this.dashAngle = moving ? moveAngle : this.aimAngle;
      this.trailTimer = 0;
    }
    if (this.dashRemaining > 0) {
      const step = Math.min(delta, this.dashRemaining);
      this.dashRemaining -= step;
      this.move(this.dashAngle, (dashSpeed * step) / 1000);
      if (this.blazeRemaining)
        this.dashStrike(this.dashAngle, this.dashTargets);
      this.trailTimer -= delta;
      if (this.trailTimer <= 0) {
        this.scene.dashTrail(this);
        this.trailTimer = 14;
      }
    } else if (this.attackMotion) {
      this.updateAttackMotion(delta);
    } else {
      const shallowWater =
        !this.scene.room.cleared &&
        this.scene.floor.biome === 'water' &&
        terrainAt(this.scene.room, this.x, this.y);
      const speed = moving
        ? this.stats.moveSpeed * (shallowWater ? 0.65 : 1)
        : 0;
      const response = 1 - Math.exp(-delta / (moving ? 43 : 35));
      this.velocity.x +=
        (Math.cos(moveAngle) * speed - this.velocity.x) * response;
      this.velocity.y +=
        (Math.sin(moveAngle) * speed - this.velocity.y) * response;
      if (this.velocity.lengthSq() > 6)
        this.move(
          this.velocity.angle(),
          (this.velocity.length() * delta) / 1000,
        );
    }
    if (!this.actionTimer) {
      if (moving) this.face(moveAngle);
      this.sprite.play(
        `${this.art}-${this.facing}-${moving ? 'walk' : 'idle'}`,
        true,
      );
    }
    this.shadow.setPosition(this.x, this.y + 8);
    if (this.scene.canTint) {
      if (this.actionPose === 'hurt' && this.actionTimer > 155)
        this.sprite.setTintFill(0xffc3af);
      else if (this.playerTint)
        this.sprite.setTint(
          Phaser.Display.Color.GetColor(
            this.playerTint.r,
            this.playerTint.g,
            this.playerTint.b,
          ),
        );
      else this.sprite.clearTint();
    }
    if (this.invulnerable && !this.dashRemaining && !this.actionTimer) {
      this.sprite.setAlpha(Math.floor(this.invulnerable / 58) % 2 ? 0.68 : 1);
    } else this.sprite.setAlpha(1);
    if (casting && this.castCooldown === 0) this.cast();
  }

  pointerInRoom(pointer) {
    const point = this.scene.cameras.main.getWorldPoint(
      pointer.x,
      pointer.y,
      this.pointerWorld,
    );
    return (
      point.x >= ROOM_LEFT &&
      point.x <= ROOM_RIGHT &&
      point.y >= ROOM_TOP &&
      point.y <= ROOM_BOTTOM
    );
  }

  move(angle, distance) {
    const x = this.x + Math.cos(angle) * distance;
    const y = this.y + Math.sin(angle) * distance;
    if (!this.scene.blocked(x, this.y, this.radius)) this.sprite.x = x;
    if (!this.scene.blocked(this.x, y, this.radius)) this.sprite.y = y;
  }

  face(angle) {
    this.facing = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
  }

  playAction(pose, duration) {
    if (['attack', 'slash', 'lunge', 'kickback', 'stomp'].includes(pose)) this.face(this.aimAngle);
    this.actionTimer = duration;
    this.actionPose = pose;
    this.sprite.play(`${this.art}-${this.facing}-${pose}`);
  }

  updateAttackMotion(delta) {
    if (!this.attackMotion) return;
    const motion = this.attackMotion;
    const step = Math.min(motion.remaining, delta);
    motion.remaining -= step;
    const startX = this.x;
    const startY = this.y;
    this.move(motion.angle, (dashSpeed * step) / 1000);
    motion.trailTimer -= step;
    if (motion.trailTimer <= 0 && Math.hypot(this.x-startX, this.y-startY) > 0.5) {
      this.scene.attackTrail(this, motion.angle, motion.strike);
      motion.trailTimer = 18;
    }
    if (motion.strike) this.dashStrike(motion.angle, motion.targets);
    if (!motion.remaining) this.attackMotion = null;
  }

  dashStrike(angle, targets) {
    const spell = this.spell;
    for (const enemy of this.scene.enemies) {
      if (
        !enemy.alive ||
        targets.has(enemy) ||
        Math.hypot(enemy.x - this.x, enemy.y - this.y) >
          this.radius + enemy.radius + 3
      )
        continue;
      targets.add(enemy);
      this.scene.addProjectile({
        owner: this,
        x: enemy.x,
        y: enemy.y,
        kind: 'contact',
        target: enemy,
        angle,
        radius: 1,
        lifetime: 70,
        damage: spell.damage,
        frame: this.attackFrame,
        color: this.color,
        spell,
      });
    }
  }

  cast() {
    if (
      this.attackMotion ||
      (this.dashRemaining && (this.spell.kind === 'lunge' || this.spell.recoil))
    )
      return;
    const spell = this.spell;
    const aim = this.aimAngle;
    this.castCooldown = spell.cooldown;
    if (
      !this.dashRemaining &&
      !(this.actionPose === 'hurt' && this.actionTimer)
    ) {
      this.playAction(
        spell.kind === 'quake' ? 'stomp' : ['claw', 'spear', 'burst'].includes(spell.kind) ? 'slash' : 'attack',
        210,
      );
    }
    this.scene.attackFlash(this, aim);
    const shot = {
      owner: this,
      x: this.x,
      y: this.y,
      angle: aim,
      damage: spell.damage,
      color: this.color,
      frame: this.attackFrame,
      spell,
    };
    if (spell.kind === 'blaze') {
      this.blazeRemaining = spell.duration;
      this.scene.addProjectile({
        ...shot,
        kind: 'blaze',
        radius: 13,
        lifetime: spell.duration,
      });
    } else if (spell.kind === 'lunge') {
      this.face(aim);
      this.playAction('lunge', 133);
      this.attackMotion = {
        angle: aim,
        remaining: dashDuration / 2,
        strike: true,
        trailTimer: 0,
        targets: new Set(),
      };
    } else if (spell.kind === 'clone') {
      const target = this.scene.enemies
        .filter((enemy) => enemy.alive)
        .sort(
          (a, b) =>
            Math.hypot(a.x - this.x, a.y - this.y) -
            Math.hypot(b.x - this.x, b.y - this.y),
        )[0];
      if (
        target &&
        Math.hypot(target.x - this.x, target.y - this.y) <= spell.range
      ) {
        this.scene.addProjectile({
          ...shot,
          kind: 'clone',
          target,
          lifetime: 740,
        });
      }
    } else if (spell.speed) {
      this.scene.addProjectile({
        ...shot,
        kind: spell.kind,
        speed: spell.speed,
        pierce: (spell.pierce ?? 0) + (spell.extraPierce ?? 0),
        radius: spell.kind.endsWith('wave') ? 7 : 0,
        lifetime: spell.range ? (1000 * spell.range) / spell.speed : Infinity,
      });
      if (spell.recoil) {
        this.playAction('kickback', 178);
        this.attackMotion = {
          angle: aim + Math.PI,
          remaining: dashDuration / 2,
          trailTimer: 0,
        };
      }
    } else {
      const forward = spell.range ?? 0;
      this.scene.addProjectile({
        ...shot,
        x: this.x + Math.cos(aim) * forward,
        y: this.y + Math.sin(aim) * forward,
        kind: spell.kind,
        radius: spell.radius,
        lifetime: 230 + (spell.extraPierce ? 100 : 0),
        spreadRadians: Phaser.Math.DegToRad(spell.spread ?? 360),
      });
    }
  }

  takeDamage(amount) {
    if (!this.alive || this.invulnerable > 0) return false;
    if (this.roomShield > 0) {
      this.roomShield--;
      this.invulnerable = 260;
      return true;
    }
    const damage = amount * (1 - (this.build.affinity.armor ?? 0));
    this.health = Math.max(0, this.health - damage);
    this.invulnerable = 560;
    this.velocity.reset();
    this.playAction('hurt', 235);
    this.scene.playerHit(this, damage);
    this.alive = this.health > 0;
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.stats.maxHealth, this.health + amount);
  }
}
