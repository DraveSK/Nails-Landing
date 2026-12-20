// Quên mật khẩu Super Admin: tạo mật khẩu mới và ghi thẳng vào D1.
// Chỉ người có quyền wrangler trên tài khoản Cloudflare mới chạy được.
//   npm run reset-super-admin            (database thật)
//   npm run reset-super-admin -- --local (database thử trên máy)
import { execFileSync } from 'node:child_process';
import { webcrypto as crypto } from 'node:crypto';

const target = process.argv.includes('--local') ? '--local' : '--remote';
const hex = (buf) => Buffer.from(buf).toString('hex');

const password = Buffer.from(crypto.getRandomValues(new Uint8Array(12))).toString('base64url');
// Cùng định dạng với src/auth.ts#hashPassword ("salt_hex:hash_hex").
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
const hash = `${hex(salt)}:${hex(bits)}`;

const sql = `INSERT INTO super_admin (id, password_hash) VALUES (1, '${hash}') `
  + `ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash; `
  + `DELETE FROM login_attempts WHERE key LIKE 'super:%';`;

execFileSync('npx', ['wrangler', 'd1', 'execute', 'nails-landing-db', target, '--command', sql], { stdio: 'inherit' });

console.log(`\nMật khẩu Super Admin mới (${target.slice(2)}): ${password}`);
console.log('Đăng nhập tại https://nails.drave.sk/super-admin rồi đổi mật khẩu nếu muốn.');
