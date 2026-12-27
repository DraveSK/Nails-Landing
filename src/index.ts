// Mirrored from the live Cloudflare Worker "nails" (nails.drave.sk) on
// 2026-09-19, then grown into the real multi-tenant product: one Worker +
// one D1 database serving every agency's site at <slug>.nails.drave.sk,
// plus two admin surfaces (super-admin for the operator, /admin per
// agency). See README for the full picture.
import demoHtml from '../index.html';
import { runBackup, listBackups, getBackupObject, listBackupTenants, restoreTenant } from './backup';
import { translateFromVietnamese } from './translate';
import type { Env } from './env';
import { signToken, verifyToken, hashPassword, verifyPassword, getBearerToken } from './auth';
import {
  getTenantBySlug, getTenantByCustomDomain, getTenantById, listTenants, listServices,
  updateTenantFields, updateTenantAdminFields, createTenant, createService, updateService, deleteService,
  getSuperAdminPasswordHash, updateSuperAdminPasswordHash, updateTenantPasswordHash, clearTenantLoginAttempts,
  isLoginLocked, recordFailedLogin, clearLoginAttempts,
  listGalleryImages, addGalleryImage, getGalleryImage, deleteGalleryImage,
  countGalleryImages, MAX_GALLERY_IMAGES_PER_TENANT,
} from './db';
import { stampLegalDates, LEGAL_DOCS, LEGAL_LANGS, LEGAL_MAX_LENGTH, listLegalTexts, saveLegalText, defaultLegalTexts } from './legal';
import { renderTenantSite, renderNotFound, safeLogoUrl } from './site';
import { renderManifest, renderServiceWorker } from './pwa';
import { loginPage, tenantAdminPage, superAdminPage, superAdminLoginPage } from './ui';

