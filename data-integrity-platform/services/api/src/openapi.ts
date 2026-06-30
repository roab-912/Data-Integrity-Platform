import { OpenAPIV3 } from "./types/openapi";

// ── Shared reusable schemas ──────────────────────────────────

const entrySchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["id", "client_id", "payload", "data_hash", "sequence_number", "created_at", "status"],
  properties: {
    id: { type: "string", format: "uuid", description: "Identifiant unique de l'ecriture (UUID v4, genere automatiquement)." },
    client_id: { type: "string", description: "Identifiant du client ayant soumis l'ecriture. Utilise pour filtrer et regrouper les ecritures.", example: "acme-corp" },
    payload: { type: "object", description: "Donnees JSON arbitraires soumises par le client. Ce contenu est hashe en keccak-256 ou sha-256 (configurable) pour produire data_hash.", example: { document: "facture-001", amount: 1500 } },
    data_hash: { type: "string", description: "Hash de l'entry_id concatene au payload (stringify deterministe avec tri des cles). Algorithme configurable : keccak-256 (defaut) ou sha-256. Format : 0x suivi de 64 caracteres hexadecimaux.", example: "0xabc123def456789abc123def456789abc123def456789abc123def456789abcdef" },
    sequence_number: { type: "integer", description: "Numero de sequence global, auto-incremente. Usage interne : pagination par curseur et ordre d'insertion. Ne pas afficher au client (revele le volume global).", example: 1 },
    client_sequence_number: { type: "integer", description: "Numero d'ecriture propre au client (1, 2, 3...). C'est le numero a afficher a l'utilisateur ; il ne revele pas l'activite des autres clients.", example: 1 },
    created_at: { type: "string", format: "date-time", description: "Date et heure de creation de l'ecriture (ISO 8601, UTC)." },
    first_anchor_l2_id: { type: "string", format: "uuid", nullable: true, description: "ID du premier ancrage L2 ayant inclus cette ecriture. null si pas encore ancree." },
    latest_anchor_l2_id: { type: "string", format: "uuid", nullable: true, description: "ID du dernier ancrage L2 ayant inclus cette ecriture. null si pas encore ancree." },
    status: {
      type: "string",
      enum: ["pending", "anchored_l2", "anchored_l1"],
      description: "Statut de l'ecriture dans le cycle d'ancrage : pending = en attente, anchored_l2 = ancree en L2 (horaire), anchored_l1 = ancree en L1 Ethereum (journalier).",
      example: "pending",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description: "Tags libres associes a l'ecriture pour classification (ex: administratif, financier). Immutables apres creation.",
      example: ["financier", "urgent"],
    },
  },
};

const anchorL2Schema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["id", "chain", "merkle_root", "tree_size", "tree_config", "anchored_at", "status"],
  properties: {
    id: { type: "string", format: "uuid", description: "Identifiant unique de l'ancrage L2 (UUID v4)." },
    chain: { type: "string", description: "Nom de la blockchain L2 utilisee pour cet ancrage.", example: "local" },
    tx_hash: { type: "string", nullable: true, description: "Hash de la transaction blockchain. null tant que l'ecriture on-chain n'est pas effectuee.", example: "0x..." },
    merkle_root: { type: "string", description: "Racine de l'arbre de Merkle L2, calculee a partir des data_hash des ecritures du batch. Format : 0x + 64 hex.", example: "0xabc...def" },
    tree_size: { type: "integer", description: "Nombre d'ecritures originales (feuilles) dans l'arbre de Merkle, avant padding.", example: 5 },
    tree_config: {
      type: "object",
      description: "Configuration de l'arbre de Merkle : fonction de hash, encodage des feuilles, strategie de padding.",
      properties: {
        hashFunction: { type: "string", enum: ["keccak-256", "sha-256"], description: "Algorithme de hash utilise.", example: "keccak-256" },
        leafEncoding: { type: "string", description: "Encodage des feuilles.", example: "raw-hash" },
        paddingStrategy: { type: "string", description: "Strategie de padding pour arrondir a une puissance de 2.", example: "duplicate-last" },
        sortLeaves: { type: "boolean", description: "Indique si les feuilles sont triees avant construction.", example: false },
        treeSize: { type: "integer", description: "Nombre de feuilles originales.", example: 5 },
        paddedSize: { type: "integer", description: "Taille apres padding (puissance de 2).", example: 8 },
      },
    },
    anchored_at: { type: "string", format: "date-time", description: "Date et heure de l'ancrage (ISO 8601, UTC)." },
    status: {
      type: "string",
      enum: ["pending", "confirmed", "failed"],
      description: "Statut de l'ancrage : pending = en attente de confirmation blockchain, confirmed = confirme, failed = echec.",
    },
    l1_anchor_id: { type: "string", format: "uuid", nullable: true, description: "ID de l'ancrage L1 qui inclut cet ancrage L2. null si pas encore ancre en L1." },
    entries_count: { type: "integer", description: "Nombre d'ecritures incluses dans cet ancrage L2.", example: 5 },
    hash_algorithm: { type: "string", enum: ["keccak-256", "sha-256"], description: "Algorithme de hash utilise pour cet ancrage.", example: "keccak-256" },
  },
};

const anchorL1Schema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["id", "chain", "merkle_root", "tree_size", "tree_config", "anchored_at", "status"],
  properties: {
    id: { type: "string", format: "uuid", description: "Identifiant unique de l'ancrage L1 (UUID v4)." },
    chain: { type: "string", description: "Nom de la blockchain L1 utilisee (ex: ethereum).", example: "ethereum" },
    tx_hash: { type: "string", nullable: true, description: "Hash de la transaction Ethereum. null tant que l'ecriture on-chain n'est pas effectuee.", example: "0x..." },
    merkle_root: { type: "string", description: "Racine de l'arbre de Merkle L1, calculee a partir des merkle_root des ancrages L2 du batch. Format : 0x + 64 hex.", example: "0xabc...def" },
    tree_size: { type: "integer", description: "Nombre d'ancrages L2 originaux (feuilles) dans l'arbre de Merkle L1, avant padding.", example: 3 },
    tree_config: {
      type: "object",
      description: "Configuration de l'arbre de Merkle L1.",
      properties: {
        hashFunction: { type: "string", enum: ["keccak-256", "sha-256"], description: "Algorithme de hash utilise.", example: "keccak-256" },
        leafEncoding: { type: "string", example: "raw-hash" },
        paddingStrategy: { type: "string", example: "duplicate-last" },
        sortLeaves: { type: "boolean", example: false },
        treeSize: { type: "integer", example: 3 },
        paddedSize: { type: "integer", example: 4 },
      },
    },
    anchored_at: { type: "string", format: "date-time", description: "Date et heure de l'ancrage L1 (ISO 8601, UTC)." },
    status: {
      type: "string",
      enum: ["pending", "confirmed", "failed"],
      description: "Statut de l'ancrage L1 : pending = en attente de confirmation blockchain, confirmed = confirme, failed = echec.",
    },
    l2_anchors_count: { type: "integer", description: "Nombre d'ancrages L2 inclus dans cet ancrage L1.", example: 3 },
    hash_algorithm: { type: "string", enum: ["keccak-256", "sha-256"], description: "Algorithme de hash utilise pour cet ancrage.", example: "keccak-256" },
  },
};

