const ROUNDED_RE = /(?:^|\s)!?rounded(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|full|\[[^\]]+\]))?(?=\s|$)/;
const PADDING_RE = /(?:^|\s)!?p-\S+/;
const GAP_RE = /(?:^|\s)!?gap-\S+/;
const HEIGHT_RE = /(?:^|\s)!?h-\S+/;
const WIDTH_RE = /(?:^|\s)!?w-\S+/;
const MAX_WIDTH_RE = /(?:^|\s)!?max-w-\S+/;
const TEXT_SIZE_RE = /(?:^|\s)!?text-(?:xs|sm|base|lg|xl|[2-9]xl|\[[0-9.]+\S*\])(?=\s|$)/;
const FONT_WEIGHT_RE =
  /(?:^|\s)!?font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[[^\]]+\])(?=\s|$)/;
const SHADOW_RE = /(?:^|\s)!?shadow(?:-(?:2xs|xs|sm|md|lg|xl|2xl|none|inner|\[[^\]]+\]))?(?=\s|$)/;
const LIGHT_BG_RE = /(?:^|\s)!?bg-\S+/;
const DARK_BG_RE = /(?:^|\s)dark:!?bg-\S+/;
const OBJECT_FIT_RE = /(?:^|\s)!?object-(?:contain|cover|fill|none|scale-down)(?=\s|$)/;

export function hasRoundedClass(className?: string): boolean {
  return Boolean(className && ROUNDED_RE.test(className));
}

export function hasPaddingClass(className?: string): boolean {
  return Boolean(className && PADDING_RE.test(className));
}

export function hasGapClass(className?: string): boolean {
  return Boolean(className && GAP_RE.test(className));
}

export function hasHeightClass(className?: string): boolean {
  return Boolean(className && HEIGHT_RE.test(className));
}

export function hasWidthClass(className?: string): boolean {
  return Boolean(className && WIDTH_RE.test(className));
}

export function hasMaxWidthClass(className?: string): boolean {
  return Boolean(className && MAX_WIDTH_RE.test(className));
}

export function hasTextSizeClass(className?: string): boolean {
  return Boolean(className && TEXT_SIZE_RE.test(className));
}

export function hasFontWeightClass(className?: string): boolean {
  return Boolean(className && FONT_WEIGHT_RE.test(className));
}

export function hasShadowClass(className?: string): boolean {
  return Boolean(className && SHADOW_RE.test(className));
}

export function hasLightBgClass(className?: string): boolean {
  return Boolean(className && LIGHT_BG_RE.test(className));
}

export function hasDarkBgClass(className?: string): boolean {
  return Boolean(className && DARK_BG_RE.test(className));
}

export function hasObjectFitClass(className?: string): boolean {
  return Boolean(className && OBJECT_FIT_RE.test(className));
}
