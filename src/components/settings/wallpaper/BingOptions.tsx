import { BING_MARKETS } from '../../../store/migrations';
import { HintText } from '../ui/HintText';
import { ChipGroup } from '../ui/ChipGroup';
import { SettingsBlock } from '../ui/SettingsBlock';
import { SourceStatus } from './SourceStatus';
import type { SourceOptionsProps } from './optionsShared';

export function BingOptions(props: SourceOptionsProps) {
  const { wallpaper, setWallpaper } = props;
  return (
    <>
      <SettingsBlock label="地区">
        <ChipGroup
          value={wallpaper.bingMarket}
          options={BING_MARKETS}
          onChange={(bingMarket) => setWallpaper({ bingMarket })}
          testIdPrefix="bing-market"
          ariaLabel="地区"
        />
      </SettingsBlock>
      <HintText>按日期，最新优先（可回看约 15 天）</HintText>
      <SourceStatus
        prepared={props.prepared}
        failure={props.failure}
        refilling={props.refilling}
        onRetry={props.onRetry}
      />
    </>
  );
}
