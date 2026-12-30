import { useLayoutStore, type ShortcutIconMode } from '../store/layoutStore'
import { ShortcutGlyph } from '../components/ShortcutGlyph'

interface ShortcutWidgetProps {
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

export function ShortcutWidget({ data }: ShortcutWidgetProps) {
  const {
    title = 'New Site',
    url = '',
    iconUrl,
    base64Icon,
    iconMode,
    iconText,
    iconBgColor,
    iconEmoji,
  } = data || {}
  const { isEditMode, general } = useLayoutStore()

  const handleClick = (event: React.MouseEvent) => {
    if (isEditMode) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return (
    <a
      href={url}
      target={general.openInNewTab ? '_blank' : '_self'}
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
}
