-- Rise Up Fitness — Álbum colaborativo
-- Execute este arquivo no banco D1 remoto antes de liberar o cadastro.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  whatsapp_normalized TEXT NOT NULL,
  consent_album INTEGER NOT NULL DEFAULT 0 CHECK (consent_album IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_participants_created_at
  ON participants(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_participants_whatsapp
  ON participants(whatsapp_normalized);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  original_name TEXT,
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('published','hidden')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (participant_id) REFERENCES participants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_photos_status_created
  ON photos(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_participant
  ON photos(participant_id, created_at DESC);
