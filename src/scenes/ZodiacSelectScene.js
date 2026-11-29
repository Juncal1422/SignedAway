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
    this.signId = this.parentSignId ?? saveSystem.progress.unlockedSigns[0];
    this.starting = false;
    this.formula = false;
    this.details = [];
    this.cards = [];
    label(this, 240, 19, this.parentSignId ? 'HERENCIA ZODIACAL' : 'ELIGE TU SIGNO', { size: 16 });
    label(this, 127, 43, this.parentSignId ? 'ELIGE AL DESCENDIENTE' : 'SIGNOS DISPONIBLES', { color: ink.muted, size: 7 });

    ZODIAC_SIGNS.forEach((sign, index) => {
      const x = 42 + (index % 4) * 48;
      const y = 82 + Math.floor(index / 4) * 49;
      const unlocked = saveSystem.progress.unlockedSigns.includes(sign.id);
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
    this.formulaButton = button(this, 169, 257, 102, 'CÁLCULO', () => {
      this.formula = !this.formula;
      this.renderPreview();
    }, { color: ink.muted });
    this.confirmButton = button(this, 347, 257, 228, 'EMPEZAR EXPEDICIÓN', () => this.confirm(), { color: ink.gold });
    this.select(this.signId);
  }

  select(signId) {
    this.signId = signId;
    this.optionIndex = 0;
    this.formula = false;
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
    const option = options[this.optionIndex];
    const draw = (y, text, size = 8, color = ink.white) =>
      this.details.push(label(this, 340, y, text, { size, color }));
    const wrap = (y, text) => this.details.push(wrappedLabel(this, 340, y, text, 235, { size: 7 }));
    draw(53, sign.name, 15, ZONES[sign.element].color);
    this.formulaButton[1].setText(this.formula ? 'HERENCIA' : 'CÁLCULO');
    if (this.formula) {
      draw(76, 'FUERZA DEL LINAJE', 9, ink.gold);
      wrap(105, 'Tu elección suma 6 puntos. Cada antepasado aporta 3 más sus pisos superados, dividido por su distancia en generaciones.');
      wrap(152, 'Los puntos del mismo signo se suman. Su parte del total es la probabilidad de heredar su ataque. La fusión parte del 50% y suma media probabilidad del signo.');
      const aspect = option.prediction?.aspect;
      wrap(202, aspect ? `${aspect.name}. El ascendiente aporta ${Math.round(aspect.parentWeight * 100)}% de los atributos. Variación de hasta ${Math.round(aspect.variation * 100)}%.`
        : 'En la primera generación los atributos, el daño y la cadencia varían hasta un 10%.');
      return;
    }
    draw(77, 'POSIBLE HERENCIA', 7, ink.muted);
    draw(93, `${option.sign.name}   ${Number((option.chance * 100).toFixed(1))}%`, 11, ink.gold);
    draw(112, option.sign.spell.name, 9);
    wrap(131, SPELL_DESCRIPTIONS[option.sign.spell.kind]);
    const power = option.prediction?.hybrid;
    wrap(159, power ? `${Math.round(option.fusionChance * 100)}% de sumar ${power.name}. ${power.description}` : 'Este resultado conserva los poderes actuales.');
    if (options.length > 1) {
      const change = step => {
        this.optionIndex = (this.optionIndex + step + options.length) % options.length;
        this.renderPreview();
      };
      this.details.push(...button(this, 268, 196, 82, 'ANTERIOR', () => change(-1), { height: 19 }),
        ...button(this, 412, 196, 82, 'SIGUIENTE', () => change(1), { height: 19 }));
      draw(196, `${this.optionIndex + 1}/${options.length}`);
    }
    wrap(224, 'Al entrar se fijan el ataque, los atributos y los poderes para los cuatro pisos.');
  }

  confirm() {
    if (this.starting) return;
    this.starting = true;
    const build = createDescendant({ signId: this.signId, lineage: saveSystem.progress.lineage });
    if (build.hybridId) saveSystem.unlockZone(build.hybridId);
    this.scene.start('game', { build, route: buildFloorRoute(this.signId, build.element) });
  }
}
