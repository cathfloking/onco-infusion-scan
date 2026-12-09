CREATE TABLE browser_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX browser_sessions_expiration ON browser_sessions(expires_at);
