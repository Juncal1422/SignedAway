// El orden de esta lista fija las distancias entre signos y los frames del atlas.
// Las claves se guardarán en el linaje. Cambiar un nombre visible no cambia su clave.
export const ELEMENTS = {
  fire: { name: 'Fuego', color: 0xff623e, roomTint: 0xac827f },
  earth: { name: 'Tierra', color: 0xa9e757, roomTint: 0x90a382 },
  air: { name: 'Aire', color: 0xd5a2ff, roomTint: 0xa394b7 },
  water: { name: 'Agua', color: 0x50d9ff, roomTint: 0x7d9bb2 },
};

// Vida y daño son puntos, las velocidades están en píxeles/s y los tiempos en ms.
// range describe el alcance útil. radius se aplica a áreas, trampas y escudos.
// El campo kind define el comportamiento que implementarán las entidades de combate.
export const ZODIAC_SIGNS = [
  {
    id: 'aries',
    name: 'Aries',
    element: 'fire',
    modality: 'cardinal',
    stats: { maxHealth: 100, moveSpeed: 134, dashCooldown: 720 },
    spell: {
      name: 'Llamas',
      kind: 'blaze',
      damage: 31,
      cooldown: 1100,
      duration: 1000,
    },
  },
  {
    id: 'taurus',
    name: 'Tauro',
    element: 'earth',
    modality: 'fixed',
    stats: { maxHealth: 127, moveSpeed: 110, dashCooldown: 900 },
    spell: {
      name: 'Grieta',
      kind: 'quake',
      damage: 30,
      cooldown: 800,
      radius: 42,
      stun: 500,
    },
  },
  {
    id: 'gemini',
    name: 'Géminis',
    element: 'air',
    modality: 'mutable',
    stats: { maxHealth: 84, moveSpeed: 153, dashCooldown: 650 },
    spell: {
      name: 'Clon',
      kind: 'clone',
      damage: 10,
      cooldown: 750,
      range: 140,
    },
  },
  {
    id: 'cancer',
    name: 'Cáncer',
    element: 'water',
    modality: 'cardinal',
    stats: { maxHealth: 113, moveSpeed: 122, dashCooldown: 800 },
    spell: {
      name: 'Tenaza',
      kind: 'claw',
      damage: 25,
      cooldown: 440,
      radius: 28,
      spread: 105,
    },
  },
  {
    id: 'leo',
    name: 'Leo',
    element: 'fire',
    modality: 'fixed',
    stats: { maxHealth: 106, moveSpeed: 126, dashCooldown: 740 },
    spell: {
      name: 'Explosión',
      kind: 'burst',
      damage: 34,
      cooldown: 550,
      radius: 22,
      range: 24,
    },
  },
  {
    id: 'virgo',
    name: 'Virgo',
    element: 'earth',
    modality: 'mutable',
    stats: { maxHealth: 97, moveSpeed: 128, dashCooldown: 780 },
    spell: {
      name: 'Onda',
      kind: 'stonewave',
      damage: 26,
      cooldown: 570,
      speed: 170,
      pierce: Infinity,
    },
  },
  {
    id: 'libra',
    name: 'Libra',
    element: 'air',
    modality: 'cardinal',
    stats: { maxHealth: 90, moveSpeed: 144, dashCooldown: 640 },
    spell: {
      name: 'Estallido',
      kind: 'explosive',
      damage: 15,
      cooldown: 475,
      speed: 280,
      range: 160,
      explosion: 26,
    },
  },
  {
    id: 'scorpio',
    name: 'Escorpio',
    element: 'water',
    modality: 'fixed',
    stats: { maxHealth: 103, moveSpeed: 125, dashCooldown: 780 },
    spell: {
      name: 'Estocada',
      kind: 'spear',
      damage: 30,
      cooldown: 520,
      radius: 69,
      spread: 20,
    },
  },
  {
    id: 'sagittarius',
    name: 'Sagitario',
    element: 'fire',
    modality: 'mutable',
    stats: { maxHealth: 87, moveSpeed: 146, dashCooldown: 690 },
    spell: {
      name: 'Cometa',
      kind: 'firebolt',
      damage: 25,
      cooldown: 410,
      speed: 360,
    },
  },
  {
    id: 'capricorn',
    name: 'Capricornio',
    element: 'earth',
    modality: 'cardinal',
    stats: { maxHealth: 118, moveSpeed: 118, dashCooldown: 830 },
    spell: {
      name: 'Embestida',
      kind: 'lunge',
      damage: 24,
      cooldown: 1160,
      push: 17,
      stun: 1000,
    },
  },
  {
    id: 'aquarius',
    name: 'Acuario',
    element: 'air',
    modality: 'fixed',
    stats: { maxHealth: 94, moveSpeed: 137, dashCooldown: 710 },
    spell: {
      name: 'Ráfaga',
      kind: 'windwave',
      damage: 13,
      cooldown: 300,
      speed: 420,
      pierce: Infinity,
      push: 12,
    },
  },
  {
    id: 'pisces',
    name: 'Piscis',
    element: 'water',
    modality: 'mutable',
    stats: { maxHealth: 93, moveSpeed: 140, dashCooldown: 750 },
    spell: {
      name: 'Escarcha',
      kind: 'frostbolt',
      damage: 14,
      cooldown: 310,
      speed: 310,
      slow: 0.63,
      slowTime: 2000,
    },
  },
];

export const ZODIAC_BY_ID = Object.fromEntries(
  ZODIAC_SIGNS.map((sign) => [sign.id, sign]),
);
export const STARTER_SIGN_IDS = ZODIAC_SIGNS.filter(
  (sign) => sign.modality === 'cardinal',
).map((sign) => sign.id);

// Descripciones compartidas por el selector, el HUD y el grimorio.
export const SPELL_DESCRIPTIONS = {
  blaze: 'Te envuelves en llamas durante 1 s. El dash daña a los enemigos.',
  burst: 'Explosión de fuego a corta distancia frente a ti.',
  firebolt: 'Proyectil recto hasta un muro.',
  quake: 'Agrieta el suelo alrededor de ti. Aturde durante 0,5s.',
  stonewave: 'Onda lenta que atraviesa enemigos hasta un muro.',
  lunge: 'Avanza medio dash. Daña, empuja y aturde durante 1s.',
  clone: 'Envía un clon al enemigo más cercano.',
  explosive: 'Proyectil que estalla con daño reducido en área.',
  windwave: 'Onda rápida de daño reducido que atraviesa y empuja.',
  claw: 'Corte frontal de tenaza a corta distancia.',
  spear: 'Estocada frontal larga que perfora a los enemigos en línea.',
  frostbolt: 'Proyectil recto de daño reducido. Ralentiza 2s.',
};
