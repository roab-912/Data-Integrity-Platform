import fs from "fs";
import path from "path";
import { keccak256, toUtf8Bytes } from "ethers";
import { config } from "../config";
import type { MerkleTreeLayer, MerkleTreeNode } from "../shared/types";
import type { PoolClient } from "pg";
import { getTimestampForAnchor, type TimestampToken } from "./timestamp.service";

interface AnchorL2Row {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  anchored_at: Date;
}

interface AnchorL1Row {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  anchored_at: Date;
}

interface EntryForProof {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  created_at: Date;
  sequence_number: number;
  leaf_index: number;
  merkle_path: Array<{ hash: string; position: "left" | "right" }>;
}

interface EntryBasic {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  created_at: Date;
  sequence_number: number;
}

interface ItemInfo {
  id: string;
  leaf_index: number;
}

/**
 * Description des algorithmes de hash utilisés.
 * Inclus dans chaque fichier de preuve pour permettre la vérification autonome.
 */
const HASH_ALGORITHM = {
  data_hash: "keccak256(UTF8(deterministicStringify(payload)))",
  deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
  tree_nodes: "keccak256(concat(left_bytes, right_bytes))",
};

function buildTreeVisualization(
  layers: string[][],
  originalSize: number,
  itemsInfo: ItemInfo[],
  leafLabel: string,
): MerkleTreeLayer[] {
  const itemMap = new Map<number, string>();
  for (const item of itemsInfo) {
    itemMap.set(item.leaf_index, item.id);
  }

  return layers.map((layer, level) => {
    let label: string;
    if (level === 0) {
      label = `Feuilles (${leafLabel})`;
    } else if (level === layers.length - 1) {
      label = "Racine (merkle_root)";
    } else {
      label = `Noeuds intermédiaires (niveau ${level})`;
    }

    const nodes: MerkleTreeNode[] = layer.map((hash, index) => {
      const node: MerkleTreeNode = { index, hash };

      if (level === 0) {
        if (index < originalSize) {
          const itemId = itemMap.get(index);
          node.note = itemId ? `${leafLabel} ${itemId}` : "feuille originale";
        } else {
          node.note = `padding (copie de l'index ${originalSize - 1})`;
        }
      } else {
        const prevLayer = level - 1;
        const leftIdx = index * 2;
        const rightIdx = index * 2 + 1;
        node.computation = `keccak256(layer${prevLayer}[${leftIdx}] + layer${prevLayer}[${rightIdx}])`;
      }

      return node;
    });

    return { level, label, nodes };
  });
}

function buildTimestampBlock(token: TimestampToken) {
  return {
    tsa_url: token.tsa_url,
    hash_algorithm: token.hash_algorithm,
    hashed_message: token.hashed_message,
    tsa_timestamp: token.tsa_timestamp,
    token_base64: token.token_base64,
    verification: {
      instructions:
        "1. Décoder le token base64 (format DER TimeStampResp). " +
        "2. Vérifier la signature CMS avec le certificat de la TSA. " +
        "3. Vérifier que hashed_message == SHA-256(merkle_root_bytes). " +
        "4. Vérifier que la date du token correspond à tsa_timestamp.",
    },
  };
}

function writeProofAndHash(
  fileName: string,
  proofFile: unknown,
): { filePath: string; fileHash: string } {
  fs.mkdirSync(config.proofDir, { recursive: true });
  const filePath = path.join(config.proofDir, fileName);
  const content = JSON.stringify(proofFile, null, 2);
  fs.writeFileSync(filePath, content, "utf-8");
  const fileHash = keccak256(toUtf8Bytes(content));
  return { filePath, fileHash };
}

function formatEntry(row: EntryBasic) {
  return {
    entry_id: row.id,
    client_id: row.client_id,
    payload: row.payload,
    data_hash: row.data_hash,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at,
    sequence_number: Number(row.sequence_number),
  };
}

/**
 * Génère le fichier de preuve pour un ancrage L2.
 * Contient toutes les écritures du batch avec leur payload, data_hash et merkle_proof.
 */
