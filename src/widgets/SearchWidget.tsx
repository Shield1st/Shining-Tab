import { Search, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';
import {
  buildSearchUrl,
  getSearchEngineLabel,
  getSearchPlaceholder,
  isValidCustomSearchTemplate,
} from '../utils/searchEngine';

export function SearchWidget() {
  const { general, isEditMode } = useLayoutStore();
  const [query, setQuery] = useState('');
  const customSearchReady =
    general.searchEngine !== 'custom' || isValidCustomSearchTemplate(general.customSearchTemplate);

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const searchUrl = buildSearchUrl(general, query);
    if (!searchUrl) return;

    window.open(searchUrl, general.openInNewTab ? '_blank' : '_self');
  };

  const handleClick = (event: React.MouseEvent) => {
    if (isEditMode) {
      event.preventDefault();
    }
  };

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center ${isEditMode ? 'pointer-events-none' : ''}`}
      onClick={handleClick}
    >
      <form onSubmit={handleSearch} className="group relative w-full max-w-2xl">
        <div className="absolute inset-0 rounded-full border border-white/30 bg-white/40 shadow-lg backdrop-blur-xl transition-all duration-300 group-focus-within:scale-[1.02] group-focus-within:bg-white/60 group-focus-within:shadow-xl dark:border-white/10 dark:bg-black/30 dark:group-focus-within:bg-black/50" />

        <div className="relative z-10 flex h-12 items-center px-4">
          <div
            className="mr-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/50 text-zinc-600 transition-colors dark:bg-white/10 dark:text-zinc-300"
            title={getSearchEngineLabel(general.searchEngine)}
          >
            <Search size={18} strokeWidth={2.5} />
          </div>

          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={getSearchPlaceholder(general)}
            className="flex-1 bg-transparent text-base font-medium text-zinc-800 outline-none placeholder:text-zinc-500 dark:text-white dark:placeholder:text-zinc-400"
            autoComplete="off"
          />

          <button
            type="submit"
            disabled={!query || !customSearchReady}
            className={`rounded-full bg-indigo-500 p-2 text-white transition-all duration-200 ${query && customSearchReady ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-2 opacity-0'} disabled:pointer-events-none`}
            title={customSearchReady ? '开始搜索' : '请先配置自定义搜索 URL'}
          >
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
