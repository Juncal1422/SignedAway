import {
  ELEMENTS,
  SPELL_DESCRIPTIONS,
  ZODIAC_BY_ID,
} from '../data/zodiacData.js';
import { COMPATIBILITY_TABLE } from '../data/astrologyTable.js';
import {
  ALL_ELEMENTS,
  HYBRID_ELEMENTS,
  POWER_BY_ID,
  primaryElement,
} from '../data/elementalPowers.js';

export const affinityColor = (element) => ALL_ELEMENTS[element].color;

// El signo entrante modifica la forma. El elemento determina el efecto.
const signatures = {
  aries: { afterglow: true, description: 'Deja una estela al impactar.' },
  taurus: { stun: 500, description: 'Aturde durante 0,5 s.' },
  gemini: { echo: true, description: 'Repite el impacto con un eco.' },
  cancer: { splash: 15, description: 'Salpica alrededor del impacto.' },
  leo: { splash: 19, description: 'Explota alrededor del impacto.' },
  virgo: {
    extraPierce: 1,
    description: 'Atraviesa un objetivo extra.',
  },
  libra: {
    splash: 15,
    description: 'Estalla alrededor del impacto.',
  },
  scorpio: { push: 8, description: 'Desplaza al objetivo.' },
  sagittarius: {
    damageScale: 1.25,
    description: 'Inflige un 25% más de daño directo.',
  },
  capricorn: {
    recoil: true,
    description: 'Retrocedes medio dash al atacar a distancia.',
  },
  aquarius: { push: 14, description: 'Empuja al objetivo.' },
  pisces: {
    slow: 0.75,
    slowTime: 2000,
    description: 'Ralentiza al objetivo durante 2 s.',
  },
};

function fuse(ancestor, next, recipe) {
  const id = ancestor.basicSignId ?? ancestor.signId;
  const spell = { ...ZODIAC_BY_ID[id].spell };
  const { description, ...signature } = signatures[next.id];
  Object.assign(spell, signature);
  if (recipe?.id === 'poison') {
    delete spell.slow;
    delete spell.slowTime;
  }
  if (spell.recoil && spell.speed)
    spell.range = Math.min(spell.range ?? Infinity, 150);
  else if (spell.recoil) {
    delete spell.recoil;
    spell.push = Math.max(spell.push ?? 0, 17);
  }
  const style = SPELL_DESCRIPTIONS[spell.kind];
  const pattern = spell.recoil
    ? 'Proyectil de alcance medio. Retrocedes medio dash.'
    : recipe?.id === 'poison' && spell.kind === 'frostbolt'
      ? 'Proyectil recto de daño reducido hasta un muro.'
      : style;
  const trait =
    next.id === 'capricorn'
      ? spell.recoil
        ? ''
        : 'Empuja al impactar.'
      : description;
  spell.description = [
    pattern,
    trait,
    recipe?.description ?? 'Vendaval empuja al impactar.',
  ]
    .filter(Boolean)
    .join(' ');
  spell.name = recipe?.name ?? 'Vendaval';
  if (!recipe) spell.push = Math.max(spell.push ?? 0, 10);
  return {
    spell,
    element: recipe?.id ?? next.element,
    basicSignId: id,
    hybridId: recipe?.id ?? null,
    fusionSignId: next.id,
  };
}

export function inheritanceOptions(signId, lineage = []) {
  const next = ZODIAC_BY_ID[signId];
  const fresh = {
    spell: { ...next.spell },
    element: next.element,
    basicSignId: next.id,
    hybridId: null,
  };
  const ancestor = lineage.at(-1);
  if (!ancestor) return [{ ...fresh, label: 'Ataque inicial', chance: 100 }];
  const previousSign = ZODIAC_BY_ID[ancestor.signId];
  const old = ancestor.fusionSignId
    ? fuse(
        ancestor,
        ZODIAC_BY_ID[ancestor.fusionSignId],
        POWER_BY_ID[ancestor.hybridId],
      )
    : {
        ...fresh,
        spell: {
          ...ZODIAC_BY_ID[ancestor.basicSignId ?? ancestor.signId].spell,
        },
        basicSignId: ancestor.basicSignId ?? ancestor.signId,
        element: ZODIAC_BY_ID[ancestor.basicSignId ?? ancestor.signId].element,
      };
  const recipe = [old.element, previousSign.element]
    .map((element) => HYBRID_ELEMENTS[[element, next.element].sort().join('+')])
    .find(Boolean);
  const libra = next.id === 'libra' || previousSign.id === 'libra';
  const aspect = COMPATIBILITY_TABLE[previousSign.id][signId];
  const fusion = libra ? 100 : recipe ? aspect.fusionChance : 0;
  const keep = Math.ceil((100 - fusion) / 2);
  return [
    { ...old, label: 'Conservar', chance: keep },
    { ...fresh, label: 'Cambiar', chance: 100 - fusion - keep },
    {
      ...(fusion ? fuse(ancestor, next, recipe) : {}),
      label: 'Fusionar',
      chance: fusion,
    },
  ];
}

export function createDescendant({
  signId,
  lineage = [],
  random = Math.random,
}) {
  let ticket = random() * 100;
  const options = inheritanceOptions(signId, lineage);
  const result =
    options.find((option) => (ticket -= option.chance) < 0) ??
    options.filter((option) => option.chance).at(-1);
  const { spell, basicSignId, element, hybridId, fusionSignId } = result;
  const affinity = POWER_BY_ID[hybridId]?.effect ?? {};
  return {
    signId,
    parentSignId: lineage.at(-1)?.signId ?? null,
    basicSignId,
    element,
    hybridId,
    fusionSignId,
    spell: {
      ...spell,
      cooldown: Math.round(spell.cooldown * (affinity.cooldownScale ?? 1)),
    },
    powers: hybridId ? [hybridId] : [],
    affinity,
    stats: { ...ZODIAC_BY_ID[signId].stats },
  };
}

export function buildFloorRoute(signId, affinity) {
  const elements = Object.keys(ELEMENTS);
  const start = elements.indexOf(ZODIAC_BY_ID[signId].element);
  const route = [...elements.slice(start), ...elements.slice(0, start)];
  return Object.hasOwn(POWER_BY_ID, affinity)
    ? route.map((element) =>
        element === primaryElement(affinity) ? affinity : element,
      )
    : route;
}
