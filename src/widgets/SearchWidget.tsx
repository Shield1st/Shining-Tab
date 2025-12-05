import { Search, ArrowRight } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useLayoutStore } from '../store/layoutStore';

interface SearchWidgetProps {
    id?: string;
}

export function SearchWidget({ id: _id }: SearchWidgetProps) {
  const { general, isEditMode } = useLayoutStore();
  const [query, setQuery] = useState('');
  const [engine, setEngine] = useState(general.searchEngine);

  useEffect(() => {
    setEngine(general.searchEngine);
  }, [general.searchEngine]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    let url = '';
    switch (engine) {
      case 'google': url = `https://www.google.com/search?q=${encodeURIComponent(query)}`; break;
      case 'bing': url = `https://www.bing.com/search?q=${encodeURIComponent(query)}`; break;
      case 'baidu': url = `https://www.baidu.com/s?wd=${encodeURIComponent(query)}`; break;
      case 'duckduckgo': url = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`; break;
      default: url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    }

    window.open(url, general.openInNewTab ? '_blank' : '_self');
  };

  // Prevent click propagation in edit mode
  const handleClick = (e: React.MouseEvent) => {
     if (isEditMode) {
         e.preventDefault();
     }
  };

  return (
    <div 
        className={`relative h-full w-full flex items-center justify-center ${isEditMode ? 'pointer-events-none' : ''}`}
        onClick={handleClick}
    >
      <form 
        onSubmit={handleSearch}
        className="relative w-full max-w-2xl group"
      >
        {/* Glassmorphism Container */}
        <div className="absolute inset-0 bg-white/40 dark:bg-black/30 backdrop-blur-xl rounded-full shadow-lg border border-white/30 dark:border-white/10 transition-all duration-300 group-focus-within:bg-white/60 dark:group-focus-within:bg-black/50 group-focus-within:shadow-xl group-focus-within:scale-[1.02]" />
        
        {/* Input Wrapper */}
        <div className="relative flex items-center h-12 px-4 z-10">
            {/* Search Icon / Engine Selector (Simplified for now) */}
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-white/50 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 mr-3 transition-colors">
                <Search size={18} strokeWidth={2.5} />
            </div>

            <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search with ${engine}...`}
                className="flex-1 bg-transparent border-none outline-none text-zinc-800 dark:text-white placeholder-zinc-500 dark:placeholder-zinc-400 font-medium text-base"
                autoComplete="off"
            />

            {/* Submit Button (appears when typing) */}
            <button 
                type="submit"
                className={`p-2 rounded-full bg-indigo-500 text-white transition-all duration-200 ${query ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2 pointer-events-none'}`}
            >
                <ArrowRight size={16} />
            </button>
        </div>
      </form>
    </div>
  );
}