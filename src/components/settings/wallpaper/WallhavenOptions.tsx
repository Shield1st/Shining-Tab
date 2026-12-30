import { useState } from 'react';
import { WALLHAVEN_TOPICS, type WallhavenTopicId } from '../../../store/migrations';
import { HintText } from '../ui/HintText';
import { ChipGroup } from '../ui/ChipGroup';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsBlock } from '../ui/SettingsBlock';
import { SourceStatus } from './SourceStatus';
import { inputClass } from '../ui/styles';
import type { SourceOptionsProps } from './optionsShared';

const RANGES = [
  { id: '1w', name: '本周热门' },
  { id: '1M', name: '本月热门' },
  { id: '1y', name: '今年热门' },
] as const;

export function WallhavenOptions(props: SourceOptionsProps) {
  const { wallpaper, setWallpaper } = props;
  const [keyword, setKeyword] = useState(wallpaper.wallhavenCustom);

  const commitKeyword = () => {
    const next = keyword.trim() || 'landscape';
    setKeyword(next);
    if (next !== wallpaper.wallhavenCustom) setWallpaper({ wallhavenCustom: next });
  };

  return (
    <>
      <SettingsBlock label="主题">
        <ChipGroup
          value={wallpaper.wallhavenTopic}
          options={WALLHAVEN_TOPICS}
          onChange={(topic) => setWallpaper({ wallhavenTopic: topic as WallhavenTopicId })}
          testIdPrefix="wallhaven-topic"
          ariaLabel="主题"
        />
      </SettingsBlock>
      {wallpaper.wallhavenTopic === 'custom' && (
        <input
          type="text"
          data-testid="wallhaven-keyword"
          aria-label="精选 4K 自定义关键词"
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
        <SegmentedControl
          value={wallpaper.wallhavenRange}
          options={RANGES}
          onChange={(wallhavenRange) => setWallpaper({ wallhavenRange })}
          testIdPrefix="wallhaven-range"
          ariaLabel="排序"
        />
      </SettingsBlock>
      <HintText>图源 Wallhaven，仅 4K 及以上、安全内容</HintText>
      <SourceStatus
        prepared={props.prepared}
        failure={props.failure}
        refilling={props.refilling}
        onRetry={props.onRetry}
      />
    </>
  );
}
