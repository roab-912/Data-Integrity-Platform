-- Blockchain transaction queue (ordered per layer)
CREATE TABLE blockchain_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    layer VARCHAR(2) NOT NULL CHECK (layer IN ('l2', 'l1')),
    anchor_id UUID NOT NULL,
    merkle_root CHAR(66) NOT NULL,
    chain VARCHAR(50) NOT NULL,
    chain_id INT,
    contract_address VARCHAR(42) NOT NULL,
    tx_hash VARCHAR(66),
    block_number BIGINT,
    block_timestamp TIMESTAMPTZ,
    gas_used BIGINT,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'submitted', 'confirmed', 'failed')),
    attempts INT NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ
);

CREATE INDEX idx_blockchain_tx_status ON blockchain_transactions(status, created_at);
CREATE INDEX idx_blockchain_tx_anchor ON blockchain_transactions(layer, anchor_id);
