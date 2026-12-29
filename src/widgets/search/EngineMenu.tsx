import { Check } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  SEARCH_ENGINE_OPTIONS,
  isValidCustomSearchTemplate,
  type SearchEngineId,
} from '../../utils/searchEngine';
import { openSettingsTab } from '../../components/settings/navigation';
import { SearchEngineIcon } from './engineIcons';

interface EngineMenuProps {
  onSelect: (engine: SearchEngineId) => void;
  onClose: () => void;
}

/** DESIGN §10.5 engine dropdown, positioned by the caller. */
export function EngineMenu({ onSelect, onClose }: EngineMenuProps) {
  const general = useLayoutStore((state) => state.general);
  const customReady = isValidCustomSearchTemplate(general.customSearchTemplate);

  return (
    <div
      data-testid="search-engine-menu"
      className="absolute left-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-white/50 bg-white/90 p-1.5 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-black/30"
    >
      {SEARCH_ENGINE_OPTIONS.map((option) => {
        const needsSettings = option.id === 'custom' && !customReady;
        return (
          <button
            key={option.id}
            type="button"
            data-testid={`search-engine-option-${option.id}`}
            onClick={() => {
              if (needsSettings) {
                onClose();
                openSettingsTab('search');
                return;
              }
              onSelect(option.id);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-zinc-800 transition-colors hover:bg-black/5 dark:text-zinc-100 dark:hover:bg-white/10"
          >
            <SearchEngineIcon engine={option.id} size={18} />
            <span className="flex-1">{option.label}</span>
            {needsSettings ? (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">去设置</span>
            ) : general.searchEngine === option.id ? (
              <Check size={15} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
