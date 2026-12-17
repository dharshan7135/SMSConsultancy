const env = require('./config/env');

function hasRealDatabaseUrl() {
  return Boolean(
    env.databaseUrl &&
    !env.databaseUrl.includes('[YOUR-DB-PASSWORD]') &&
    !env.databaseUrl.includes('[PROJECT-REF]')
  );
}

async function start() {
  if (!hasRealDatabaseUrl() && env.supabaseUrl && env.supabaseSecretKey) {
    const supabaseApi = require('./supabase/supabaseApi');
    const { createClient } = require('@supabase/supabase-js');
    const supabase = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from('store_settings').select('id').limit(1);
    if (error) {
      console.error('Failed to connect to Supabase database:', error.message);
      process.exit(1);
    }
    supabaseApi.listen(env.port, () => {
      console.log(`SmartMart Supabase-backed API listening on http://localhost:${env.port} (db: ${env.supabaseUrl})`);
    });
    return;
  }

  const app = require('./app');
  const prisma = require('./config/db');

  try {
    await prisma.$connect();
    app.listen(env.port, () => {
      console.log(`SmartMart API server listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to connect to database:', err);
    process.exit(1);
  }
}

start();
