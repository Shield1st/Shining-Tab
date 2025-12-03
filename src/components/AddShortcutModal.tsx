import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';

export function AddShortcutModal() {
  const { isAddShortcutOpen, toggleAddShortcut, addItem, editItem, editingWidgetId, setEditingWidgetId, layout, pendingAddPosition, setPendingAddPosition } = useLayoutStore();
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');

  useEffect(() => {
    if (isAddShortcutOpen) {
        if (editingWidgetId) {
            const item = layout.find(i => i.i === editingWidgetId);
            if (item && item.data) {
                setUrlInput(item.data.url || '');
                setTitleInput(item.data.title || '');
            }
        } else {
            // Reset fields when opening new
            setUrlInput('');
            setTitleInput('');
        }
    }
  }, [isAddShortcutOpen, editingWidgetId, layout]);

  const handleClose = () => {
      toggleAddShortcut();
      setEditingWidgetId(null);
      setPendingAddPosition(null); // Clear pending position
  };

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput) return;
    
    let finalUrl = urlInput;
    if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = 'https://' + finalUrl;
    }

    const title = titleInput || new URL(finalUrl).hostname.replace(/^www\./, '');

    if (editingWidgetId) {
        editItem(editingWidgetId, {
            title: title,
            url: finalUrl
        });
    } else {
        const id = `shortcut-${Date.now()}`;
        addItem({
            i: id,
            x: pendingAddPosition?.x ?? Infinity, // Use pending position or auto
            y: pendingAddPosition?.y ?? Infinity, // Use pending position or auto
            w: 1,
            h: 1,
            minW: 1,
            minH: 1,
            type: 'shortcut',
            data: {
                title: title,
                url: finalUrl
            },
        });
    }
    handleClose();
  };

  const handleUrlBlur = () => {
      if (!urlInput) return;
      if (!titleInput) {
          try {
              let tempUrl = urlInput;
              if (!/^https?:\/\//i.test(tempUrl)) {
                  tempUrl = 'https://' + tempUrl;
              }
              const hostname = new URL(tempUrl).hostname;
              const parts = hostname.split('.');
              let name = parts[0];
              if (name === 'www' && parts.length > 1) name = parts[1];
              
              name = name.charAt(0).toUpperCase() + name.slice(1);
              setTitleInput(name);
          } catch (e) {
              // Ignore invalid URLs during typing
          }
      }
  };

  if (!isAddShortcutOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleClose} />
      
      <div className="relative z-10 w-full max-w-md p-6 bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-white/20 dark:border-zinc-800 animate-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                {editingWidgetId ? '编辑快捷方式' : '添加网页快捷方式'}
            </h3>
            <button onClick={handleClose} className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 transition-colors">
                <X size={20}/>
            </button>
        </div>
        
        <form onSubmit={handleAddShortcut} className="space-y-4">
            <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">网址链接 (URL)</label>
                <input 
                    autoFocus
                    type="text" 
                    placeholder="例如: bilibili.com" 
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none text-zinc-800 dark:text-zinc-100 transition-all"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onBlur={handleUrlBlur}
                />
            </div>
            <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">标题 (可选)</label>
                <input 
                    type="text" 
                    placeholder="我的网站" 
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:bg-white dark:focus:bg-zinc-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none text-zinc-800 dark:text-zinc-100 transition-all"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                />
            </div>
            <button 
                type="submit"
                disabled={!urlInput}
                className="w-full py-2.5 mt-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 text-white rounded-xl font-medium transition-all shadow-lg shadow-indigo-500/20"
            >
                {editingWidgetId ? '保存修改' : '确认添加'}
            </button>
        </form>
      </div>
    </div>
  );
}