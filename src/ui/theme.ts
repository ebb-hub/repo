export const TILE = 48;

export const COLORS = {
  night: 0x0b1020,
  floor: 0x131a2c,
  floorAlt: 0x161f35,
  wall: 0x22283b,
  wallMid: 0x2b3249,
  wallTop: 0x343c57,
  brass: 0x7a6338,
  gold: 0xd4af37,
  cream: 0xf2e6c9,
  void: 0x04060c,
  mist: 0x2bb3a3,
  move: 0x2bb3a3,
  dash: 0xe8a33d,
  emerald: 0x3ee08f,
  bone: 0xe8dcc0,
  crimson: 0xd0463b,
  ward: 0x6fb7ff,
  heal: 0x7ee08a,
};

export const FONTS = {
  display: '"Limelight", serif',
  title: '"Poiret One", sans-serif',
  body: '"Josefin Sans", sans-serif',
};

export const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
