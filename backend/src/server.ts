import { Pool } from 'pg';
import { buildApp } from './app';
import { postgres, supabase } from './supabase';

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

const pool = new Pool({
  connectionString: need('DATABASE_URL'),
  max: 6,
  idleTimeoutMillis: 20000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (error) => console.error('PG pool error:', error.message));

const deps = supabase({
  url: need('SUPABASE_URL'),
  key: need('SUPABASE_ANON_KEY'),
  resetRedirect: need('RESET_REDIRECT_URL'),
});

const app = buildApp({
  ...deps,
  db: postgres(pool),
  origin: need('DASHBOARD_ORIGIN'),
});

app.addHook('onClose', () => pool.end());

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => void app.close());
}

app.listen({ port: Number(process.env.PORT ?? '3000'), host: '0.0.0.0' }).catch(async (error) => {
  console.error(error.message);
  await app.close();
  process.exitCode = 1;
});
