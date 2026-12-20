export type FacePortraitId =
  | 'prism_pop'
  | 'cheeky_wink'
  | 'starlight_cat'
  | 'cyber_visor'
  | 'starry_eyed'
  | 'cat_whisker'
  | 'sleepy_cozy'
  | 'crown_royal'
  | 'astro_bunny'
  | 'blushing_kawaii'
  | 'pixel_shades'
  | 'devil_berry'
  | 'halo_angel'
  | 'galaxy_empress';

export type JellyThemeId =
  | 'candy_pink'
  | 'electric_cyan'
  | 'cotton_candy'
  | 'mint_lime'
  | 'sunset_gold'
  | 'peach_sorbet'
  | 'mint_matcha'
  | 'cosmic_violet'
  | 'lavender_dream'
  | 'ruby_berry'
  | 'honey_lemon'
  | 'berry_fizz'
  | 'arctic_pearl'
  | 'solar_prism';

export interface UnlockRequirement {
  type: 'default' | 'level' | 'crystals' | 'distance';
  value: number;
  label: string;
}

export interface UnlockStats {
  maxLevel: number;
  totalCrystals: number;
  bestDistance: number;
}

export interface UnlockProgress {
  current: number;
  target: number;
  ratio: number;
  text: string;
}

export interface FacePortraitDef {
  id: FacePortraitId;
  name: string;
  requirement: UnlockRequirement;
}

export interface JellyThemeDef {
  id: JellyThemeId;
  name: string;
  colorHex: number;
  emissiveHex: number;
  rimHex: number;
  coreHex: number;
  coreEmissiveHex: number;
  railHex: number;
  swatchCss: string;
  requirement: UnlockRequirement;
}

export const FACE_PORTRAITS: FacePortraitDef[] = [
  {
    id: 'prism_pop',
    name: 'Prism Pop',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'cheeky_wink',
    name: 'Cheeky Wink',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'starlight_cat',
    name: 'Starry Kitty',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'cyber_visor',
    name: 'Cyber Visor',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'starry_eyed',
    name: 'Starry-Eyed',
    requirement: { type: 'distance', value: 100, label: '100m Distance' },
  },
  {
    id: 'cat_whisker',
    name: 'Cat-Whisker Smile',
    requirement: { type: 'crystals', value: 6, label: '6 Crystals' },
  },
  {
    id: 'sleepy_cozy',
    name: 'Sleepy Cozy',
    requirement: { type: 'distance', value: 180, label: '180m Distance' },
  },
  {
    id: 'crown_royal',
    name: 'Sugar Crown',
    requirement: { type: 'level', value: 3, label: 'Reach LVL 3' },
  },
  {
    id: 'astro_bunny',
    name: 'Astro Bunny',
    requirement: { type: 'crystals', value: 10, label: '10 Crystals' },
  },
  {
    id: 'blushing_kawaii',
    name: 'Blushing Kawaii',
    requirement: { type: 'level', value: 5, label: 'Reach LVL 5' },
  },
  {
    id: 'pixel_shades',
    name: 'Pixel Shades',
    requirement: { type: 'distance', value: 350, label: '350m Distance' },
  },
  {
    id: 'devil_berry',
    name: 'Berry Imp',
    requirement: { type: 'level', value: 6, label: 'Reach LVL 6' },
  },
  {
    id: 'halo_angel',
    name: 'Prism Halo',
    requirement: { type: 'crystals', value: 25, label: '25 Crystals' },
  },
  {
    id: 'galaxy_empress',
    name: 'Infinity Nova',
    requirement: { type: 'level', value: 12, label: 'Reach LVL 12' },
  },
];

