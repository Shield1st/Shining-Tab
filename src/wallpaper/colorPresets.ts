/**
 * Curated solid / gradient backgrounds (docs/redesign/DESIGN.md §6.2). Palette owned by Claude — do not retune.
 * `tone` = text color to use on top: 'dark' → dark text (light background), 'light' → white text.
 */

export type TextTone = 'light' | 'dark';

export interface ColorPreset {
  id: string;
  name: string;
  css: string;
  tone: TextTone;
  avgColor: string;
}

const mesh = (base: string, ...spots: [string, string, number][]) =>
  [...spots.map(([at, color, size]) => `radial-gradient(at ${at}, ${color} 0px, transparent ${size}%)`), base].join(
    ', ',
  );

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'mist',
    name: '晨雾',
    css: mesh('#e9eff6', ['12% 18%', '#f6e4ee', 55], ['88% 20%', '#d6e5f8', 50], ['55% 96%', '#e3f0e8', 55]),
    tone: 'dark',
    avgColor: '#e9eef4',
  },
  {
    id: 'cream',
    name: '奶油',
    css: mesh('#f5eee3', ['10% 15%', '#fde6cc', 55], ['90% 25%', '#f1e3ef', 50], ['45% 100%', '#f4ead8', 60]),
    tone: 'dark',
    avgColor: '#f5ebe0',
  },
  {
    id: 'mint',
    name: '薄荷',
    css: mesh('#e2f3ee', ['15% 20%', '#c6eddf', 55], ['85% 15%', '#d8eaf7', 50], ['60% 95%', '#e9f6ef', 55]),
    tone: 'dark',
    avgColor: '#dcefea',
  },
  {
    id: 'peach',
    name: '杏桃',
    css: mesh('#fce8e0', ['12% 85%', '#f9cfc0', 55], ['85% 18%', '#fde3c8', 50], ['50% 0%', '#f6d6e4', 50]),
    tone: 'dark',
    avgColor: '#fae0d6',
  },
  {
    id: 'lavender',
    name: '薰衣草',
    css: mesh('#ebe7f9', ['15% 15%', '#d6cef6', 55], ['88% 30%', '#f1def4', 50], ['45% 100%', '#d9e5fa', 55]),
    tone: 'dark',
    avgColor: '#e4e0f6',
  },
  {
    id: 'cloud',
    name: '云灰',
    css: mesh('#e9ebef', ['20% 10%', '#f7f8fa', 55], ['85% 90%', '#dde1e7', 55]),
    tone: 'dark',
    avgColor: '#e8eaee',
  },
  {
    id: 'midnight',
    name: '午夜',
    css: mesh('#0a0f1f', ['18% 12%', '#1c2b5e', 55], ['85% 85%', '#2b1748', 55], ['60% 40%', '#101a38', 60]),
    tone: 'light',
    avgColor: '#131a33',
  },
  {
    id: 'aurora',
    name: '极光',
    css: mesh('#06171c', ['15% 88%', '#0f5f5b', 55], ['82% 12%', '#3a2a7c', 55], ['50% 45%', '#0d3a57', 60]),
    tone: 'light',
    avgColor: '#112b3a',
  },
  {
    id: 'graphite',
    name: '石墨',
    css: mesh('#17171a', ['25% 15%', '#2a2a2f', 55], ['80% 90%', '#1e2632', 55]),
    tone: 'light',
    avgColor: '#1d1e22',
  },
  {
    id: 'ocean',
    name: '深海',
    css: mesh('#031a32', ['20% 18%', '#0b4c78', 55], ['85% 82%', '#062b52', 55], ['92% 8%', '#0e6a8c', 40]),
    tone: 'light',
    avgColor: '#06294a',
  },
  {
    id: 'dusk',
    name: '暮色',
    css: mesh('#1c1230', ['15% 92%', '#7a2e4f', 55], ['88% 96%', '#b4533a', 40], ['70% 8%', '#3a2a6c', 55]),
    tone: 'light',
    avgColor: '#2e1a3a',
  },
  {
    id: 'obsidian',
    name: '曜黑',
    css: 'radial-gradient(ellipse at 50% 40%, #141414 0%, #050505 70%)',
    tone: 'light',
    avgColor: '#0a0a0a',
  },
];

export const DEFAULT_COLOR_PRESET_ID = 'mist';

/** v3 preset ids → v4 color preset ids (DESIGN §8.4). */
export const LEGACY_PRESET_MAP: Record<string, string> = {
  'mesh-light': 'mist',
  'mesh-dark': 'midnight',
  'gradient-blue': 'ocean',
  'gradient-purple': 'aurora',
  'solid-gray': 'cloud',
};

export const getColorPreset = (id: string | undefined): ColorPreset =>
  COLOR_PRESETS.find((preset) => preset.id === id) ?? COLOR_PRESETS[0];

/** Perceived luma of a hex color, 0–1 (sRGB-encoded weights, DESIGN §7.2). */
export const hexLuma = (hex: string): number => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return 0.5;
  const value = parseInt(match[1], 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

export const toneForHex = (hex: string): TextTone => (hexLuma(hex) > 0.58 ? 'dark' : 'light');

/** Subtle film grain to avoid gradient banding on 4K panels. Use as a background-image overlay at ~6% opacity. */
export const NOISE_DATA_URI =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>";
