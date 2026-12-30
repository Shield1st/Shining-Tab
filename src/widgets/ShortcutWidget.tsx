import { memo } from 'react'
import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore'
import { ShortcutGlyph } from '../components/ShortcutGlyph'
import { sanitizeHttpUrl } from '../utils/safeUrl'

interface ShortcutWidgetProps {
  id?: string
  data?: {
    title?: string
    url?: string
    iconUrl?: string
    base64Icon?: string
    iconMode?: ShortcutIconMode
    iconText?: string
    iconBgColor?: string
    iconEmoji?: string
  }
}

export const ShortcutWidget = memo(function ShortcutWidget({ id, data }: ShortcutWidgetProps) {
  const {
    title = '新快捷方式',
    url = '',
    iconUrl,
    base64Icon,
    iconMode,
    iconText,
    iconBgColor,
    iconEmoji,
  } = data || {}
  const isEditMode = useLayoutStore((state) => state.isEditMode)
  const openInNewTab = useLayoutStore((state) => state.general.openInNewTab)
  const recordShortcutLaunch = useLayoutStore((state) => state.recordShortcutLaunch)
  const safeUrl = sanitizeHttpUrl(url)

  const handleClick = (event: React.MouseEvent) => {
    if (isEditMode || !safeUrl) {
      event.preventDefault()
      if (isEditMode) {
        event.stopPropagation()
      }
      return
    }
    if (id) {
      recordShortcutLaunch(id)
    }
  }

  return (
    <a
      href={safeUrl ?? undefined}
      target={openInNewTab ? '_blank' : '_self'}
      rel={openInNewTab ? 'noopener noreferrer' : undefined}
      onClick={handleClick}
      className={`group flex h-full w-full flex-col items-center justify-center transition-all ${isEditMode ? 'cursor-grab' : 'cursor-pointer'}`}
      draggable={false}
    >
      <ShortcutGlyph
        title={title}
        url={url}
        iconUrl={iconUrl}
        base64Icon={base64Icon}
        iconMode={iconMode}
        iconText={iconText}
        iconBgColor={iconBgColor}
        iconEmoji={iconEmoji}
        labelVariant="wallpaper"
      />
    </a>
  )
})
