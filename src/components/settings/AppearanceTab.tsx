import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import type { IconSize, LabelStyle, PageSwitcherPosition } from '../../store/migrations';
import {
  ACCENT_PALETTE,
  GLASS_BLUR_MAX,
  GLASS_BLUR_MIN,
  GLASS_OPACITY_MAX,
  GLASS_OPACITY_MIN,
  THEME_PRESETS,
  WIDGET_RADIUS_OPTIONS,
  getAccentSwatch,
  getThemePreset,
  resolvePresetPatch,
  resolveTunedAppearance,
} from '../../theme/themePresets';
import { SegmentedControl } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { Switch } from './ui/Switch';
import { thumbFrameClass } from './ui/styles';

const LABEL_STYLES: { id: LabelStyle; name: string }[] = [
  { id: 'auto', name: '自动' },
  { id: 'light', name: '浅色' },
  { id: 'dark', name: '深色' },
  { id: 'pill', name: '胶囊底' },
];

const ICON_SIZES: { id: IconSize; name: string }[] = [
  { id: 'sm', name: '小' },
  { id: 'md', name: '中' },
  { id: 'lg', name: '大' },
];

const PAGE_SWITCHER_POSITIONS: { id: PageSwitcherPosition; name: string }[] = [
  { id: 'bottom', name: '底部' },
  { id: 'top', name: '顶部' },
];

const PREVIEW_RADIUS_CLASS = {
  sharp: 'rounded-[6px]',
  rounded: 'rounded-[8px]',
  pill: 'rounded-[11px]',
} as const;

