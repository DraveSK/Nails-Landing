// Both admin surfaces are plain server-rendered HTML + vanilla JS (no
// build step) — this product is positioned as the lightweight, cheap
// alternative to the main Nail-Core React/Vite admin, so it stays that way
// on purpose.
import { escapeHtml } from './site';
import { renderInstallPromptScript, PWA_STYLE } from './pwa';

// Head tags + end-of-body script that make an admin page installable as a
// PWA — the operator/agency adds it to their home screen once and stays
// logged in (see ADMIN_SESSION_TTL in index.ts) instead of reopening a
// browser tab and re-typing a password every time.
function adminPwaHead(manifestPath: string, themeColor: string): string {
  return `<link rel="manifest" href="${manifestPath}"><meta name="theme-color" content="${themeColor}"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><style>:root{--primary:${themeColor};}${PWA_STYLE}</style>`;
}
function adminPwaFooter(brand: string): string {
  return `${renderInstallPromptScript(escapeHtml(brand))}
  <script>
    // Nút 👁 để xem lại mật khẩu đang gõ.
    document.querySelectorAll('input[type="password"]').forEach(function(input) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-toggle';
      btn.textContent = '👁 Hiện mật khẩu';
      btn.onclick = function() {
        var hidden = input.type === 'password';
        input.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? '🙈 Ẩn mật khẩu' : '👁 Hiện mật khẩu';
      };
      input.insertAdjacentElement('afterend', btn);
    });
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js').catch(function() {}); });
    }
  </script>`;
}

const SHARED_STYLE = `
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', sans-serif; background: #f6f5fa; margin: 0; color: #222; }
  .bar { background: #1f1f2e; color: #fff; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center; }
  .bar b { font-size: 1.1rem; }
  .bar button { background: transparent; border: 1px solid #555; color: #fff; padding: 6px 14px; border-radius: 6px; cursor: pointer; }
  .wrap { max-width: 900px; margin: 30px auto; padding: 0 20px; }
  .card { background: #fff; border-radius: 12px; padding: 24px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(0,0,0,.05); }
  .card h2 { margin-top: 0; font-size: 1.15rem; }
  label { display: block; font-size: .85rem; color: #555; margin: 12px 0 4px; }
  input, textarea { width: 100%; padding: 9px 12px; border: 1px solid #ddd; border-radius: 8px; font-size: .95rem; }
  input[type="color"] { width: 100%; height: 44px; padding: 4px; cursor: pointer; }
  textarea { min-height: 60px; }
  button.primary { background: #FF3D8A; color: #fff; border: none; padding: 10px 22px; border-radius: 8px; cursor: pointer; font-weight: 600; margin-top: 14px; }
  button.secondary { background: #eee; border: none; padding: 8px 16px; border-radius: 8px; cursor: pointer; margin-left: 8px; }
  button.danger { background: #ffe1e1; color: #b30000; border: none; padding: 6px 12px; border-radius: 8px; cursor: pointer; }
  .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  td, th { padding: 8px 6px; border-bottom: 1px solid #eee; text-align: left; font-size: .9rem; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .msg { padding: 10px 14px; border-radius: 8px; margin-bottom: 14px; font-size: .9rem; }
  .msg.ok { background: #e3f7e9; color: #1a7a3a; }
  .msg.err { background: #fde4e4; color: #a30000; }
  /* Thông báo nổi: luôn thấy được dù đang cuộn ở cuối trang. */
  .wrap > #msg { position: fixed; left: 50%; bottom: calc(20px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 1000; width: max-content; max-width: 92vw; pointer-events: none; }
  .wrap > #msg .msg { margin: 0; font-weight: 600; box-shadow: 0 6px 24px rgba(0,0,0,.2); }
  .login-box { max-width: 360px; margin: 90px auto; }
  .pw-toggle { display: block; background: none; border: none; padding: 6px 0 0; color: #666; font-size: .8rem; cursor: pointer; }
  .hint { font-size: .8rem; color: #777; margin: 14px 0 0; line-height: 1.5; }
  .tab-nav { display: flex; gap: 6px; overflow-x: auto; -webkit-overflow-scrolling: touch; padding: 10px 20px; background: #fff; border-bottom: 1px solid #eee; position: sticky; top: 0; z-index: 40; }
  .tab-btn { flex: 0 0 auto; background: #f6f5fa; border: none; padding: 8px 14px; border-radius: 999px; font-size: .85rem; font-weight: 600; color: #555; cursor: pointer; white-space: nowrap; }
  .tab-btn.active { background: #FF3D8A; color: #fff; }
  @media (max-width: 560px) {
    .tab-nav { padding: 8px 12px; }
    .tab-btn { padding: 7px 12px; font-size: .8rem; }
    .row { grid-template-columns: 1fr; }
    .wrap { margin: 16px auto; padding: 0 14px; }
    .login-box { margin: 40px auto; max-width: 92vw; }
    .bar { padding: 14px 16px; flex-wrap: wrap; gap: 10px; }
    .card { padding: 18px; }
  }
`;

