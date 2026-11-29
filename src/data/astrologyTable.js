import { ZODIAC_SIGNS } from './zodiacData.js';

// Los índices representan la separación más corta en la rueda de doce signos.
// La distancia fija el porcentaje para parejas compatibles.
export const ASTROLOGICAL_ASPECTS = [
  { id: 'conjunction', name: 'Conjunción', fusionChance: 65 },
  { id: 'semisextile', name: 'Semisextil', fusionChance: 45 },
  { id: 'sextile', name: 'Sextil', fusionChance: 60 },
  { id: 'square', name: 'Cuadratura', fusionChance: 30 },
  { id: 'trine', name: 'Trígono', fusionChance: 70 },
  { id: 'quincunx', name: 'Quincuncio', fusionChance: 20 },
  { id: 'opposition', name: 'Oposición', fusionChance: 50 },
];

export const COMPATIBILITY_TABLE = Object.fromEntries(ZODIAC_SIGNS.map((parent, parentIndex) => [
  parent.id,
  Object.fromEntries(ZODIAC_SIGNS.map((selected, selectedIndex) => {
    const distance = Math.abs(parentIndex - selectedIndex);
    const shortestDistance = Math.min(distance, ZODIAC_SIGNS.length - distance);
    return [selected.id, ASTROLOGICAL_ASPECTS[shortestDistance]];
  })),
]));
