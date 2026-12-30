/**
 * Offline curated catalog of major global cities with IANA timezone identifiers.
 * Zero external network calls: used by the World Clock widget and WidgetsTab picker.
 */

export interface CuratedWorldCity {
  id: string;
  name: string;
  enName: string;
  region: string;
  timeZone: string;
}

export const CURATED_WORLD_CITIES: readonly CuratedWorldCity[] = [
  // East Asia
  { id: 'asia-shanghai', name: '上海', enName: 'Shanghai', region: '中国', timeZone: 'Asia/Shanghai' },
  { id: 'asia-beijing', name: '北京', enName: 'Beijing', region: '中国', timeZone: 'Asia/Shanghai' },
  { id: 'asia-hong-kong', name: '香港', enName: 'Hong Kong', region: '中国', timeZone: 'Asia/Hong_Kong' },
  { id: 'asia-taipei', name: '台北', enName: 'Taipei', region: '中国', timeZone: 'Asia/Taipei' },
  { id: 'asia-tokyo', name: '东京', enName: 'Tokyo', region: '日本', timeZone: 'Asia/Tokyo' },
  { id: 'asia-osaka', name: '大阪', enName: 'Osaka', region: '日本', timeZone: 'Asia/Tokyo' },
  { id: 'asia-seoul', name: '首尔', enName: 'Seoul', region: '韩国', timeZone: 'Asia/Seoul' },

  // Southeast & South Asia
  { id: 'asia-singapore', name: '新加坡', enName: 'Singapore', region: '新加坡', timeZone: 'Asia/Singapore' },
  { id: 'asia-kuala-lumpur', name: '吉隆坡', enName: 'Kuala Lumpur', region: '马来西亚', timeZone: 'Asia/Kuala_Lumpur' },
  { id: 'asia-bangkok', name: '曼谷', enName: 'Bangkok', region: '泰国', timeZone: 'Asia/Bangkok' },
  { id: 'asia-ho-chi-minh', name: '胡志明市', enName: 'Ho Chi Minh City', region: '越南', timeZone: 'Asia/Ho_Chi_Minh' },
  { id: 'asia-jakarta', name: '雅加达', enName: 'Jakarta', region: '印度尼西亚', timeZone: 'Asia/Jakarta' },
  { id: 'asia-manila', name: '马尼拉', enName: 'Manila', region: '菲律宾', timeZone: 'Asia/Manila' },
  { id: 'asia-kolkata', name: '新德里', enName: 'New Delhi', region: '印度', timeZone: 'Asia/Kolkata' },
  { id: 'asia-mumbai', name: '孟买', enName: 'Mumbai', region: '印度', timeZone: 'Asia/Kolkata' },
  { id: 'asia-bengaluru', name: '班加罗尔', enName: 'Bengaluru', region: '印度', timeZone: 'Asia/Kolkata' },

  // Middle East & Central Asia
  { id: 'asia-dubai', name: '迪拜', enName: 'Dubai', region: '阿联酋', timeZone: 'Asia/Dubai' },
  { id: 'asia-riyadh', name: '利雅得', enName: 'Riyadh', region: '沙特阿拉伯', timeZone: 'Asia/Riyadh' },
  { id: 'asia-jerusalem', name: '特拉维夫', enName: 'Tel Aviv', region: '以色列', timeZone: 'Asia/Jerusalem' },
  { id: 'europe-istanbul', name: '伊斯坦布尔', enName: 'Istanbul', region: '土耳其', timeZone: 'Europe/Istanbul' },

  // Europe
  { id: 'europe-london', name: '伦敦', enName: 'London', region: '英国', timeZone: 'Europe/London' },
  { id: 'europe-dublin', name: '都柏林', enName: 'Dublin', region: '爱尔兰', timeZone: 'Europe/Dublin' },
  { id: 'europe-lisbon', name: '里斯本', enName: 'Lisbon', region: '葡萄牙', timeZone: 'Europe/Lisbon' },
  { id: 'europe-paris', name: '巴黎', enName: 'Paris', region: '法国', timeZone: 'Europe/Paris' },
  { id: 'europe-berlin', name: '柏林', enName: 'Berlin', region: '德国', timeZone: 'Europe/Berlin' },
  { id: 'europe-frankfurt', name: '法兰克福', enName: 'Frankfurt', region: '德国', timeZone: 'Europe/Berlin' },
  { id: 'europe-amsterdam', name: '阿姆斯特丹', enName: 'Amsterdam', region: '荷兰', timeZone: 'Europe/Amsterdam' },
  { id: 'europe-zurich', name: '苏黎世', enName: 'Zurich', region: '瑞士', timeZone: 'Europe/Zurich' },
  { id: 'europe-madrid', name: '马德里', enName: 'Madrid', region: '西班牙', timeZone: 'Europe/Madrid' },
  { id: 'europe-rome', name: '罗马', enName: 'Rome', region: '意大利', timeZone: 'Europe/Rome' },
  { id: 'europe-stockholm', name: '斯德哥尔摩', enName: 'Stockholm', region: '瑞典', timeZone: 'Europe/Stockholm' },
  { id: 'europe-warsaw', name: '华沙', enName: 'Warsaw', region: '波兰', timeZone: 'Europe/Warsaw' },
  { id: 'europe-athens', name: '雅典', enName: 'Athens', region: '希腊', timeZone: 'Europe/Athens' },
  { id: 'europe-moscow', name: '莫斯科', enName: 'Moscow', region: '俄罗斯', timeZone: 'Europe/Moscow' },

  // Africa
  { id: 'africa-cairo', name: '开罗', enName: 'Cairo', region: '埃及', timeZone: 'Africa/Cairo' },
  { id: 'africa-johannesburg', name: '约翰内斯堡', enName: 'Johannesburg', region: '南非', timeZone: 'Africa/Johannesburg' },
  { id: 'africa-nairobi', name: '内罗毕', enName: 'Nairobi', region: '肯尼亚', timeZone: 'Africa/Nairobi' },

  // Americas
  { id: 'america-new-york', name: '纽约', enName: 'New York', region: '美国', timeZone: 'America/New_York' },
  { id: 'america-boston', name: '波士顿', enName: 'Boston', region: '美国', timeZone: 'America/New_York' },
  { id: 'america-toronto', name: '多伦多', enName: 'Toronto', region: '加拿大', timeZone: 'America/Toronto' },
  { id: 'america-chicago', name: '芝加哥', enName: 'Chicago', region: '美国', timeZone: 'America/Chicago' },
  { id: 'america-denver', name: '丹佛', enName: 'Denver', region: '美国', timeZone: 'America/Denver' },
  { id: 'america-los-angeles', name: '旧金山', enName: 'San Francisco', region: '美国', timeZone: 'America/Los_Angeles' },
  { id: 'america-la', name: '洛杉矶', enName: 'Los Angeles', region: '美国', timeZone: 'America/Los_Angeles' },
  { id: 'america-seattle', name: '西雅图', enName: 'Seattle', region: '美国', timeZone: 'America/Los_Angeles' },
  { id: 'america-vancouver', name: '温哥华', enName: 'Vancouver', region: '加拿大', timeZone: 'America/Vancouver' },
  { id: 'america-mexico-city', name: '墨西哥城', enName: 'Mexico City', region: '墨西哥', timeZone: 'America/Mexico_City' },
  { id: 'america-sao-paulo', name: '圣保罗', enName: 'Sao Paulo', region: '巴西', timeZone: 'America/Sao_Paulo' },
  { id: 'america-buenos-aires', name: '布宜诺斯艾利斯', enName: 'Buenos Aires', region: '阿根廷', timeZone: 'America/Argentina/Buenos_Aires' },

  // Oceania & Pacific
  { id: 'australia-sydney', name: '悉尼', enName: 'Sydney', region: '澳大利亚', timeZone: 'Australia/Sydney' },
  { id: 'australia-melbourne', name: '墨尔本', enName: 'Melbourne', region: '澳大利亚', timeZone: 'Australia/Melbourne' },
  { id: 'pacific-auckland', name: '奥克兰', enName: 'Auckland', region: '新西兰', timeZone: 'Pacific/Auckland' },
  { id: 'pacific-honolulu', name: '檀香山', enName: 'Honolulu', region: '美国', timeZone: 'Pacific/Honolulu' },
] as const;

export function searchCuratedCities(query: string): CuratedWorldCity[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  return CURATED_WORLD_CITIES.filter((city) => {
    return (
      city.name.toLowerCase().includes(trimmed) ||
      city.enName.toLowerCase().includes(trimmed) ||
      city.region.toLowerCase().includes(trimmed) ||
      city.timeZone.toLowerCase().includes(trimmed)
    );
  });
}