export async function generateL2ProofFile(
  anchorId: string,
  treeSize: number,
  paddedSize: number,
  layers: string[][],
  client: PoolClient,
): Promise<{ filePath: string; fileHash: string; proofFileId: string }> {
  const anchorRes = await client.query(
    "SELECT * FROM anchors_l2 WHERE id = $1",
    [anchorId],
  );
  const anchor: AnchorL2Row = anchorRes.rows[0];

  const entriesRes = await client.query(
    `SELECT e.id, e.client_id, e.payload, e.data_hash, e.created_at, e.sequence_number,
            ae.leaf_index, ae.merkle_path
     FROM anchor_l2_entries ae
     JOIN entries e ON e.id = ae.entry_id
     WHERE ae.anchor_id = $1
     ORDER BY ae.leaf_index ASC`,
    [anchorId],
  );

  const itemsInfo: ItemInfo[] = entriesRes.rows.map((row: EntryForProof) => ({
    id: row.id,
    leaf_index: row.leaf_index,
  }));

  const merkleTreeViz = buildTreeVisualization(
    layers,
    treeSize,
    itemsInfo,
    "data_hash",
  );

  // Fetch RFC 3161 timestamp if available
  const tsToken = await getTimestampForAnchor("l2", anchorId);

  const proofFile: Record<string, unknown> = {
    version: tsToken ? "1.1" : "1.0",
    type: "l2_anchor_proof",
    generated_at: new Date().toISOString(),
    hash_algorithm: HASH_ALGORITHM,
    anchor: {
      id: anchor.id,
      chain: anchor.chain,
      tx_hash: anchor.tx_hash,
      merkle_root: anchor.merkle_root,
      anchored_at: anchor.anchored_at.toISOString(),
    },
    rfc3161_timestamp: tsToken ? buildTimestampBlock(tsToken) : null,
    tree: {
      config: {
        hash_function: "keccak-256",
        leaf_encoding: "raw-hash",
        padding_strategy: "duplicate-last",
        sort_leaves: false,
      },
      total_leaves: treeSize,
      padded_size: paddedSize,
    },
    merkle_tree: { layers: merkleTreeViz },
    entries: entriesRes.rows.map((row: EntryForProof) => ({
      leaf_index: row.leaf_index,
      ...formatEntry(row),
      merkle_proof: { siblings: row.merkle_path },
    })),
  };

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `proof_l2_${anchorId}_${timestamp}.json`;
  const { filePath, fileHash } = writeProofAndHash(fileName, proofFile);

  const pfRes = await client.query(
    `INSERT INTO proof_files (anchor_type, anchor_id, file_path, file_hash)
     VALUES ('l2', $1, $2, $3)
     RETURNING id`,
    [anchorId, filePath, fileHash],
  );

  return { filePath, fileHash, proofFileId: pfRes.rows[0].id };
}

/**
 * Génère le fichier de preuve pour un ancrage L1.
 * Contient les ancrages L2 du batch avec leurs merkle_proof vers la racine L1,
 * ainsi que toutes les écritures de chaque ancrage L2 (payload + data_hash)
 * pour permettre une vérification complète de bout en bout.
 */
