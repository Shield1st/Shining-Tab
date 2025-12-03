import { Search } from 'lucide-react';
import { useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';

export function SearchWidget() {
  const [query, setQuery] = useState('');
  const { general, isEditMode } = useLayoutStore();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    
    let searchUrl = '';
    switch (general.searchEngine) {
        case 'bing':
            searchUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}`;
            break;
        case 'baidu':
            searchUrl = `https://www.baidu.com/s?wd=${encodeURIComponent(query)}`;
            break;
        case 'duckduckgo':
            searchUrl = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
            break;
        case 'google':
        default:
            searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
            break;
    }

    if (general.openInNewTab) {
        window.open(searchUrl, '_blank');
    } else {
        window.location.href = searchUrl;
    }
  };
  
  const getPlaceholder = () => {
      switch (general.searchEngine) {
          case 'bing': return '搜索 Bing...';
          case 'baidu': return '百度一下...';
          case 'duckduckgo': return '搜索 DuckDuckGo...';
          default: return '搜索 Google...';
      }
  }

  return (
    <div className="w-full h-full flex items-center justify-center relative">
      {isEditMode && (
        <div className="absolute inset-0 z-20 cursor-grab active:cursor-grabbing bg-transparent rounded-full" />
      )}
      <form onSubmit={handleSearch} className="w-full px-6 md:px-8 relative z-10">
        <div className="relative group">
          <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none z-20">
            <Search className="h-5 w-5 text-zinc-500 group-focus-within:text-indigo-500 transition-colors drop-shadow-sm" />
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="block w-full pl-12 pr-5 py-4 rounded-full bg-white/70 border border-zinc-200 text-zinc-800 placeholder-zinc-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/30 transition-all duration-300 shadow-sm backdrop-blur-md"
            placeholder={getPlaceholder()}
            onMouseDown={(e) => e.stopPropagation()} // Prevent drag when clicking input
            onTouchEnd={(e) => e.stopPropagation()}
          />
        </div>
      </form>
    </div>
  );
}
