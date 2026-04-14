-- Proof jobs table for managing proof generation tasks
CREATE TABLE proof_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    filters JSONB NOT NULL,
    file_path TEXT,
    file_hash CHAR(66),
    file_size_bytes BIGINT,
    entries_count INT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_proof_jobs_client_id ON proof_jobs(client_id, created_at DESC);
CREATE INDEX idx_proof_jobs_status ON proof_jobs(status) WHERE status = 'pending';