const errorResponse: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["error"],
  properties: {
    error: { type: "string", description: "Message d'erreur decrivant le probleme." },
  },
};

const siblingSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["hash", "position"],
  properties: {
    hash: { type: "string", description: "Hash du noeud frere dans l'arbre de Merkle. Format : 0x + 64 hex.", example: "0xabc...def" },
    position: { type: "string", enum: ["left", "right"], description: "Position du frere par rapport au noeud courant. 'left' = le frere est a gauche, 'right' = le frere est a droite." },
  },
};

const anchorInfoSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["id", "chain", "merkle_root", "anchored_at"],
  properties: {
    id: { type: "string", format: "uuid", description: "Identifiant unique de l'ancrage." },
    chain: { type: "string", description: "Nom de la blockchain utilisee." },
    tx_hash: { type: "string", nullable: true, description: "Hash de la transaction blockchain. null si pas encore ecrit on-chain." },
    merkle_root: { type: "string", description: "Racine de l'arbre de Merkle." },
    anchored_at: { type: "string", format: "date-time", description: "Date et heure de l'ancrage." },
  },
};

const treeInfoSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["config", "total_leaves", "padded_size"],
  properties: {
    config: {
      type: "object",
      required: ["hash_function", "leaf_encoding", "padding_strategy", "sort_leaves"],
      description: "Parametres de l'arbre de Merkle utilises pour la construction et la verification.",
      properties: {
        hash_function: { type: "string", description: "Algorithme de hash.", example: "keccak-256" },
        leaf_encoding: { type: "string", description: "Encodage des feuilles.", example: "raw-hash" },
        padding_strategy: { type: "string", description: "Strategie de remplissage.", example: "duplicate-last" },
        sort_leaves: { type: "boolean", description: "Tri des feuilles avant construction.", example: false },
      },
    },
    total_leaves: { type: "integer", description: "Nombre de feuilles originales (avant padding).", example: 5 },
    padded_size: { type: "integer", description: "Taille totale apres padding (puissance de 2).", example: 8 },
  },
};

const verificationStepSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["step", "current_hash", "sibling_hash", "sibling_position", "computation", "result"],
  properties: {
    step: { type: "integer", description: "Numero de l'etape de verification (commence a 0).", example: 0 },
    current_hash: { type: "string", description: "Hash courant avant cette etape." },
    sibling_hash: { type: "string", description: "Hash du noeud frere utilise a cette etape." },
    sibling_position: { type: "string", enum: ["left", "right"], description: "Position du frere." },
    computation: { type: "string", description: "Expression de calcul : hash(left + right), avec l'algorithme configure (keccak-256 ou sha-256).", example: "keccak256(0xabc... + 0xdef...)" },
    result: { type: "string", description: "Hash resultant de cette etape." },
  },
};

const paginationParams: OpenAPIV3.ParameterObject[] = [
  {
    name: "limit",
    in: "query",
    schema: { type: "integer", minimum: 1, maximum: 200, default: 50 },
    description: "Nombre maximum de resultats a retourner (entre 1 et 200, defaut: 50).",
  },
  {
    name: "cursor",
    in: "query",
    schema: { type: "string" },
    description: "Curseur de pagination : valeur de anchored_at du dernier element de la page precedente. Retourne par next_cursor.",
  },
];

const anchoredResponseSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  properties: {
    data: {
      type: "object",
      required: ["anchored"],
      properties: {
        anchored: { type: "boolean", description: "true si un ancrage a ete effectue, false si aucune donnee a ancrer." },
        anchor: {
          type: "object",
          description: "Details de l'ancrage cree (present uniquement si anchored=true).",
          properties: {
            id: { type: "string", format: "uuid", description: "ID de l'ancrage cree." },
            chain: { type: "string", description: "Blockchain utilisee." },
            merkle_root: { type: "string", description: "Racine Merkle calculee." },
            tree_size: { type: "integer", description: "Nombre de feuilles." },
            entries_count: { type: "integer", description: "Nombre d'ecritures ancrees (L2) ou d'ancrages L2 inclus (L1)." },
            anchored_at: { type: "string", format: "date-time" },
            status: { type: "string", enum: ["pending", "confirmed", "failed"] },
          },
        },
        proof_file: {
          type: "object",
          description: "Informations sur le fichier de preuve genere.",
          properties: {
            id: { type: "string", format: "uuid", description: "ID du fichier de preuve en base." },
            file_path: { type: "string", description: "Chemin du fichier sur le systeme de fichiers." },
            file_hash: { type: "string", description: "Hash (keccak-256 ou sha-256) du contenu du fichier, pour verification d'integrite." },
          },
        },
        message: { type: "string", description: "Message informatif (present si anchored=false)." },
      },
    },
  },
};

// ── Verify request/response schemas ──────────────────────────

const verifyRequestSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  description:
    "Fichier de preuve JSON a verifier. Quatre formats supportes :\n\n" +
    "- **single_entry_proof** : preuve individuelle (L2 + L1 optionnel).\n" +
    "- **l2_anchor_proof** : batch d'ecritures d'un ancrage L2.\n" +
    "- **l1_anchor_proof** : batch d'ancrages L2 d'un ancrage L1.\n" +
    "- **Client proofs batch** : format `{ client_id, total, proofs }` retourne par `/entries/proofs/by-client/:client_id` (pas de champ `type`).",
  properties: {
    type: {
      type: "string",
      enum: ["single_entry_proof", "l2_anchor_proof", "l1_anchor_proof"],
      description: "Type de preuve (requis sauf pour le format client_proofs_batch). Determine la structure attendue et la methode de verification.",
    },
    client_id: {
      type: "string",
      description: "(client_proofs_batch) Identifiant du client. Present a la place de `type` pour le format batch client.",
    },
    total: {
      type: "integer",
      description: "(client_proofs_batch) Nombre total de preuves dans le batch.",
    },
    proofs: {
      type: "array",
      description: "(client_proofs_batch) List of individual client_proof entries to verify.",
      items: { type: "object" },
    },
    l2: {
      type: "object",
      description: "(single_entry_proof) Section L2 : ancrage et preuve Merkle de l'ecriture vers la racine L2.",
      properties: {
        anchor: anchorInfoSchema,
        merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
        verification_steps: { type: "array", description: "Etapes de verification L2 (verifiees si presentes).", items: verificationStepSchema },
      },
    },
    l1: {
      type: "object",
      nullable: true,
      description: "(single_entry_proof) Section L1 optionnelle : preuve Merkle de la racine L2 vers la racine L1.",
      properties: {
        anchor: anchorInfoSchema,
        l2_merkle_root: { type: "string", description: "Racine Merkle L2 utilisee comme feuille dans l'arbre L1." },
        merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
        verification_steps: { type: "array", description: "Etapes de verification L1 (verifiees si presentes).", items: verificationStepSchema },
      },
    },
    verification: {
      type: "object",
      description: "(single_entry_proof) Bloc de verification : les valeurs expected_l2_root et expected_l1_root sont verifiees contre les racines des anchors.",
      properties: {
        instructions: { type: "string" },
        expected_l2_root: { type: "string", description: "Doit correspondre a l2.anchor.merkle_root." },
        expected_l1_root: { type: "string", nullable: true, description: "Doit correspondre a l1.anchor.merkle_root si L1 present." },
      },
    },
    entry: {
      type: "object",
      description: "(single_entry_proof) Donnees de l'ecriture a verifier.",
      properties: {
        entry_id: { type: "string", format: "uuid" },
        payload: { type: "object", description: "Payload original dont le hash sera recalcule (avec l'entry_id comme nonce)." },
        data_hash: { type: "string", description: "Hash attendu du payload." },
        leaf_index: { type: "integer" },
      },
    },
    anchor: {
      ...anchorInfoSchema,
      description: "(l2_anchor_proof / l1_anchor_proof) Informations de l'ancrage a verifier.",
    },
    entries: {
      type: "array",
      description: "(l2_anchor_proof) Liste des ecritures avec leurs preuves Merkle.",
      items: {
        type: "object",
        properties: {
          entry_id: { type: "string", format: "uuid" },
          payload: { type: "object" },
          data_hash: { type: "string" },
          leaf_index: { type: "integer" },
          merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
        },
      },
    },
    l2_anchors: {
      type: "array",
      description: "(l1_anchor_proof) Liste des ancrages L2 avec leurs preuves Merkle vers la racine L1. Chaque ancrage L2 contient ses ecritures pour verification complete de la chaine.",
      items: {
        type: "object",
        properties: {
          anchor_l2_id: { type: "string", format: "uuid" },
          merkle_root: { type: "string", description: "Racine Merkle de l'ancrage L2 (utilisee comme feuille L1)." },
          tree_size: { type: "integer", description: "Nombre d'ecritures dans l'ancrage L2." },
          leaf_index: { type: "integer" },
          merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
          entries: {
            type: "array",
            description: "Ecritures de l'ancrage L2, pour reconstruire l'arbre L2 et verifier les data_hash.",
            items: {
              type: "object",
              properties: {
                leaf_index: { type: "integer" },
                entry_id: { type: "string", format: "uuid" },
                payload: { type: "object" },
                data_hash: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
};

const blockchainVerificationSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  nullable: true,
  description: "Resultat de la verification on-chain. null si le service d'ancrage est indisponible.",
  properties: {
    verified: { type: "boolean", description: "true si la racine a ete trouvee on-chain." },
    chain: { type: "string", description: "Nom de la blockchain.", example: "local" },
    chain_id: { type: "integer", nullable: true, description: "ID de la chaine." },
    contract_address: { type: "string", description: "Adresse du smart contract." },
    on_chain_timestamp: { type: "integer", description: "Timestamp Unix de l'enregistrement on-chain.", example: 1700000000 },
    error: { type: "string", description: "Message d'erreur si la verification a echoue." },
  },
};

const integrityErrorSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["level", "message", "details"],
  properties: {
    level: { type: "string", enum: ["entry", "l2", "l1", "blockchain"], description: "Niveau de l'erreur detectee." },
    message: { type: "string", description: "Message d'erreur detaille en francais." },
    details: { type: "object", additionalProperties: true, description: "Details specifiques a l'erreur (champs variables selon le type)." },
  },
};

const verifyResponseSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  properties: {
    data: {
      type: "object",
      required: ["valid", "entries_verified", "l2_verified", "l1_verified", "l2_blockchain", "l1_blockchain", "integrity_errors"],
      properties: {
        valid: { type: "boolean", description: "true si toutes les verifications cryptographiques sont passees." },
        entries_verified: { type: "integer", description: "Nombre d'ecritures verifiees." },
        l2_verified: { type: "boolean", description: "true si la chaine de preuve L2 est valide." },
        l1_verified: { type: "boolean", nullable: true, description: "true si la chaine L1 est valide. null si pas de preuve L1 presente." },
        l2_blockchain: blockchainVerificationSchema,
        l1_blockchain: blockchainVerificationSchema,
        integrity_errors: { type: "array", items: integrityErrorSchema, description: "Liste des erreurs d'integrite detectees. Vide si valid=true." },
      },
    },
  },
};

// ── Proof file response schemas ──────────────────────────────

const l2ProofFileSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["version", "type", "generated_at", "anchor", "tree", "merkle_tree", "entries"],
  description: "Fichier de preuve L2 contenant toutes les ecritures du batch avec leurs preuves Merkle.",
  properties: {
    version: { type: "string", description: "Version du format de preuve.", example: "1.0" },
    type: { type: "string", enum: ["l2_anchor_proof"], description: "Type de fichier de preuve." },
    generated_at: { type: "string", format: "date-time", description: "Date de generation du fichier." },
    anchor: anchorInfoSchema,
    tree: treeInfoSchema,
    merkle_tree: {
      type: "object",
      description: "Visualisation complete de l'arbre de Merkle, couche par couche.",
      properties: {
        layers: {
          type: "array",
          description: "Couches de l'arbre, du niveau 0 (feuilles) au dernier (racine).",
          items: {
            type: "object",
            properties: {
              level: { type: "integer", description: "Niveau dans l'arbre (0 = feuilles)." },
              label: { type: "string", description: "Description du niveau." },
              nodes: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    index: { type: "integer" },
                    hash: { type: "string" },
                    note: { type: "string", description: "Annotation (ID de l'ecriture ou padding)." },
                    computation: { type: "string", description: "Formule de calcul du hash." },
                  },
                },
              },
            },
          },
        },
      },
    },
    entries: {
      type: "array",
      description: "Ecritures incluses dans cet ancrage avec leurs preuves Merkle individuelles.",
      items: {
        type: "object",
        required: ["leaf_index", "entry_id", "client_id", "payload", "data_hash", "created_at", "sequence_number", "merkle_proof"],
        properties: {
          leaf_index: { type: "integer", description: "Position de l'ecriture dans l'arbre (index de feuille)." },
          entry_id: { type: "string", format: "uuid", description: "ID de l'ecriture." },
          client_id: { type: "string", description: "ID du client." },
          payload: { type: "object", description: "Payload original." },
          data_hash: { type: "string", description: "Hash (keccak-256 ou sha-256) du payload." },
          created_at: { type: "string", format: "date-time" },
          sequence_number: { type: "integer" },
          merkle_proof: {
            type: "object",
            description: "Preuve Merkle : liste des noeuds freres pour remonter jusqu'a la racine.",
            properties: { siblings: { type: "array", items: siblingSchema } },
          },
        },
      },
    },
  },
};

