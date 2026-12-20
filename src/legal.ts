// Nội dung pháp lý (điều khoản, quyền riêng tư, cookie, banner cookie) mà
// tiệm tự sửa được. Lưu dạng chữ thường, mỗi dòng một đoạn:
//   "# "  tiêu đề lớn     "## " tiêu đề mục     "- " gạch đầu dòng
//   "{cookie}" (chỉ trong banner) = link mở Chính sách Cookie
// Mọi thứ đều được escape khi hiển thị, nên tiệm không chèn được HTML.
import type { Env } from './env';
import type { Tenant } from './db';

export const LEGAL_DOCS = ['terms', 'privacy', 'cookies', 'banner'] as const;
export const LEGAL_LANGS = ['vi', 'sk', 'en', 'de'] as const;
export const LEGAL_MAX_LENGTH = 20000;

export interface LegalText { doc: string; lang: string; body: string }

const COOKIE_LINK_LABEL: Record<string, string> = {
  vi: 'Chính sách Cookie', sk: 'Zásady cookies', en: 'Cookie Policy', de: 'Cookie-Richtlinie',
};

export async function listLegalTexts(env: Env, tenantId: string): Promise<LegalText[]> {
  const { results } = await env.DB.prepare('SELECT doc, lang, body FROM legal_texts WHERE tenant_id = ?').bind(tenantId).all<LegalText>();
  return results;
}

// Chuỗi rỗng = bỏ bản tùy chỉnh, quay về mặc định.
export async function saveLegalText(env: Env, tenantId: string, doc: string, lang: string, body: string): Promise<void> {
  if (!body.trim()) {
    await env.DB.prepare('DELETE FROM legal_texts WHERE tenant_id = ? AND doc = ? AND lang = ?').bind(tenantId, doc, lang).run();
    return;
  }
  await env.DB.prepare('INSERT INTO legal_texts (tenant_id, doc, lang, body) VALUES (?, ?, ?, ?) ON CONFLICT(tenant_id, doc, lang) DO UPDATE SET body = excluded.body')
    .bind(tenantId, doc, lang, body).run();
}

// Nhóm 2 của mỗi mẫu là phần nội dung bên trong khối của một ngôn ngữ.
function blockPattern(doc: string, lang: string): RegExp {
  return doc === 'banner'
    ? new RegExp(`(<div class="cookie-text">[\\s\\S]*?<div class="legal-content lang-${lang}">)([\\s\\S]*?)(</div>)`)
    : new RegExp(`(<div id="legalPanel-${doc}"[\\s\\S]*?<div class="legal-content lang-${lang}">)([\\s\\S]*?)(</div>)`);
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function textToHtml(doc: string, lang: string, body: string): string {
  if (doc === 'banner') {
    const link = `<a onclick="openLegalModal('cookies')">${COOKIE_LINK_LABEL[lang]}</a>`;
    return escape(body.trim()).split('{cookie}').join(link);
  }
  let html = '';
  let inList = false;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const isItem = line.startsWith('- ');
    if (isItem !== inList) { html += isItem ? '<ul>' : '</ul>'; inList = isItem; }
    if (isItem) html += `<li>${escape(line.slice(2))}</li>`;
    else if (line.startsWith('## ')) html += `<h4>${escape(line.slice(3))}</h4>`;
    else if (line.startsWith('# ')) html += `<h3>${escape(line.slice(2))}</h3>`;
    else html += `<p>${escape(line)}</p>`;
  }
  return inList ? html + '</ul>' : html;
}

// Thông tin tiệm trong nội dung pháp lý được viết dạng {company}, {address}...
// để tự cập nhật khi tiệm sửa tab Liên hệ, kể cả trong bản tiệm tự soạn.
function legalRange(page: string): [number, number] {
  return [page.indexOf('<!-- ===== COOKIE CONSENT BANNER'), page.indexOf('const translations')];
}

