-- Esquema Cloudflare D1 (SQLite en el borde)
-- Incluye: Versiones OTA, Usuarios, Empresas (Multi-tenant), Roles, Invitaciones y Delta Sync

CREATE TABLE IF NOT EXISTS ota_releases (
  channel TEXT PRIMARY KEY,
  latest_version TEXT NOT NULL,
  min_native_version TEXT NOT NULL DEFAULT '1.0.0',
  severity TEXT NOT NULL DEFAULT 'patch',
  release_date TEXT NOT NULL,
  bundle_size_kb INTEGER NOT NULL DEFAULT 45,
  bundle_url TEXT,
  sha256 TEXT,
  notes_json TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO ota_releases (
  channel, latest_version, min_native_version, severity, release_date, bundle_size_kb, notes_json, updated_at
) VALUES
  ('v1-classic', '1.1.0', '1.0.0', 'patch', '2026-11-30', 18, '["Corrección de borrado seguro de facturas","Optimización de ahorro de datos"]', 1796040000000),
  ('v2-stable', '2.0.0', '1.0.0', 'major', '2026-11-30', 65, '["Nuevo Panel de Control con gráficos","Punto de Venta (POS) y Cuentas por Cobrar","Comprobantes opcionales para WhatsApp"]', 1796040000000);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_user_id TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'pro',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL, -- 'owner' | 'seller' | 'viewer'
  created_at INTEGER NOT NULL,
  UNIQUE (business_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships (user_id);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  role TEXT NOT NULL, -- 'seller' | 'viewer'
  created_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by TEXT
);

CREATE TABLE IF NOT EXISTS sync_records (
  tenant_id TEXT NOT NULL, -- business_id
  entity_type TEXT NOT NULL, -- 'product' | 'expense' | 'transaction' | 'sale' | 'customer' | 'cash_closing'
  record_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, entity_type, record_id)
);

CREATE INDEX IF NOT EXISTS idx_sync_tenant_updated
  ON sync_records (tenant_id, updated_at);
