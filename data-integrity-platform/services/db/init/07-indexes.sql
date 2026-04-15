-- Performance indexes added in Phase 3 optimization audit

-- proof_jobs: accelerate cursor subquery lookup by id alone
-- (idx_proof_jobs_client_id covers (client_id, created_at DESC) but not id alone)
CREATE INDEX idx_proof_jobs_id ON proof_jobs(id);

-- anchors_l2: composite (anchored_at, id) for stable cursor-based pagination
-- Prevents infinite loops when two anchors share the same millisecond timestamp
CREATE INDEX idx_anchors_l2_cursor ON anchors_l2(anchored_at ASC, id ASC);

-- anchors_l1: same composite cursor index
CREATE INDEX idx_anchors_l1_cursor ON anchors_l1(anchored_at ASC, id ASC);

-- entries: composite index for the common filtered-listing query
-- (client_id filter + status filter used together in proof-job worker and list routes)
CREATE INDEX idx_entries_client_status ON entries(client_id, status);
