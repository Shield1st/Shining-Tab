/** Widget style lists shared by the context menu and the edit-mode 「外观」 popover. */
export const WIDGET_VARIANTS = {
  clock: [
    { id: 'default', name: '极简 (2×2)', w: 2, h: 2 },
    { id: 'analog', name: '表盘 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '大字横幅 (4×2)', w: 4, h: 2 },
    { id: 'flip', name: '翻页 (4×2)', w: 4, h: 2 },
  ],
  'world-clock': [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
  ],
  weather: [
    { id: 'banner', name: '紧凑 (2×1)', w: 2, h: 1 },
    { id: 'default', name: '标准 (2×2)', w: 2, h: 2 },
    { id: 'forecast', name: '预报 (4×2)', w: 4, h: 2 },
  ],
  search: [
    { id: 'short', name: '短 (6×1)', w: 6, h: 1 },
    { id: 'default', name: '中 (8×1)', w: 8, h: 1 },
    { id: 'long', name: '长 (10×1)', w: 10, h: 1 },
  ],
  calendar: [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'month', name: '月历 (4×2)', w: 4, h: 2 },
    { id: 'full', name: '大月历 (4×4)', w: 4, h: 4 },
  ],
  countdown: [
    { id: 'default', name: '单日卡片 (2×2)', w: 2, h: 2 },
    { id: 'list', name: '日程列表 (4×2)', w: 4, h: 2 },
  ],
  'time-progress': [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
  ],
  todo: [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
    { id: 'full', name: '大卡片 (4×4)', w: 4, h: 4 },
  ],
  note: [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
    { id: 'full', name: '大卡片 (4×4)', w: 4, h: 4 },
  ],
  pomodoro: [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
  ],
  habit: [
    { id: 'default', name: '紧凑 (2×2)', w: 2, h: 2 },
    { id: 'wide', name: '宽幅 (4×2)', w: 4, h: 2 },
    { id: 'full', name: '大卡片 (4×4)', w: 4, h: 4 },
  ],
} as const;

export type WidgetVariantType = keyof typeof WIDGET_VARIANTS;