export const JELLY_THEMES: JellyThemeDef[] = [
  {
    id: 'candy_pink',
    name: 'Candy Pink',
    colorHex: 0xff289f,
    emissiveHex: 0x8f0d5b,
    rimHex: 0xff7ae2,
    coreHex: 0xfff0fa,
    coreEmissiveHex: 0xff66cc,
    railHex: 0xff52c8,
    swatchCss: 'linear-gradient(135deg, #ff7ae2, #ff289f 55%, #8f0d5b)',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'electric_cyan',
    name: 'Electric Cyan',
    colorHex: 0x00c8ff,
    emissiveHex: 0x044d78,
    rimHex: 0x3ae8ff,
    coreHex: 0xe0ffff,
    coreEmissiveHex: 0x3bf5ff,
    railHex: 0x30eeff,
    swatchCss: 'linear-gradient(135deg, #86f8ff, #00c8ff 55%, #044d78)',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'cotton_candy',
    name: 'Cotton Candy',
    colorHex: 0xff8ce8,
    emissiveHex: 0x7b2b88,
    rimHex: 0x99f4ff,
    coreHex: 0xfff5fc,
    coreEmissiveHex: 0xffa6f0,
    railHex: 0xff8ee6,
    swatchCss: 'linear-gradient(135deg, #a6f6ff, #ff9ce8 52%, #b05cff)',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'mint_lime',
    name: 'Mint Lime',
    colorHex: 0x16eb9a,
    emissiveHex: 0x066844,
    rimHex: 0x72ffc8,
    coreHex: 0xe8fff5,
    coreEmissiveHex: 0x3dffb5,
    railHex: 0x2effa8,
    swatchCss: 'linear-gradient(135deg, #8cffd4, #16eb9a 55%, #066844)',
    requirement: { type: 'default', value: 0, label: 'Starter' },
  },
  {
    id: 'sunset_gold',
    name: 'Sunset Gold',
    colorHex: 0xffae1a,
    emissiveHex: 0x8c3c00,
    rimHex: 0xffe566,
    coreHex: 0xfffbe0,
    coreEmissiveHex: 0xffcf40,
    railHex: 0xffc838,
    swatchCss: 'linear-gradient(135deg, #fff08c, #ffae1a 55%, #8c3c00)',
    requirement: { type: 'crystals', value: 5, label: '5 Crystals' },
  },
  {
    id: 'peach_sorbet',
    name: 'Peach Sorbet',
    colorHex: 0xff8a65,
    emissiveHex: 0x9c2e1f,
    rimHex: 0xffd29d,
    coreHex: 0xfff4eb,
    coreEmissiveHex: 0xffa87a,
    railHex: 0xff9a6e,
    swatchCss: 'linear-gradient(135deg, #ffe0b2, #ff8a65 55%, #b53a28)',
    requirement: { type: 'distance', value: 120, label: '120m Distance' },
  },
  {
    id: 'mint_matcha',
    name: 'Mint Matcha',
    colorHex: 0x6ee7b7,
    emissiveHex: 0x166548,
    rimHex: 0xc6ffdd,
    coreHex: 0xf0fff7,
    coreEmissiveHex: 0x7ff5c8,
    railHex: 0x5ee8b5,
    swatchCss: 'linear-gradient(135deg, #d8ffe6, #6ee7b7 55%, #1c7a56)',
    requirement: { type: 'crystals', value: 8, label: '8 Crystals' },
  },
  {
    id: 'cosmic_violet',
    name: 'Cosmic Violet',
    colorHex: 0x9e38ff,
    emissiveHex: 0x460c8c,
    rimHex: 0xd28aff,
    coreHex: 0xf4e8ff,
    coreEmissiveHex: 0xc066ff,
    railHex: 0xb85cff,
    swatchCss: 'linear-gradient(135deg, #dfb0ff, #9e38ff 55%, #460c8c)',
    requirement: { type: 'level', value: 4, label: 'Reach LVL 4' },
  },
  {
    id: 'lavender_dream',
    name: 'Lavender Dream',
    colorHex: 0xb78cff,
    emissiveHex: 0x4a248c,
    rimHex: 0xe6d4ff,
    coreHex: 0xf9f5ff,
    coreEmissiveHex: 0xcba8ff,
    railHex: 0xc299ff,
    swatchCss: 'linear-gradient(135deg, #f0e4ff, #b78cff 55%, #5b2da8)',
    requirement: { type: 'distance', value: 260, label: '260m Distance' },
  },
  {
    id: 'ruby_berry',
    name: 'Ruby Berry',
    colorHex: 0xff2458,
    emissiveHex: 0x850826,
    rimHex: 0xff7898,
    coreHex: 0xffe8ee,
    coreEmissiveHex: 0xff4d79,
    railHex: 0xff3868,
    swatchCss: 'linear-gradient(135deg, #ff8ca8, #ff2458 55%, #850826)',
    requirement: { type: 'crystals', value: 15, label: '15 Crystals' },
  },
  {
    id: 'honey_lemon',
    name: 'Honey Lemon',
    colorHex: 0xffe047,
    emissiveHex: 0x996300,
    rimHex: 0xfff7b2,
    coreHex: 0xfffff0,
    coreEmissiveHex: 0xffeb75,
    railHex: 0xffe45c,
    swatchCss: 'linear-gradient(135deg, #fffbd1, #ffe047 55%, #b87a00)',
    requirement: { type: 'level', value: 6, label: 'Reach LVL 6' },
  },
  {
    id: 'berry_fizz',
    name: 'Berry Fizz',
    colorHex: 0xe038a8,
    emissiveHex: 0x5a0d6e,
    rimHex: 0x70d6ff,
    coreHex: 0xffe8fa,
    coreEmissiveHex: 0xf466cc,
    railHex: 0xe848b8,
    swatchCss: 'linear-gradient(135deg, #7ef0ff, #e038a8 52%, #5a0d6e)',
    requirement: { type: 'crystals', value: 18, label: '18 Crystals' },
  },
  {
    id: 'arctic_pearl',
    name: 'Arctic Pearl',
    colorHex: 0xcceeff,
    emissiveHex: 0x3b78a6,
    rimHex: 0xffffff,
    coreHex: 0xffffff,
    coreEmissiveHex: 0x9eeeff,
    railHex: 0x9eeeff,
    swatchCss: 'linear-gradient(135deg, #ffffff, #a6e6ff 55%, #3b78a6)',
    requirement: { type: 'level', value: 8, label: 'Reach LVL 8' },
  },
  {
    id: 'solar_prism',
    name: 'Solar Prism',
    colorHex: 0xff5e36,
    emissiveHex: 0x9e1848,
    rimHex: 0xffd95e,
    coreHex: 0xfff5d6,
    coreEmissiveHex: 0xff8c42,
    railHex: 0xff7a42,
    swatchCss: 'linear-gradient(135deg, #ffe26a, #ff5e36 55%, #9e1848)',
    requirement: { type: 'level', value: 15, label: 'Reach LVL 15' },
  },
];

