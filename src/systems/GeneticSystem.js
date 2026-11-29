import { ELEMENTS, ZODIAC_BY_ID, ZODIAC_SIGNS } from '../data/zodiacData.js';
import { predictInheritance, rollInheritance } from '../data/astrologyTable.js';

import { ALL_ELEMENTS, compositeAffinity, POWER_BY_ID, primaryElement } from '../data/elementalPowers.js';

export function affinityColor(element) {
  return ALL_ELEMENTS[element].color;
}

// El signo elegido aporta seis puntos. Cada expedición anterior añade fuerza
// según los pisos superados y la distancia generacional dentro de esta saga.
export function inheritanceOptions(signId, lineage = []) {
  const weights = new Map([[signId, 6]]);
  lineage.forEach((entry, index) => {
    const age = lineage.length - 1 - index;
    const strength = (3 + Math.min(4, entry.floors)) / (1 + age);
    weights.set(entry.signId, (weights.get(entry.signId) ?? 0) + strength);
  });
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  const ancestor = lineage.at(-1);
  return [...weights.entries()].map(([id, weight]) => {
    const partner = id === signId ? ancestor?.signId : id;
    const prediction = partner ? predictInheritance(partner, signId, ancestor.powers) : null;
    const chance = weight / total;
    const fusionChance = prediction?.hybrid ? 0.5 + 0.5 * chance : 0;
    return { sign: ZODIAC_BY_ID[id], partner, prediction, chance, fusionChance };
  }).sort((a, b) => b.chance - a.chance);
}

export function createDescendant({ signId, lineage = [], random = Math.random }) {
  const options = inheritanceOptions(signId, lineage);
  let ticket = random();
  const donor = options.find(({ chance }) => (ticket -= chance) < 0) ?? options.at(-1);
  const selected = ZODIAC_BY_ID[signId];
  const known = lineage.at(-1)?.powers ?? [];
  const applyVariation = value => Math.max(1, Math.round(value * (0.90 + random() * 0.20)));
  const inherited = donor.partner ? rollInheritance(donor.partner, signId, random, known, donor.sign.id) : {
    signId, aspectId: null, elements: [selected.element], hybridId: null,
    stats: Object.fromEntries(Object.entries(selected.stats).map(([key, value]) => [key, applyVariation(value)])),
    spell: { ...selected.spell, damage: applyVariation(selected.spell.damage), cooldown: applyVariation(selected.spell.cooldown) },
  };
  if (inherited.hybridId && random() >= donor.fusionChance) inherited.hybridId = null;
  const powers = inherited.hybridId ? [...known, inherited.hybridId] : [...known];
  const affinity = compositeAffinity(powers);
  inherited.spell.cooldown = Math.max(80, Math.round(inherited.spell.cooldown * (affinity.cooldownScale ?? 1)));
  return {
    ...inherited, parentSignId: lineage.at(-1)?.signId ?? null, powers, affinity,
    basicSignId: donor.sign.id, attackElement: donor.sign.element,
    element: inherited.hybridId ?? powers.at(-1) ?? selected.element,
  };
}

// Vencer un piso desbloquea primero su signo si está cerrado. Si ya lo estaba,
// abre otro signo del mismo elemento. Así repetir un jefe también da progreso.
export function unlockFloorReward(saveSystem, element, bossSignId) {
  const candidates = [
    ZODIAC_BY_ID[bossSignId],
    ...ZODIAC_SIGNS.filter((sign) => sign.element === primaryElement(element)),
  ];
  return candidates.find((sign) => saveSystem.unlockSign(sign.id))?.id ?? null;
}

// La afinidad más reciente puede alterar su bioma de origen. El número de
// pisos y el orden de los cuatro biomas se mantienen en todas las generaciones.
export function buildFloorRoute(signId, affinity) {
  const elements = Object.keys(ELEMENTS);
  const startIndex = elements.indexOf(ZODIAC_BY_ID[signId].element);
  const route = [...elements.slice(startIndex), ...elements.slice(0, startIndex)];
  return Object.hasOwn(POWER_BY_ID, affinity)
    ? route.map((element) => element === primaryElement(affinity) ? affinity : element)
    : route;
}
