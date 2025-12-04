import { Search } from 'lucide-react';
import { useState } from 'react';
import { useLayoutStore } from '../store/layoutStore';

export function SearchWidget() {
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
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
        window.open(searchUrl, '_blank', 'noopener,noreferrer');
    } else {
        window.location.href = searchUrl;
    }
  };
  
  const getPlaceholder = () => {
      switch (general.searchEngine) {
          case 'bing': return 'Search Bing...';
          case 'baidu': return '百度一下...';
          case 'duckduckgo': return 'Search DuckDuckGo...';
          default: return 'Search Google...';
      }
  }

  return (
    <div className="w-full h-full flex items-center justify-center relative p-4">
      {isEditMode && (
        <div className="absolute inset-0 z-20 cursor-grab active:cursor-grabbing bg-transparent rounded-full" />
      )}
      <form 
        onSubmit={handleSearch} 
        className="relative z-10 w-full max-w-2xl mx-auto"
      >
          <div 
            className={`
                relative flex items-center w-full
                rounded-full
                transition-colors duration-300 ease-out
                border
                backdrop-blur-xl
                
                ${isFocused 
                    ? 'bg-white dark:bg-zinc-900 border-indigo-500 dark:border-indigo-400' 
                    : 'bg-white/70 dark:bg-zinc-900/60 border-zinc-300/80 dark:border-zinc-700/80 hover:bg-white/90 dark:hover:bg-zinc-900/80 hover:border-zinc-400 dark:hover:border-zinc-600'
                }
            `}
        >
          <div className="pl-5 flex items-center pointer-events-none text-zinc-400 dark:text-zinc-500">
            <Search className={`w-5 h-5 transition-colors duration-300 ${isFocused ? 'text-indigo-500' : ''}`} />
          </div>
          
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            className="
                w-full py-4 pl-3 pr-6
                bg-transparent 
                text-lg text-zinc-800 dark:text-zinc-100 
                placeholder-zinc-400 dark:placeholder-zinc-600
                border-none outline-none focus:ring-0
            "
            placeholder={getPlaceholder()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          />
          
          {/* Optional: Engine Indicator or Clear Button could go here */}
        </div>
      </form>
    </div>
  );
}
