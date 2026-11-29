// Dos filas contiguas de 48 celdas por orientación, desde el este hacia el sur.
export const PLAYER_COLUMNS = 48;
export const PLAYER_FACING_FRAMES = 96;

export const PLAYER_POSES = {
  idle: [0, 9, 10, -1],
  walk: [10, 25, 26, -1],
  attack: [26, 35, 48, 0],
  dash: [36, 43, 67, 0],
  hurt: [44, 49, 26, 0],
  slash: [50, 59, 48, 0],
  lunge: [60, 71, 92, 0],
  kickback: [72, 83, 67, 0],
  stomp: [84, 95, 57, 0],
};