export async function generateL1ProofFile(
  anchorL1Id: string,
  treeSize: number,
  paddedSize: number,
  layers: string[][],
  l2Anchors: Array<{ id: string; merkle_root: string }>,
  client: PoolClient,
): Promise<{ filePath: string; fileHash: string; proofFileId: string }> {
  const anchorRes = await client.query(
    "SELECT * FROM anchors_l1 WHERE id = $1",
    [anchorL1Id],
  );
  const anchor: AnchorL1Row = anchorRes.rows[0];

  // Fetch L1-L2 link data with merkle paths
  const l1l2Res = await client.query(
    `SELECT al.anchor_l2_id, al.leaf_index, al.merkle_path,
            a2.chain AS l2_chain, a2.tx_hash AS l2_tx_hash,
            a2.merkle_root AS l2_merkle_root, a2.tree_size AS l2_tree_size,
            a2.anchored_at AS l2_anchored_at
     FROM anchor_l1_l2 al
     JOIN anchors_l2 a2 ON a2.id = al.anchor_l2_id
     WHERE al.anchor_l1_id = $1
     ORDER BY al.leaf_index ASC`,
    [anchorL1Id],
  );

  // Fetch all entries for each L2 anchor in this L1 batch
  const l2AnchorIds = l1l2Res.rows.map(
    (row: { anchor_l2_id: string }) => row.anchor_l2_id,
  );

  const entriesRes = await client.query(
    `SELECT e.id, e.client_id, e.payload, e.data_hash, e.created_at, e.sequence_number,
            ae.anchor_id AS l2_anchor_id, ae.leaf_index
     FROM anchor_l2_entries ae
     JOIN entries e ON e.id = ae.entry_id
     WHERE ae.anchor_id = ANY($1)
     ORDER BY ae.anchor_id, ae.leaf_index ASC`,
    [l2AnchorIds],
  );

  // Group entries by L2 anchor ID
  const entriesByL2Anchor = new Map<string, Array<EntryBasic & { leaf_index: number }>>();
  for (const row of entriesRes.rows) {
    const anchorId = row.l2_anchor_id as string;
    if (!entriesByL2Anchor.has(anchorId)) {
      entriesByL2Anchor.set(anchorId, []);
    }
    entriesByL2Anchor.get(anchorId)!.push(row);
  }

  const itemsInfo: ItemInfo[] = l1l2Res.rows.map(
    (row: { anchor_l2_id: string; leaf_index: number }) => ({
      id: row.anchor_l2_id,
      leaf_index: row.leaf_index,
    }),
  );

  const merkleTreeViz = buildTreeVisualization(
    layers,
    treeSize,
    itemsInfo,
    "l2_merkle_root",
  );

  // Fetch RFC 3161 timestamp if available
  const tsToken = await getTimestampForAnchor("l1", anchorL1Id);

  const proofFile: Record<string, unknown> = {
    version: tsToken ? "1.1" : "1.0",
    type: "l1_anchor_proof",
    generated_at: new Date().toISOString(),
    hash_algorithm: HASH_ALGORITHM,
    anchor: {
      id: anchor.id,
      chain: anchor.chain,
      tx_hash: anchor.tx_hash,
      merkle_root: anchor.merkle_root,
      anchored_at: anchor.anchored_at.toISOString(),
    },
    rfc3161_timestamp: tsToken ? buildTimestampBlock(tsToken) : null,
    tree: {
      config: {
        hash_function: "keccak-256",
        leaf_encoding: "raw-hash",
        padding_strategy: "duplicate-last",
        sort_leaves: false,
      },
      total_leaves: treeSize,
      padded_size: paddedSize,
    },
    merkle_tree: { layers: merkleTreeViz },
    l2_anchors: l1l2Res.rows.map(
      (row: {
        anchor_l2_id: string;
        leaf_index: number;
        merkle_path: unknown;
        l2_chain: string;
        l2_tx_hash: string | null;
        l2_merkle_root: string;
        l2_tree_size: number;
        l2_anchored_at: Date;
      }) => ({
        leaf_index: row.leaf_index,
        anchor_l2_id: row.anchor_l2_id,
        chain: row.l2_chain,
        tx_hash: row.l2_tx_hash,
        merkle_root: row.l2_merkle_root,
        tree_size: row.l2_tree_size,
        anchored_at:
          row.l2_anchored_at instanceof Date
            ? row.l2_anchored_at.toISOString()
            : row.l2_anchored_at,
        merkle_proof: { siblings: row.merkle_path },
        entries: (entriesByL2Anchor.get(row.anchor_l2_id) || []).map(
          (e: EntryBasic & { leaf_index: number }) => ({
            leaf_index: e.leaf_index,
            ...formatEntry(e),
          }),
        ),
      }),
    ),
  };

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `proof_l1_${anchorL1Id}_${timestamp}.json`;
  const { filePath, fileHash } = writeProofAndHash(fileName, proofFile);

  const pfRes = await client.query(
    `INSERT INTO proof_files (anchor_type, anchor_id, file_path, file_hash)
     VALUES ('l1', $1, $2, $3)
     RETURNING id`,
    [anchorL1Id, filePath, fileHash],
  );

  return { filePath, fileHash, proofFileId: pfRes.rows[0].id };
}
