/**
 * StayCool Supabase Database Backup Script
 *
 * Exports all core tables using SUPABASE_SERVICE_ROLE_KEY into a timestamped
 * JSON snapshot under backups/ (gitignored).
 *
 * Usage:
 *   node scripts/backup_db.js
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const TABLES_TO_BACKUP = [
  'users',
  'properties',
  'rooms',
  'bookings',
  'payment_transfers',
  'host_kyc_details',
  'reviews',
  'disputes',
  'verifications',
  'wishlist',
  'messages',
  'notifications',
  'activity_logs',
  'newsletter_subscribers',
  'contact_messages',
];

async function fetchAllRows(supabase, table) {
  const pageSize = 1000;
  let from = 0;
  const allRows = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      return { rows: null, error: error.message };
    }

    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return { rows: allRows, error: null };
}

async function main() {
  loadEnvFile(path.join(process.cwd(), '.env'));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const backupDir = path.join(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(backupDir, `staycool_backup_${timestamp}.json`);

  const snapshot = {
    created_at: new Date().toISOString(),
    supabase_url: supabaseUrl,
    tables: {},
    errors: {},
  };

  console.log(`\n📦 Starting Supabase backup to ${outFile}...\n`);

  for (const table of TABLES_TO_BACKUP) {
    const { rows, error } = await fetchAllRows(supabase, table);
    if (error) {
      console.warn(`⚠️  ${table}: skipped (${error})`);
      snapshot.errors[table] = error;
    } else {
      console.log(`✅ ${table}: ${rows.length} rows`);
      snapshot.tables[table] = rows;
    }
  }

  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`\n🎉 Backup saved: ${outFile}`);
}

main().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
