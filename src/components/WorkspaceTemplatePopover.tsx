import type { RefObject } from 'react';
import { FilePlus2, X } from 'lucide-react';
import {
  WORKSPACE_TEMPLATES,
  type WorkspaceTemplateId,
} from '../data/workspaceTemplates';
import { AnchoredPopover } from './AnchoredPopover';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceTemplatePopoverProps {
  position: 'bottom' | 'top';
  anchorRef?: RefObject<HTMLElement | null>;
  onSelect: (templateId: WorkspaceTemplateId) => void;
  onClose: () => void;
}

export function WorkspaceTemplatePopover({
  position,
  anchorRef,
  onSelect,
  onClose,
}: WorkspaceTemplatePopoverProps) {
  return (
    <AnchoredPopover
      open
      anchorRef={anchorRef}
      onClose={onClose}
      layer="workspace-template-popover"
      placement={position === 'top' ? 'bottom-end' : 'top-end'}
      offset={12}
      role="dialog"
      ariaLabel="新建工作区"
      testId="workspace-template-popover"
      className="w-[280px] rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] p-3 text-zinc-800 shadow-2xl backdrop-blur-[length:var(--glass-blur)] dark:text-zinc-100"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
        <span className="text-sm font-semibold">新建工作区</span>
        <button
          type="button"
          aria-label="关闭"
          onClick={onClose}
          className="rounded-full p-1 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X size={15} />
        </button>
      </div>

      <div className="space-y-1.5">
        {WORKSPACE_TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="button"
            data-testid={`workspace-template-${template.id}`}
            aria-label={`创建${template.name}`}
            onClick={() => onSelect(template.id)}
            className="group flex w-full items-center gap-2.5 rounded-xl border border-transparent bg-black/[0.03] px-2.5 py-2 text-left transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--accent-soft)]/70 active:scale-[0.99] dark:bg-white/[0.06] dark:hover:bg-[var(--accent-soft)]"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80 text-[var(--accent)] shadow-sm dark:bg-white/10">
              {template.previewIcon ? (
                <WorkspaceIcon icon={template.previewIcon} size={16} />
              ) : (
                <FilePlus2 size={16} aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                  {template.name}
                </span>
                <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/10 dark:text-zinc-300">
                  {template.summary}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {template.description}
              </span>
            </span>
          </button>
        ))}
      </div>
    </AnchoredPopover>
  );
}
