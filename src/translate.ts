// Tự động dịch nội dung tiệm nhập bằng tiếng Việt sang các ngôn ngữ còn lại
// của site, qua endpoint miễn phí của Google Translate (không cần API key;
// không chính thức, không cam kết, có thể bị giới hạn — khi đó nhập tay).
export const TRANSLATE_TARGETS = ['sk', 'en', 'de'] as const;
type Target = typeof TRANSLATE_TARGETS[number];

async function freeTranslate(text: string, target: Target): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=${target}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Translate ${res.status}`);
  // [[["bản dịch", "câu gốc", ...], ...], ...] — mỗi câu một phần tử.
  const data = await res.json<any>();
  return (data[0] as any[]).map(part => part[0]).join('');
}

export async function translateFromVietnamese(texts: string[]): Promise<Record<Target, string[]>> {
  const out = {} as Record<Target, string[]>;
  await Promise.all(TRANSLATE_TARGETS.map(async target => {
    out[target] = await Promise.all(texts.map(t => freeTranslate(t, target)));
  }));
  return out;
}
