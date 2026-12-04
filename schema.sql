-- Rise Up Fitness — Festa Natalina 2026 — álbum colaborativo e missões
-- Execute no banco D1 (riseup-album) antes de liberar o cadastro.
-- Seguro para reexecutar (IF NOT EXISTS).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  whatsapp_normalized TEXT NOT NULL UNIQUE,
  consent_album INTEGER NOT NULL DEFAULT 0 CHECK (consent_album IN (0,1)),
  consent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_participants_created_at ON participants(created_at DESC);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL,
  mission_id TEXT,                      -- NULL = fotografia espontânea
  object_key TEXT NOT NULL UNIQUE,      -- original, preservado sem alteração
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  original_name TEXT,
  preview_key TEXT,                     -- cópia otimizada (JPEG) apenas para visualização
  preview_bytes INTEGER,
  width INTEGER,
  height INTEGER,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_photos_status_created ON photos(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_participant ON photos(participant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_mission ON photos(mission_id, created_at DESC);

-- Limite de tentativas de acesso administrativo (proteção contra força bruta)
CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_key_ts ON login_attempts(key, ts);