export const DEFAULT_UNLOCKED_PORTRAITS: FacePortraitId[] = FACE_PORTRAITS.filter(
  (p) => p.requirement.type === 'default'
).map((p) => p.id);

export const DEFAULT_UNLOCKED_THEMES: JellyThemeId[] = JELLY_THEMES.filter(
  (t) => t.requirement.type === 'default'
).map((t) => t.id);

export function getPortraitDef(id: FacePortraitId): FacePortraitDef {
  return FACE_PORTRAITS.find((p) => p.id === id) ?? FACE_PORTRAITS[0];
}

export function getThemeDef(id: JellyThemeId): JellyThemeDef {
  return JELLY_THEMES.find((t) => t.id === id) ?? JELLY_THEMES[0];
}

export function isValidPortraitId(id: unknown): id is FacePortraitId {
  return typeof id === 'string' && FACE_PORTRAITS.some((p) => p.id === id);
}

export function isValidThemeId(id: unknown): id is JellyThemeId {
  return typeof id === 'string' && JELLY_THEMES.some((t) => t.id === id);
}

export function meetsRequirement(req: UnlockRequirement, stats: UnlockStats): boolean {
  switch (req.type) {
    case 'default':
      return true;
    case 'level':
      return stats.maxLevel >= req.value;
    case 'crystals':
      return stats.totalCrystals >= req.value;
    case 'distance':
      return stats.bestDistance >= req.value;
  }
}

export function getUnlockProgress(req: UnlockRequirement, stats: UnlockStats): UnlockProgress {
  if (req.type === 'default' || req.value <= 0) {
    return { current: 1, target: 1, ratio: 1, text: 'Starter' };
  }
  let current = 0;
  let text = '';
  switch (req.type) {
    case 'level':
      current = Math.min(req.value, Math.max(1, stats.maxLevel));
      text = `LVL ${current} / ${req.value}`;
      break;
    case 'crystals':
      current = Math.min(req.value, Math.max(0, stats.totalCrystals));
      text = `${current} / ${req.value} ◆`;
      break;
    case 'distance':
      current = Math.min(req.value, Math.max(0, stats.bestDistance));
      text = `${current}m / ${req.value}m`;
      break;
  }
  return {
    current,
    target: req.value,
    ratio: Math.max(0, Math.min(1, current / req.value)),
    text,
  };
}
