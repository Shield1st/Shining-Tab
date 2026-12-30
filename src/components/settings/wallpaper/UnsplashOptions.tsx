import { useRef, useState } from 'react';
import { UNSPLASH_TOPICS } from '../../../store/migrations';
import { useWallpaperRuntime } from '../../../wallpaper/runtime';
import { markEscapeEventHandled } from '../../../utils/overlayGuard';
import { HintText } from '../ui/HintText';
import { ChipGroup } from '../ui/ChipGroup';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsBlock } from '../ui/SettingsBlock';
import { SettingsRow } from '../ui/SettingsRow';
import { SourceStatus } from './SourceStatus';
import { inputClass } from '../ui/styles';
import type { SourceOptionsProps } from './optionsShared';

export function UnsplashOptions(props: SourceOptionsProps) {
  const { wallpaper, setWallpaper } = props;
  const retrySource = useWallpaperRuntime((state) => state.retrySource);
  const [keyword, setKeyword] = useState(wallpaper.unsplashCustom);
  const [draftKey, setDraftKey] = useState(wallpaper.unsplashKey);
  const [editingKey, setEditingKey] = useState(!wallpaper.unsplashKey);
  const skipNextKeyCommitRef = useRef(false);

  const commitKeyword = () => {
    const next = keyword.trim();
    setKeyword(next);
    if (next !== wallpaper.unsplashCustom) setWallpaper({ unsplashCustom: next });
  };

  const commitKey = () => {
    if (skipNextKeyCommitRef.current) {
      skipNextKeyCommitRef.current = false;
      return;
    }
    const next = draftKey.trim();
    setEditingKey(false);
    if (next === wallpaper.unsplashKey) return;
    setWallpaper({ unsplashKey: next });
    void retrySource();
  };

  const hasKey = Boolean(wallpaper.unsplashKey);

  return (
    <>
      <SettingsBlock label="话题">
        <ChipGroup
          value={wallpaper.unsplashTopic}
          options={UNSPLASH_TOPICS}
          onChange={(unsplashTopic) => setWallpaper({ unsplashTopic })}
          testIdPrefix="unsplash-topic"
          ariaLabel="话题"
        />
      </SettingsBlock>
      {wallpaper.unsplashTopic === 'custom' && (
        <input
          type="text"
          data-testid="unsplash-keyword"
          aria-label="Unsplash 自定义关键词"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          onBlur={commitKeyword}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          placeholder="英文关键词，如 mountain lake"
          className={inputClass}
        />
      )}
      <SettingsBlock label="排序">
        {wallpaper.unsplashTopic === 'custom' ? (
          <HintText>按相关度与点赞数</HintText>
        ) : (
          <SegmentedControl
            value={wallpaper.unsplashOrder}
            options={[
              { id: 'popular', name: '热门' },
              { id: 'latest', name: '最新' },
            ]}
            onChange={(unsplashOrder) => setWallpaper({ unsplashOrder })}
            testIdPrefix="unsplash-order"
            ariaLabel="排序"
          />
        )}
      </SettingsBlock>

      {hasKey && !editingKey ? (
        <SettingsRow
          testId="unsplash-key-status"
          label={
            <span className="truncate text-xs text-zinc-600 dark:text-zinc-300">
              Access Key 已设置 · ••••{wallpaper.unsplashKey.slice(-4)}
            </span>
          }
          control={
            <button
              type="button"
              onClick={() => {
                setDraftKey(wallpaper.unsplashKey);
                setEditingKey(true);
              }}
              className="shrink-0 rounded-[10px] px-2 py-1 text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              修改
            </button>
          }
        />
      ) : (
        <SettingsBlock
          hint={
            <span>
              在 unsplash.com/developers 创建应用获得；
              <br />
              Demo 应用每小时 50 次请求
            </span>
          }
        >
          <input
            type="password"
            data-testid="unsplash-key-input"
            aria-label="Unsplash Access Key"
            value={draftKey}
            autoComplete="off"
            onChange={(event) => setDraftKey(event.target.value)}
            onBlur={commitKey}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                markEscapeEventHandled(event.nativeEvent);
                skipNextKeyCommitRef.current = true;
                setDraftKey(wallpaper.unsplashKey);
                setEditingKey(false);
                if (!hasKey) {
                  event.currentTarget.blur();
                }
              }
            }}
            placeholder="粘贴 Unsplash Access Key"
            className={inputClass}
          />
        </SettingsBlock>
      )}

      {!hasKey ? (
        <HintText testId="source-status">填写 Access Key 后开始下载</HintText>
      ) : (
        <SourceStatus
          prepared={props.prepared}
          failure={props.failure}
          refilling={props.refilling}
          onRetry={props.onRetry}
        />
      )}
    </>
  );
}
