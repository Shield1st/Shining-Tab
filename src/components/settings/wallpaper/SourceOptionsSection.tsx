import type { WallpaperMeta } from '../../../wallpaper/types';
import { SOURCE_LABELS } from '../../../wallpaper/presentation';
import { SettingsSection } from '../ui/SettingsSection';
import { BingOptions } from './BingOptions';
import { UnsplashOptions } from './UnsplashOptions';
import { WallhavenOptions } from './WallhavenOptions';
import { FavoritesOptions } from './FavoritesOptions';
import { LocalOptions } from './LocalOptions';
import { ColorOptions } from './ColorOptions';
import type { SourceOptionsProps } from './optionsShared';

interface SourceOptionsSectionProps extends SourceOptionsProps {
  favorites: WallpaperMeta[];
  locals: WallpaperMeta[];
  addLocalFiles: (files: FileList | File[]) => Promise<void>;
}

export function SourceOptionsSection(props: SourceOptionsSectionProps) {
  const { wallpaper } = props;
  const renderOptions = () => {
    switch (wallpaper.source) {
      case 'bing':
        return <BingOptions {...props} />;
      case 'unsplash':
        return <UnsplashOptions {...props} />;
      case 'wallhaven':
        return <WallhavenOptions {...props} />;
      case 'favorites':
        return <FavoritesOptions favorites={props.favorites} />;
      case 'local':
        return <LocalOptions locals={props.locals} addLocalFiles={props.addLocalFiles} />;
      case 'color':
        return <ColorOptions {...props} />;
    }
  };

  return (
    <SettingsSection
      title={`${SOURCE_LABELS[wallpaper.source]} 选项`}
      testId="wallpaper-section-options"
    >
      {renderOptions()}
    </SettingsSection>
  );
}
