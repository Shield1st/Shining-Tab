import { describe, expect, it } from 'vitest';
import {
  hasDarkBgClass,
  hasFontWeightClass,
  hasGapClass,
  hasHeightClass,
  hasLightBgClass,
  hasMaxWidthClass,
  hasObjectFitClass,
  hasPaddingClass,
  hasRoundedClass,
  hasShadowClass,
  hasTextSizeClass,
  hasWidthClass,
} from './classOverrides';

describe('classOverrides predicates', () => {
  it('detects rounded, padding, gap, sizing, and shadow overrides including arbitrary values', () => {
    expect(hasRoundedClass('rounded-lg')).toBe(true);
    expect(hasRoundedClass('h-full w-full rounded-[0.35rem]')).toBe(true);
    expect(hasRoundedClass('h-full w-full')).toBe(false);

    expect(hasPaddingClass('gap-[0.24rem] p-[0.32rem]')).toBe(true);
    expect(hasPaddingClass('px-3 py-1')).toBe(false);

    expect(hasGapClass('gap-[0.24rem] p-[0.32rem]')).toBe(true);
    expect(hasGapClass('p-2')).toBe(false);

    expect(hasHeightClass('h-12 w-12')).toBe(true);
    expect(hasWidthClass('h-12 w-12')).toBe(true);
    expect(hasMaxWidthClass('max-w-[72px]')).toBe(true);
    expect(hasMaxWidthClass('w-12')).toBe(false);

    expect(hasShadowClass('shadow-[0_22px_46px_rgba(99,102,241,0.28)]')).toBe(true);
    expect(hasShadowClass('shadow-sm')).toBe(true);
    expect(hasShadowClass('rounded-xl')).toBe(false);
  });

  it('distinguishes text size from text color and light bg from dark:bg', () => {
    expect(hasTextSizeClass('text-xl')).toBe(true);
    expect(hasTextSizeClass('text-[1.45rem] font-bold')).toBe(true);
    expect(hasTextSizeClass('text-white text-zinc-800')).toBe(false);

    expect(hasFontWeightClass('text-sm font-semibold')).toBe(true);
    expect(hasFontWeightClass('text-sm')).toBe(false);

    expect(hasLightBgClass('bg-white/55 dark:bg-black/28')).toBe(true);
    expect(hasDarkBgClass('bg-white/55 dark:bg-black/28')).toBe(true);
    expect(hasLightBgClass('dark:bg-black/28')).toBe(false);
    expect(hasDarkBgClass('bg-white/55')).toBe(false);

    expect(hasObjectFitClass('h-full w-full object-cover')).toBe(true);
    expect(hasObjectFitClass('h-full w-full rounded-lg')).toBe(false);
  });
});
