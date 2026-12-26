CREATE TABLE IF NOT EXISTS duello_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  public_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS duello_invites (
  digest text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  issuer uuid REFERENCES duello_devices(id)
);
CREATE TABLE IF NOT EXISTS duello_nonces (
  nonce uuid PRIMARY KEY,
  used_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS duello_tournaments (
  id text PRIMARY KEY,
  title text NOT NULL,
  entries smallint NOT NULL CHECK(entries BETWEEN 2 AND 256),
  bytes integer NOT NULL CHECK (bytes > 0 AND bytes <= 52428800),
  pack bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON duello_devices,duello_invites,duello_nonces,duello_tournaments FROM PUBLIC;
