/*
 * One-time database setup for ConHome.
 * Creates the three databases (autohome, register, enroll_db), all tables,
 * and a few sample ESP32 device IDs you can enroll in the app.
 *
 * Usage:  npm run setup-db      (needs backend/.env with your Postgres login)
 */
require('dotenv').config()
const { Client } = require('pg')

const base = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
}

const MAIN_DB = process.env.DB_NAME || 'autohome'

const schemas = {
  [MAIN_DB]: `
    CREATE TABLE IF NOT EXISTS users (
      user_id        TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      email          TEXT UNIQUE NOT NULL,
      password_hash  TEXT NOT NULL,
      created_at     TIMESTAMPTZ DEFAULT NOW()
    );

    -- sign-up waits here until the email OTP is verified
    CREATE TABLE IF NOT EXISTS pending_users (
      email          TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      password_hash  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_verifications (
      email       TEXT PRIMARY KEY,
      otp_hash    TEXT NOT NULL,
      expires_at  TIMESTAMPTZ NOT NULL,
      attempts    INTEGER DEFAULT 0,
      verified    BOOLEAN DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      email       TEXT PRIMARY KEY,
      otp_hash    TEXT NOT NULL,
      expires_at  TIMESTAMPTZ NOT NULL,
      attempts    INTEGER DEFAULT 0,
      verified    BOOLEAN DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS members (
      member_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      home_owner_id  TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      name           TEXT NOT NULL,
      email          TEXT NOT NULL,
      password_hash  TEXT NOT NULL,
      role           TEXT NOT NULL,
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (home_owner_id, email)
    );

    CREATE TABLE IF NOT EXISTS rooms (
      room_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      room_name  TEXT NOT NULL,
      user_id    TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      icon       TEXT
    );

    CREATE TABLE IF NOT EXISTS appliances (
      appliance_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      appliance_name  TEXT NOT NULL,
      device_id       TEXT,
      gpio_pin        INTEGER,
      room_id         UUID NOT NULL REFERENCES rooms(room_id) ON DELETE CASCADE,
      power           INTEGER DEFAULT 0,
      user_id         TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appliance_status (
      status_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      appliance_id  UUID NOT NULL REFERENCES appliances(appliance_id) ON DELETE CASCADE,
      power_state   BOOLEAN NOT NULL,
      updated_at    TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS automation_rules (
      id         SERIAL PRIMARY KEY,
      user_id    TEXT NOT NULL,
      room_id    UUID REFERENCES rooms(room_id) ON DELETE CASCADE,
      sensor     TEXT NOT NULL,
      condition  TEXT NOT NULL,
      threshold  NUMERIC,
      device_id  UUID REFERENCES appliances(appliance_id) ON DELETE CASCADE,
      action     TEXT NOT NULL,
      enabled    BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS home_settings (
      setting_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id     TEXT NOT NULL UNIQUE,
      home_name   TEXT DEFAULT 'My Home'
    );

    CREATE TABLE IF NOT EXISTS notifications (
      alert_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id     TEXT NOT NULL,
      title       TEXT,
      message     TEXT,
      type        TEXT,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );

    -- readings sent by the ESP32 devices
    CREATE TABLE IF NOT EXISTS energy_logs (
      id          SERIAL PRIMARY KEY,
      device_id   TEXT NOT NULL,
      current     NUMERIC,
      power       NUMERIC,
      energy_kwh  NUMERIC,
      cost        NUMERIC,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    );
  `,

  // list of valid ESP32 devices (the "registry")
  register: `
    CREATE TABLE IF NOT EXISTS register_table (
      device_id    TEXT PRIMARY KEY,
      is_enrolled  BOOLEAN DEFAULT FALSE
    );
    INSERT INTO register_table (device_id) VALUES
      ('ESP32_DEMO_001'), ('ESP32_DEMO_002'), ('ESP32_DEMO_003')
    ON CONFLICT DO NOTHING;
  `,

  // which user owns which device
  enroll_db: `
    CREATE TABLE IF NOT EXISTS enroll_table (
      device_id    TEXT PRIMARY KEY,
      user_id      TEXT NOT NULL,
      enrolled_at  TIMESTAMPTZ DEFAULT NOW()
    );
  `,
}

async function main() {
  if (!base.user || !base.password) {
    console.error('Missing DB_USER / DB_PASSWORD. Copy backend/.env.example to backend/.env and fill it in.')
    process.exit(1)
  }

  const admin = new Client({ ...base, database: 'postgres' })
  await admin.connect()
  for (const db of Object.keys(schemas)) {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [db])
    if (exists.rows.length === 0) {
      await admin.query(`CREATE DATABASE "${db}"`)
      console.log(`Created database: ${db}`)
    } else {
      console.log(`Database already exists: ${db}`)
    }
  }
  await admin.end()

  for (const [db, sql] of Object.entries(schemas)) {
    const client = new Client({ ...base, database: db })
    await client.connect()
    await client.query(sql)
    await client.end()
    console.log(`Tables ready in: ${db}`)
  }
  console.log('\nDatabase setup complete. Sample device IDs: ESP32_DEMO_001, ESP32_DEMO_002, ESP32_DEMO_003')
}

main().catch(err => {
  console.error('Setup failed:', err.message)
  process.exit(1)
})
