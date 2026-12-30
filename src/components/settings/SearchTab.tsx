import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  BUILTIN_SEARCH_ENGINE_OPTIONS,
  BUILTIN_SEARCH_PREFIXES,
  POPULAR_CUSTOM_SEARCH_PRESETS,
  isValidCustomSearchTemplate,
  isValidSearchKeyword,
  normalizeSearchKeyword,
  type BuiltinSearchEngineId,
  type CustomSearchEngine,
  type CustomSearchEnginePreset,
} from '../../utils/searchEngine';
import { ChipGroup, type ChipOption } from './ui/ChipGroup';
import { HintText } from './ui/HintText';
import { SegmentedControl, type SegmentedOption } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsCard } from './ui/SettingsCard';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { Switch } from './ui/Switch';
import { inputClass, smallButtonClass } from './ui/styles';

// DESIGN §7.0: 2–4 mutually exclusive options use a segmented control, more than four use chips.
const OPEN_OPTIONS: readonly SegmentedOption<'new' | 'current'>[] = [
  { id: 'new', name: '新标签页' },
  { id: 'current', name: '当前页' },
];

const BUILTIN_ENGINE_CHIPS: readonly ChipOption<string>[] = BUILTIN_SEARCH_ENGINE_OPTIONS.map(
  (option) => ({
    id: option.id,
    name: option.label,
  }),
);

const BUILTIN_PREFIX_SUMMARY = BUILTIN_SEARCH_PREFIXES.map(
  (item) => `!${item.keyword} (${item.label})`,
).join('、');

const CUSTOM_CHIP_PREFIX = 'custom:';