export function loginPage(title: string, loginEndpoint: string, afterLoginKey: string, appPath: string, faviconUrl?: string, brandForPwa?: string, themeColor?: string): string {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>${faviconUrl ? `<link rel="icon" href="${faviconUrl}">` : ''}${adminPwaHead('/admin/manifest.json', themeColor || '#FF3D8A')}<style>${SHARED_STYLE}</style></head><body>
  <div class="login-box card">
    <h2>${safeTitle}</h2>
    <div id="msg"></div>
    <label>Mật khẩu</label>
    <input type="password" id="pw" placeholder="Mật khẩu">
    <button class="primary" onclick="login()" style="width:100%">Đăng nhập</button>
    <p class="hint"><b>Quên mật khẩu?</b> Liên hệ <a href="https://drave.sk" target="_blank" rel="noopener">Drave.SK</a> để được cấp mật khẩu mới.</p>
  </div>
  <script>
    if (localStorage.getItem('${afterLoginKey}')) location.href = '${appPath}';
    async function login() {
      const res = await fetch('${loginEndpoint}', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ password: document.getElementById('pw').value }) });
      const data = await res.json();
      if (data.success) { localStorage.setItem('${afterLoginKey}', data.token); location.href = '${appPath}'; }
      else document.getElementById('msg').innerHTML = '<div class="msg err">' + (data.message || 'Sai mật khẩu') + '</div>';
    }
    document.getElementById('pw').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  </script>
  ${adminPwaFooter(brandForPwa || title)}
  </body></html>`;
}

export function tenantAdminPage(brandName: string, faviconUrl?: string, themeColor?: string): string {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(brandName)} — Admin</title>${faviconUrl ? `<link rel="icon" href="${faviconUrl}">` : ''}${adminPwaHead('/admin/manifest.json', themeColor || '#FF3D8A')}<style>${SHARED_STYLE}</style></head><body>
  <div class="bar"><b>Admin — Quản lý trang</b><button onclick="logout()">Đăng xuất</button></div>
  <div class="tab-nav">
    <button class="tab-btn active" data-panel="interface" onclick="showPanel('interface')">🎨 Giao diện</button>
    <button class="tab-btn" data-panel="contact" onclick="showPanel('contact')">📞 Liên hệ</button>
    <button class="tab-btn" data-panel="gallery" onclick="showPanel('gallery')">🖼️ Album ảnh</button>
    <button class="tab-btn" data-panel="services" onclick="showPanel('services')">💅 Dịch vụ</button>
    <button class="tab-btn" data-panel="legal" onclick="showPanel('legal')">📄 Điều khoản</button>
    <button class="tab-btn" data-panel="security" onclick="showPanel('security')">🔒 Mật khẩu</button>
  </div>
  <div class="wrap">
    <div id="msg"></div>

    <div class="card tab-panel" data-panel="interface">
      <h2>Giao diện và tiêu đề</h2>
      <label>Tên salon</label><input id="brand_name">
      <div class="row">
        <div><label>Màu chính</label><input id="color_primary" type="color"></div>
        <div><label>Màu phụ</label><input id="color_secondary" type="color"></div>
      </div>
      <label>Logo</label>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <img id="logo_preview" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:1px solid #eee;background:#fafafa;display:none;flex-shrink:0;">
        <input id="logo_file" type="file" accept="image/*" style="flex:1;min-width:180px;">
      </div>
      <p style="font-size:.8rem;color:#888;margin-top:16px;">Site có nút chuyển 🇻🇳 🇸🇰 🇬🇧 🇩🇪 — nhập tiếng Việt 🇻🇳 rồi bấm nút dịch, kiểm tra lại và bấm Lưu. Bỏ trống VI/EN/DE thì sẽ tự dùng bản SK.</p>
      <button type="button" class="secondary translate-btn" onclick="translateBrand(this)">🌐 Dịch từ tiếng Việt sang SK · EN · DE</button>
      <label>Dòng chữ nhỏ phía trên tiêu đề (eyebrow) 🇻🇳</label><input id="eyebrow_text_vi">
      <label>Eyebrow 🇸🇰</label><input id="eyebrow_text">
      <label>Eyebrow 🇬🇧</label><input id="eyebrow_text_en">
      <label>Eyebrow 🇩🇪</label><input id="eyebrow_text_de">
      <label>Tiêu đề chính 🇻🇳</label><input id="hero_title_vi">
      <label>Tiêu đề chính 🇸🇰</label><input id="hero_title">
      <label>Tiêu đề chính 🇬🇧</label><input id="hero_title_en">
      <label>Tiêu đề chính 🇩🇪</label><input id="hero_title_de">
      <label>Mô tả ngắn 🇻🇳</label><textarea id="hero_subtitle_vi"></textarea>
      <label>Mô tả ngắn 🇸🇰</label><textarea id="hero_subtitle"></textarea>
      <label>Mô tả ngắn 🇬🇧</label><textarea id="hero_subtitle_en"></textarea>
      <label>Mô tả ngắn 🇩🇪</label><textarea id="hero_subtitle_de"></textarea>
      <button class="primary" onclick="saveTenant()">Lưu</button>
    </div>

    <div class="card tab-panel" data-panel="legal" style="display:none;">
      <h2>Điều khoản, quyền riêng tư, cookie</h2>
      <label>Nội dung cần sửa</label>
      <select id="legal_doc" onchange="showLegalDoc()" style="width:100%;padding:9px 12px;border:1px solid #ddd;border-radius:8px;">
        <option value="terms">Điều khoản dịch vụ</option>
        <option value="privacy">Chính sách quyền riêng tư</option>
        <option value="cookies">Chính sách Cookie</option>
        <option value="banner">Chữ trên banner cookie</option>
      </select>
      <p class="hint">Mỗi dòng là một đoạn. <b># </b>tiêu đề lớn, <b>## </b>tiêu đề mục, <b>- </b>gạch đầu dòng. Trong banner, <b>{cookie}</b> là link mở Chính sách Cookie. <b>{company} {address} {email} {phone} {ids}</b> tự lấy từ tab Liên hệ ({ids} = IČO, DIČ, IČ DPH), hãy giữ nguyên.</p>
      <label>🇻🇳 Tiếng Việt</label><textarea id="legal_vi" style="min-height:220px;"></textarea>
      <label>🇸🇰 Slovenčina</label><textarea id="legal_sk" style="min-height:220px;"></textarea>
      <label>🇬🇧 English</label><textarea id="legal_en" style="min-height:220px;"></textarea>
      <label>🇩🇪 Deutsch</label><textarea id="legal_de" style="min-height:220px;"></textarea>
      <button type="button" class="secondary translate-btn" onclick="translateLegal(this)">🌐 Dịch từ tiếng Việt sang SK · EN · DE</button><br>
      <button class="primary" onclick="saveLegal()">Lưu</button>
      <button type="button" class="secondary" onclick="resetLegal()">Khôi phục mặc định</button>
    </div>

    <div class="card tab-panel" data-panel="contact" style="display:none;">
      <h2>Liên hệ và chân trang</h2>
      <label>Tên công ty (nếu khác tên tiệm)</label><input id="company_name" placeholder="vd: Nails Linh s.r.o.">
      <div class="row">
        <div><label>IČO</label><input id="ico"></div>
        <div><label>DIČ</label><input id="dic"></div>
      </div>
      <label>IČ DPH (để trống nếu không đóng DPH)</label><input id="icdph" placeholder="SK…">
      <p class="hint">Các số này hiện ở cuối trang và tự chèn vào mục Điều khoản, Quyền riêng tư.</p>
      <div class="row">
        <div><label>Địa chỉ</label><input id="address"></div>
        <div><label>Điện thoại</label><input id="phone"></div>
      </div>
      <label>Link Google Maps (tùy chọn — dán link chia sẻ từ Google Maps để ghim đúng vị trí, nếu để trống sẽ tự tìm theo Địa chỉ)</label>
      <input id="maps_url" placeholder="https://maps.google.com/?q=...">
      <div class="row">
        <div><label>Số WhatsApp (chỉ số)</label><input id="whatsapp_number"></div>
        <div><label>Email</label><input id="email"></div>
      </div>
      <div class="row">
        <div><label>📘 Facebook URL</label><input id="facebook_url"></div>
        <div><label>📷 Instagram URL</label><input id="instagram_url"></div>
      </div>
      <div class="row">
        <div><label>🎵 TikTok URL</label><input id="tiktok_url"></div>
        <div><label>▶️ YouTube URL</label><input id="youtube_url"></div>
      </div>
      <label>Calendly URL (đặt lịch)</label><input id="calendly_url">
      <div class="row">
        <div><label>Giờ Thứ 2 – Thứ 6</label><input id="hours_weekday"></div>
        <div><label>Giờ Thứ 7</label><input id="hours_saturday"></div>
      </div>
      <label>Giờ Chủ nhật</label><input id="hours_sunday">
      <button class="primary" onclick="saveTenant()">Lưu</button>
    </div>

    <div class="card tab-panel" data-panel="gallery" style="display:none;">
      <h2>Album ảnh (nội thất, sản phẩm)</h2>
      <p style="font-size:.85rem;color:#666;margin-bottom:10px;">Ảnh sẽ hiển thị trên trang dưới dạng cuốn sách để khách lật xem. Ảnh tải lên sẽ tự động được nén nhỏ lại.</p>
      <input id="gallery_file" type="file" accept="image/*" multiple>
      <div id="gallery_grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:10px;margin-top:14px;"></div>
    </div>

    <div class="card tab-panel" data-panel="services" style="display:none;">
      <h2>Bảng giá dịch vụ</h2>
      <div class="table-wrap"><table id="svc_table"><thead><tr><th>Icon</th><th>Tên</th><th>Giá</th><th></th></tr></thead><tbody></tbody></table></div>
      <div class="row" style="margin-top:14px;">
        <div><label>Icon (emoji)</label><input id="new_icon" value="💅"></div>
        <div><label>Giá</label><input id="new_price" placeholder="vd: từ 25€"></div>
      </div>
      <div class="row">
        <div><label>Tên dịch vụ 🇻🇳</label><input id="new_name_vi"></div>
        <div><label>Mô tả 🇻🇳</label><input id="new_desc_vi"></div>
      </div>
      <div class="row">
        <div><label>Tên dịch vụ 🇸🇰</label><input id="new_name"></div>
        <div><label>Mô tả 🇸🇰</label><input id="new_desc"></div>
      </div>
      <div class="row">
        <div><label>Tên dịch vụ 🇬🇧</label><input id="new_name_en"></div>
        <div><label>Mô tả 🇬🇧</label><input id="new_desc_en"></div>
      </div>
      <div class="row">
        <div><label>Tên dịch vụ 🇩🇪</label><input id="new_name_de"></div>
        <div><label>Mô tả 🇩🇪</label><input id="new_desc_de"></div>
      </div>
      <button type="button" class="secondary translate-btn" onclick="translateService(this, 'new')">🌐 Dịch từ tiếng Việt sang SK · EN · DE</button>
      <button class="primary" onclick="addService()">Thêm dịch vụ</button>
    </div>

    <div class="card tab-panel" data-panel="security" style="display:none;">
      <h2>Đổi mật khẩu đăng nhập</h2>
      <label>Mật khẩu hiện tại</label><input id="cur_pw" type="password">
      <label>Mật khẩu mới</label><input id="new_pw" type="password">
      <button class="primary" onclick="changePassword()">Đổi mật khẩu</button>
    </div>
  </div>

  <script>
    const token = localStorage.getItem('tenant_token');
    if (!token) location.href = '/admin';
    let tenant = null, services = [];

    function authHeaders() { return { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }; }
    function showMsg(text, ok) { document.getElementById('msg').innerHTML = '<div class="msg ' + (ok ? 'ok' : 'err') + '">' + text + '</div>'; clearTimeout(window.msgTimer); window.msgTimer = setTimeout(() => document.getElementById('msg').innerHTML = '', 3500); }
    function logout() { localStorage.removeItem('tenant_token'); location.href = '/admin'; }

    function showPanel(name) {
      document.querySelectorAll('.tab-panel').forEach(el => { el.style.display = el.dataset.panel === name ? '' : 'none'; });
      document.querySelectorAll('.tab-btn').forEach(el => { el.classList.toggle('active', el.dataset.panel === name); });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    // ── Điều khoản & cookie ──────────────────────────────────────────────
    const LEGAL_LANGS = ['vi', 'sk', 'en', 'de'];
    let legal = { defaults: [], saved: [] };
    const legalFind = (list, doc, lang) => (list.find(t => t.doc === doc && t.lang === lang) || {}).body;
    const legalBox = lang => document.getElementById('legal_' + lang);
    const currentDoc = () => document.getElementById('legal_doc').value;

    async function loadLegal() {
      const res = await fetch('/admin/api/legal', { headers: authHeaders() });
      const data = await res.json();
      if (!data.success) return;
      legal = data;
      showLegalDoc();
    }
    function showLegalDoc() {
      const doc = currentDoc();
      LEGAL_LANGS.forEach(l => { legalBox(l).value = legalFind(legal.saved, doc, l) || legalFind(legal.defaults, doc, l) || ''; });
    }
    function resetLegal() {
      if (!confirm('Thay cả 4 ngôn ngữ của mục này bằng nội dung mặc định? (bấm Lưu để áp dụng)')) return;
      LEGAL_LANGS.forEach(l => { legalBox(l).value = legalFind(legal.defaults, currentDoc(), l) || ''; });
    }
    async function saveLegal() {
      const doc = currentDoc();
      const texts = {};
      // Giống mặc định thì không lưu, để tiệm vẫn nhận bản mặc định mới.
      LEGAL_LANGS.forEach(l => { const v = legalBox(l).value.trim(); texts[l] = v === legalFind(legal.defaults, doc, l) ? '' : v; });
      const res = await fetch('/admin/api/legal', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ doc, texts }) });
      const data = await res.json();
      if (!data.success) { showMsg(data.message || 'Không lưu được', false); return; }
      legal.saved = legal.saved.filter(t => t.doc !== doc).concat(LEGAL_LANGS.filter(l => texts[l]).map(l => ({ doc, lang: l, body: texts[l] })));
      showMsg('Đã lưu ✅', true);
    }
    // Dịch từng dòng (giữ ký hiệu đầu dòng), mỗi lượt tối đa 5 dòng.
    async function translateLegal(btn) {
      const doc = currentDoc();
      const source = legalBox('vi').value.trim();
      if (!source) { showMsg('Hãy nhập tiếng Việt 🇻🇳 trước', false); return; }
      if (!confirm('Thay nội dung SK, EN, DE của mục này bằng bản dịch từ tiếng Việt?')) return;
      const lines = source.split('\\n').map(line => {
        const mark = (line.match(/^\\s*(##? |- )/) || [''])[0];
        return { mark, text: line.slice(mark.length).trim() };
      });
      const todo = lines.filter(l => l.text);
      if (todo.some(l => l.text.length > 1000)) { showMsg('Có dòng dài hơn 1000 ký tự, hãy tách thành nhiều dòng', false); return; }
      const label = btn.textContent;
      btn.disabled = true;
      try {
        for (let i = 0; i < todo.length; i += 5) {
          btn.textContent = 'Đang dịch… ' + i + '/' + todo.length;
          const batch = todo.slice(i, i + 5);
          const res = await fetch('/admin/api/translate', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ texts: batch.map(l => l.text) }) });
          const data = await res.json();
          if (!data.success) { showMsg(data.message || 'Không dịch được', false); return; }
          batch.forEach((l, j) => { l.sk = data.translations.sk[j]; l.en = data.translations.en[j]; l.de = data.translations.de[j]; });
        }
        if (currentDoc() !== doc) return;
        ['sk', 'en', 'de'].forEach(lang => { legalBox(lang).value = lines.map(l => l.text ? l.mark + l[lang] : '').join('\\n'); });
        showMsg('Đã dịch xong, kiểm tra rồi bấm Lưu ✅', true);
      } catch (e) { showMsg('Không dịch được, thử lại sau', false); }
      finally { btn.disabled = false; btn.textContent = label; }
    }

    async function load() {
      const res = await fetch('/admin/api/me', { headers: authHeaders() });
      if (res.status === 401) { logout(); return; }
      const data = await res.json();
      tenant = data.tenant; services = data.services;
      for (const k of ['brand_name','color_primary','color_secondary','eyebrow_text','eyebrow_text_vi','eyebrow_text_en','hero_title','hero_title_vi','hero_title_en','hero_subtitle','hero_subtitle_vi','hero_subtitle_en','eyebrow_text_de','hero_title_de','hero_subtitle_de','company_name','ico','dic','icdph','address','phone','maps_url','whatsapp_number','email','facebook_url','instagram_url','tiktok_url','youtube_url','calendly_url','hours_weekday','hours_saturday','hours_sunday']) {
        const el = document.getElementById(k); if (el) el.value = tenant[k] || '';
      }
      // Always show the logo actually in use right now — even before the
      // tenant uploads their own, the site is already showing the shared
      // /logo.png default, so the preview shouldn't just sit blank.
      document.getElementById('logo_preview').src = tenant.logo_data_url || '/logo.png';
      document.getElementById('logo_preview').style.display = 'block';
      renderServices();
    }

    let editingServiceId = null;

    // Escapes tenant-entered text before it goes into innerHTML — service
    // names/descriptions are free text the tenant controls, and without
    // this a value like "<img src=x onerror=...>" would execute in
    // whoever's browser renders it (including a super-admin, if this same
    // data is ever surfaced there).
    function esc(s) { return (s == null ? '' : String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

    function renderServices() {
      const tbody = document.querySelector('#svc_table tbody');
      tbody.innerHTML = services.map(s => {
        if (s.id === editingServiceId) {
          return \`<tr><td colspan="4" style="background:#faf9fc;padding:14px;">
            <div class="row">
              <div><label>Icon</label><input id="edit_icon" value="\${esc(s.icon)}"></div>
              <div><label>Giá</label><input id="edit_price" value="\${esc(s.price)}"></div>
            </div>
            <div class="row">
              <div><label>Tên 🇻🇳</label><input id="edit_name_vi" value="\${esc(s.name_vi || '')}"></div>
              <div><label>Mô tả 🇻🇳</label><input id="edit_desc_vi" value="\${esc(s.description_vi || '')}"></div>
            </div>
            <div class="row">
              <div><label>Tên 🇸🇰</label><input id="edit_name" value="\${esc(s.name)}"></div>
              <div><label>Mô tả 🇸🇰</label><input id="edit_desc" value="\${esc(s.description || '')}"></div>
            </div>
            <div class="row">
              <div><label>Tên 🇬🇧</label><input id="edit_name_en" value="\${esc(s.name_en || '')}"></div>
              <div><label>Mô tả 🇬🇧</label><input id="edit_desc_en" value="\${esc(s.description_en || '')}"></div>
            </div>
            <div class="row">
              <div><label>Tên 🇩🇪</label><input id="edit_name_de" value="\${esc(s.name_de || '')}"></div>
              <div><label>Mô tả 🇩🇪</label><input id="edit_desc_de" value="\${esc(s.description_de || '')}"></div>
            </div>
            <button type="button" class="secondary translate-btn" onclick="translateService(this, 'edit')">🌐 Dịch từ tiếng Việt sang SK · EN · DE</button><br>
            <button class="primary" style="padding:8px 16px;" onclick="saveService('\${s.id}')">Lưu</button>
            <button class="secondary" onclick="cancelEditService()">Hủy</button>
          </td></tr>\`;
        }
        return \`<tr>
          <td>\${esc(s.icon)}</td><td>\${esc(s.name_vi || s.name)}<br><span style="color:#888;font-size:.8rem;">\${esc(s.description_vi || s.description || '')}</span></td><td>\${esc(s.price)}</td>
          <td>
            <button class="secondary" onclick="editService('\${s.id}')">Sửa</button>
            <button class="danger" onclick="deleteService('\${s.id}')">Xóa</button>
          </td>
        </tr>\`;
      }).join('');
    }

    function editService(id) { editingServiceId = id; renderServices(); }
    function cancelEditService() { editingServiceId = null; renderServices(); }

    // Mỗi nhóm: ô tiếng Việt → các ô SK / EN / DE tương ứng.
    async function translateGroups(btn, groups) {
      const el = id => document.getElementById(id);
      const todo = groups.filter(g => el(g.vi).value.trim());
      if (!todo.length) { showMsg('Hãy nhập tiếng Việt 🇻🇳 trước', false); return; }
      // Ô trống luôn được điền; chỉ hỏi trước khi đè lên ô đã có nội dung.
      const filled = todo.some(g => ['sk','en','de'].some(l => el(g[l]).value.trim()));
      const overwrite = filled && confirm('Một số ô SK / EN / DE đã có nội dung.\\nOK: dịch lại tất cả.\\nHủy: giữ nguyên, chỉ điền ô còn trống.');
      let note = btn.nextElementSibling;
      if (!note || !note.classList.contains('translate-note')) {
        note = document.createElement('p'); note.className = 'hint translate-note';
        btn.insertAdjacentElement('afterend', note);
      }
      note.textContent = '';
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Đang dịch…';
      try {
        const res = await fetch('/admin/api/translate', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ texts: todo.map(g => el(g.vi).value.trim()) }) });
        const data = await res.json();
        if (!data.success) { note.textContent = '⚠️ ' + (data.message || 'Không dịch được'); return; }
        let count = 0;
        todo.forEach((g, i) => ['sk','en','de'].forEach(l => {
          const input = el(g[l]);
          if (overwrite || !input.value.trim()) { input.value = data.translations[l][i]; count++; }
        }));
        note.textContent = count ? '✅ Đã điền ' + count + ' ô. Kiểm tra lại rồi bấm Lưu / Thêm.' : 'Không có ô trống nào, giữ nguyên nội dung cũ.';
      } catch (e) { note.textContent = '⚠️ Không dịch được, kiểm tra mạng rồi thử lại'; }
      finally { btn.disabled = false; btn.textContent = label; }
    }
    function translateBrand(btn) {
      translateGroups(btn, ['eyebrow_text','hero_title','hero_subtitle'].map(k => ({ vi: k + '_vi', sk: k, en: k + '_en', de: k + '_de' })));
    }
    function translateService(btn, p) {
      translateGroups(btn, ['name','desc'].map(k => ({ vi: p + '_' + k + '_vi', sk: p + '_' + k, en: p + '_' + k + '_en', de: p + '_' + k + '_de' })));
    }

    // Chỉ nhập tiếng Việt vẫn lưu được: ô SK / EN / DE còn trống thì tự dịch;
    // nếu dịch lỗi thì vẫn lưu (tên SK tạm dùng tiếng Việt), không chặn người dùng.
    async function autoFillService(p) {
      const el = id => document.getElementById(id);
      const groups = ['name','desc'].map(k => ({ vi: p + '_' + k + '_vi', sk: p + '_' + k, en: p + '_' + k + '_en', de: p + '_' + k + '_de' }));
      const todo = groups.filter(g => el(g.vi).value.trim() && ['sk','en','de'].some(l => !el(g[l]).value.trim()));
      if (!todo.length) return;
      try {
        const res = await fetch('/admin/api/translate', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ texts: todo.map(g => el(g.vi).value.trim()) }) });
        const data = await res.json();
        if (!data.success) return;
        todo.forEach((g, i) => ['sk','en','de'].forEach(l => {
          const input = el(g[l]);
          if (!input.value.trim()) input.value = (data.translations[l] && data.translations[l][i]) || '';
        }));
      } catch (e) { /* dịch lỗi: bỏ qua, vẫn lưu */ }
    }

    async function saveService(id) {
      await autoFillService('edit');
      const name_vi = document.getElementById('edit_name_vi').value.trim();
      const name = document.getElementById('edit_name').value.trim() || name_vi;
      const price = document.getElementById('edit_price').value.trim();
      const icon = document.getElementById('edit_icon').value.trim() || '💅';
      const description = document.getElementById('edit_desc').value.trim();
      const name_en = document.getElementById('edit_name_en').value.trim();
      const description_vi = document.getElementById('edit_desc_vi').value.trim();
      const description_en = document.getElementById('edit_desc_en').value.trim();
      const name_de = document.getElementById('edit_name_de').value.trim();
      const description_de = document.getElementById('edit_desc_de').value.trim();
      if (!name || !price) { showMsg('Vui lòng điền tên dịch vụ (tiếng Việt) và giá', false); return; }
      const fields = { name, price, icon, description, name_vi, name_en, description_vi, description_en, name_de, description_de };
      const res = await fetch('/admin/api/services/' + id, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(fields) });
      const data = await res.json();
      if (data.success) {
        const s = services.find(x => x.id === id);
        Object.assign(s, fields);
        editingServiceId = null;
        renderServices();
        showMsg('Đã lưu ✅', true);
      } else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    async function saveTenant() {
      const fields = {};
      for (const k of ['brand_name','color_primary','color_secondary','eyebrow_text','eyebrow_text_vi','eyebrow_text_en','hero_title','hero_title_vi','hero_title_en','hero_subtitle','hero_subtitle_vi','hero_subtitle_en','eyebrow_text_de','hero_title_de','hero_subtitle_de','company_name','ico','dic','icdph','address','phone','maps_url','whatsapp_number','email','facebook_url','instagram_url','tiktok_url','youtube_url','calendly_url','hours_weekday','hours_saturday','hours_sunday']) {
        fields[k] = document.getElementById(k).value;
      }
      const res = await fetch('/admin/api/tenant', { method: 'PUT', headers: authHeaders(), body: JSON.stringify(fields) });
      const data = await res.json();
      showMsg(data.success ? 'Đã lưu ✅' : (data.message || 'Có lỗi xảy ra'), data.success);
    }

    document.getElementById('logo_file').addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const res = await fetch('/admin/api/tenant', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ logo_data_url: reader.result }) });
        const data = await res.json();
        if (data.success) { document.getElementById('logo_preview').src = reader.result; document.getElementById('logo_preview').style.display = 'block'; showMsg('Đã lưu logo ✅', true); }
        else showMsg(data.message || 'Không lưu được logo', false);
      };
      reader.readAsDataURL(file);
    });

    async function addService() {
      await autoFillService('new');
      const name_vi = document.getElementById('new_name_vi').value.trim();
      const name = document.getElementById('new_name').value.trim() || name_vi;
      const price = document.getElementById('new_price').value.trim();
      const icon = document.getElementById('new_icon').value.trim() || '💅';
      const description = document.getElementById('new_desc').value.trim();
      const name_en = document.getElementById('new_name_en').value.trim();
      const description_vi = document.getElementById('new_desc_vi').value.trim();
      const description_en = document.getElementById('new_desc_en').value.trim();
      const name_de = document.getElementById('new_name_de').value.trim();
      const description_de = document.getElementById('new_desc_de').value.trim();
      if (!name || !price) { showMsg('Vui lòng điền tên dịch vụ (tiếng Việt) và giá', false); return; }
      const res = await fetch('/admin/api/services', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ name, price, icon, description, name_vi, name_en, description_vi, description_en, name_de, description_de }) });
      const data = await res.json();
      if (data.success) {
        services.push(data.service);
        renderServices();
        showMsg('Đã thêm dịch vụ ✅', true);
        ['new_name','new_price','new_desc','new_name_vi','new_name_en','new_desc_vi','new_desc_en','new_name_de','new_desc_de'].forEach(id => document.getElementById(id).value = '');
      } else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    async function deleteService(id) {
      const res = await fetch('/admin/api/services/' + id, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json();
      if (data.success) { services = services.filter(s => s.id !== id); renderServices(); showMsg('Đã xóa dịch vụ ✅', true); }
      else showMsg(data.message || 'Không xóa được', false);
    }

    // ── Gallery ────────────────────────────────────────────────────────────
    let gallery = [];

    async function loadGallery() {
      const res = await fetch('/admin/api/gallery', { headers: authHeaders() });
      const data = await res.json();
      gallery = data.images || [];
      renderGallery();
    }

    function renderGallery() {
      const grid = document.getElementById('gallery_grid');
      grid.innerHTML = gallery.map(g => \`
        <div style="position:relative;">
          <img src="/img/\${g.r2_key}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;">
          <button class="danger" onclick="deleteImage('\${g.id}')" style="position:absolute;top:4px;right:4px;padding:2px 8px;">×</button>
        </div>\`).join('');
    }

    // iPhones save photos as HEIC/HEIF by default, which most browsers
    // (everything except Safari) can't decode into a <canvas> at all — so
    // without this, uploads from an iPhone would silently fail. Converted
    // to JPEG client-side via heic2any (loaded on demand, only when a HEIC
    // file actually shows up) before the normal resize/compress step.
    let heic2anyLoaded = null;
    function loadHeic2any() {
      if (heic2anyLoaded) return heic2anyLoaded;
      heic2anyLoaded = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
        script.onload = () => resolve(window.heic2any);
        script.onerror = reject;
        document.head.appendChild(script);
      });
      return heic2anyLoaded;
    }
    function isHeic(file) {
      const name = (file.name || '').toLowerCase();
      return file.type === 'image/heic' || file.type === 'image/heif' || name.endsWith('.heic') || name.endsWith('.heif');
    }

    // Resize/compress client-side before upload — keeps R2 storage and
    // upload time reasonable regardless of the original photo's size
    // (phone camera photos are often 4000px+/several MB).
    function compressImage(file) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        const reader = new FileReader();
        reader.onload = () => { img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale); height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width; canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        }; img.onerror = reject; img.src = reader.result; };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    document.getElementById('gallery_file').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files);
      for (const file of files) {
        try {
          let sourceFile = file;
          if (isHeic(file)) {
            showMsg('Đang chuyển đổi ảnh HEIC…', true);
            const heic2any = await loadHeic2any();
            sourceFile = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
          }
          const dataUrl = await compressImage(sourceFile);
          const res = await fetch('/admin/api/gallery', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ data: dataUrl }) });
          const data = await res.json();
          if (data.success) { gallery.push(data.image); renderGallery(); showMsg('Đã tải ảnh lên ✅', true); }
          else showMsg(data.message || 'Lỗi khi tải ảnh lên', false);
        } catch (err) { showMsg('Lỗi khi xử lý ảnh (định dạng không hỗ trợ?)', false); }
      }
      e.target.value = '';
    });

    async function deleteImage(id) {
      const res = await fetch('/admin/api/gallery/' + id, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json();
      if (data.success) { gallery = gallery.filter(g => g.id !== id); renderGallery(); showMsg('Đã xóa ảnh ✅', true); }
      else showMsg(data.message || 'Không xóa được', false);
    }

    async function changePassword() {
      const currentPassword = document.getElementById('cur_pw').value;
      const newPassword = document.getElementById('new_pw').value;
      if (!currentPassword || !newPassword) { showMsg('Vui lòng điền đầy đủ mật khẩu', false); return; }
      if (newPassword.length < 6) { showMsg('Mật khẩu mới phải có ít nhất 6 ký tự', false); return; }
      const res = await fetch('/admin/api/change-password', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await res.json();
      if (data.success) { showMsg('Đổi mật khẩu thành công ✅', true); document.getElementById('cur_pw').value = ''; document.getElementById('new_pw').value = ''; }
      else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    load();
    loadGallery();
    loadLegal();
  </script>
  ${adminPwaFooter(brandName)}
  </body></html>`;
}

