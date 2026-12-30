import { useLayoutStore } from '../../store/layoutStore';
import {
  SEARCH_ENGINE_OPTIONS,
  isValidCustomSearchTemplate,
  type SearchEngineId,
} from '../../utils/searchEngine';
import { ChipGroup, type ChipOption } from './ui/ChipGroup';
import { SegmentedControl, type SegmentedOption } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsRow } from './ui/SettingsRow';
import { Switch } from './ui/Switch';
import { inputClass } from './ui/styles';

// DESIGN §7.0: 2–4 mutually exclusive options use a segmented control, more than four use chips.
const OPEN_OPTIONS: readonly SegmentedOption<'new' | 'current'>[] = [
  { id: 'new', name: '新标签页' },
  { id: 'current', name: '当前页' },
];

const ENGINE_OPTIONS: readonly ChipOption<SearchEngineId>[] = SEARCH_ENGINE_OPTIONS.map((option) => ({
  id: option.id,
  name: option.label,
}));

export function SearchTab() {
  const general = useLayoutStore((state) => state.general);
  const suggest = useLayoutStore((state) => state.widgets.search.suggest);
  const setGeneralConfig = useLayoutStore((state) => state.setGeneralConfig);
  const setWidgetSettings = useLayoutStore((state) => state.setWidgetSettings);
  const customTemplateValid = isValidCustomSearchTemplate(general.customSearchTemplate);
  const customTemplateEmpty = !general.customSearchTemplate.trim();

  return (
    <div data-settings-body className="flex flex-col gap-3">
      <SettingsRow
        label="搜索联想"
        htmlFor="search-suggest"
        control={
          <Switch
            id="search-suggest"
            testId="search-suggest-toggle"
            checked={suggest}
            onChange={(value) => setWidgetSettings({ search: { suggest: value } })}
          />
        }
      />

      <SettingsBlock label="链接打开方式">
        <SegmentedControl
          value={general.openInNewTab ? 'new' : 'current'}
          options={OPEN_OPTIONS}
          onChange={(value) => setGeneralConfig({ openInNewTab: value === 'new' })}
          testIdPrefix="search-open"
          ariaLabel="链接打开方式"
        />
      </SettingsBlock>

      <SettingsBlock label="默认搜索引擎">
        <ChipGroup
          value={general.searchEngine}
          options={ENGINE_OPTIONS}
          onChange={(value) => setGeneralConfig({ searchEngine: value })}
          testIdPrefix="search-engine-chip"
          ariaLabel="默认搜索引擎"
        />
      </SettingsBlock>

      {general.searchEngine === 'custom' && (
        <SettingsBlock
          label="自定义搜索 URL"
          htmlFor="custom-search-url"
          hintTone={customTemplateValid || customTemplateEmpty ? 'muted' : 'warning'}
          hint={
            <span>
              使用 <code>%s</code> 作为关键词占位符，例如{' '}
              <code>https://www.google.com/search?q=%s</code>
            </span>
          }
        >
          <input
            id="custom-search-url"
            type="text"
            value={general.customSearchTemplate}
            onChange={(event) => setGeneralConfig({ customSearchTemplate: event.target.value })}
            placeholder="https://example.com/search?q=%s"
            className={inputClass}
          />
        </SettingsBlock>
      )}
    </div>
  );
}
