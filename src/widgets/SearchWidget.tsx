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
      <form onSubmit={handleSearch} className="group relative w-full max-w-2xl px-4">
        {/* Background Glass Layer */}
        <div className="absolute inset-0 -mx-4 rounded-full border border-white/40 bg-white/60 shadow-[0_8px_32px_rgba(0,0,0,0.08)] backdrop-blur-xl transition-all duration-500 ease-out group-focus-within:scale-[1.01] group-focus-within:bg-white/70 group-focus-within:shadow-[0_20px_50px_-12px_rgba(79,70,229,0.2)] group-focus-within:border-indigo-500/30 dark:border-white/10 dark:bg-black/25 dark:group-focus-within:bg-black/35 dark:group-focus-within:shadow-[0_20px_50px_-12px_rgba(99,102,241,0.15)] dark:group-focus-within:border-indigo-400/20" />

        <div className="relative z-10 flex h-14 items-center px-2">
          {/* Search Icon */}
          <div
            className="flex h-10 w-10 items-center justify-center text-zinc-500 transition-colors dark:text-zinc-400 group-focus-within:text-indigo-500"
            title={getSearchEngineLabel(general.searchEngine)}
          >
            <Search size={20} strokeWidth={2} />
          </div>

          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={getSearchPlaceholder(general)}
            className="ml-1 flex-1 bg-transparent text-lg font-normal text-zinc-900 outline-none placeholder:text-zinc-500 dark:text-white dark:placeholder:text-zinc-400/70"
            autoComplete="off"
          />

          <button
            type="submit"
            disabled={!query || !customSearchReady}
            className={`mr-1 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500 text-white shadow-lg shadow-indigo-500/20 transition-all duration-300 hover:bg-indigo-600 hover:shadow-indigo-500/40 active:scale-95 ${query && customSearchReady ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-4 opacity-0'} disabled:pointer-events-none`}
            title={customSearchReady ? '开始搜索' : '请先配置自定义搜索 URL'}
          >
            <ArrowRight size={20} strokeWidth={2.5} />
          </button>
        </div>
      </form>
    </div>
  );
}
