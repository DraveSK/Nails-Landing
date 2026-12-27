// Automatic database backup and restore. The cron trigger writes a gzipped JSON
// snapshot into the PRIVATE `nails-db-backups` R2 bucket (no r2.dev URL, no
// custom domain; only the Super Admin API below reads it). A new file is
// written only when the data differs from the newest backup. The Super Admin
// can download a backup or restore one salon from it.
// Gallery photo files live in their own R2 bucket and are NOT part of a backup.

import type { Env } from './env';

const PREFIX = 'db/';
const RETENTION_DAYS = 60;
// Failed-login counters are throwaway and would make every attempt a "change".
const SKIP_TABLES = ['login_attempts'];
const CHILD_TABLES = ['services', 'gallery_images', 'legal_texts'];
const KEY_PATTERN = /^db\/nails-[0-9T-]+\.json\.gz$/;

type Row = Record<string, string | number | null>;
type Snapshot = { tables: Record<string, Row[]> };

async function snapshot(db: D1Database): Promise<Snapshot> {
  const { results } = await db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE '!_cf!_%' ESCAPE '!' ORDER BY name",
  ).all<{ name: string }>();
  const tables: Snapshot['tables'] = {};
  for (const { name } of results) {
    if (SKIP_TABLES.includes(name)) continue;
    tables[name] = (await db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all<Row>()).results;
  }
  return { tables };
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function listObjects(env: Env): Promise<R2Object[]> {
  const all: R2Object[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.BACKUPS.list({ prefix: PREFIX, cursor });
    all.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return all.sort((a, b) => a.key.localeCompare(b.key)); // timestamped names sort by age
}

/** Returns the new object's key, or null when nothing changed since the last backup. */
export async function runBackup(env: Env, now: Date = new Date()): Promise<string | null> {
  const json = JSON.stringify(await snapshot(env.DB));
  const hash = await sha256(json);

  const existing = await listObjects(env);
  const newest = existing[existing.length - 1];
  if (newest && (await env.BACKUPS.head(newest.key))?.customMetadata?.sha256 === hash) return null;

  const key = `${PREFIX}nails-${now.toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json.gz`;
  const body = await new Response(new Response(json).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  await env.BACKUPS.put(key, body, {
    httpMetadata: { contentType: 'application/gzip' },
    customMetadata: { sha256: hash },
  });

  // Prune old files. The one just written is not in `existing`, so there is
  // always at least one backup left.
  const cutoff = now.getTime() - RETENTION_DAYS * 86_400_000;
  const old = existing.filter(o => o.uploaded.getTime() < cutoff).map(o => o.key);
  if (old.length) await env.BACKUPS.delete(old);
  return key;
}

export async function listBackups(env: Env): Promise<{ key: string; size: number; createdAt: string }[]> {
  return (await listObjects(env)).reverse().map(o => ({ key: o.key, size: o.size, createdAt: o.uploaded.toISOString() }));
}

export async function getBackupObject(env: Env, key: string): Promise<R2ObjectBody | null> {
  return KEY_PATTERN.test(key) ? env.BACKUPS.get(key) : null;
}

async function readSnapshot(env: Env, key: string): Promise<Snapshot | null> {
  const obj = await getBackupObject(env, key);
  if (!obj) return null;
  return new Response(obj.body.pipeThrough(new DecompressionStream('gzip'))).json<Snapshot>();
}

export async function listBackupTenants(env: Env, key: string): Promise<{ id: string; slug: string; brand_name: string }[] | null> {
  const snap = await readSnapshot(env, key);
  if (!snap) return null;
  return (snap.tables.tenants || []).map(t => ({ id: String(t.id), slug: String(t.slug), brand_name: String(t.brand_name) }));
}

function insert(db: D1Database, table: string, row: Row): D1PreparedStatement {
  const cols = Object.keys(row);
  if (![table, ...cols].every(n => /^[a-z_0-9]+$/i.test(n))) throw new Error('Tên cột không hợp lệ trong bản backup');
  return db.prepare(`INSERT INTO "${table}" (${cols.map(c => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
    .bind(...cols.map(c => row[c]));
}

/**
 * Put one salon back to how it was in a backup; other salons are not touched.
 * The current password is kept, so restoring never brings back an old one.
 * A safety backup of the current data is taken first, so this can be undone.
 */
export async function restoreTenant(env: Env, key: string, tenantId: string): Promise<{ services: number; photos: number; missingPhotos: number } | null> {
  const snap = await readSnapshot(env, key);
  const tenant = snap?.tables.tenants?.find(t => t.id === tenantId);
  if (!snap || !tenant) return null;

  await runBackup(env);

  const current = await env.DB.prepare('SELECT admin_password_hash FROM tenants WHERE id = ?').bind(tenantId).first<{ admin_password_hash: string }>();
  const row: Row = current ? { ...tenant, admin_password_hash: current.admin_password_hash } : tenant;

  const rowsOf = (table: string) => (snap.tables[table] || []).filter(r => r.tenant_id === tenantId);
  // A photo deleted since the backup no longer has a file; restoring its row
  // would only show a broken image.
  const photos: Row[] = [];
  for (const p of rowsOf('gallery_images')) {
    if (await env.GALLERY.head(String(p.r2_key))) photos.push(p);
  }

  const statements = [
    ...CHILD_TABLES.map(t => env.DB.prepare(`DELETE FROM "${t}" WHERE tenant_id = ?`).bind(tenantId)),
    env.DB.prepare('DELETE FROM tenants WHERE id = ?').bind(tenantId),
    insert(env.DB, 'tenants', row),
    ...rowsOf('services').map(r => insert(env.DB, 'services', r)),
    ...photos.map(r => insert(env.DB, 'gallery_images', r)),
    ...rowsOf('legal_texts').map(r => insert(env.DB, 'legal_texts', r)),
  ];
  await env.DB.batch(statements); // one transaction: all of it or nothing

  return { services: rowsOf('services').length, photos: photos.length, missingPhotos: rowsOf('gallery_images').length - photos.length };
}