function createCustomEngineId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `engine-${crypto.randomUUID()}`;
  }
  return `engine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function SearchTab() {
  const general = useLayoutStore((state) => state.general);
  const suggest = useLayoutStore((state) => state.widgets.search.suggest);
  const setGeneralConfig = useLayoutStore((state) => state.setGeneralConfig);
  const setWidgetSettings = useLayoutStore((state) => state.setWidgetSettings);

  const customEngines = general.customSearchEngines ?? [];
  const defaultEngineOptions: readonly ChipOption<string>[] = [
    ...BUILTIN_ENGINE_CHIPS,
    ...customEngines.map((engine) => ({
      id: `${CUSTOM_CHIP_PREFIX}${engine.id}`,
      name: engine.name,
    })),
  ];

  const activeDefaultEngineValue =
    general.searchEngine === 'custom' &&
    general.activeCustomEngineId &&
    customEngines.some((engine) => engine.id === general.activeCustomEngineId)
      ? `${CUSTOM_CHIP_PREFIX}${general.activeCustomEngineId}`
      : general.searchEngine === 'custom'
        ? 'google'
        : general.searchEngine;

  const [formMode, setFormMode] = useState<'add' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [templateInput, setTemplateInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openAddForm = () => {
    setFormMode('add');
    setEditingId(null);
    setNameInput('');
    setKeywordInput('');
    setTemplateInput('');
    setFormError(null);
  };

  const openEditForm = (engine: CustomSearchEngine) => {
    setFormMode('edit');
    setEditingId(engine.id);
    setNameInput(engine.name);
    setKeywordInput(engine.keyword);
    setTemplateInput(engine.template);
    setFormError(null);
  };

  const closeForm = () => {
    setFormMode(null);
    setEditingId(null);
    setNameInput('');
    setKeywordInput('');
    setTemplateInput('');
    setFormError(null);
  };

  const applyPreset = (preset: CustomSearchEnginePreset) => {
    setNameInput(preset.name);
    setKeywordInput(preset.keyword);
    setTemplateInput(preset.template);
    setFormError(null);
  };

  const handleSelectDefaultEngine = (value: string) => {
    if (value.startsWith(CUSTOM_CHIP_PREFIX)) {
      const customId = value.slice(CUSTOM_CHIP_PREFIX.length);
      setGeneralConfig({
        searchEngine: 'custom',
        activeCustomEngineId: customId,
      });
      return;
    }

    setGeneralConfig({
      searchEngine: value as BuiltinSearchEngineId,
      activeCustomEngineId: null,
    });
  };

  const handleSaveEngine = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = nameInput.trim();
    const normalizedKeyword = normalizeSearchKeyword(keywordInput);
    const trimmedTemplate = templateInput.trim();

    if (!trimmedName) {
      setFormError('请输入引擎名称');
      return;
    }

    if (!isValidSearchKeyword(normalizedKeyword)) {
      setFormError('快捷前缀仅支持 1–20 位字母、数字、连字符或下划线，且不能包含空格');
      return;
    }

    const duplicate = customEngines.some(
      (engine) =>
        engine.id !== editingId && normalizeSearchKeyword(engine.keyword) === normalizedKeyword,
    );
    if (duplicate) {
      setFormError(`快捷前缀「${normalizedKeyword}」已存在，请更换其他前缀`);
      return;
    }

    if (!isValidCustomSearchTemplate(trimmedTemplate)) {
      setFormError('请输入以 http:// 或 https:// 开头且包含 %s 的链接');
      return;
    }

    if (formMode === 'edit' && editingId) {
      const updated = customEngines.map((engine) =>
        engine.id === editingId
          ? {
              ...engine,
              name: trimmedName,
              keyword: normalizedKeyword,
              template: trimmedTemplate,
            }
          : engine,
      );
      setGeneralConfig({ customSearchEngines: updated });
    } else {
      const nextEngine: CustomSearchEngine = {
        id: createCustomEngineId(),
        name: trimmedName,
        keyword: normalizedKeyword,
        template: trimmedTemplate,
      };
      setGeneralConfig({ customSearchEngines: [...customEngines, nextEngine] });
    }

    closeForm();
  };

  const handleDeleteEngine = (id: string) => {
    const nextEngines = customEngines.filter((engine) => engine.id !== id);
    const deletingActive =
      general.searchEngine === 'custom' && general.activeCustomEngineId === id;
    setGeneralConfig({
      customSearchEngines: nextEngines,
      ...(deletingActive ? { searchEngine: 'google', activeCustomEngineId: null } : {}),
    });
    if (editingId === id) {
      closeForm();
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="基础设置">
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
            value={activeDefaultEngineValue}
            options={defaultEngineOptions}
            onChange={handleSelectDefaultEngine}
            testIdPrefix="search-engine-chip"
            ariaLabel="默认搜索引擎"
          />
        </SettingsBlock>
      </SettingsSection>

      <SettingsSection title="自定义搜索引擎" testId="custom-search-engines-section">
        <SettingsRow
          label="快捷前缀搜索"
          control={
            <button
              type="button"
              data-testid="custom-engine-add-button"
              onClick={openAddForm}
              className={smallButtonClass}
            >
              <Plus size={14} aria-hidden="true" />
              添加引擎
            </button>
          }
        />

        <HintText testId="search-prefix-hint">
          内置前缀：{BUILTIN_PREFIX_SUMMARY}。在搜索框或命令面板输入「!前缀 + 空格 +
          关键词」（如 !b 天气），或在搜索框输入 !前缀 后按 Tab
          即可临时切换，自定义前缀优先于内置前缀。
        </HintText>

        {customEngines.length > 0 && (
          <SettingsCard testId="custom-engine-list">
            {customEngines.map((engine) => (
              <div
                key={engine.id}
                data-testid={`custom-engine-item-${engine.id}`}
                className="flex items-center justify-between gap-3 border-b border-black/[0.06] pb-3 last:border-b-0 last:pb-0 dark:border-white/10"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
                      {engine.name}
                    </span>
                    <span className="shrink-0 rounded-md bg-indigo-500/12 px-1.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200">
                      !{engine.keyword}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {engine.template}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    data-testid={`custom-engine-edit-${engine.id}`}
                    aria-label={`编辑 ${engine.name}`}
                    onClick={() => openEditForm(engine)}
                    className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    data-testid={`custom-engine-delete-${engine.id}`}
                    aria-label={`删除 ${engine.name}`}
                    onClick={() => handleDeleteEngine(engine.id)}
                    className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </SettingsCard>
        )}

        {formMode !== null && (
          <SettingsCard testId="custom-engine-form">
            <form onSubmit={handleSaveEngine} className="flex flex-col gap-3">
              {formMode === 'add' && (
                <SettingsBlock label="常用预设">
                  <div
                    role="group"
                    aria-label="常用预设"
                    data-testid="custom-engine-presets"
                    className="flex flex-wrap gap-2"
                  >
                    {POPULAR_CUSTOM_SEARCH_PRESETS.map((preset) => {
                      const alreadyAdded = customEngines.some(
                        (engine) => normalizeSearchKeyword(engine.keyword) === preset.keyword,
                      );
                      return (
                        <button
                          key={preset.keyword}
                          type="button"
                          data-testid={`custom-engine-preset-${preset.keyword}`}
                          disabled={alreadyAdded}
                          onClick={() => applyPreset(preset)}
                          className="flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-200 bg-white px-3 text-[13px] text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-transparent dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/10"
                        >
                          <span>{preset.name}</span>
                          <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-400">
                            !{preset.keyword}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </SettingsBlock>
              )}

              <SettingsBlock label="引擎名称" htmlFor="custom-engine-name">
                <input
                  id="custom-engine-name"
                  data-testid="custom-engine-name-input"
                  type="text"
                  value={nameInput}
                  onChange={(event) => {
                    setNameInput(event.target.value);
                    setFormError(null);
                  }}
                  placeholder="例如：GitHub"
                  className={inputClass}
                />
              </SettingsBlock>

              <SettingsBlock label="快捷前缀" htmlFor="custom-engine-keyword">
                <input
                  id="custom-engine-keyword"
                  data-testid="custom-engine-keyword-input"
                  type="text"
                  value={keywordInput}
                  onChange={(event) => {
                    setKeywordInput(event.target.value);
                    setFormError(null);
                  }}
                  placeholder="例如：gh"
                  className={inputClass}
                />
              </SettingsBlock>

              <SettingsBlock
                label="搜索链接模板"
                htmlFor="custom-engine-template"
                hint="使用 %s 代表搜索关键词，仅支持 http:// 或 https://"
              >
                <input
                  id="custom-engine-template"
                  data-testid="custom-engine-template-input"
                  type="text"
                  value={templateInput}
                  onChange={(event) => {
                    setTemplateInput(event.target.value);
                    setFormError(null);
                  }}
                  placeholder="https://github.com/search?q=%s"
                  className={inputClass}
                />
              </SettingsBlock>

              {formError && (
                <HintText tone="error" testId="custom-engine-error">
                  {formError}
                </HintText>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid="custom-engine-cancel"
                  onClick={closeForm}
                  className={smallButtonClass}
                >
                  取消
                </button>
                <button
                  type="submit"
                  data-testid="custom-engine-save"
                  className="rounded-[10px] bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-600"
                >
                  {formMode === 'edit' ? '保存修改' : '保存引擎'}
                </button>
              </div>
            </form>
          </SettingsCard>
        )}
      </SettingsSection>
    </div>
  );
}