const l1ProofFileSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["version", "type", "generated_at", "anchor", "tree", "merkle_tree", "l2_anchors"],
  description: "Fichier de preuve L1 contenant tous les ancrages L2 du batch avec leurs preuves Merkle vers la racine L1.",
  properties: {
    version: { type: "string", example: "1.0" },
    type: { type: "string", enum: ["l1_anchor_proof"] },
    generated_at: { type: "string", format: "date-time" },
    anchor: anchorInfoSchema,
    tree: treeInfoSchema,
    merkle_tree: {
      type: "object",
      properties: {
        layers: {
          type: "array",
          items: {
            type: "object",
            properties: {
              level: { type: "integer" },
              label: { type: "string" },
              nodes: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, hash: { type: "string" }, note: { type: "string" }, computation: { type: "string" } } } },
            },
          },
        },
      },
    },
    l2_anchors: {
      type: "array",
      description: "Ancrages L2 inclus dans cet ancrage L1 avec leurs preuves Merkle.",
      items: {
        type: "object",
        required: ["leaf_index", "anchor_l2_id", "chain", "merkle_root", "tree_size", "anchored_at", "merkle_proof"],
        properties: {
          leaf_index: { type: "integer", description: "Position de l'ancrage L2 dans l'arbre L1." },
          anchor_l2_id: { type: "string", format: "uuid", description: "ID de l'ancrage L2." },
          chain: { type: "string", description: "Blockchain L2 utilisee." },
          tx_hash: { type: "string", nullable: true },
          merkle_root: { type: "string", description: "Racine Merkle L2, utilisee comme feuille dans l'arbre L1." },
          tree_size: { type: "integer", description: "Nombre d'ecritures dans l'ancrage L2." },
          anchored_at: { type: "string", format: "date-time" },
          merkle_proof: {
            type: "object",
            description: "Preuve Merkle de cet ancrage L2 vers la racine L1.",
            properties: { siblings: { type: "array", items: siblingSchema } },
          },
        },
      },
    },
  },
};

// ── Single entry proof response ──────────────────────────────

const rfc3161TimestampSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  nullable: true,
  description: "Horodatage RFC 3161 (TSA) de l'ancrage. Present si un serveur TSA est configure.",
  properties: {
    tsa_url: { type: "string", description: "URL du serveur TSA utilise.", example: "http://timestamp.example.com" },
    hash_algorithm: { type: "string", description: "Algorithme de hash utilise pour le message.", example: "SHA-256" },
    hashed_message: { type: "string", description: "Hash SHA-256 du merkle_root, soumis au TSA." },
    tsa_timestamp: { type: "string", format: "date-time", description: "Date et heure certifiee par le TSA." },
    token_base64: { type: "string", description: "Token TSA (TimeStampResp DER) encode en base64." },
    verification: {
      type: "object",
      properties: {
        instructions: { type: "string", description: "Instructions pour verifier le token TSA." },
      },
    },
  },
};

const hashAlgorithmSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  description: "Description des algorithmes de hash utilises pour le calcul du data_hash et la construction de l'arbre. Algorithme configurable : keccak-256 (defaut) ou sha-256.",
  properties: {
    data_hash: { type: "string", description: "Formule de calcul du hash des donnees (keccak-256 ou sha-256 selon configuration). L'entry_id sert de nonce pour garantir l'unicite.", example: "keccak256(UTF8(entry_id + deterministicStringify(payload)))" },
    deterministicStringify: { type: "string", description: "Methode de serialisation deterministe.", example: "JSON.stringify with recursive alphabetical key sorting" },
    tree_nodes: { type: "string", description: "Formule de calcul des noeuds de l'arbre (keccak-256 ou sha-256 selon configuration).", example: "keccak256(concat(left_bytes, right_bytes))" },
  },
};