function inLegalRange(page: string, change: (part: string) => string): string {
  const [from, to] = legalRange(page);
  if (from < 0 || to < from) return page;
  return page.slice(0, from) + change(page.slice(from, to)) + page.slice(to);
}

// Chạy trên template gốc, trước khi thay tên tiệm.
export function tokenizeLegal(template: string): string {
  return inLegalRange(template, part => part
    .split('Nails by Linh, Obchodná 12, 811 06 Bratislava').join('{company}, {address}')
    .replace(/, (?:IČO|MST|Company ID|Firmennummer): \[[^\]]*\]/g, '{ids}')
    .split('{address}</strong>').join('{address}{ids}</strong>')
    .split('info@nailsbylinh.sk').join('{email}'));
}

export function companyIds(t: { ico: string; dic: string; icdph: string }): string {
  return [['IČO', t.ico], ['DIČ', t.dic], ['IČ DPH', t.icdph]]
    .filter(([, v]) => v).map(([label, v]) => `${label}: ${v}`).join(', ');
}

export function fillLegalTokens(page: string, t: Tenant): string {
  const ids = companyIds(t);
  const values: Record<string, string> = {
    company: t.company_name || t.brand_name,
    address: t.address || '[…]',
    email: t.email || t.phone || '[…]',
    phone: t.phone || '[…]',
    ids: ids ? `, ${ids}` : '',
    ico: t.ico, dic: t.dic, icdph: t.icdph,
  };
  return inLegalRange(page, part => part.replace(/\{(company|address|email|phone|ids|ico|dic|icdph)\}/g, (_m, key) => escape(values[key])));
}

export function applyLegalTexts(page: string, texts: LegalText[]): string {
  for (const t of texts) {
    if (!(LEGAL_DOCS as readonly string[]).includes(t.doc) || !(LEGAL_LANGS as readonly string[]).includes(t.lang)) continue;
    // hàm thay thế: nội dung tiệm nhập có thể chứa "$"
    page = page.replace(blockPattern(t.doc, t.lang), (_m, open, _old, close) => open + textToHtml(t.doc, t.lang, t.body) + close);
  }
  return page;
}

function htmlToText(html: string): string {
  return html
    .replace(/<a [^>]*openLegalModal[^>]*>[\s\S]*?<\/a>/g, '{cookie}')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/<h3>/g, '\n# ').replace(/<h4>/g, '\n\n## ').replace(/<li>/g, '\n- ').replace(/<p[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\\(['"])/g, '$1')
    .split('\n').map(l => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Đọc nội dung mặc định từ trang đã render (đã thay tên, địa chỉ của tiệm).
export function defaultLegalTexts(page: string): LegalText[] {
  return LEGAL_DOCS.flatMap(doc => LEGAL_LANGS.map(lang => ({
    doc, lang, body: htmlToText(page.match(blockPattern(doc, lang))?.[2] ?? ''),
  })));
}

// "Last updated" lines in the legal pages show today's date (Bratislava time)
// instead of a hard-coded one. The label in front of the date tells the
// language, so each line is rewritten in its own language and format.
const MONTHS_SK = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function stampLegalDates(page: string, now: Date = new Date()): string {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now).split('-').map(Number);
  const dates: Record<string, string> = {
    'Posledná aktualizácia:': `${d}. ${MONTHS_SK[m - 1]} ${y}`,
    'Cập nhật lần cuối:': `${d} tháng ${m} năm ${y}`,
    'Last updated:': `${MONTHS_EN[m - 1]} ${d}, ${y}`,
    'Zuletzt aktualisiert:': `${d}. ${MONTHS_DE[m - 1]} ${y}`,
  };
  return page.replace(/(<p class="legal-updated">)([^<:]+:)[^<]*(<\/p>)/g, (all, open, label, close) => {
    const date = dates[label.trim()];
    return date ? `${open}${label} ${date}${close}` : all;
  });
}
