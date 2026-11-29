import Phaser from 'phaser';
import { ZODIAC_SIGNS, ZODIAC_BY_ID, SPELL_DESCRIPTIONS } from '../data/zodiacData.js';
import { createDescendant, inheritanceOptions, buildFloorRoute } from '../systems/GeneticSystem.js';
import { saveSystem } from '../systems/SaveSystem.js';
import { button, configureCamera, frame, ink, label, wrappedLabel, ZONES } from './UIScene.js';

export class ZodiacSelectScene extends Phaser.Scene {
  constructor() {
    super('zodiac');
  }

  create() {
    configureCamera(this);
    this.parentSignId = saveSystem.progress.pendingAncestor;
    this.signId = saveSystem.progress.unlockedSigns.find(id => id !== this.parentSignId);
    this.starting = false;
    this.details = [];
    this.cards = [];
    label(this, 240, 19, this.parentSignId ? 'HERENCIA ZODIACAL' : 'ELIGE TU SIGNO', { size: 16 });
    label(this, 127, 43, this.parentSignId ? 'ELIGE AL DESCENDIENTE' : 'SIGNOS DISPONIBLES', { color: ink.muted, size: 7 });

    ZODIAC_SIGNS.forEach((sign, index) => {
      const x = 42 + (index % 4) * 48;
      const y = 82 + Math.floor(index / 4) * 49;
      const unlocked = saveSystem.progress.unlockedSigns.includes(sign.id) && sign.id !== this.parentSignId;
      const background = frame(this, x, y, 46, 46, 'button');
      this.add.image(x, y - 5, 'zodiac', index).setScale(0.32).setAlpha(unlocked ? 1 : 0.36);
      label(this, x, y + 13, sign.name, { size: Math.min(6, Math.floor(41 / sign.name.length)), color: unlocked ? ink.white : ink.dim });
      if (unlocked) {
        background.setInteractive({ useHandCursor: true });
        background.on('pointerup', () => this.select(sign.id));
      } else background.setAlpha(0.36);
      this.cards.push({ background, sign, unlocked });
    });
    frame(this, 340, 137, 261, 205);
    button(this, 66, 257, 102, 'VOLVER', () => this.scene.start('menu'), { color: ink.muted });
    this.confirmButton = button(this, 347, 257, 228, 'EMPEZAR EXPEDICIÓN', () => this.confirm(), { color: ink.gold });
    this.select(this.signId);
  }

  select(signId) {
    this.signId = signId;
    for (const { background, sign, unlocked } of this.cards) {
      if (unlocked) background.setTint(sign.id === signId ? 0xf6b480 : 0xc9cbd8);
    }
    this.renderPreview();
  }

  renderPreview() {
    for (const object of this.details) object.destroy();
    this.details = [];
    const sign = ZODIAC_BY_ID[this.signId];
    const lineage = saveSystem.progress.lineage;
    const options = inheritanceOptions(sign.id, lineage);
    const ancestor = saveSystem.ancestor;
    const draw = (y, text, size, color) => this.details.push(label(this, 340, y, text, { size, color }));
    const wrap = (y, text) => this.details.push(wrappedLabel(this, 340, y, text, 232, { size: 7 }));
    draw(52, ancestor ? ZODIAC_BY_ID[ancestor.signId].name + ' + ' + sign.name : sign.name, 13, ZONES[sign.element].color);
    options.forEach(({ label: title, chance, spell, element }, index) => {
      const y = 79 + index * 58;
      draw(y, title + '  ' + chance + '%' + (spell ? '  /  ' + spell.name : ''), 8, chance ? ZONES[element].color : ink.muted);
      if (chance) wrap(y + 24, spell.description ?? SPELL_DESCRIPTIONS[spell.kind]);
    });
    if (!ancestor) {
      wrap(157, 'Vence a los cuatro jefes para continuar tu linaje. Cada jefe desbloquea su propio signo.');
      wrap(199, 'Si caes, empiezas desde la primera generación con los signos que ya has desbloqueado.');
    }
  }

  confirm() {
    if (this.starting) return;
    this.starting = true;
    const build = createDescendant({ signId: this.signId, lineage: saveSystem.progress.lineage });
    if (build.hybridId) saveSystem.unlockZone(build.hybridId);
    this.scene.start('game', { build, route: buildFloorRoute(this.signId, build.element) });
  }
}