const singleEntryProofSchema: OpenAPIV3.SchemaObject = {
  type: "object",
  required: ["version", "type", "generated_at", "hash_algorithm", "l2", "entry", "verification"],
  description: "Preuve individuelle complete : chaine L2 (obligatoire) + chaine L1 (si ancree). Version 1.0 sans horodatage TSA, 1.1 avec.",
  properties: {
    version: { type: "string", description: "Version du format : 1.0 (sans TSA) ou 1.1 (avec TSA).", example: "1.0" },
    type: { type: "string", enum: ["single_entry_proof"] },
    generated_at: { type: "string", format: "date-time" },
    hash_algorithm: hashAlgorithmSchema,
    l2: {
      type: "object",
      required: ["anchor", "tree", "merkle_proof", "verification_steps"],
      description: "Preuve L2 : prouve que l'ecriture est incluse dans un ancrage L2.",
      properties: {
        anchor: anchorInfoSchema,
        rfc3161_timestamp: rfc3161TimestampSchema,
        tree: treeInfoSchema,
        merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
        verification_steps: { type: "array", description: "Etapes de verification L2, du data_hash a la merkle_root.", items: verificationStepSchema },
      },
    },
    l1: {
      type: "object",
      nullable: true,
      description: "Preuve L1 (present uniquement si status=anchored_l1) : prouve que la racine L2 est incluse dans un ancrage L1 Ethereum.",
      properties: {
        anchor: anchorInfoSchema,
        rfc3161_timestamp: rfc3161TimestampSchema,
        tree: treeInfoSchema,
        l2_merkle_root: { type: "string", description: "Racine Merkle L2, utilisee comme feuille dans l'arbre L1. Doit correspondre a l2.anchor.merkle_root." },
        leaf_index: { type: "integer", description: "Position de la racine L2 dans l'arbre L1." },
        merkle_proof: { type: "object", properties: { siblings: { type: "array", items: siblingSchema } } },
        verification_steps: { type: "array", description: "Etapes de verification L1, de la merkle_root L2 a la merkle_root L1.", items: verificationStepSchema },
      },
    },
    entry: {
      type: "object",
      required: ["leaf_index", "entry_id", "client_id", "tags", "payload", "data_hash", "created_at", "sequence_number"],
      description: "Donnees de l'ecriture concernee.",
      properties: {
        leaf_index: { type: "integer", description: "Position dans l'arbre L2." },
        entry_id: { type: "string", format: "uuid" },
        client_id: { type: "string" },
        tags: { type: "array", items: { type: "string" }, description: "Tags associes a l'ecriture." },
        payload: { type: "object", description: "Payload original. Recalculer hash(entry_id + deterministicStringify(payload)) avec l'algorithme indique dans hash_algorithm doit donner data_hash." },
        data_hash: { type: "string" },
        created_at: { type: "string", format: "date-time" },
        sequence_number: { type: "integer" },
      },
    },
    verification: {
      type: "object",
      required: ["instructions", "expected_l2_root"],
      description: "Instructions et valeurs attendues pour la verification manuelle.",
      properties: {
        instructions: { type: "string", description: "Guide etape par etape pour verifier la preuve." },
        expected_l2_root: { type: "string", description: "Racine L2 attendue apres remontee de l'arbre." },
        expected_l1_root: { type: "string", nullable: true, description: "Racine L1 attendue (null si pas ancree L1)." },
      },
    },
  },
};

// ── OpenAPI Document ─────────────────────────────────────────

