import { useLayoutStore } from '../../store/layoutStore';
import type { IconSize, LabelStyle, PageSwitcherPosition } from '../../store/migrations';
import { SegmentedControl } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsRow } from './ui/SettingsRow';
import { Switch } from './ui/Switch';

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

export function AppearanceTab() {
  const appearance = useLayoutStore((state) => state.appearance);
  const setAppearance = useLayoutStore((state) => state.setAppearance);

  return (
    <div data-settings-body className="flex flex-col gap-3">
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
    </div>
  );
}