export function AppearanceTab() {
  const appearance = useLayoutStore((state) => state.appearance);
  const setAppearance = useLayoutStore((state) => state.setAppearance);
  const activeSwatch = getAccentSwatch(appearance.accentColor);
  const basePresetName = getThemePreset(appearance.basePreset)?.name;

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="主题预设" testId="appearance-section-presets">
        <SettingsBlock
          hint={
            appearance.themePreset === 'custom'
              ? basePresetName
                ? `当前为自定义参数（基于「${basePresetName}」），点击预设可恢复默认风格`
                : '当前为自定义参数，点击预设可恢复对应默认风格'
              : undefined
          }
        >
          <div data-testid="theme-preset-grid" className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((preset) => {
              const selected = appearance.themePreset === preset.id;
              const swatch = getAccentSwatch(preset.accentColor);
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`theme-preset-${preset.id}`}
                  onClick={() => setAppearance(resolvePresetPatch(preset.id))}
                  className={clsx(
                    'flex flex-col overflow-hidden rounded-[10px] bg-white/75 text-left transition-[filter,background-color] hover:brightness-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] dark:bg-white/[0.06]',
                    thumbFrameClass(selected),
                  )}
                >
                  <div
                    className="relative flex h-14 w-full items-end p-2"
                    style={{ background: preset.previewBackdrop }}
                  >
                    <div
                      className={clsx(
                        'flex h-8 w-full items-center justify-between border border-white/40 px-2 shadow-sm',
                        PREVIEW_RADIUS_CLASS[preset.widgetRadius],
                      )}
                      style={{
                        backgroundColor: preset.glassBg.light,
                        backdropFilter: `blur(${Math.min(12, Math.round(preset.glassBlur / 2))}px)`,
                      }}
                    >
                      <span className="h-1.5 w-10 rounded-full bg-zinc-900/35" />
                      <span
                        className="h-2.5 w-5 rounded-full"
                        style={{ backgroundColor: swatch.color }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-100">
                        {preset.name}
                      </div>
                      <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {preset.subtitle}
                      </div>
                    </div>
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: swatch.color }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </SettingsBlock>
      </SettingsSection>

      <SettingsSection title="玻璃与质感" testId="appearance-section-glass">
        <SettingsBlock
          label="玻璃模糊"
          htmlFor="glass-blur-slider"
          labelRight={`${appearance.glassBlur}px`}
        >
          <input
            id="glass-blur-slider"
            data-testid="glass-blur-slider"
            type="range"
            min={GLASS_BLUR_MIN}
            max={GLASS_BLUR_MAX}
            step={1}
            value={appearance.glassBlur}
            onChange={(event) =>
              setAppearance(
                resolveTunedAppearance(appearance, { glassBlur: Number(event.target.value) }),
              )
            }
            className="w-full accent-[var(--accent)]"
          />
        </SettingsBlock>

        <SettingsBlock
          label="玻璃不透明度"
          htmlFor="glass-opacity-slider"
          labelRight={`${appearance.glassOpacity}%`}
        >
          <input
            id="glass-opacity-slider"
            data-testid="glass-opacity-slider"
            type="range"
            min={GLASS_OPACITY_MIN}
            max={GLASS_OPACITY_MAX}
            step={5}
            value={appearance.glassOpacity}
            onChange={(event) =>
              setAppearance(
                resolveTunedAppearance(appearance, { glassOpacity: Number(event.target.value) }),
              )
            }
            className="w-full accent-[var(--accent)]"
          />
        </SettingsBlock>

        <SettingsBlock label="卡片圆角">
          <SegmentedControl
            value={appearance.widgetRadius}
            options={WIDGET_RADIUS_OPTIONS}
            onChange={(widgetRadius) =>
              setAppearance(resolveTunedAppearance(appearance, { widgetRadius }))
            }
            testIdPrefix="widget-radius"
            ariaLabel="卡片圆角"
          />
        </SettingsBlock>

        <SettingsBlock label="强调色" labelRight={activeSwatch.name}>
          <div
            data-testid="accent-color-grid"
            role="group"
            aria-label="强调色"
            className="grid grid-cols-6 gap-2"
          >
            {ACCENT_PALETTE.map((swatch) => {
              const selected = appearance.accentColor === swatch.id;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={swatch.name}
                  aria-pressed={selected}
                  title={swatch.name}
                  data-testid={`accent-color-${swatch.id}`}
                  onClick={() =>
                    setAppearance(resolveTunedAppearance(appearance, { accentColor: swatch.id }))
                  }
                  className={clsx(
                    'flex h-9 items-center justify-center rounded-[10px] transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/90',
                    thumbFrameClass(selected),
                  )}
                  style={{ backgroundColor: swatch.color }}
                >
                  {selected && (
                    <Check size={15} strokeWidth={3} className="text-white drop-shadow-sm" />
                  )}
                </button>
              );
            })}
          </div>
        </SettingsBlock>
      </SettingsSection>

      <SettingsSection title="文字与图标" testId="appearance-section-text">
        <SettingsBlock label="文字颜色" hint="自动与胶囊底：根据壁纸亮度自适应文字与界面主题">
          <SegmentedControl
            value={appearance.labelStyle}
            options={LABEL_STYLES}
            onChange={(labelStyle) => setAppearance({ labelStyle })}
            testIdPrefix="label-style"
            ariaLabel="文字颜色"
          />
        </SettingsBlock>

        <SettingsRow
          label="显示快捷方式名称"
          htmlFor="show-labels"
          control={
            <Switch
              id="show-labels"
              checked={appearance.showLabels}
              onChange={(showLabels) => setAppearance({ showLabels })}
            />
          }
        />
        <SettingsBlock label="图标大小">
          <SegmentedControl
            value={appearance.iconSize}
            options={ICON_SIZES}
            onChange={(iconSize) => setAppearance({ iconSize })}
            testIdPrefix="icon-size"
            ariaLabel="图标大小"
          />
        </SettingsBlock>

        <SettingsBlock label="页面切换栏位置" hint="多页或已命名工作区时显示">
          <SegmentedControl
            value={appearance.pageSwitcherPosition}
            options={PAGE_SWITCHER_POSITIONS}
            onChange={(pageSwitcherPosition) => setAppearance({ pageSwitcherPosition })}
            testIdPrefix="page-switcher-position"
            ariaLabel="页面切换栏位置"
          />
        </SettingsBlock>
      </SettingsSection>
    </div>
  );
}
