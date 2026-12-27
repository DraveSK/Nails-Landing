export interface Env {
  DB: D1Database;
  GALLERY: R2Bucket;
  BACKUPS: R2Bucket;
  SESSION_SECRET: string;
}
