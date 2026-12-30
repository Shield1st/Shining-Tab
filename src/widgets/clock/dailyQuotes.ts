/**
 * Curated offline Simplified Chinese daily quotes and deterministic selection helpers.
 * 100% local — zero external network requests.
 */

export interface DailyQuote {
  text: string;
  author?: string;
}

export interface ResolvedClockQuote {
  text: string;
  author?: string;
  isCustom: boolean;
}

export const DAILY_QUOTES: readonly DailyQuote[] = [
  { text: '行到水穷处，坐看云起时。', author: '王维' },
  { text: '人间有味是清欢。', author: '苏轼' },
  { text: '知足常乐，能忍自安。' },
  { text: '心有山海，静而不争。' },
  { text: '日拱一卒，功不唐捐。' },
  { text: '慢慢来，比较快。' },
  { text: '凡是过往，皆为序章。', author: '莎士比亚' },
  { text: '把今天过好，本身就是了不起的事。' },
  { text: '风物长宜放眼量。' },
  { text: '静水流深，沧笙踏歌。' },
  { text: '且将新火试新茶，诗酒趁年华。', author: '苏轼' },
  { text: '山高水长，来日方长。' },
  { text: '不慌不忙，自有光芒。' },
  { text: '一蓑烟雨任平生。', author: '苏轼' },
  { text: '心安之处，即是归途。' },
  { text: '专注当下，万物自会生长。' },
  { text: '清风徐来，水波不兴。', author: '苏轼' },
  { text: '保持好奇，世界就会常新。' },
  { text: '少即是多，简即是美。' },
  { text: '纵有疾风起，人生不言弃。', author: '保罗·瓦莱里' },
  { text: '知行合一，止于至善。', author: '王阳明' },
  { text: '给时间一点时间，让过去过去，让开始开始。' },
  { text: '星光不问赶路人，时光不负有心人。' },
  { text: '顺境不骄，逆境不馁。' },
  { text: '读书破万卷，下笔如有神。', author: '杜甫' },
  { text: '采菊东篱下，悠然见南山。', author: '陶渊明' },
  { text: '与其焦虑远方，不如做好手头这一件小事。' },
  { text: '每一步算数，每一次停顿也算数。' },
  { text: '万物皆有裂痕，那是光照进来的地方。', author: '莱昂纳德·科恩' },
  { text: '宁静致远，淡泊明志。', author: '诸葛亮' },
  { text: '松弛感，是允许一切如其所是。' },
  { text: '长风破浪会有时，直挂云帆济沧海。', author: '李白' },
  { text: '生活明朗，万物可爱。' },
  { text: '把精力留给真正重要的事。' },
  { text: '见自己，见天地，见众生。' },
  { text: '天道酬勤，地道酬善，人道酬诚。' },
  { text: '心若向阳，无谓悲伤。' },
  { text: '种一棵树最好的时间是十年前，其次是现在。' },
  { text: '不念过往，不畏将来。' },
  { text: '简单生活，深度思考。' },
  { text: '山川是不卷收的文章，日月为你掌灯伴读。', author: '简媜' },
  { text: '人生如逆旅，我亦是行人。', author: '苏轼' },
  { text: '沉住气，慢慢打磨自己的作品。' },
  { text: '微风不燥，阳光正好。' },
  { text: '真正的自由，是拥有说不的底气。' },
  { text: '流水不争先，争的是滔滔不绝。', author: '老子' },
  { text: '保持热爱，奔赴下一场山海。' },
  { text: '清醒地生活，温柔地待人。' },
  { text: '在喧嚣的世界里，守住内心的秩序。' },
  { text: '博观而约取，厚积而薄发。', author: '苏轼' },
  { text: '允许自己偶尔慢下来，看一看窗外的云。' },
  { text: '每一个微小的习惯，都在塑造未来的你。' },
  { text: '云淡风轻近午天，傍花随柳过前川。', author: '程颢' },
  { text: '好事多磨，值得等待的都在路上。' },
  { text: '心无旁骛，方得始终。' },
  { text: '把复杂留给思考，把简洁留给生活。' },
  { text: '与其等待灵感，不如先写下第一行。' },
  { text: '秋水共长天一色，落霞与孤鹜齐飞。', author: '王勃' },
  { text: '愿你眼中有光，心中有岸。' },
  { text: '不积跬步，无以至千里。', author: '荀子' },
  { text: '在自己的节奏里，稳步前行。' },
  { text: '风止意难平，心静万事澄。' },
  { text: '今天也值得被认真对待。' },
  { text: '山重水复疑无路，柳暗花明又一村。', author: '陆游' },
];

/**
 * Deterministic daily quote index derived from the local calendar date (`YYYY-MM-DD`)
 * plus an optional in-session cycling offset.
 */
export function getDailyQuoteIndex(date: Date, offset = 0): number {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const dateKey = year * 10_000 + month * 100 + day;

  // Deterministic integer hash so adjacent days feel varied while staying stable all day.
  let hash = Math.imul(dateKey ^ 0x9e3779b1, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash = (hash ^ (hash >>> 16)) >>> 0;

  const total = DAILY_QUOTES.length;
  const safeOffset = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  return (((hash + safeOffset) % total) + total) % total;
}

export function getDailyQuote(date: Date, offset = 0): DailyQuote {
  return DAILY_QUOTES[getDailyQuoteIndex(date, offset)];
}

/**
 * Resolves the quote or custom motto to display.
 * A non-empty trimmed `customMotto` always overrides the curated daily quote.
 */
export function resolveClockQuote(
  date: Date,
  customMotto?: string,
  offset = 0,
): ResolvedClockQuote {
  const trimmed = customMotto?.trim() ?? '';
  if (trimmed.length > 0) {
    return { text: trimmed, isCustom: true };
  }
  const daily = getDailyQuote(date, offset);
  return { ...daily, isCustom: false };
}

/** Formats a quote or motto cleanly for clipboard copy. */
export function formatQuoteCopyText(quote: { text: string; author?: string }): string {
  return quote.author ? `${quote.text} —— ${quote.author}` : quote.text;
}
