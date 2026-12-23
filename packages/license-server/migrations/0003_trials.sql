CREATE TABLE trials (
  machine_hash TEXT PRIMARY KEY NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > issued_at)
);

CREATE TABLE trial_redemptions (
  machine_hash TEXT NOT NULL REFERENCES trials(machine_hash),
  campaign_id TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at > issued_at),
  PRIMARY KEY (machine_hash, campaign_id)
);

CREATE INDEX trial_redemptions_latest ON trial_redemptions (machine_hash, expires_at DESC);
