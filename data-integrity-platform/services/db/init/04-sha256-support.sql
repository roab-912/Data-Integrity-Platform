-- P0-2: SHA-256 support — add hash_algorithm column to track which algo was used
ALTER TABLE anchors_l2 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
ALTER TABLE anchors_l1 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
ALTER TABLE proof_files ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
