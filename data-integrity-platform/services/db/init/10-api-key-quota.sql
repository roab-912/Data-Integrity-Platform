-- Monthly write quota management for API keys

-- Add configurable monthly write limit to api_keys (NULL = unlimited)
ALTER TABLE api_keys
  ADD COLUMN monthly_write_limit INT NOT NULL DEFAULT 10000;

-- Track write usage per client per month
CREATE TABLE api_key_usage (
  client_id    VARCHAR(255) NOT NULL REFERENCES api_keys(client_id) ON DELETE CASCADE,
  year_month   CHAR(7)      NOT NULL,   -- e.g. '2026-04'
  write_count  INT          NOT NULL DEFAULT 0 CHECK (write_count >= 0),
  PRIMARY KEY (client_id, year_month)
);
