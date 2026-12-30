import { type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Globe,
  Globe2,
  Clock,
  Search,
  Cloud,
  Calendar,
  CalendarClock,
  Hourglass,
  FolderPlus,
  ListTodo,
  StickyNote,
  Timer,
  CalendarCheck2,
} from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';
import { DEFAULT_ITEM_SIZES } from '../store/migrations';
import { AnchoredPopover } from './AnchoredPopover';
import { FLOATING_GLASS_PANEL_CLASS } from './ui/GlassModal';

interface AddWidgetMenuProps {
  onClose: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
}

export function AddWidgetMenu({ onClose, anchorRef }: AddWidgetMenuProps) {
  const { addItem, createNote, toggleAddShortcut, setOpenFolderId, setPendingFolderRenameId } =
    useLayoutStore(
      useShallow((state) => ({
        addItem: state.addItem,
        createNote: state.createNote,
        toggleAddShortcut: state.toggleAddShortcut,
        setOpenFolderId: state.setOpenFolderId,
        setPendingFolderRenameId: state.setPendingFolderRenameId,
      })),
    );

  const handleAddWidget = (type: string) => {
    const size = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
    const id = `${type}-${Date.now()}`;
    const data = type === 'note' ? { noteId: createNote() } : undefined;
    addItem({
      i: id,
      x: 0,
      y: Infinity,
      w: size.w,
      h: size.h,
      type,
      ...(data ? { data } : {}),
    });
    onClose();
  };

  const handleAddFolder = () => {
    const size = DEFAULT_ITEM_SIZES.folder ?? { w: 1, h: 1 };
    const id = `folder-${Date.now()}`;
    const added = addItem({
      i: id,
      x: 0,
      y: Infinity,
      w: size.w,
      h: size.h,
      type: 'folder',
      data: {
        title: '新建文件夹',
        items: [],
      },
    });
    if (added) {
      setPendingFolderRenameId(id);
      setOpenFolderId(id);
    }
    onClose();
  };

  return (
    <AnchoredPopover
      open
      anchorRef={anchorRef}
      onClose={onClose}
      layer="add-widget-menu"
      placement="bottom-end"
      offset={8}
      testId="add-widget-menu"
      className={`w-64 p-2 ${FLOATING_GLASS_PANEL_CLASS}`}
    >
      <div className="px-2 py-2 mb-1">
        <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">组件库</h3>
      </div>
      
      <div className="space-y-1">
        <button 
          onClick={() => handleAddWidget('clock')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Clock size={18} className="text-blue-500 group-hover:text-white/80"/>
            <span className="text-sm">时钟</span>
        </button>

        <button 
          onClick={() => handleAddWidget('world-clock')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Globe2 size={18} className="text-cyan-500 group-hover:text-white/80"/>
            <span className="text-sm">世界时钟</span>
        </button>

        <button 
          onClick={() => handleAddWidget('search')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Search size={18} className="text-purple-500 group-hover:text-white/80"/>
            <span className="text-sm">搜索栏</span>
        </button>

        <button 
          onClick={() => handleAddWidget('weather')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Cloud size={18} className="text-orange-500 group-hover:text-white/80"/>
            <span className="text-sm">天气</span>
        </button>

        <button 
          onClick={() => handleAddWidget('calendar')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Calendar size={18} className="text-rose-500 group-hover:text-white/80"/>
            <span className="text-sm">日历</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('countdown')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <CalendarClock size={18} className="text-indigo-500 group-hover:text-white/80"/>
            <span className="text-sm">倒数日</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('time-progress')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Hourglass size={18} className="text-teal-500 group-hover:text-white/80"/>
            <span className="text-sm">时间进度</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('todo')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <ListTodo size={18} className="text-emerald-500 group-hover:text-white/80"/>
            <span className="text-sm">待办清单</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('note')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <StickyNote size={18} className="text-amber-500 group-hover:text-white/80"/>
            <span className="text-sm">便签</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('pomodoro')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Timer size={18} className="text-red-500 group-hover:text-white/80"/>
            <span className="text-sm">番茄钟</span>
        </button>

        <button
          type="button"
          onClick={() => handleAddWidget('habit')}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <CalendarCheck2 size={18} className="text-emerald-500 group-hover:text-white/80"/>
            <span className="text-sm">习惯打卡</span>
        </button>
        
        <div className="my-2 border-t border-zinc-200 dark:border-zinc-800"></div>
        
        <button 
          onClick={() => {
              toggleAddShortcut();
              onClose();
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <Globe size={18} className="text-green-500 group-hover:text-white/80"/>
            <span className="text-sm">网页快捷方式</span>
        </button>

        <button
          type="button"
          onClick={handleAddFolder}
          data-testid="add-folder-button"
          className="w-full flex items-center gap-3 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-[var(--accent)] hover:text-white rounded-lg transition-colors group"
        >
            <FolderPlus size={18} className="text-amber-500 group-hover:text-white/80"/>
            <span className="text-sm">新建文件夹</span>
        </button>
      </div>
    </AnchoredPopover>
  );
}