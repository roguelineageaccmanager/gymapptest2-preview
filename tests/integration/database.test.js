import { afterAll, beforeAll, test } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

// Real Postgres in memory, no remote URL or credentials. Provide only the
// platform objects referenced by the migrations. No Auth or push service runs.
const db = new PGlite({extensions:{pgcrypto}});
const sql = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

beforeAll(async () => {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create schema extensions;
    create extension pgcrypto with schema extensions;
    create schema vault;
    grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, banned_until timestamptz);
    create table auth.audit_log_entries(id uuid primary key, payload jsonb);
    create table vault.decrypted_secrets(name text, decrypted_secret text);
    create function auth.uid() returns uuid language sql stable as $$
     select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
  `);
  const dir = 'supabase/migrations';
  for (const name of readdirSync(dir).filter(name=>name.endsWith('.sql')).sort()) {
    // pg_net performs external requests and isn't available in PGlite.
    const migration = sql(dir + '/' + name).replace('create extension if not exists pg_net with schema extensions;', '');
    try { await db.exec(migration); }
    catch (error) { throw new Error('Migration failed in ' + name, {cause:error}); }
  }
}, 60000);

afterAll(() => db.close());

test('database access matches the project allowlist', () => db.exec(sql('supabase/verify-access.sql')));

for (const name of readdirSync('tests/integration').filter(name=>name.endsWith('.sql')).sort()) {
  test(name, async () => {
    try { await db.exec(sql('tests/integration/' + name)); }
    catch (error) {
      await db.exec('rollback');
      throw error;
    }
  });
}