const ROOT_DOMAIN = 'nails.drave.sk';
// 180 days — both admin surfaces are meant to be installed as a PWA and
// left logged in, not re-authenticated constantly. Still password-gated
// per device on first install.
const ADMIN_SESSION_TTL = 86400 * 180;

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function html(body: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// Parent zone: an agency now lives at <slug>.drave.sk (one level). The older
// <slug>.nails.drave.sk form keeps working so existing links don't break.
const PARENT_DOMAIN = 'drave.sk';
// Names an agency must never take: they belong to other drave.sk services
// or would collide with the product's own hostnames.
const RESERVED_SLUGS = new Set([
  'www', 'nails', 'menu', 'mail', 'api', 'admin', 'app', 'portal', 'landing',
  'ftp', 'smtp', 'imap', 'pop', 'ns1', 'ns2', 'cdn', 'static', 'test', 'dev', 'staging',
]);

function slugFromHost(host: string): string | null {
  const bare = host.split(':')[0];
  if (bare === ROOT_DOMAIN || bare === `www.${ROOT_DOMAIN}`) return null;
  if (bare.endsWith(`.${ROOT_DOMAIN}`)) return bare.slice(0, -(`.${ROOT_DOMAIN}`.length));
  if (bare.endsWith(`.${PARENT_DOMAIN}`)) {
    const label = bare.slice(0, -(`.${PARENT_DOMAIN}`.length));
    if (/^[a-z0-9-]+$/.test(label) && !RESERVED_SLUGS.has(label)) return label;
  }
  return null; // resolved separately via custom_domain lookup below
}

async function requireTenantAuth(req: Request, env: Env, tenantId: string): Promise<boolean> {
  const token = getBearerToken(req);
  if (!token) return false;
  const payload = await verifyToken(env, token);
  return !!payload && payload.role === 'tenant' && payload.tenantId === tenantId;
}

async function requireSuperAuth(req: Request, env: Env): Promise<boolean> {
  const token = getBearerToken(req);
  if (!token) return false;
  const payload = await verifyToken(env, token);
  return !!payload && payload.role === 'super';
}

export default {
  // Hourly database backup (see src/backup.ts).
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const key = await runBackup(env);
    console.log(key ? `[backup] saved ${key}` : '[backup] no change');
  },

  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const host = req.headers.get('Host') || url.host;
    const path = url.pathname;

    // ── Tenant resolution ───────────────────────────────────────────────────
    const slug = slugFromHost(host);
    let tenant = slug ? await getTenantBySlug(env, slug) : null;
    // A custom domain such as fanny.drave.sk also looks like <slug>.drave.sk,
    // so fall back to the custom-domain lookup whenever no slug matched.
    if (!tenant) tenant = await getTenantByCustomDomain(env, host.split(':')[0]);

    // The wildcard route `*.drave.sk/*` also catches hostnames that belong to
    // other drave.sk services. When one of those is not an agency of ours,
    // hand the request straight on to its real origin instead of answering
    // with the demo page. Must run before any other handler (images, /sw.js…).
    const bareHost = host.split(':')[0];
    if (!tenant && bareHost.endsWith(`.${PARENT_DOMAIN}`) && !bareHost.endsWith(`.${ROOT_DOMAIN}`) && bareHost !== ROOT_DOMAIN) {
      // A name with no origin behind it (e.g. a mistyped agency slug that only
      // matched the wildcard DNS record) makes Cloudflare answer 52x — show a
      // proper "not found" page instead.
      try {
        const upstream = await fetch(req);
        if (upstream.status >= 520 && upstream.status <= 527) return html(renderNotFound(), 404);
        return upstream;
      } catch {
        return html(renderNotFound(), 404);
      }
    }

    // ── Gallery photo bytes (public, any host — served straight from R2) ───
    const imgMatch = path.match(/^\/img\/([a-f0-9-]+\/[a-zA-Z0-9_.-]+)$/);
    if (imgMatch && req.method === 'GET') {
      const obj = await env.GALLERY.get(imgMatch[1]);
      if (!obj) return new Response('Not found', { status: 404 });
      return new Response(obj.body, {
        headers: {
          'Content-Type': obj.httpMetadata?.contentType || 'image/jpeg',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    // Same static content everywhere, so this doesn't need tenant/host
    // resolution — matters for /super-admin and /admin, which both want an
    // installable PWA too (fewer re-logins on the phone they manage from).
    if (path === '/sw.js') {
      return new Response(renderServiceWorker(), { headers: { 'Content-Type': 'application/javascript' } });
    }
    if (path === '/super-admin/manifest.json') {
      return new Response(JSON.stringify({
        name: 'Super Admin — Nails',
        short_name: 'Super Admin',
        start_url: '/super-admin/app',
        scope: '/super-admin/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#1f1f2e',
        icons: [
          { src: '/logo.png', sizes: '192x192', type: 'image/png' },
          { src: '/logo.png', sizes: '512x512', type: 'image/png' },
        ],
      }), { headers: { 'Content-Type': 'application/manifest+json' } });
    }

    // ── Super-admin (operator only, lives on the bare domain) ──────────────
    if (path === '/super-admin' || path === '/super-admin/') {
      return html(superAdminLoginPage());
    }
    if (path === '/super-admin/app') {
      return html(superAdminPage());
    }
    if (path === '/super-admin/api/login' && req.method === 'POST') {
      const attemptKey = `super:${req.headers.get('CF-Connecting-IP') || 'unknown'}`;
      if (await isLoginLocked(env, attemptKey)) {
        return json({ success: false, message: 'Quá nhiều lần sai — thử lại sau 15 phút' }, 429);
      }
      const { password } = await req.json<{ password: string }>().catch(() => ({ password: '' }));
      const hash = await getSuperAdminPasswordHash(env);
      if (!hash || !password || !(await verifyPassword(password, hash))) {
        await recordFailedLogin(env, attemptKey);
        return json({ success: false, message: 'Sai mật khẩu' }, 401);
      }
      await clearLoginAttempts(env, attemptKey);
      // Long-lived — this is meant to be installed as a PWA on the
      // operator's own phone, where re-typing a password every 7 days
      // defeats the point.
      const token = await signToken(env, { role: 'super' }, ADMIN_SESSION_TTL);
      return json({ success: true, token });
    }
    if (path === '/super-admin/api/tenants' && req.method === 'GET') {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const tenants = await listTenants(env);
      return json({ success: true, tenants });
    }
    if (path === '/super-admin/api/tenants' && req.method === 'POST') {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ slug: string; brand_name: string; password: string }>().catch(() => null);
      if (!body?.slug || !body?.brand_name || !body?.password) return json({ success: false, message: 'Missing fields' }, 400);
      if (body.password.length < 6) return json({ success: false, message: 'Mật khẩu quá ngắn (tối thiểu 6 ký tự)' }, 400);
      const slug = body.slug.toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!slug) return json({ success: false, message: 'Invalid slug' }, 400);
      if (RESERVED_SLUGS.has(slug)) return json({ success: false, message: 'Tên này được hệ thống giữ riêng, hãy chọn tên khác' }, 400);
      const existing = await getTenantBySlug(env, slug);
      if (existing) return json({ success: false, message: 'Slug đã tồn tại' }, 409);
      const admin_password_hash = await hashPassword(body.password);
      const tenant = await createTenant(env, { slug, brand_name: body.brand_name, admin_password_hash });
      return json({ success: true, tenant });
    }
    if (path.startsWith('/super-admin/api/backups')) {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const key = url.searchParams.get('key') || '';
      if (path === '/super-admin/api/backups' && req.method === 'GET') {
        return json({ success: true, backups: await listBackups(env) });
      }
      if (path === '/super-admin/api/backups' && req.method === 'POST') {
        return json({ success: true, key: await runBackup(env) });
      }
      if (path === '/super-admin/api/backups/download' && req.method === 'GET') {
        const obj = await getBackupObject(env, key);
        if (!obj) return json({ success: false, message: 'Không tìm thấy bản backup' }, 404);
        return new Response(obj.body, { headers: { 'Content-Type': 'application/gzip', 'Cache-Control': 'no-store' } });
      }
      if (path === '/super-admin/api/backups/tenants' && req.method === 'GET') {
        const tenants = await listBackupTenants(env, key);
        if (!tenants) return json({ success: false, message: 'Không tìm thấy bản backup' }, 404);
        return json({ success: true, tenants });
      }
      if (path === '/super-admin/api/backups/restore' && req.method === 'POST') {
        const body = await req.json<{ key: string; tenantId: string }>().catch(() => null);
        if (!body?.key || !body?.tenantId) return json({ success: false, message: 'Thiếu thông tin' }, 400);
        try {
          const result = await restoreTenant(env, body.key, body.tenantId);
          if (!result) return json({ success: false, message: 'Bản backup không có tiệm này' }, 404);
          return json({ success: true, ...result });
        } catch (e: any) {
          console.error('[restore]', e?.message);
          return json({ success: false, message: 'Phục hồi thất bại, dữ liệu giữ nguyên (có thể slug hoặc domain đã bị tiệm khác dùng)' }, 409);
        }
      }
      return json({ success: false, message: 'Not found' }, 404);
    }
    if (path === '/super-admin/api/change-password' && req.method === 'POST') {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ currentPassword: string; newPassword: string }>().catch(() => null);
      if (!body?.currentPassword || !body?.newPassword) return json({ success: false, message: 'Thiếu thông tin' }, 400);
      if (body.newPassword.length < 6) return json({ success: false, message: 'Mật khẩu mới quá ngắn' }, 400);
      const hash = await getSuperAdminPasswordHash(env);
      if (!hash || !(await verifyPassword(body.currentPassword, hash))) {
        return json({ success: false, message: 'Mật khẩu hiện tại không đúng' }, 401);
      }
      await updateSuperAdminPasswordHash(env, await hashPassword(body.newPassword));
      return json({ success: true });
    }
    const resetMatch = path.match(/^\/super-admin\/api\/tenants\/([^/]+)\/reset-password$/);
    if (resetMatch && req.method === 'POST') {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ password: string }>().catch(() => null);
      if (!body?.password || body.password.length < 6) return json({ success: false, message: 'Mật khẩu quá ngắn (tối thiểu 6 ký tự)' }, 400);
      await updateTenantPasswordHash(env, resetMatch[1], await hashPassword(body.password));
      await clearTenantLoginAttempts(env, resetMatch[1]);
      return json({ success: true });
    }
    const superTenantMatch = path.match(/^\/super-admin\/api\/tenants\/([^/]+)$/);
    if (superTenantMatch && req.method === 'PUT') {
      if (!(await requireSuperAuth(req, env))) return json({ success: false, message: 'Unauthorized' }, 401);
      const fields = await req.json<Record<string, any>>().catch(() => ({}));
      try {
        await updateTenantAdminFields(env, superTenantMatch[1], fields);
      } catch (e: any) {
        const msg = String(e?.message || '');
        if (msg.includes('UNIQUE')) return json({ success: false, message: 'Domain này đã được gán cho đại lý khác' }, 409);
        throw e;
      }
      return json({ success: true });
    }

    // ── Per-tenant admin (only reachable on a resolved tenant host) ────────
    // Validated here once — logo_data_url is stored exactly as submitted
    // via a raw API call, never guaranteed to actually be the
    // data:image/...;base64,... shape the admin's own upload flow
    // produces, and it lands unescaped in href="..."/src="..." attributes
    // below and in ui.ts, so an unvalidated value could break out of them.
    const adminIcon = tenant ? (safeLogoUrl(tenant.logo_data_url) || '/logo.png') : '/logo.png';
    if (tenant && (path === '/admin' || path === '/admin/')) {
      return html(loginPage(`${tenant.brand_name} — Admin`, '/admin/api/login', 'tenant_token', '/admin/app', adminIcon, tenant.brand_name, tenant.color_primary));
    }
    if (tenant && path === '/admin/app') {
      return html(tenantAdminPage(tenant.brand_name, adminIcon, tenant.color_primary));
    }
    if (tenant && path === '/admin/manifest.json') {
      const mimeMatch = adminIcon.match(/^data:(image\/[a-z]+);base64,/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      return new Response(JSON.stringify({
        name: `${tenant.brand_name} — Admin`,
        short_name: 'Admin',
        start_url: '/admin/app',
        scope: '/admin/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: tenant.color_primary || '#FF3D8A',
        icons: [
          { src: adminIcon, sizes: '192x192', type: mime },
          { src: adminIcon, sizes: '512x512', type: mime },
        ],
      }), { headers: { 'Content-Type': 'application/manifest+json' } });
    }
    if (tenant && path === '/admin/api/login' && req.method === 'POST') {
      const attemptKey = `tenant:${tenant.id}:${req.headers.get('CF-Connecting-IP') || 'unknown'}`;
      if (await isLoginLocked(env, attemptKey)) {
        return json({ success: false, message: 'Quá nhiều lần sai — thử lại sau 15 phút' }, 429);
      }
      const { password } = await req.json<{ password: string }>().catch(() => ({ password: '' }));
      if (!password || !(await verifyPassword(password, tenant.admin_password_hash))) {
        await recordFailedLogin(env, attemptKey);
        return json({ success: false, message: 'Sai mật khẩu' }, 401);
      }
      await clearLoginAttempts(env, attemptKey);
      const token = await signToken(env, { role: 'tenant', tenantId: tenant.id }, ADMIN_SESSION_TTL);
      return json({ success: true, token });
    }
    if (tenant && path === '/admin/api/me' && req.method === 'GET') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const services = await listServices(env, tenant.id);
      return json({ success: true, tenant, services });
    }
    if (tenant && path === '/admin/api/change-password' && req.method === 'POST') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ currentPassword: string; newPassword: string }>().catch(() => null);
      if (!body?.currentPassword || !body?.newPassword) return json({ success: false, message: 'Thiếu thông tin' }, 400);
      if (body.newPassword.length < 6) return json({ success: false, message: 'Mật khẩu mới quá ngắn' }, 400);
      if (!(await verifyPassword(body.currentPassword, tenant.admin_password_hash))) {
        return json({ success: false, message: 'Mật khẩu hiện tại không đúng' }, 401);
      }
      await updateTenantPasswordHash(env, tenant.id, await hashPassword(body.newPassword));
      return json({ success: true });
    }
    if (tenant && path === '/admin/api/tenant' && req.method === 'PUT') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const fields = await req.json<Record<string, any>>().catch(() => ({}));
      await updateTenantFields(env, tenant.id, fields);
      return json({ success: true });
    }
    if (tenant && path === '/admin/api/legal' && req.method === 'GET') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const defaults = defaultLegalTexts(renderTenantSite(tenant, [], [], [], true));
      return json({ success: true, defaults, saved: await listLegalTexts(env, tenant.id) });
    }
    if (tenant && path === '/admin/api/legal' && req.method === 'PUT') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ doc: string; texts: Record<string, string> }>().catch(() => null);
      if (!body || !(LEGAL_DOCS as readonly string[]).includes(body.doc) || !body.texts) return json({ success: false, message: 'Thiếu thông tin' }, 400);
      const entries = LEGAL_LANGS.map(lang => [lang, body.texts[lang]] as const);
      if (entries.some(([, t]) => typeof t !== 'string' || t.length > LEGAL_MAX_LENGTH)) return json({ success: false, message: 'Nội dung quá dài' }, 400);
      for (const [lang, text] of entries) await saveLegalText(env, tenant.id, body.doc, lang, text);
      return json({ success: true });
    }
    if (tenant && path === '/admin/api/translate' && req.method === 'POST') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ texts: string[] }>().catch(() => null);
      const texts = body?.texts;
      if (!Array.isArray(texts) || !texts.length || texts.length > 5 || texts.some(t => typeof t !== 'string' || !t.trim() || t.length > 1000)) {
        return json({ success: false, message: 'Nội dung cần dịch trống hoặc quá dài (tối đa 1000 ký tự mỗi ô)' }, 400);
      }
      try {
        return json({ success: true, translations: await translateFromVietnamese(texts) });
      } catch (e: any) {
        console.error('translate failed', e?.message);
        return json({ success: false, message: 'Google Translate đang lỗi, thử lại sau hoặc nhập tay' }, 502);
      }
    }
    if (tenant && path === '/admin/api/services' && req.method === 'POST') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const body = await req.json<{ name: string; price: string; icon: string; description?: string; name_vi?: string; name_en?: string; description_vi?: string; description_en?: string; name_de?: string; description_de?: string }>().catch(() => null);
      if (!body?.name || !body?.price) return json({ success: false, message: 'Thiếu thông tin' }, 400);
      const service = await createService(env, tenant.id, {
        name: body.name, price: body.price, icon: body.icon || '💅', description: body.description,
        name_vi: body.name_vi, name_en: body.name_en, description_vi: body.description_vi, description_en: body.description_en,
        name_de: body.name_de, description_de: body.description_de,
      });
      return json({ success: true, service });
    }
    const svcMatch = path.match(/^\/admin\/api\/services\/([^/]+)$/);
    if (tenant && svcMatch && req.method === 'DELETE') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      await deleteService(env, tenant.id, svcMatch[1]);
      return json({ success: true });
    }
    if (tenant && svcMatch && req.method === 'PUT') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const fields = await req.json<Record<string, any>>().catch(() => ({}));
      await updateService(env, tenant.id, svcMatch[1], fields);
      return json({ success: true });
    }
    if (tenant && path === '/admin/api/gallery' && req.method === 'GET') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const images = await listGalleryImages(env, tenant.id);
      return json({ success: true, images });
    }
    if (tenant && path === '/admin/api/gallery' && req.method === 'POST') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const count = await countGalleryImages(env, tenant.id);
      if (count >= MAX_GALLERY_IMAGES_PER_TENANT) {
        return json({ success: false, message: `Đã đạt tối đa ${MAX_GALLERY_IMAGES_PER_TENANT} ảnh` }, 400);
      }
      const body = await req.json<{ data: string; caption?: string }>().catch(() => null);
      const match = body?.data?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (!match) return json({ success: false, message: 'Ảnh không hợp lệ (chỉ JPEG/PNG/WebP)' }, 400);
      const [, mime, b64] = match;
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      // Client already compresses before upload; this is a hard server-side
      // backstop so a modified client (or bug) can't fill up R2/D1 anyway.
      if (bytes.byteLength > 4 * 1024 * 1024) {
        return json({ success: false, message: 'Ảnh quá lớn (tối đa 4MB)' }, 400);
      }
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const r2Key = `${tenant.id}/${crypto.randomUUID()}.${ext}`;
      await env.GALLERY.put(r2Key, bytes, { httpMetadata: { contentType: mime } });
      const image = await addGalleryImage(env, tenant.id, r2Key, body?.caption?.slice(0, 200) || '');
      return json({ success: true, image });
    }
    const galMatch = path.match(/^\/admin\/api\/gallery\/([^/]+)$/);
    if (tenant && galMatch && req.method === 'DELETE') {
      if (!(await requireTenantAuth(req, env, tenant.id))) return json({ success: false, message: 'Unauthorized' }, 401);
      const image = await getGalleryImage(env, tenant.id, galMatch[1]);
      if (image) {
        await env.GALLERY.delete(image.r2_key);
        await deleteGalleryImage(env, tenant.id, image.id);
      }
      return json({ success: true });
    }

    // ── Public site ──────────────────────────────────────────────────────
    if (tenant && path === '/manifest.json') {
      return new Response(renderManifest(tenant), { headers: { 'Content-Type': 'application/manifest+json' } });
    }
    if (tenant) {
      if (!tenant.active) return html(renderNotFound(), 404);
      const services = await listServices(env, tenant.id);
      const gallery = await listGalleryImages(env, tenant.id);
      return html(renderTenantSite(tenant, services, gallery, await listLegalTexts(env, tenant.id)));
    }

    // A path meant for a tenant (/admin/*, /admin/api/*) that didn't match
    // above — either the host has no tenant, or the tenant is inactive.
    // Never fall through to the demo page for these; that would silently
    // swallow real errors (e.g. return 200 HTML for a failed login POST).
    if (path.startsWith('/admin')) {
      return json({ success: false, message: 'Not found' }, 404);
    }

    // Bare nails.drave.sk (and any other unmatched host) — the original
    // sales/demo page.
    return html(stampLegalDates(demoHtml));
  },
};