export const openApiDocument: OpenAPIV3.Document = {
  openapi: "3.0.3",
  info: {
    title: "Data Integrity Platform API",
    version: "3.0.0",
    description:
      "API append-only pour l'enregistrement d'ecritures avec double ancrage Merkle tree.\n\n" +
      "**Cycle de vie d'une ecriture :**\n" +
      "1. Creation (POST /entries) -> statut `pending`\n" +
      "2. Ancrage L2 horaire -> statut `anchored_l2`\n" +
      "3. Ancrage L1 journalier (Ethereum) -> statut `anchored_l1`\n\n" +
      "**Verification :** Les preuves Merkle permettent de verifier cryptographiquement " +
      "qu'une ecriture fait partie d'un ancrage sans acceder a la base de donnees.",
  },
  servers: [{ url: "http://localhost:3000", description: "Developpement local" }],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: "apiKey",
        in: "header",
        name: "X-API-Key",
        description:
          "Cle API transmise via le header X-API-Key. " +
          "Cle admin (variable d'environnement ADMIN_API_KEY) : acces total, peut creer des cles clients. " +
          "Cle client (creee via POST /api/v1/api-keys) : acces restreint aux ecritures du client.",
      },
    },
    schemas: {
      Error: errorResponse,
      ProofJob: {
        type: "object",
        properties: {
          job_id: { type: "string", format: "uuid", description: "Identifiant unique du job." },
          status: { type: "string", enum: ["pending", "generating", "ready", "failed"], description: "Statut du job de generation." },
          client_id: { type: "string", description: "Identifiant du client ayant demande la generation." },
          filters: { type: "object", description: "Filtres appliques pour la selection des ecritures." },
          entries_count: { type: "integer", nullable: true, description: "Nombre d'ecritures incluses dans le fichier de preuve. null tant que le job n'est pas termine." },
          file_size_bytes: { type: "integer", nullable: true, description: "Taille du fichier genere en octets. null tant que le job n'est pas termine." },
          file_hash: { type: "string", nullable: true, description: "Hash du fichier genere pour verification d'integrite. null tant que le job n'est pas termine." },
          error: { type: "string", nullable: true, description: "Message d'erreur si le job a echoue. null sinon." },
          created_at: { type: "string", format: "date-time", description: "Date de creation du job." },
          started_at: { type: "string", format: "date-time", nullable: true, description: "Date de debut du traitement. null si le job est encore en attente." },
          completed_at: { type: "string", format: "date-time", nullable: true, description: "Date de fin du traitement. null si le job n'est pas termine." },
        },
      },
    },
  },
  security: [{ ApiKeyAuth: [] }],
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "Verification de l'etat du service",
        description: "Retourne l'etat du service API et de la connexion a la base de donnees. Route publique, aucune cle API requise.",
        security: [],
        responses: {
          "200": {
            description: "Service operationnel.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        status: { type: "string", description: "Etat global du service.", example: "ok" },
                        database: { type: "string", description: "Etat de la connexion BDD.", example: "connected" },
                      },
                    },
                  },
                },
              },
            },
          },
          "503": { description: "Base de donnees inaccessible.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },

    // ── Entries ──────────────────────────────────────────────
    "/api/v1/entries": {
      post: {
        tags: ["Entries"],
        summary: "Creer une ecriture",
        description:
          "Cree une nouvelle ecriture append-only. Le hash (keccak-256 ou sha-256, configurable) est calcule automatiquement a partir de " +
          "l'ID de l'ecriture concatene au payload (stringify deterministe avec cles triees). " +
          "L'inclusion de l'ID garantit l'unicite du hash. L'ecriture est immutable apres creation : " +
          "seul le statut et les references d'ancrage peuvent etre mis a jour.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["client_id", "payload"],
                properties: {
                  client_id: {
                    type: "string",
                    minLength: 1,
                    description: "Identifiant du client. Chaine non vide, utilisee pour filtrer les ecritures par source.",
                    example: "acme-corp",
                  },
                  payload: {
                    type: "object",
                    description: "Objet JSON contenant les donnees a certifier. Le contenu est libre mais doit etre un objet non-null.",
                    example: { document: "facture-001", amount: 1500 },
                  },
                  tags: {
                    type: "array",
                    items: { type: "string", minLength: 1, maxLength: 50 },
                    maxItems: 20,
                    default: [],
                    description: "Tags libres pour classifier l'ecriture (ex: administratif, financier). Normalises en minuscule, dedupliques. Max 20 tags de 50 caracteres.",
                    example: ["financier", "urgent"],
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Ecriture creee avec succes.",
            content: { "application/json": { schema: { type: "object", properties: { data: entrySchema } } } },
          },
          "400": {
            description: "Erreur de validation : client_id manquant, payload invalide.",
            content: { "application/json": { schema: errorResponse } },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Le client_id du body ne correspond pas a celui de la cle API.", content: { "application/json": { schema: errorResponse } } },
        },
      },
      get: {
        tags: ["Entries"],
        summary: "Lister les ecritures",
        description: "Retourne les ecritures avec pagination par curseur (sequence_number). Filtrable par client_id et/ou statut. Triable par `order` (asc par defaut, desc pour les plus recentes d'abord).",
        parameters: [
          {
            name: "client_id",
            in: "query",
            schema: { type: "string" },
            description: "Filtrer par identifiant client (correspondance exacte).",
          },
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: ["pending", "anchored_l2", "anchored_l1"] },
            description: "Filtrer par statut d'ancrage.",
          },
          {
            name: "tags",
            in: "query",
            schema: { type: "string" },
            description: "Filtrer par tags (separes par des virgules). Ex: `financier,administratif`. Combine avec tags_mode.",
            example: "financier,urgent",
          },
          {
            name: "tags_mode",
            in: "query",
            schema: { type: "string", enum: ["and", "or"], default: "and" },
            description: "Mode de filtrage des tags : `and` = l'ecriture doit avoir TOUS les tags (defaut), `or` = l'ecriture doit avoir AU MOINS UN des tags.",
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 200, default: 50 },
            description: "Nombre maximum de resultats (defaut: 50, max: 200).",
          },
          {
            name: "cursor",
            in: "query",
            schema: { type: "integer" },
            description: "Curseur de pagination : sequence_number du dernier element de la page precedente. Retourne par next_cursor.",
          },
          {
            name: "order",
            in: "query",
            schema: { type: "string", enum: ["asc", "desc"], default: "asc" },
            description: "Ordre de tri par sequence_number : `asc` = plus anciennes d'abord (defaut), `desc` = plus recentes d'abord.",
          },
        ],
        responses: {
          "200": {
            description: "Liste paginee des ecritures.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      required: ["entries", "next_cursor", "has_more"],
                      properties: {
                        entries: { type: "array", items: entrySchema, description: "Ecritures de la page courante." },
                        next_cursor: { type: "integer", nullable: true, description: "Curseur pour la page suivante. null si derniere page." },
                        has_more: { type: "boolean", description: "true s'il existe d'autres ecritures apres cette page." },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    // ── Proof Jobs ────────────────────────────────────────────
    "/api/v1/proofs/generate": {
      post: {
        tags: ["Preuves"],
        summary: "Demander la generation d'un fichier de preuve client_proof",
        description:
          "Lance un job asynchrone de generation d'un fichier de preuve au format `client_proof`.\n\n" +
          "Les filtres permettent de selectionner les ecritures a inclure : par client_id, plage de dates, tags ou IDs specifiques.\n" +
          "Le job est traite en arriere-plan. Utilisez GET /api/v1/proofs/jobs/{id} pour suivre l'avancement " +
          "et GET /api/v1/proofs/jobs/{id}/download pour telecharger le fichier une fois pret.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  client_id: { type: "string", description: "Identifiant du client. Optionnel pour les cles admin (toutes les ecritures), ignore pour les cles client (force au client_id de la cle)." },
                  from: { type: "string", format: "date-time", description: "Date de debut (ISO 8601). Inclut les ecritures creees a partir de cette date." },
                  to: { type: "string", format: "date-time", description: "Date de fin (ISO 8601). Inclut les ecritures creees jusqu'a cette date." },
                  tags: { type: "array", items: { type: "string" }, description: "Filtrer par tags. Combine avec tags_mode." },
                  tags_mode: { type: "string", enum: ["and", "or"], default: "and", description: "Mode de filtrage des tags : `and` = tous les tags requis (defaut), `or` = au moins un tag." },
                  entry_ids: { type: "array", items: { type: "string", format: "uuid" }, description: "Liste d'IDs d'ecritures specifiques a inclure. Si present, les autres filtres sont ignores." },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Job de generation cree avec succes.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      required: ["job_id", "status", "created_at", "filters"],
                      properties: {
                        job_id: { type: "string", format: "uuid", description: "Identifiant unique du job." },
                        status: { type: "string", enum: ["pending"], description: "Statut initial du job." },
                        created_at: { type: "string", format: "date-time", description: "Date de creation du job." },
                        filters: { type: "object", description: "Filtres appliques pour la selection des ecritures." },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Parametres de filtrage invalides.", content: { "application/json": { schema: errorResponse } } },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    "/api/v1/proofs/jobs": {
      get: {
        tags: ["Preuves"],
        summary: "Lister les jobs de generation de preuves",
        description:
          "Retourne la liste des jobs de generation de preuves avec pagination par curseur.\n\n" +
          "Les cles client ne voient que leurs propres jobs. Les cles admin peuvent filtrer par client_id.",
        parameters: [
          {
            name: "client_id",
            in: "query",
            schema: { type: "string" },
            description: "Filtrer par identifiant client (admin uniquement).",
          },
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: ["pending", "generating", "ready", "failed"] },
            description: "Filtrer par statut du job.",
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
            description: "Nombre maximum de resultats (defaut: 20, max: 100).",
          },
          {
            name: "cursor",
            in: "query",
            schema: { type: "string", format: "uuid" },
            description: "Curseur de pagination : job_id du dernier element de la page precedente.",
          },
        ],
        responses: {
          "200": {
            description: "Liste paginee des jobs de generation.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      required: ["jobs", "next_cursor", "has_more"],
                      properties: {
                        jobs: { type: "array", items: { $ref: "#/components/schemas/ProofJob" }, description: "Jobs de generation de la page courante." },
                        next_cursor: { type: "string", nullable: true, description: "Curseur pour la page suivante. null si derniere page." },
                        has_more: { type: "boolean", description: "true s'il existe d'autres jobs apres cette page." },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    "/api/v1/proofs/jobs/{id}": {
      get: {
        tags: ["Preuves"],
        summary: "Statut d'un job de generation",
        description: "Retourne le statut et les details d'un job de generation de preuve.",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" }, description: "UUID du job de generation." },
        ],
        responses: {
          "200": {
            description: "Details du job.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { $ref: "#/components/schemas/ProofJob" },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces refuse : le job appartient a un autre client.", content: { "application/json": { schema: errorResponse } } },
          "404": { description: "Job non trouve.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    "/api/v1/proofs/jobs/{id}/download": {
      get: {
        tags: ["Preuves"],
        summary: "Telecharger le fichier de preuve genere",
        description:
          "Telecharge le fichier de preuve au format PDF genere par le job. " +
          "Le PDF presente un resume lisible de la preuve et contient la preuve " +
          "complete au format `client_proof` (JSON) embarquee en piece jointe " +
          "(`proof.json`) ; c'est ce JSON qui est extrait et controle lors de la verification.\n\n" +
          "Le fichier n'est disponible que lorsque le job est en statut `ready`. " +
          "Le header Content-Disposition est positionne pour forcer le telechargement.",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" }, description: "UUID du job de generation." },
        ],
        responses: {
          "200": {
            description: "Fichier de preuve PDF (JSON client_proof embarque en piece jointe).",
            content: {
              "application/pdf": {
                schema: { type: "string", format: "binary", description: "PDF de preuve avec le JSON client_proof embarque." },
              },
            },
            headers: {
              "Content-Disposition": {
                schema: { type: "string" },
                description: "attachment; filename=\"proof_<client_id>_<job_id>.pdf\"",
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces refuse : le job appartient a un autre client.", content: { "application/json": { schema: errorResponse } } },
          "404": { description: "Job non trouve.", content: { "application/json": { schema: errorResponse } } },
          "409": { description: "Le job n'est pas encore termine (statut != ready).", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },

    // ── API Keys ───────────────────────────────────────────────
    "/api/v1/api-keys": {
      get: {
        tags: ["API Keys"],
        summary: "Lister les cles API",
        description:
          "Retourne la liste paginee de toutes les cles API existantes (sans exposer les hash). " +
          "Reservee a la cle admin.\n\n" +
          "La pagination est basee sur un curseur `created_at` (ordre decroissant).",
        parameters: [
          {
            name: "limit",
            in: "query",
            description: "Nombre maximum de cles a retourner (1–200, defaut 50).",
            schema: { type: "integer", minimum: 1, maximum: 200, default: 50 },
          },
          {
            name: "cursor",
            in: "query",
            description: "Curseur de pagination : valeur `created_at` de la derniere cle recue (format ISO 8601).",
            schema: { type: "string", format: "date-time" },
          },
        ],
        responses: {
          "200": {
            description: "Liste des cles API.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        keys: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              client_id: { type: "string", example: "acme-corp" },
                              created_at: { type: "string", format: "date-time" },
                              last_used_at: { type: "string", format: "date-time", nullable: true },
                            },
                          },
                        },
                        next_cursor: { type: "string", format: "date-time", nullable: true },
                        has_more: { type: "boolean" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Seule la cle admin peut lister les cles API.", content: { "application/json": { schema: errorResponse } } },
        },
      },
      post: {
        tags: ["API Keys"],
        summary: "Creer une cle API pour un client",
        description:
          "Cree une nouvelle cle API associee a un client_id. Reservee a la cle admin.\n\n" +
          "La cle generee est retournee en clair une seule fois dans la reponse. " +
          "Elle est stockee sous forme de hash SHA-256 et ne peut pas etre recuperee ulterieurement.\n\n" +
          "Format de la cle : `dip_<uuid-v4>`.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["client_id"],
                properties: {
                  client_id: {
                    type: "string",
                    minLength: 1,
                    maxLength: 255,
                    description: "Identifiant unique du client pour lequel creer la cle.",
                    example: "acme-corp",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Cle API creee avec succes. La cle en clair n'est retournee qu'une seule fois.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      required: ["client_id", "api_key"],
                      properties: {
                        client_id: { type: "string", description: "Identifiant du client.", example: "acme-corp" },
                        api_key: { type: "string", description: "Cle API generee (format dip_<uuid>). A conserver precieusement, non recuperable.", example: "dip_550e8400-e29b-41d4-a716-446655440000" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "client_id manquant ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Seule la cle admin peut creer des cles API.", content: { "application/json": { schema: errorResponse } } },
          "409": { description: "Une cle API existe deja pour ce client_id.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },

    "/api/v1/api-keys/{client_id}": {
      delete: {
        tags: ["API Keys"],
        summary: "Supprimer une cle API",
        description:
          "Supprime definitivement la cle API associee a un `client_id`. " +
          "Reservee a la cle admin. L'action est tracee dans le journal d'audit.",
        parameters: [
          {
            name: "client_id",
            in: "path",
            required: true,
            description: "Identifiant du client dont la cle doit etre supprimee.",
            schema: { type: "string", example: "acme-corp" },
          },
        ],
        responses: {
          "200": {
            description: "Cle API supprimee avec succes.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        message: { type: "string", example: "Cle API supprimee" },
                        client_id: { type: "string", example: "acme-corp" },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Seule la cle admin peut supprimer des cles API.", content: { "application/json": { schema: errorResponse } } },
          "404": { description: "Aucune cle API trouvee pour ce client_id.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },

    // ── Anchors L2 ─────────────────────────────────────────────
    "/api/v1/anchors/l2/trigger": {
      post: {
        tags: ["Anchors L2"],
        summary: "Declencher un ancrage L2",
        description:
          "Declenche manuellement un ancrage L2. Prend toutes les ecritures en statut `pending`, " +
          "construit un arbre de Merkle a partir de leurs data_hash, et cree un ancrage L2.\n\n" +
          "Les ecritures passent de `pending` a `anchored_l2`. Un fichier de preuve est genere.",
        responses: {
          "201": { description: "Ancrage L2 effectue avec succes.", content: { "application/json": { schema: anchoredResponseSchema } } },
          "200": { description: "Aucune ecriture pending a ancrer.", content: { "application/json": { schema: anchoredResponseSchema } } },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces reserve a l'admin.", content: { "application/json": { schema: errorResponse } } },
          "409": { description: "Un ancrage L2 est deja en cours.", content: { "application/json": { schema: errorResponse } } },
          "503": { description: "Service d'ancrage indisponible.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    // ── Anchors L1 ─────────────────────────────────────────────
    "/api/v1/anchors/l1/trigger": {
      post: {
        tags: ["Anchors L1"],
        summary: "Declencher un ancrage L1 (Ethereum)",
        description:
          "Declenche manuellement un ancrage L1. Prend tous les ancrages L2 non encore ancres en L1, " +
          "construit un arbre de Merkle a partir de leurs merkle_root, et cree un ancrage L1.\n\n" +
          "Les ecritures passent de `anchored_l2` a `anchored_l1`. Un fichier de preuve est genere.",
        responses: {
          "201": { description: "Ancrage L1 effectue avec succes.", content: { "application/json": { schema: anchoredResponseSchema } } },
          "200": { description: "Aucun ancrage L2 a ancrer en L1.", content: { "application/json": { schema: anchoredResponseSchema } } },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces reserve a l'admin.", content: { "application/json": { schema: errorResponse } } },
          "409": { description: "Un ancrage L1 est deja en cours.", content: { "application/json": { schema: errorResponse } } },
          "503": { description: "Service d'ancrage indisponible.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    // ── Blockchain ──────────────────────────────────────────
    "/api/v1/anchors/blockchain/status": {
      get: {
        tags: ["Blockchain"],
        summary: "Statut des transactions blockchain",
        description:
          "Retourne le nombre de transactions blockchain par couche (L2/L1) et par statut " +
          "(pending, submitted, confirmed, failed). Permet de surveiller l'etat des ecritures on-chain.",
        responses: {
          "200": {
            description: "Statut des transactions par couche.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["layer", "pending", "submitted", "confirmed", "failed"],
                        properties: {
                          layer: { type: "string", enum: ["l2", "l1"], description: "Couche blockchain." },
                          pending: { type: "integer", description: "Transactions en attente d'envoi." },
                          submitted: { type: "integer", description: "Transactions envoyees, en attente de confirmation." },
                          confirmed: { type: "integer", description: "Transactions confirmees on-chain." },
                          failed: { type: "integer", description: "Transactions echouees." },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces reserve a l'admin.", content: { "application/json": { schema: errorResponse } } },
          "503": { description: "Service d'ancrage indisponible.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },
    "/api/v1/anchors/blockchain/retry": {
      post: {
        tags: ["Blockchain"],
        summary: "Relancer les transactions echouees",
        description:
          "Relance les transactions blockchain en statut `failed`. " +
          "Peut etre filtre par couche (L2/L1) via le parametre `layer`.",
        parameters: [
          {
            name: "layer",
            in: "query",
            schema: { type: "string", enum: ["l2", "l1"] },
            description: "Couche a relancer. Si omis, relance les deux couches.",
          },
        ],
        responses: {
          "200": {
            description: "Nombre de transactions relancees.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        retried: { type: "integer", description: "Nombre de transactions relancees.", example: 3 },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Valeur de layer invalide.", content: { "application/json": { schema: errorResponse } } },
          "401": { description: "Cle API manquante ou invalide.", content: { "application/json": { schema: errorResponse } } },
          "403": { description: "Acces reserve a l'admin.", content: { "application/json": { schema: errorResponse } } },
          "503": { description: "Service d'ancrage indisponible.", content: { "application/json": { schema: errorResponse } } },
        },
      },
    },

    // ── Verify ──────────────────────────────────────────────
    "/api/v1/verify": {
      post: {
        tags: ["Verification"],
        security: [],
        summary: "Verifier un fichier de preuve",
        description:
          "Verifie cryptographiquement un fichier de preuve. Accepte le format `client_proof` (recommande) " +
          "ainsi que les anciens formats pour retrocompatibilite.\n\n" +
          "**Format recommande :**\n" +
          "- **client_proof** : Fichier genere via POST /api/v1/proofs/generate. Contient les preuves de toutes les ecritures selectionnees.\n\n" +
          "**Formats deprecies (migration recommandee vers client_proof) :**\n" +
          "- **single_entry_proof** : Preuve individuelle (L2 + L1 optionnel).\n" +
          "- **l2_anchor_proof** : Batch d'ecritures d'un ancrage L2.\n" +
          "- **l1_anchor_proof** : Batch d'ancrages L2 d'un ancrage L1.\n\n" +
          "**Formats acceptes :** `application/json` ou `multipart/form-data` (champ `file` contenant le fichier de preuve, soit le JSON `client_proof`, soit le PDF genere dont le JSON est extrait automatiquement de la piece jointe `proof.json`).\n\n" +
          "Le body peut etre envoye directement ou dans une enveloppe `{ data: ... }`.\n\n" +
          "**Verifications effectuees :**\n" +
          "1. Recalcul du data_hash depuis l'entry_id + payload (keccak-256 ou sha-256, detecte depuis le descripteur hash_algorithm de la preuve)\n" +
          "2. Reconstruction de la racine Merkle depuis les siblings\n" +
          "3. Coherence des verification_steps : chaque etape est recalculee et comparee\n" +
          "4. Coherence entre verification_steps et merkle_proof (siblings, positions)\n" +
          "5. Coherence de verification.expected_l2_root / expected_l1_root avec les racines des anchors\n" +
          "6. Verification on-chain si le service d'ancrage est disponible\n\n" +
          "La verification est stateless : elle utilise uniquement les donnees du fichier de preuve, sans acces a la base de donnees.",
        requestBody: {
          required: true,
          content: {
            "application/json": { schema: verifyRequestSchema },
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file"],
                properties: {
                  file: { type: "string", format: "binary", description: "Fichier de preuve a verifier : JSON `client_proof` ou PDF genere (le JSON est extrait de la piece jointe `proof.json`)." },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Resultat de la verification cryptographique.",
            content: { "application/json": { schema: verifyResponseSchema } },
          },
          "400": {
            description: "Format de preuve invalide : type manquant, structure incorrecte, ou hash mal formate.",
            content: { "application/json": { schema: errorResponse } },
          },
        },
      },
    },
  },
};
