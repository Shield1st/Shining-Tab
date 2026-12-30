import {
  Book,
  Bookmark,
  Briefcase,
  Code,
  Coffee,
  Compass,
  Gamepad2,
  Globe,
  Home,
  Layers,
  Music,
  Palette,
  Sparkles,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import clsx from 'clsx';
import type { PageIcon, WorkspaceIconId } from '../store/migrations';

const LUCIDE_ICON_MAP: Record<WorkspaceIconId, LucideIcon> = {
  home: Home,
  briefcase: Briefcase,
  code: Code,
  book: Book,
  compass: Compass,
  sparkles: Sparkles,
  terminal: Terminal,
  music: Music,
  gamepad: Gamepad2,
  bookmark: Bookmark,
  coffee: Coffee,
  layers: Layers,
  globe: Globe,
  palette: Palette,
};

interface WorkspaceIconProps {
  icon?: PageIcon;
  size?: number;
  className?: string;
}

export function WorkspaceIcon({ icon, size = 14, className }: WorkspaceIconProps) {
  if (!icon) return null;

  if (icon.type === 'emoji') {
    return (
      <span
        aria-hidden="true"
        data-workspace-icon={`emoji:${icon.value}`}
        className={clsx('inline-flex shrink-0 items-center justify-center leading-none', className)}
        style={{ fontSize: `${size}px`, lineHeight: 1 }}
      >
        {icon.value}
      </span>
    );
  }

  const IconComponent = LUCIDE_ICON_MAP[icon.name];
  if (!IconComponent) return null;

  return (
    <IconComponent
      size={size}
      aria-hidden="true"
      data-workspace-icon={`lucide:${icon.name}`}
      className={clsx('shrink-0', className)}
    />
  );
}