export function superAdminLoginPage(): string {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Super Admin</title><link rel="icon" href="/logo.png">${adminPwaHead('/super-admin/manifest.json', '#1f1f2e')}<style>${SHARED_STYLE}</style></head><body>
  <div class="login-box card">
    <h2>Super Admin</h2>
    <div id="msg"></div>
    <label>Mật khẩu</label>
    <input type="password" id="pw" placeholder="Mật khẩu">
    <button class="primary" onclick="login()" style="width:100%">Đăng nhập</button>
    <p class="hint"><b>Quên mật khẩu?</b> Trên máy có mã nguồn dự án, chạy <code>npm run reset-super-admin</code> để tạo mật khẩu mới.</p>
  </div>
  <script>
    if (localStorage.getItem('super_token')) location.href = '/super-admin/app';
    async function login() {
      const res = await fetch('/super-admin/api/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ password: document.getElementById('pw').value }) });
      const data = await res.json();
      if (data.success) { localStorage.setItem('super_token', data.token); location.href = '/super-admin/app'; }
      else document.getElementById('msg').innerHTML = '<div class="msg err">' + (data.message || 'Sai mật khẩu') + '</div>';
    }
    document.getElementById('pw').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  </script>
  ${adminPwaFooter('Super Admin')}
  </body></html>`;
}

export function superAdminPage(): string {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Super Admin</title><link rel="icon" href="/logo.png">${adminPwaHead('/super-admin/manifest.json', '#1f1f2e')}<style>${SHARED_STYLE}</style></head><body>
  <div class="bar"><b>Super Admin — Quản lý đại lý</b><button onclick="logout()">Đăng xuất</button></div>
  <div class="wrap">
    <div id="msg"></div>
    <div class="card">
      <h2>Tạo đại lý mới</h2>
      <div class="row">
        <div><label>Slug (subdomain, vd: "linh")</label><input id="new_slug" placeholder="linh"></div>
        <div><label>Tên salon</label><input id="new_brand"></div>
      </div>
      <label>Mật khẩu cho /admin của họ</label><input id="new_password" type="text">
      <button class="primary" onclick="createTenant()">Tạo (chạy ngay lập tức)</button>
    </div>
    <div class="card" id="reset_box" style="display:none;border:2px solid #FF3D8A;">
      <h2>Mật khẩu mới — chỉ hiện lần này</h2>
      <p id="reset_info" style="white-space:pre-line;word-break:break-all;"></p>
      <button class="primary" onclick="copyReset(false)">Sao chép mật khẩu</button>
      <button class="secondary" onclick="copyReset(true)">Sao chép cả link + mật khẩu</button>
      <button class="secondary" onclick="document.getElementById('reset_box').style.display='none'">Đóng</button>
    </div>
    <div class="card">
      <h2>Danh sách đại lý</h2>
      <div style="background:#faf5ff;border-radius:10px;padding:14px 16px;margin-bottom:14px;font-size:.85rem;color:#444;">
        <b>Gắn domain riêng cho đại lý (4 bước):</b>
        <ol style="margin:8px 0 0;padding-left:20px;line-height:1.7;">
          <li>Cloudflare Dashboard → <b>Add a Site</b> → nhập domain của khách</li>
          <li>Khách đổi nameserver sang 2 cái Cloudflare đưa (tại nơi mua domain)</li>
          <li>Đợi zone chuyển <b>Active</b> → nhắn Claude: "domain X đã active, thêm route giúp" — Claude thêm 1 dòng vào wrangler.toml + deploy (1–2 phút), SSL tự cấp miễn phí</li>
          <li>Dán domain vào ô "Domain riêng" ở bảng dưới đây — xong, domain khách chạy thẳng ra site của họ</li>
        </ol>
      </div>
      <div class="table-wrap"><table id="tenants_table"><thead><tr><th>Slug</th><th>Tên</th><th>Domain riêng</th><th>Trạng thái</th><th></th></tr></thead><tbody></tbody></table></div>
    </div>
    <div class="card">
      <h2>Backup &amp; phục hồi</h2>
      <p class="hint">Hệ thống tự kiểm tra mỗi giờ, dữ liệu có đổi thì lưu một bản, giữ 60 ngày. Phục hồi chỉ tác động đúng tiệm được chọn, giữ nguyên mật khẩu hiện tại. File ảnh đã xóa không lấy lại được.</p>
      <label>Bản backup</label><select id="backup_key" onchange="loadBackupTenants()"></select>
      <label>Tiệm cần phục hồi</label><select id="backup_tenant"></select>
      <button class="primary" onclick="restoreBackup(this)">Phục hồi tiệm này</button>
      <button class="secondary" onclick="backupNow(this)">Backup ngay</button>
      <button class="secondary" onclick="downloadBackup()">Tải file backup</button>
    </div>
    <div class="card">
      <h2>Đổi mật khẩu Super Admin</h2>
      <label>Mật khẩu hiện tại</label><input id="cur_pw" type="password">
      <label>Mật khẩu mới</label><input id="new_pw" type="password">
      <button class="primary" onclick="changePassword()">Đổi mật khẩu</button>
    </div>
  </div>
  <script>
    const token = localStorage.getItem('super_token');
    if (!token) location.href = '/super-admin';
    function authHeaders() { return { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }; }
    function showMsg(text, ok) { document.getElementById('msg').innerHTML = '<div class="msg ' + (ok?'ok':'err') + '">' + text + '</div>'; clearTimeout(window.msgTimer); window.msgTimer = setTimeout(() => document.getElementById('msg').innerHTML = '', 3500); }
    function logout() { localStorage.removeItem('super_token'); location.href = '/super-admin'; }

    // Every tenant's brand_name/custom_domain is set by that tenant's own
    // /admin, which a malicious agency fully controls — without escaping,
    // a brand name like "<img src=x onerror=...>" would run script in the
    // SUPER ADMIN's own browser the moment this list renders, handing an
    // attacker the super_token straight out of localStorage.
    function esc(s) { return (s == null ? '' : String(s)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

    async function load() {
      const res = await fetch('/super-admin/api/tenants', { headers: authHeaders() });
      if (res.status === 401) { logout(); return; }
      const data = await res.json();
      const tbody = document.querySelector('#tenants_table tbody');
      tbody.innerHTML = data.tenants.map(t => \`<tr>
        <td>\${esc(t.slug)}.drave.sk</td><td>\${esc(t.brand_name)}</td>
        <td>
          <input id="domain_\${t.id}" value="\${esc(t.custom_domain || '')}" placeholder="vd: salonlinh.sk" style="width:150px;">
          <button class="secondary" style="padding:4px 10px;margin-left:4px;" onclick="saveDomain('\${t.id}')">Lưu</button>
        </td>
        <td>\${t.active ? '✅ Hoạt động' : '⏸️ Tạm dừng'}</td>
        <td><button class="secondary" onclick="toggleActive('\${t.id}', \${t.active ? 0 : 1})">\${t.active ? 'Tạm dừng' : 'Kích hoạt'}</button>
          <button class="secondary" onclick="resetPassword('\${t.id}', '\${esc(t.slug)}')">🔑 Đặt lại mật khẩu</button>
          <a href="https://\${esc(t.slug)}.drave.sk/admin" target="_blank" rel="noopener" style="margin-left:8px;">Mở /admin</a></td>
      </tr>\`).join('');
    }

    async function saveDomain(id) {
      const custom_domain = document.getElementById('domain_' + id).value.trim().toLowerCase() || null;
      const res = await fetch('/super-admin/api/tenants/' + id, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ custom_domain }) });
      const data = await res.json();
      if (data.success) showMsg(custom_domain ? 'Đã lưu domain — nhắn Claude thêm Workers Route cho "' + custom_domain + '" nhé ✅' : 'Đã gỡ domain riêng', true);
      else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    async function createTenant() {
      const slug = document.getElementById('new_slug').value.trim().toLowerCase();
      const brand_name = document.getElementById('new_brand').value.trim();
      const password = document.getElementById('new_password').value;
      if (!slug || !brand_name || !password) { showMsg('Vui lòng điền đầy đủ thông tin', false); return; }
      const res = await fetch('/super-admin/api/tenants', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ slug, brand_name, password }) });
      const data = await res.json();
      if (data.success) { showMsg('Đã tạo — chạy tại ' + slug + '.drave.sk ✅', true); load(); }
      else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    async function changePassword() {
      const currentPassword = document.getElementById('cur_pw').value;
      const newPassword = document.getElementById('new_pw').value;
      if (!currentPassword || !newPassword) { showMsg('Vui lòng điền đầy đủ mật khẩu', false); return; }
      if (newPassword.length < 6) { showMsg('Mật khẩu mới phải có ít nhất 6 ký tự', false); return; }
      const res = await fetch('/super-admin/api/change-password', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await res.json();
      if (data.success) { showMsg('Đổi mật khẩu thành công ✅', true); document.getElementById('cur_pw').value = ''; document.getElementById('new_pw').value = ''; }
      else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    async function resetPassword(id, slug) {
      if (!confirm('Đặt lại mật khẩu cho "' + slug + '"? Mật khẩu cũ sẽ không dùng được nữa.')) return;
      const password = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(9)))).replace(/\\+/g, 'x').replace(/\\//g, 'y');
      const res = await fetch('/super-admin/api/tenants/' + id + '/reset-password', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ password }) });
      const data = await res.json();
      if (!data.success) { showMsg(data.message || 'Có lỗi xảy ra', false); return; }
      resetPw = password;
      document.getElementById('reset_info').textContent = 'Đăng nhập: https://' + slug + '.drave.sk/admin\\nMật khẩu: ' + password;
      const box = document.getElementById('reset_box');
      box.style.display = 'block';
      box.scrollIntoView({ behavior: 'smooth' });
    }

    let resetPw = '';
    function copyReset(all) {
      navigator.clipboard.writeText(all ? document.getElementById('reset_info').textContent : resetPw).then(() => showMsg('Đã sao chép ✅', true));
    }

    async function loadBackups() {
      const res = await fetch('/super-admin/api/backups', { headers: authHeaders() });
      const data = await res.json();
      if (!data.success) return;
      document.getElementById('backup_key').innerHTML = data.backups.length
        ? data.backups.map(b => '<option value="' + esc(b.key) + '">' + esc(new Date(b.createdAt).toLocaleString('vi-VN')) + ' (' + Math.ceil(b.size / 1024) + ' KB)</option>').join('')
        : '<option value="">Chưa có bản backup nào</option>';
      loadBackupTenants();
    }

    async function loadBackupTenants() {
      const key = document.getElementById('backup_key').value;
      const select = document.getElementById('backup_tenant');
      select.innerHTML = '';
      if (!key) return;
      const res = await fetch('/super-admin/api/backups/tenants?key=' + encodeURIComponent(key), { headers: authHeaders() });
      const data = await res.json();
      if (!data.success || key !== document.getElementById('backup_key').value) return;
      select.innerHTML = data.tenants.map(t => '<option value="' + esc(t.id) + '">' + esc(t.brand_name) + ' (' + esc(t.slug) + ')</option>').join('');
    }

    async function backupNow(btn) {
      btn.disabled = true;
      const res = await fetch('/super-admin/api/backups', { method: 'POST', headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      btn.disabled = false;
      if (!data.success) { showMsg('Backup thất bại', false); return; }
      showMsg(data.key ? 'Đã backup ✅' : 'Dữ liệu chưa đổi, bản mới nhất vẫn đúng ✅', true);
      loadBackups();
    }

    async function restoreBackup(btn) {
      const keySelect = document.getElementById('backup_key');
      const tenantSelect = document.getElementById('backup_tenant');
      if (!keySelect.value || !tenantSelect.value) { showMsg('Chọn bản backup và tiệm trước', false); return; }
      const name = tenantSelect.options[tenantSelect.selectedIndex].text;
      const when = keySelect.options[keySelect.selectedIndex].text;
      if (!confirm('Phục hồi "' + name + '" về bản ' + when + '?\\nNội dung, dịch vụ, album và điều khoản hiện tại của tiệm này sẽ bị thay thế.')) return;
      btn.disabled = true;
      const res = await fetch('/super-admin/api/backups/restore', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ key: keySelect.value, tenantId: tenantSelect.value }) });
      const data = await res.json().catch(() => ({}));
      btn.disabled = false;
      if (!data.success) { showMsg(data.message || 'Phục hồi thất bại', false); return; }
      showMsg('Đã phục hồi ✅ ' + data.services + ' dịch vụ, ' + data.photos + ' ảnh' + (data.missingPhotos ? ' (' + data.missingPhotos + ' ảnh đã bị xóa file, không lấy lại được)' : ''), true);
      load();
      loadBackups();
    }

    async function downloadBackup() {
      const key = document.getElementById('backup_key').value;
      if (!key) return;
      const res = await fetch('/super-admin/api/backups/download?key=' + encodeURIComponent(key), { headers: authHeaders() });
      if (!res.ok) { showMsg('Không tải được', false); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await res.blob());
      a.download = key.replace('db/', '');
      a.click();
      URL.revokeObjectURL(a.href);
    }

    async function toggleActive(id, active) {
      const res = await fetch('/super-admin/api/tenants/' + id, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ active }) });
      const data = await res.json();
      if (data.success) { showMsg(active ? 'Đã kích hoạt ✅' : 'Đã tạm dừng ✅', true); load(); }
      else showMsg(data.message || 'Có lỗi xảy ra', false);
    }

    load();
    loadBackups();
  </script>
  ${adminPwaFooter('Super Admin')}
  </body></html>`;
}
