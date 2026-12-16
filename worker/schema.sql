-- Cloudflare D1 schema for Gemini Folders & Trash cloud sync
CREATE TABLE IF NOT EXISTS user_sync (
    user_id TEXT PRIMARY KEY,
    email TEXT,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_sync_updated_at ON user_sync (updated_at);
