import { Router, Request, Response } from "express";

const router = Router();

router.get("/", (_req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(ALGORITHM_DOC_HTML);
});

export default router;

const ALGORITHM_DOC_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Data Integrity Platform &mdash; Proof Generation and Verification</title>
  <style>
    :root {
      --bg: #ffffff; --fg: #1a1a2e; --accent: #2563eb; --accent-light: #3b82f6;
      --border: #e2e8f0; --code-bg: #f8fafc; --heading: #0f172a; --muted: #64748b;
      --theorem-bg: #f0f9ff; --theorem-border: #0284c7;
      --def-bg: #fefce8; --def-border: #ca8a04;
      --proof-bg: #f0fdf4; --proof-border: #16a34a;
      --remark-bg: #faf5ff; --remark-border: #9333ea;
      --warning-bg: #fef3c7; --warning-border: #d97706;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: "Latin Modern Roman", "Computer Modern", "Times New Roman", Georgia, serif;
      line-height: 1.8; color: var(--fg); background: var(--bg);
      max-width: 900px; margin: 0 auto; padding: 2.5rem 2rem 4rem;
      font-size: 1.05rem;
    }
    h1 { font-size: 2rem; color: var(--heading); text-align: center; margin-bottom: 0.25rem; font-weight: 700; }
    .subtitle { color: var(--muted); font-size: 1rem; text-align: center; margin-bottom: 0.5rem; font-style: italic; }
    .authors { text-align: center; color: var(--muted); font-size: 0.95rem; margin-bottom: 2rem; }
    .abstract { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem 1.5rem; margin: 1.5rem 0 2rem; }
    .abstract-title { font-weight: 700; font-size: 1.1rem; text-align: center; margin-bottom: 0.5rem; }
    h2 { font-size: 1.4rem; color: var(--heading); margin-top: 2.5rem; margin-bottom: 0.75rem; border-bottom: 2px solid var(--accent); padding-bottom: 0.3rem; }
    h3 { font-size: 1.15rem; color: var(--heading); margin-top: 1.75rem; margin-bottom: 0.5rem; }
    h4 { font-size: 1.05rem; color: var(--heading); margin-top: 1.25rem; margin-bottom: 0.4rem; font-style: italic; }
    p, li { margin-bottom: 0.6rem; text-align: justify; }
    ul, ol { padding-left: 1.75rem; margin-bottom: 1rem; }
    code { font-family: "JetBrains Mono", "Fira Code", monospace; font-size: 0.85em; background: var(--code-bg); padding: 0.15em 0.4em; border-radius: 4px; border: 1px solid var(--border); }
    pre { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1rem 1.25rem; overflow-x: auto; margin: 1rem 0; line-height: 1.5; }
    pre code { background: none; padding: 0; font-size: 0.85em; border: none; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: 0.92rem; }
    th, td { padding: 0.6rem 0.85rem; border: 1px solid var(--border); text-align: left; }
    th { background: var(--code-bg); font-weight: 700; }
    a { color: var(--accent); }

    .definition, .theorem, .lemma, .proof-block, .remark, .corollary {
      border-radius: 6px; padding: 1rem 1.25rem; margin: 1.25rem 0; border-left: 4px solid;
    }
    .definition { background: var(--def-bg); border-color: var(--def-border); }
    .theorem, .lemma, .corollary { background: var(--theorem-bg); border-color: var(--theorem-border); }
    .proof-block { background: var(--proof-bg); border-color: var(--proof-border); }
    .remark { background: var(--remark-bg); border-color: var(--remark-border); }
    .block-title { font-weight: 700; font-size: 0.95rem; margin-bottom: 0.4rem; }
    .qed { text-align: right; font-size: 1.1rem; }

    .warning { background: var(--warning-bg); border-left: 4px solid var(--warning-border); padding: 0.75rem 1rem; border-radius: 0 6px 6px 0; margin: 1rem 0; font-size: 0.92rem; }
    .note { background: #eff6ff; border-left: 4px solid var(--accent); padding: 0.75rem 1rem; border-radius: 0 6px 6px 0; margin: 1rem 0; font-size: 0.92rem; }

    .toc { background: var(--code-bg); border-radius: 8px; padding: 1rem 1.5rem; margin: 1.5rem 0; border: 1px solid var(--border); }
    .toc ol { margin-bottom: 0; }
    .toc a { color: var(--accent); text-decoration: none; }
    .toc a:hover { text-decoration: underline; }

    .diagram { background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; margin: 1rem 0; font-family: monospace; white-space: pre; line-height: 1.4; font-size: 0.82em; overflow-x: auto; }
    .section-num { color: var(--muted); margin-right: 0.3rem; }

    .math { font-style: italic; }
    .fn { font-family: "JetBrains Mono", monospace; font-size: 0.9em; }
    sup { font-size: 0.75em; }

    .center-eq { text-align: center; font-size: 1.1em; margin: 0.75rem 0; }

    footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--border); color: var(--muted); font-size: 0.85rem; text-align: center; }
    footer a { color: var(--accent); }

    @media print {
      body { max-width: 100%; padding: 1rem; }
    }
  </style>
</head>
<body>

<h1>Data Integrity Platform</h1>

  <p class="subtitle">Cryptographic Proof Generation and Verification:<br>A Formal Treatment Based on Keccak-256 and Ethereum Consensus</p>
  <p class="authors">Technical Specification &mdash; Version 2.0</p>


<!-- ═══════════════ ABSTRACT ═══════════════ -->

<div class="abstract">
  <p class="abstract-title">Abstract</p>
  <p>
    We present a formal specification of the proof generation and verification mechanisms employed by the
    Data Integrity Platform. The system produces cryptographic inclusion proofs by constructing binary
    Merkle trees over Keccak-256 digests of canonicalized data records. Proofs are organized into a
    dual-layer hierarchy: an <em>L2 layer</em> binds individual records to periodic Merkle roots, and
    an <em>L1 layer</em> binds those roots to a commitment published on the Ethereum blockchain.
    We formally define the proof structures, state the verification algorithms as executable procedures,
    and prove that the security of the entire scheme reduces to two well-studied assumptions:
    (i)&nbsp;the collision resistance of the Keccak-256 hash function, and
    (ii)&nbsp;the immutability guarantees of the Ethereum consensus protocol.
    Every proof artifact is self-contained and independently verifiable by any third party possessing
    only a Keccak-256 implementation.
  </p>
</div>


<!-- ═══════════════ TABLE OF CONTENTS ═══════════════ -->

<div class="toc">
  <strong>Contents</strong>
  <ol>
    <li><a href="#intro">Introduction</a></li>
    <li><a href="#security-model">Security Model and Assumptions</a>
      <ol style="margin-top:0.25rem; margin-bottom:0.25rem;">
        <li><a href="#keccak">The Keccak-256 Hash Function</a></li>
        <li><a href="#sha256-support">SHA-256 Support</a></li>
        <li><a href="#ethereum">The Ethereum Immutability Assumption</a></li>
      </ol>
    </li>
    <li><a href="#canonical-hash">Canonical Data Hashing</a></li>
    <li><a href="#merkle-construction">Merkle Tree Construction</a></li>
    <li><a href="#proof-generation">Proof Generation</a>
      <ol style="margin-top:0.25rem; margin-bottom:0.25rem;">
        <li><a href="#l2-proof-gen">L2 Proof Generation</a></li>
        <li><a href="#l1-proof-gen">L1 Proof Generation</a></li>
        <li><a href="#proof-composition">Proof Composition and the Complete Chain</a></li>
      </ol>
    </li>
    <li><a href="#verification">Verification Procedures</a>
      <ol style="margin-top:0.25rem; margin-bottom:0.25rem;">
        <li><a href="#verify-single">Single-Entry Verification</a></li>
        <li><a href="#verify-batch">Batch Verification</a></li>
        <li><a href="#verify-e2e">End-to-End Chain Verification</a></li>
      </ol>
    </li>
    <li><a href="#security-analysis">Security Analysis</a>
      <ol style="margin-top:0.25rem; margin-bottom:0.25rem;">
        <li><a href="#binding-security">Binding Security (Reduction to Keccak-256)</a></li>
        <li><a href="#finality-security">Finality Security (Reduction to Ethereum)</a></li>
        <li><a href="#composition-security">Composition Security</a></li>
      </ol>
    </li>
    <li><a href="#properties">Formal Properties of the Proof System</a></li>
    <li><a href="#references">References</a></li>
  </ol>
</div>


<!-- ═══════════════ &sect;1 INTRODUCTION ═══════════════ -->

<h2 id="intro"><span class="section-num">1.</span>
  Introduction
  
</h2>

<p>
  The problem of proving that a data record existed at a given point in time and has not been altered
  since is a cornerstone of information security, regulatory compliance, and digital forensics. A
  satisfactory solution must meet three requirements: <em>binding</em>&mdash;it must be computationally
  infeasible to produce a valid proof for data that differs from what was originally recorded;
  <em>succinctness</em>&mdash;the proof must be compact relative to the corpus it covers; and
  <em>independence</em>&mdash;verification must not require trust in, or connectivity to, the issuing system.
</p>
<p>
  This document specifies how the Data Integrity Platform fulfills these requirements through a
  construction whose security rests entirely on two foundations:
</p>
<ol>
  <li><strong>Keccak-256</strong> [<a href="#ref-keccak">3</a>], the sponge-based hash function adopted
    as SHA-3 by NIST (FIPS 202) and natively used by the Ethereum Virtual Machine. Its collision
    resistance provides the binding property: any alteration of a record invalidates every proof
    that references it.</li>
  <li><strong>Ethereum consensus</strong> [<a href="#ref-ethereum">2</a>], a proof-of-stake protocol
    securing the integrity of on-chain data through economic finality. By publishing the final
    Merkle root on Ethereum, the system inherits the irreversibility guarantees of the network
    itself.</li>
</ol>
<p>
  We restrict the scope of this document to the <em>proof generation</em> and <em>verification</em>
  procedures. We formally define what constitutes a valid proof, how proofs are constructed, how they
  are verified, and why a successful verification constitutes a rigorous guarantee of data integrity.
</p>


<!-- ═══════════════ &sect;2 SECURITY MODEL ═══════════════ -->

<h2 id="security-model"><span class="section-num">2.</span>
  Security Model and Assumptions
  
</h2>

<p>
  The security of the proof system is established by reduction to two cryptographic assumptions.
  We state each precisely, as all subsequent theorems depend on them.
</p>

<h3 id="keccak">2.1 The Keccak-256 Hash Function</h3>

<div class="definition">
  <p class="block-title">Definition 2.1 (Keccak-256).</p>
  <p>
    Let <span class="fn">H</span> : {0,1}* &rarr; {0,1}<sup>256</sup> denote the Keccak-256 hash function
    [<a href="#ref-keccak">3</a>], standardized as SHA-3 (NIST FIPS 202 [<a href="#ref-fips">4</a>]).
    Keccak-256 is a sponge construction [<a href="#ref-sponge">5</a>] operating on a 1600-bit state with
    a capacity of 512 bits, yielding a 256-bit digest. We write hexadecimal representations
    with the <code>0x</code> prefix (66 characters total).
  </p>
</div>

<div class="definition">
  <p class="block-title">Assumption 2.2 (Collision Resistance of Keccak-256).</p>
  <p>
    We assume that <span class="fn">H</span> is <em>collision-resistant</em>: no probabilistic
    polynomial-time adversary <em>A</em> can find distinct inputs <em>m</em><sub>1</sub> &ne; <em>m</em><sub>2</sub>
    such that <span class="fn">H</span>(<em>m</em><sub>1</sub>) = <span class="fn">H</span>(<em>m</em><sub>2</sub>)
    with non-negligible probability. The best known generic attack is the birthday attack, requiring
    <em>O</em>(2<sup>128</sup>) evaluations of <span class="fn">H</span>.
  </p>
</div>

<div class="definition">
  <p class="block-title">Assumption 2.3 (Preimage Resistance of Keccak-256).</p>
  <p>
    For a uniformly random digest <em>y</em> &isin; {0,1}<sup>256</sup>, no probabilistic polynomial-time
    adversary can find <em>x</em> such that <span class="fn">H</span>(<em>x</em>) = <em>y</em> with non-negligible
    probability. The best known attack requires <em>O</em>(2<sup>256</sup>) evaluations.
  </p>
</div>

<div class="remark">
  <p class="block-title">Remark 2.4 (Why Keccak-256).</p>
  <p>
    The choice of Keccak-256 is motivated by three considerations: (i)&nbsp;it is the native hash
    function of the Ethereum Virtual Machine (<code>KECCAK256</code> opcode), ensuring direct compatibility
    with on-chain verification; (ii)&nbsp;its sponge construction is structurally independent from the
    Merkle&ndash;Damg&aring;rd paradigm underlying SHA-2, providing resilience against potential future
    cryptanalytic advances targeting that design family; (iii)&nbsp;it was selected through a multi-year
    NIST competition (2007&ndash;2012) and has withstood extensive public cryptanalysis without any
    practical attack on the full-round function [<a href="#ref-keccak">3</a>].
  </p>
</div>

<h3 id="sha256-support">2.2 SHA-256 Support</h3>
<p>
  This platform supports two hash algorithms, configurable at deployment via the
  <code>HASH_ALGORITHM</code> environment variable:
</p>
<ul>
  <li><strong>keccak-256</strong> (default) &mdash; Ethereum-native, optimal for on-chain verification.</li>
  <li><strong>sha-256</strong> &mdash; Standard for RGS, ETSI (EN 319 421/422), and RFC 3161 compliance.</li>
</ul>
<p>
  The choice applies to the entire instance: data_hash computation, Merkle tree nodes, and proof file hashing.
  The RFC 3161 TSA request always uses SHA-256 regardless of instance configuration.
</p>
<p>
  <strong>Cross-algorithm verification:</strong> The <code>/api/v1/verify</code> endpoint detects the algorithm
  from the proof&apos;s <code>hash_algorithm</code> descriptor, allowing verification of proofs generated with
  either algorithm regardless of the current instance configuration.
</p>

<h3 id="ethereum">2.3 The Ethereum Immutability Assumption</h3>

<div class="definition">
  <p class="block-title">Assumption 2.5 (Ethereum Finality).</p>
  <p>
    Let <em>tx</em> be a transaction confirmed in an Ethereum block at epoch <em>e</em>. Under the Gasper
    consensus protocol [<a href="#ref-gasper">6</a>], once two subsequent epochs have been justified and
    finalized, reverting <em>tx</em> requires corrupting at least one-third of the total staked ETH.
    We assume this is economically infeasible. Concretely, with over 30 million ETH staked
    (as of 2025), an attacker would need to control and sacrifice capital exceeding $30 billion USD to
    revert a finalized transaction.
  </p>
</div>

<div class="remark">
  <p class="block-title">Remark 2.6 (Complementary assumptions).</p>
  <p>
    These two assumptions are complementary and operate at distinct levels. Keccak-256 provides
    <em>computational binding</em>: it is infeasible to forge a proof for altered data. Ethereum provides
    <em>economic finality</em>: it is infeasible to erase or modify the on-chain root after publication.
    Together, they yield a system where data integrity is guaranteed from the application layer to
    a public, decentralized ledger, without any trust in the operator of the platform.
  </p>
</div>

<p>We adopt the following notation throughout:</p>

<table>
  <tr><th>Symbol</th><th>Meaning</th></tr>
  <tr><td><span class="fn">H</span>(<em>x</em>)</td><td>Keccak-256 digest of byte string <em>x</em></td></tr>
  <tr><td><em>a</em> &Vert; <em>b</em></td><td>Concatenation of byte strings <em>a</em> and <em>b</em></td></tr>
  <tr><td><em>n</em></td><td>Number of original (unpadded) leaves</td></tr>
  <tr><td><em>n'</em> = 2<sup>&lceil;log<sub>2</sub> <em>n</em>&rceil;</sup></td><td>Padded leaf count (smallest power of 2 &ge; <em>n</em>)</td></tr>
  <tr><td>&pi;</td><td>Merkle inclusion proof: ordered list of (sibling hash, position) pairs</td></tr>
  <tr><td><em>R</em><sub>L2</sub></td><td>Merkle root of an L2 tree</td></tr>
  <tr><td><em>R</em><sub>L1</sub></td><td>Merkle root of the L1 tree, committed on Ethereum</td></tr>
</table>


<!-- ═══════════════ &sect;3 CANONICAL HASH ═══════════════ -->

<h2 id="canonical-hash"><span class="section-num">3.</span>
  Canonical Data Hashing
  
</h2>

<p>
  The first stage of proof generation transforms an arbitrary JSON payload into a deterministic,
  fixed-length digest. Because JSON serialization does not prescribe a key ordering, semantically
  identical objects can produce different byte sequences. We eliminate this ambiguity through a
  canonicalization step.
</p>

<div class="definition">
  <p class="block-title">Definition 3.1 (Canonical Serialization <span class="fn">S</span>).</p>
  <p>
    Let <em>P</em> be a JSON-compatible value. Define <span class="fn">canonicalize</span>(<em>P</em>)
    recursively:
  </p>
  <ol>
    <li>If <em>P</em> is a primitive (<code>null</code>, boolean, number, or string), return <em>P</em> unchanged.</li>
    <li>If <em>P</em> is an array [<em>p</em><sub>0</sub>, &hellip;, <em>p</em><sub>k</sub>],
      return [<span class="fn">canonicalize</span>(<em>p</em><sub>0</sub>), &hellip;, <span class="fn">canonicalize</span>(<em>p</em><sub>k</sub>)].</li>
    <li>If <em>P</em> is an object with keys <em>K</em> = {<em>k</em><sub>1</sub>, &hellip;, <em>k</em><sub>m</sub>},
      let &sigma; be the lexicographic (alphabetical) total ordering of <em>K</em>. Return the object
      (<em>k</em><sub>&sigma;(1)</sub>, <span class="fn">canonicalize</span>(<em>v</em><sub>&sigma;(1)</sub>)),
      &hellip;,
      (<em>k</em><sub>&sigma;(m)</sub>, <span class="fn">canonicalize</span>(<em>v</em><sub>&sigma;(m)</sub>)),
      in that order.
    </li>
  </ol>
  <p>
    The canonical serialization is then: <span class="fn">S</span>(<em>P</em>) = <code>JSON.stringify</code>(<span class="fn">canonicalize</span>(<em>P</em>)).
  </p>
</div>

<div class="definition">
  <p class="block-title">Definition 3.2 (Data Hash Function).</p>
  <p>For an entry with identifier <em>id</em> and payload <em>P</em>, the <em>data hash</em> is:</p>
  <p class="center-eq">
    <span class="fn">data_hash</span>(<em>id</em>, <em>P</em>) = <span class="fn">H</span>(<span class="fn">UTF8</span>(<em>id</em> &#8214; <span class="fn">S</span>(<em>P</em>)))
  </p>
  <p>
    where <span class="fn">UTF8</span> : Unicode &rarr; {0,1}* is the UTF-8 encoding function
    and &#8214; denotes string concatenation.
    The inclusion of the entry identifier as a nonce guarantees that two entries with identical
    payloads produce distinct digests, preventing Merkle root collisions across anchoring batches.
  </p>
</div>

<div class="theorem">
  <p class="block-title">Proposition 3.3 (Determinism).</p>
  <p>
    For a fixed entry identifier <em>id</em> and any two JSON objects <em>P</em><sub>1</sub>, <em>P</em><sub>2</sub> that are semantically
    equivalent (identical key-value mappings at all depths),
    <span class="fn">data_hash</span>(<em>id</em>, <em>P</em><sub>1</sub>) = <span class="fn">data_hash</span>(<em>id</em>, <em>P</em><sub>2</sub>).
  </p>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    The function <span class="fn">canonicalize</span> sorts keys by lexicographic order at each nesting level.
    Since lexicographic order is a total order on finite strings, the output is uniquely determined by the
    set of key-value pairs, regardless of the input ordering. <code>JSON.stringify</code> is deterministic,
    <span class="fn">UTF8</span> is injective, and <span class="fn">H</span> is a function. The composition
    of deterministic functions is deterministic.
  </p>
  <p class="qed">&#9633;</p>
</div>

<div class="corollary">
  <p class="block-title">Corollary 3.4 (Tamper Evidence).</p>
  <p>
    Under Assumption 2.3, for a fixed <em>id</em>, if <em>P'</em> &ne; <em>P</em> (i.e., <em>P'</em> differs in at least one key-value pair),
    then <span class="fn">data_hash</span>(<em>id</em>, <em>P'</em>) &ne; <span class="fn">data_hash</span>(<em>id</em>, <em>P</em>)
    except with probability at most 2<sup>&minus;256</sup>.
  </p>
</div>


<!-- ═══════════════ &sect;4 MERKLE CONSTRUCTION ═══════════════ -->

<h2 id="merkle-construction"><span class="section-num">4.</span>
  Merkle Tree Construction
  
</h2>

<p>
  The Merkle tree [<a href="#ref-merkle">1</a>] is the central data structure enabling succinct
  inclusion proofs. We define the specific variant used by the platform and establish its key properties.
</p>

<div class="definition">
  <p class="block-title">Definition 4.1 (Tree Configuration).</p>
  <p>The platform uses the following fixed parameters for all Merkle trees:</p>
  <table>
    <tr><th>Parameter</th><th>Value</th><th>Rationale</th></tr>
    <tr><td><code>hash_function</code></td><td>Keccak-256 or SHA-256</td><td>Configurable via <code>HASH_ALGORITHM</code>; keccak-256 (default) for Ethereum-native verification, sha-256 for RGS/ETSI/RFC 3161 compliance</td></tr>
    <tr><td><code>leaf_encoding</code></td><td><code>raw-hash</code></td><td>Leaves are pre-computed digests; no double hashing</td></tr>
    <tr><td><code>padding_strategy</code></td><td><code>duplicate-last</code></td><td>Deterministic; avoids introducing predictable zero-leaves</td></tr>
    <tr><td><code>sort_leaves</code></td><td><code>false</code></td><td>Preserves insertion order for sequential auditability</td></tr>
  </table>
</div>

<div class="definition">
  <p class="block-title">Definition 4.2 (Padding to a Complete Binary Tree).</p>
  <p>
    Given a leaf sequence <em>L</em> = (<em>l</em><sub>0</sub>, &hellip;, <em>l</em><sub><em>n</em>&minus;1</sub>)
    with <em>n</em> &ge; 1, define <em>n'</em> = 2<sup>&lceil;log<sub>2</sub> <em>n</em>&rceil;</sup>.
    The padded sequence <em>L'</em> = (<em>l'</em><sub>0</sub>, &hellip;, <em>l'</em><sub><em>n'</em>&minus;1</sub>)
    is:
  </p>
  <p class="center-eq">
    <em>l'</em><sub><em>i</em></sub> =
    <em>l</em><sub><em>i</em></sub> &nbsp;if <em>i</em> &lt; <em>n</em>, &emsp;
    <em>l</em><sub><em>n</em>&minus;1</sub> &nbsp;if <em>n</em> &le; <em>i</em> &lt; <em>n'</em>
  </p>
</div>

<div class="definition">
  <p class="block-title">Definition 4.3 (Merkle Tree).</p>
  <p>
    The Merkle tree <em>T</em> over padded leaves <em>L'</em> is constructed bottom-up.
    Let <em>V</em><sub>0</sub> = <em>L'</em>. For each subsequent layer <em>j</em> &ge; 1:
  </p>
  <p class="center-eq">
    <em>V</em><sub><em>j</em></sub>[<em>i</em>] = <span class="fn">H</span>(<em>V</em><sub><em>j</em>&minus;1</sub>[2<em>i</em>] &Vert; <em>V</em><sub><em>j</em>&minus;1</sub>[2<em>i</em>+1])
  </p>
  <p>
    Construction terminates when |<em>V</em><sub><em>j</em></sub>| = 1. This unique element is the
    <em>Merkle root</em> <em>R</em>. The tree has depth <em>d</em> = log<sub>2</sub>(<em>n'</em>).
  </p>
</div>

<div class="diagram">
Layer 0 (leaves):  [l'_0,  l'_1,  l'_2,  l'_3,  l'_4,  l'_4,  l'_4,  l'_4]
                                                   ^^^  padding (duplicate of l'_4)

Layer 1:  [H(l'_0 || l'_1),  H(l'_2 || l'_3),  H(l'_4 || l'_4),  H(l'_4 || l'_4)]

Layer 2:  [H(V_1[0] || V_1[1]),  H(V_1[2] || V_1[3])]

Layer 3:  [H(V_2[0] || V_2[1])]  =  R  (Merkle root)</div>

<div class="definition">
  <p class="block-title">Definition 4.4 (Inclusion Proof).</p>
  <p>
    An <em>inclusion proof</em> &pi; for leaf <em>l</em><sub><em>i</em></sub> at index <em>i</em> in tree <em>T</em>
    with root <em>R</em> is an ordered sequence of <em>d</em> pairs:
  </p>
  <p class="center-eq">
    &pi; = ((<em>s</em><sub>0</sub>, <em>d</em><sub>0</sub>), (<em>s</em><sub>1</sub>, <em>d</em><sub>1</sub>), &hellip;, (<em>s</em><sub><em>d</em>&minus;1</sub>, <em>d</em><sub><em>d</em>&minus;1</sub>))
  </p>
  <p>
    where <em>s</em><sub><em>j</em></sub> &isin; {0,1}<sup>256</sup> is the sibling hash at level <em>j</em>,
    and <em>d</em><sub><em>j</em></sub> &isin; {<em>left</em>, <em>right</em>} indicates the sibling's position.
    The proof has exactly &lceil;log<sub>2</sub> <em>n'</em>&rceil; elements&mdash;logarithmic in the number of leaves.
  </p>
</div>

<div class="definition">
  <p class="block-title">Definition 4.5 (Verification Function).</p>
  <p>
    Given leaf hash <em>l</em>, proof &pi;, and claimed root <em>R</em>, define
    <span class="fn">Verify</span>(<em>l</em>, &pi;, <em>R</em>) as:
  </p>
  <ol>
    <li>Set <em>c</em> &larr; <em>l</em></li>
    <li>For each (<em>s</em><sub><em>j</em></sub>, <em>d</em><sub><em>j</em></sub>) in &pi;:
      <ul>
        <li>If <em>d</em><sub><em>j</em></sub> = <em>right</em>: &ensp; <em>c</em> &larr; <span class="fn">H</span>(<em>c</em> &Vert; <em>s</em><sub><em>j</em></sub>)</li>
        <li>If <em>d</em><sub><em>j</em></sub> = <em>left</em>: &ensp; <em>c</em> &larr; <span class="fn">H</span>(<em>s</em><sub><em>j</em></sub> &Vert; <em>c</em>)</li>
      </ul>
    </li>
    <li>Output <em>accept</em> if <em>c</em> = <em>R</em>; otherwise output <em>reject</em>.</li>
  </ol>
</div>

<div class="theorem">
  <p class="block-title">Theorem 4.6 (Soundness).</p>
  <p>
    Under Assumption 2.2 (collision resistance of <span class="fn">H</span>), if
    <span class="fn">Verify</span>(<em>l</em>, &pi;, <em>R</em>) = <em>accept</em>, then <em>l</em> was a
    leaf of the tree that produced <em>R</em>, except with negligible probability.
  </p>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    Suppose, for contradiction, that an adversary produces (<em>l'</em>, &pi;') with <em>l'</em> &ne; <em>l</em>
    such that <span class="fn">Verify</span>(<em>l'</em>, &pi;', <em>R</em>) = <em>accept</em>.
    Both verification paths compute a sequence of hash values from their respective leaves to <em>R</em>.
    Since both arrive at the same root <em>R</em> but start from different leaves, there must exist a level
    <em>j</em> at which two distinct pre-images map to the same hash under <span class="fn">H</span>.
    This constitutes a collision, contradicting Assumption 2.2.
  </p>
  <p class="qed">&#9633;</p>
</div>

<div class="theorem">
  <p class="block-title">Proposition 4.7 (Proof Compactness).</p>
  <p>
    The size of an inclusion proof is <em>O</em>(log <em>n</em>): precisely &lceil;log<sub>2</sub> <em>n'</em>&rceil;
    hash digests of 256 bits each. For a batch of 200 entries (maximum), this yields at most 8 siblings
    (2<sup>8</sup> = 256 &ge; 200), totaling 256 bytes. The proof size is independent of the total
    number of entries in the system.
  </p>
</div>


<!-- ═══════════════ &sect;5 PROOF GENERATION ═══════════════ -->

<h2 id="proof-generation"><span class="section-num">5.</span>
  Proof Generation
  
</h2>

<p>
  The platform generates proofs at two levels, forming a hierarchical commitment scheme. Each level
  produces self-contained proof artifacts that can be verified independently.
</p>

<h3 id="l2-proof-gen">5.1 L2 Proof Generation</h3>

<div class="definition">
  <p class="block-title">Definition 5.1 (L2 Proof Construction).</p>
  <p>
    Let <em>E</em> = (<em>e</em><sub>0</sub>, &hellip;, <em>e</em><sub><em>n</em>&minus;1</sub>) be a batch of
    data entries, each with payload <em>P<sub>i</sub></em>. The L2 proof is constructed as follows:
  </p>
  <ol>
    <li><strong>Leaf computation.</strong> For each entry <em>e<sub>i</sub></em> with identifier <em>id<sub>i</sub></em>, compute the leaf:
      <em>l<sub>i</sub></em> = <span class="fn">data_hash</span>(<em>id<sub>i</sub></em>, <em>P<sub>i</sub></em>) =
      <span class="fn">H</span>(<span class="fn">UTF8</span>(<em>id<sub>i</sub></em> &#8214; <span class="fn">S</span>(<em>P<sub>i</sub></em>))).</li>
    <li><strong>Tree construction.</strong> Build the Merkle tree <em>T</em><sub>L2</sub> over
      <em>L</em> = (<em>l</em><sub>0</sub>, &hellip;, <em>l</em><sub><em>n</em>&minus;1</sub>)
      per Definition 4.3, yielding root <em>R</em><sub>L2</sub>.</li>
    <li><strong>Proof extraction.</strong> For each original leaf <em>l<sub>i</sub></em>
      (<em>i</em> &lt; <em>n</em>), extract the inclusion proof &pi;<sub><em>i</em></sub>
      (Definition 4.4).</li>
    <li><strong>Proof file emission.</strong> Emit a self-contained JSON artifact containing:
      <ul>
        <li>The complete tree structure (all layers, from leaves to root);</li>
        <li>For each entry: payload <em>P<sub>i</sub></em>, data hash <em>l<sub>i</sub></em>, and proof &pi;<sub><em>i</em></sub>;</li>
        <li>The tree configuration (Definition 4.1) for reproducibility;</li>
        <li>The anchor metadata: <em>R</em><sub>L2</sub>, tree size, timestamp.</li>
      </ul>
    </li>
  </ol>
</div>

<div class="diagram">
           L2 Proof Structure

    payload_0     payload_1     ...     payload_{n-1}
        |             |                     |
    data_hash     data_hash             data_hash
        |             |                     |
    l_0 = H(...)  l_1 = H(...)  ...  l_{n-1} = H(...)
        \\            /                     |
         \\          /                      |
          H(l_0 || l_1)           ...      ...
               \\                          /
                \\                        /
                 \\________ ... ________/
                          |
                       R_L2  (Merkle root)
                          |
              &pi;_i = proof for each l_i</div>

<h3 id="l1-proof-gen">5.2 L1 Proof Generation</h3>

<div class="definition">
  <p class="block-title">Definition 5.2 (L1 Proof Construction).</p>
  <p>
    Let <em>A</em> = (<em>a</em><sub>0</sub>, &hellip;, <em>a</em><sub><em>m</em>&minus;1</sub>) be a batch
    of L2 anchors, each with Merkle root <em>R</em><sub>L2</sub>(<em>a<sub>j</sub></em>).
    The L1 proof is constructed as:
  </p>
  <ol>
    <li><strong>Leaf computation.</strong> Define <em>l<sub>j</sub></em> = <em>R</em><sub>L2</sub>(<em>a<sub>j</sub></em>).
      Each L2 Merkle root becomes a leaf of the L1 tree.</li>
    <li><strong>Tree construction.</strong> Build <em>T</em><sub>L1</sub> over
      (<em>l</em><sub>0</sub>, &hellip;, <em>l</em><sub><em>m</em>&minus;1</sub>), yielding root
      <em>R</em><sub>L1</sub>.</li>
    <li><strong>Proof extraction.</strong> For each L2 anchor <em>a<sub>j</sub></em>, extract &pi;<sub><em>j</em></sub>.</li>
    <li><strong>Ethereum commitment.</strong> Publish <em>R</em><sub>L1</sub> to the Ethereum blockchain
      via a transaction, obtaining transaction hash <em>tx</em>.</li>
    <li><strong>Proof file emission.</strong> Emit a JSON artifact containing:
      <ul>
        <li>The L1 tree structure and <em>R</em><sub>L1</sub>;</li>
        <li>For each L2 anchor: its <em>R</em><sub>L2</sub>, proof &pi;<sub><em>j</em></sub>, and all nested entry data;</li>
        <li>The Ethereum transaction hash <em>tx</em> for on-chain verification.</li>
      </ul>
    </li>
  </ol>
</div>

<div class="diagram">
           L1 Proof Structure

    R_L2(a_0)    R_L2(a_1)    ...    R_L2(a_{m-1})
        \\            /                     |
         \\          /                      |
       H(R_L2_0 || R_L2_1)       ...      ...
               \\                          /
                \\________ ... ________/
                          |
                       R_L1  (L1 Merkle root)
                          |
                    tx on Ethereum
                          |
                  Ethereum consensus
                  (economic finality)</div>

<h3 id="proof-composition">5.3 Proof Composition and the Complete Chain</h3>

<div class="theorem">
  <p class="block-title">Theorem 5.3 (End-to-End Verifiability).</p>
  <p>
    For any entry <em>e</em> with identifier <em>id</em> and payload <em>P</em>, there exists a composed proof
    (&pi;<sub>L2</sub>, &pi;<sub>L1</sub>) such that the following chain is verifiable:
  </p>
  <p class="center-eq">
    (<em>id</em>, <em>P</em>) &xrarr;<sup><span class="fn">data_hash</span></sup>
    <em>l</em> &xrarr;<sup>&pi;<sub>L2</sub></sup>
    <em>R</em><sub>L2</sub> &xrarr;<sup>&pi;<sub>L1</sub></sup>
    <em>R</em><sub>L1</sub> &xrarr;<sup><em>tx</em></sup>
    Ethereum
  </p>
  <p>
    Each arrow in this chain is secured by a distinct mechanism:
  </p>
  <ul>
    <li>(<em>id</em>, <em>P</em>) &rarr; <em>l</em> : preimage resistance of Keccak-256 (Assumption 2.3)</li>
    <li><em>l</em> &rarr; <em>R</em><sub>L2</sub> : collision resistance of Keccak-256 via Merkle tree (Theorem 4.6)</li>
    <li><em>R</em><sub>L2</sub> &rarr; <em>R</em><sub>L1</sub> : collision resistance of Keccak-256 via Merkle tree (Theorem 4.6)</li>
    <li><em>R</em><sub>L1</sub> &rarr; Ethereum : economic finality of proof-of-stake consensus (Assumption 2.5)</li>
  </ul>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    By construction, <span class="fn">data_hash</span>(<em>id</em>, <em>P</em>) = <em>l</em> is a leaf of <em>T</em><sub>L2</sub>,
    hence the proof &pi;<sub>L2</sub> satisfies <span class="fn">Verify</span>(<em>l</em>, &pi;<sub>L2</sub>, <em>R</em><sub>L2</sub>) = <em>accept</em>
    by the correctness of tree construction (Definitions 4.3&ndash;4.4).
    Similarly, <em>R</em><sub>L2</sub> is a leaf of <em>T</em><sub>L1</sub>, so
    <span class="fn">Verify</span>(<em>R</em><sub>L2</sub>, &pi;<sub>L1</sub>, <em>R</em><sub>L1</sub>) = <em>accept</em>.
    Finally, <em>R</em><sub>L1</sub> is committed on-chain, so its immutability follows from Assumption 2.5.
    The composed trust chain holds because each link is secured independently:
    breaking any link requires either violating Keccak-256 collision resistance or reverting an Ethereum finalized transaction.
  </p>
  <p class="qed">&#9633;</p>
</div>


<!-- ═══════════════ &sect;6 VERIFICATION ═══════════════ -->

<h2 id="verification"><span class="section-num">6.</span>
  Verification Procedures
  
</h2>

<p>
  We now define the executable verification procedures. These algorithms constitute the core
  contribution of the system: they allow any party&mdash;without any trust relationship to the
  platform&mdash;to independently verify that a data record is intact and was included in an
  on-chain commitment. The only requirements are a Keccak-256 implementation and the JSON
  canonicalization algorithm defined in Section 3.
</p>

<h3 id="verify-single">6.1 Single-Entry Verification</h3>

<div class="note">
  <strong>For auditors:</strong> This procedure is fully self-contained. It requires only the proof
  file and a Keccak-256 implementation. No database access, API connection, or trust in the issuing
  system is needed.
</div>

<div class="definition">
  <p class="block-title">Algorithm 6.1 (Single-Entry Verification).</p>
  <p>
    <strong>Input:</strong> A single-entry proof containing: entry identifier <em>id</em>, payload <em>P</em>, claimed data hash <em>h</em>,
    L2 proof (&pi;<sub>L2</sub>, <em>R</em><sub>L2</sub>), and optionally L1 proof (&pi;<sub>L1</sub>, <em>R</em><sub>L1</sub>).<br>
    <strong>Output:</strong> <em>accept</em> or <em>reject</em> with diagnostic.
  </p>
</div>

<h4>Step 1 &mdash; Data integrity verification</h4>
<p>Verify that the payload has not been modified since registration.</p>
<pre><code>recalculated &larr; H(UTF8(id || S(P)))
assert recalculated == h

// Security basis: preimage resistance of Keccak-256
// If P has been altered in any way, recalculated &ne; h
// with probability 1 - 2^{-256}
// The id serves as a nonce ensuring hash uniqueness across entries</code></pre>

<h4>Step 2 &mdash; L2 Merkle inclusion verification</h4>
<p>Verify that the entry was included in the L2 anchor tree.</p>
<pre><code>c &larr; h
for each (s_j, d_j) in &pi;_L2:
    if d_j == "right":  c &larr; H(c || s_j)
    else:               c &larr; H(s_j || c)
assert c == R_L2

// Security basis: collision resistance of Keccak-256
// A valid proof for a non-included leaf would require
// finding a collision (O(2^128) operations)</code></pre>

<h4>Step 3 &mdash; L1 chain verification (when present)</h4>
<p>Verify that the L2 anchor is itself committed to Ethereum via the L1 tree.</p>
<pre><code>// Verify the L2 root is linked correctly
assert &pi;_L1.l2_merkle_root == R_L2

c &larr; R_L2
for each (s_j, d_j) in &pi;_L1.siblings:
    if d_j == "right":  c &larr; H(c || s_j)
    else:               c &larr; H(s_j || c)
assert c == R_L1

// Security basis: collision resistance of Keccak-256 (for the Merkle proof)
//                 + Ethereum finality (for on-chain immutability of R_L1)</code></pre>

<h4>Step 4 &mdash; On-chain verification (optional)</h4>
<p>For maximum assurance, verify <em>R</em><sub>L1</sub> against the Ethereum blockchain.</p>
<pre><code>// Retrieve transaction tx_hash from the Ethereum network
// Extract the Merkle root stored in the transaction data
// Assert it matches R_L1
//
// This step transitions trust from the proof file to the
// Ethereum consensus mechanism itself</code></pre>

<div class="theorem">
  <p class="block-title">Theorem 6.2 (Verification Completeness).</p>
  <p>
    If Algorithm 6.1 accepts on all steps, then:
  </p>
  <ol>
    <li>The payload <em>P</em> is identical to the payload that was originally recorded (by Corollary 3.4).</li>
    <li>That payload was included in the L2 Merkle tree with root <em>R</em><sub>L2</sub> (by Theorem 4.6).</li>
    <li>If L1 is present: <em>R</em><sub>L2</sub> was committed to Ethereum via <em>R</em><sub>L1</sub>,
      and that commitment is economically irreversible (by Theorem 4.6 and Assumption 2.5).</li>
  </ol>
  <p>
    Breaking any of these guarantees requires either finding a Keccak-256 collision
    (<em>O</em>(2<sup>128</sup>) operations) or reverting an Ethereum finalized block
    (requiring corruption of &ge; 1/3 of staked ETH).
  </p>
</div>

<h3 id="verify-batch">6.2 Batch Verification</h3>

<div class="definition">
  <p class="block-title">Algorithm 6.3 (L2 Batch Verification).</p>
  <p>
    <strong>Input:</strong> An L2 batch proof file containing <em>n</em> entries with payloads, data hashes,
    tree structure, and claimed root <em>R</em><sub>L2</sub>.<br>
    <strong>Output:</strong> <em>accept</em> or <em>reject</em> with per-entry diagnostics.
  </p>
  <ol>
    <li>For each entry <em>e<sub>i</sub></em>: verify <span class="fn">data_hash</span>(<em>id<sub>i</sub></em>, <em>P<sub>i</sub></em>) = <em>h<sub>i</sub></em>.</li>
    <li>Reconstruct the complete Merkle tree from the leaf hashes (<em>h</em><sub>0</sub>, &hellip;, <em>h</em><sub><em>n</em>&minus;1</sub>).</li>
    <li>Verify the reconstructed root equals <em>R</em><sub>L2</sub>.</li>
    <li>Optionally: verify each individual proof &pi;<sub><em>i</em></sub> against <em>R</em><sub>L2</sub>.</li>
  </ol>
</div>

<div class="remark">
  <p class="block-title">Remark 6.4 (Batch vs. individual verification).</p>
  <p>
    Batch verification via tree reconstruction (step 2&ndash;3 of Algorithm 6.3) is strictly stronger than individual
    proof verification: it confirms not only that each entry is included, but that <em>no other entries</em>
    exist in the tree beyond those listed in the proof file. This detects a class of attacks where an
    adversary might insert additional entries into the tree without reporting them.
  </p>
</div>

<h3 id="verify-e2e">6.3 End-to-End Chain Verification</h3>

<div class="definition">
  <p class="block-title">Algorithm 6.5 (Full Chain Verification).</p>
  <p>
    <strong>Input:</strong> An L1 batch proof containing <em>m</em> L2 anchors, each with their entries.<br>
    <strong>Output:</strong> <em>accept</em> or <em>reject</em> with per-level diagnostics.
  </p>
  <ol>
    <li><strong>Entry level:</strong> For each entry in each L2 anchor, verify <span class="fn">data_hash</span>(<em>id<sub>i</sub></em>, <em>P<sub>i</sub></em>) = <em>h<sub>i</sub></em>.</li>
    <li><strong>L2 level:</strong> For each L2 anchor <em>a<sub>j</sub></em>, reconstruct its Merkle tree and verify the root equals <em>R</em><sub>L2</sub>(<em>a<sub>j</sub></em>).</li>
    <li><strong>L1 level:</strong> Reconstruct the L1 Merkle tree from the verified L2 roots and verify the root equals <em>R</em><sub>L1</sub>.</li>
    <li><strong>Ethereum level:</strong> Verify <em>R</em><sub>L1</sub> against the on-chain transaction.</li>
  </ol>
</div>

<div class="theorem">
  <p class="block-title">Theorem 6.6 (Chain verification soundness).</p>
  <p>
    If Algorithm 6.5 accepts, then every entry <em>e</em> in every L2 anchor satisfies the complete
    trust chain of Theorem 5.3. Moreover, tree reconstruction at both levels ensures no undisclosed
    entries or anchors exist. The security guarantee reduces to:
  </p>
  <p class="center-eq">
    Pr[forgery] &le; Pr[Keccak-256 collision] + Pr[Ethereum revert] &le; <em>O</em>(2<sup>&minus;128</sup>) + &epsilon;<sub>Eth</sub>
  </p>
  <p>
    where &epsilon;<sub>Eth</sub> is the probability of reverting an Ethereum finalized block (economically negligible
    under Assumption 2.5).
  </p>
</div>


<!-- ═══════════════ &sect;7 SECURITY ANALYSIS ═══════════════ -->

<h2 id="security-analysis"><span class="section-num">7.</span>
  Security Analysis
  
</h2>

<p>
  We formalize the security properties of the proof system as theorems whose validity reduces
  to the two assumptions stated in Section 2. This reduction is the key contribution of this
  analysis: it shows that the platform introduces <em>no additional trust assumptions</em> beyond
  the mathematical properties of Keccak-256 and the economic properties of Ethereum.
</p>

<h3 id="binding-security">7.1 Binding Security (Reduction to Keccak-256)</h3>

<div class="theorem">
  <p class="block-title">Theorem 7.1 (Data Binding).</p>
  <p>
    Let <em>P</em> be a registered payload with identifier <em>id</em> and data hash <em>h</em> = <span class="fn">data_hash</span>(<em>id</em>, <em>P</em>).
    Under Assumption 2.3, no adversary can produce <em>P'</em> &ne; <em>P</em> such that
    <span class="fn">data_hash</span>(<em>id</em>, <em>P'</em>) = <em>h</em>, except with probability at most 2<sup>&minus;256</sup>.
  </p>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    The function <span class="fn">data_hash</span>(<em>id</em>, &middot;) is a composition of deterministic injective functions
    (identity on <em>id</em>, <span class="fn">canonicalize</span>, <code>JSON.stringify</code>, string concatenation, <span class="fn">UTF8</span>)
    followed by <span class="fn">H</span>. For a fixed <em>id</em>, if <em>P'</em> &ne; <em>P</em> and at least one key-value pair
    differs, then <span class="fn">S</span>(<em>P'</em>) &ne; <span class="fn">S</span>(<em>P</em>) by the
    injectivity of canonicalization on distinct objects, hence
    <em>id</em> &#8214; <span class="fn">S</span>(<em>P'</em>) &ne;
    <em>id</em> &#8214; <span class="fn">S</span>(<em>P</em>), and
    <span class="fn">UTF8</span>(<em>id</em> &#8214; <span class="fn">S</span>(<em>P'</em>)) &ne;
    <span class="fn">UTF8</span>(<em>id</em> &#8214; <span class="fn">S</span>(<em>P</em>)) by the injectivity of UTF-8.
    Therefore finding <em>P'</em> &ne; <em>P</em> with the same hash requires finding a preimage collision
    under <span class="fn">H</span>, contradicting Assumption 2.3.
    Moreover, distinct entry identifiers guarantee distinct digests even for identical payloads,
    preventing Merkle root collisions across anchoring batches.
  </p>
  <p class="qed">&#9633;</p>
</div>

<div class="theorem">
  <p class="block-title">Theorem 7.2 (Inclusion Binding).</p>
  <p>
    Under Assumption 2.2, for a fixed Merkle root <em>R</em>, no adversary can produce a leaf
    <em>l'</em> &ne; <em>l</em> and a proof &pi;' such that <span class="fn">Verify</span>(<em>l'</em>, &pi;', <em>R</em>) = <em>accept</em>,
    except with negligible probability bounded by <em>O</em>(2<sup>&minus;128</sup>).
  </p>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    This is a direct consequence of Theorem 4.6 (Merkle proof soundness). The proof is by reduction:
    an adversary breaking inclusion binding can be transformed into an adversary finding Keccak-256
    collisions. Since the tree has depth <em>d</em>, at most <em>d</em> hash evaluations are performed
    per verification, and a forgery implies a collision at some level. The reduction is tight:
    one forgery yields exactly one collision.
  </p>
  <p class="qed">&#9633;</p>
</div>

<div class="theorem">
  <p class="block-title">Theorem 7.3 (Dual-Layer Binding).</p>
  <p>
    Under Assumption 2.2, for fixed roots (<em>R</em><sub>L2</sub>, <em>R</em><sub>L1</sub>),
    the composed proof system inherits the collision resistance of each layer independently.
    Specifically, forging an entry's inclusion in <em>R</em><sub>L1</sub> requires either:
  </p>
  <ul>
    <li>a collision in the L2 tree (to falsify <em>l</em> &rarr; <em>R</em><sub>L2</sub>), or</li>
    <li>a collision in the L1 tree (to falsify <em>R</em><sub>L2</sub> &rarr; <em>R</em><sub>L1</sub>).</li>
  </ul>
  <p>
    Both require <em>O</em>(2<sup>128</sup>) operations under Assumption 2.2. The total forgery
    probability is bounded by the sum: Pr[forge] &le; 2 &middot; <em>O</em>(2<sup>&minus;128</sup>),
    which remains negligible.
  </p>
</div>

<h3 id="finality-security">7.2 Finality Security (Reduction to Ethereum)</h3>

<div class="theorem">
  <p class="block-title">Theorem 7.4 (Immutability of Commitment).</p>
  <p>
    Once <em>R</em><sub>L1</sub> is published in a finalized Ethereum block, the commitment is
    irreversible under Assumption 2.5. Consequently, any proof that verifies against <em>R</em><sub>L1</sub>
    at time <em>t</em> will continue to verify at any future time <em>t'</em> &gt; <em>t</em>,
    as long as Ethereum consensus maintains its finality guarantees.
  </p>
</div>

<div class="proof-block">
  <p class="block-title">Proof.</p>
  <p>
    Under Gasper [<a href="#ref-gasper">6</a>], a finalized block can only be reverted if at least 1/3
    of validators collude, which results in the slashing (destruction) of their staked capital.
    The economic cost of such an attack exceeds the value of any individual commitment by orders
    of magnitude. The verification function <span class="fn">Verify</span> is a pure function of
    (<em>l</em>, &pi;, <em>R</em>)&mdash;it depends on no mutable state&mdash;so its output is
    time-invariant as long as <em>R</em> remains on-chain.
  </p>
  <p class="qed">&#9633;</p>
</div>

<div class="remark">
  <p class="block-title">Remark 7.5 (Nature of the security guarantee).</p>
  <p>
    The system provides two qualitatively different types of security. The <em>computational</em> guarantee
    (Keccak-256) is unconditional in the sense that no amount of capital can accelerate a collision attack
    beyond the O(2<sup>128</sup>) bound&mdash;it is limited by physics and mathematics.
    The <em>economic</em> guarantee (Ethereum) is conditional on the assumption that rational actors will
    not destroy billions of dollars in capital to revert a single commitment. These two pillars reinforce
    each other: even if one's confidence in either assumption weakens, the other continues to provide
    substantial protection.
  </p>
</div>

<h3 id="composition-security">7.3 Composition Security</h3>

<div class="theorem">
  <p class="block-title">Theorem 7.6 (Security of the Complete System).</p>
  <p>
    Under Assumptions 2.2, 2.3, and 2.5, the proof system provides the following guarantees
    for any entry <em>e</em> with a verified proof chain:
  </p>
  <table>
    <tr><th>Property</th><th>Guarantee</th><th>Reduces to</th></tr>
    <tr>
      <td><strong>Integrity</strong>: payload is unaltered</td>
      <td>Pr[undetected alteration] &le; 2<sup>&minus;256</sup></td>
      <td>Preimage resistance (Assumption 2.3)</td>
    </tr>
    <tr>
      <td><strong>Inclusion</strong>: entry was in the committed tree</td>
      <td>Pr[false inclusion] &le; <em>O</em>(2<sup>&minus;128</sup>)</td>
      <td>Collision resistance (Assumption 2.2)</td>
    </tr>
    <tr>
      <td><strong>Non-repudiation</strong>: commitment cannot be erased</td>
      <td>Requires &ge; 1/3 staked ETH (&gt; $30B)</td>
      <td>Ethereum finality (Assumption 2.5)</td>
    </tr>
    <tr>
      <td><strong>Independence</strong>: verification needs no trusted third party</td>
      <td>Requires only Keccak-256 + JSON sort</td>
      <td>Mathematical determinism</td>
    </tr>
  </table>
</div>


<!-- ═══════════════ &sect;8 PROPERTIES ═══════════════ -->

<h2 id="properties"><span class="section-num">8.</span>
  Formal Properties of the Proof System
  
</h2>

<p>
  We conclude by summarizing the formal properties that distinguish this proof system.
</p>

<div class="theorem">
  <p class="block-title">Property 8.1 (Self-Containment).</p>
  <p>
    Every proof artifact carries all information necessary for verification. No external service,
    database, or network connection is required. Proofs remain verifiable indefinitely, even if the
    issuing platform is decommissioned, as long as the verifier possesses a Keccak-256 implementation
    and the recursive alphabetical key sorting algorithm.
  </p>
</div>

<div class="theorem">
  <p class="block-title">Property 8.2 (Deterministic Reproducibility).</p>
  <p>
    The entire pipeline&mdash;from payload canonicalization to Merkle tree construction to proof
    verification&mdash;is deterministic. Given identical inputs, any correct implementation in any
    programming language will produce identical outputs. This eliminates ambiguity in dispute resolution
    and enables automated compliance auditing.
  </p>
</div>

<div class="theorem">
  <p class="block-title">Property 8.3 (Logarithmic Proof Complexity).</p>
  <p>
    A single-entry proof requires <em>O</em>(log <em>n</em>) hash digests for L2 inclusion and
    <em>O</em>(log <em>m</em>) for L1 inclusion, where <em>n</em> is the L2 batch size and <em>m</em>
    the number of L2 anchors in the L1 batch. Both verification time and proof size scale logarithmically,
    ensuring the system remains efficient regardless of total data volume.
  </p>
</div>

<div class="theorem">
  <p class="block-title">Property 8.4 (Progressive Finality).</p>
  <p>
    The dual-layer architecture provides two tiers of assurance:
  </p>
  <ul>
    <li><strong>L2 finality:</strong> cryptographic binding to a Merkle root, verifiable offline.
      Trust basis: collision resistance of Keccak-256.</li>
    <li><strong>L1 finality:</strong> on-chain commitment to Ethereum.
      Trust basis: Keccak-256 collision resistance <em>plus</em> Ethereum economic finality.</li>
  </ul>
  <p>
    Each layer independently provides value. L2 proofs are valid even without L1 anchoring;
    L1 anchoring adds an additional, independent guarantee.
  </p>
</div>

<div class="theorem">
  <p class="block-title">Property 8.5 (Zero Trust Architecture).</p>
  <p>
    The verification procedure does not require trust in the platform operator, the database administrator,
    or any intermediary. The guarantees derive exclusively from:
  </p>
  <ul>
    <li>the mathematical properties of the Keccak-256 sponge function (Definitions 2.1&ndash;2.3);</li>
    <li>the economic properties of the Ethereum proof-of-stake consensus (Assumption 2.5).</li>
  </ul>
  <p>
    This separation of proof generation (trusted) from proof verification (trustless) is a
    fundamental design property of the system.
  </p>
</div>


<!-- ═══════════════ &sect;9 REFERENCES ═══════════════ -->

<h2 id="references"><span class="section-num">9.</span>
  References
  
</h2>

<ol>
  <li id="ref-merkle">
    R. C. Merkle, &ldquo;A Digital Signature Based on a Conventional Encryption Function,&rdquo;
    in <em>Advances in Cryptology &mdash; CRYPTO '87</em>, Lecture Notes in Computer Science, vol. 293,
    Springer, 1988, pp. 369&ndash;378.
  </li>
  <li id="ref-ethereum">
    V. Buterin, &ldquo;Ethereum: A Next-Generation Smart Contract and Decentralized Application Platform,&rdquo;
    Ethereum White Paper, 2014.
  </li>
  <li id="ref-keccak">
    G. Bertoni, J. Daemen, M. Peeters, and G. Van Assche, &ldquo;Keccak,&rdquo; in <em>Advances in Cryptology
    &mdash; EUROCRYPT 2013</em>, Lecture Notes in Computer Science, vol. 7881, Springer, 2013, pp. 313&ndash;314.
  </li>
  <li id="ref-fips">
    NIST, &ldquo;SHA-3 Standard: Permutation-Based Hash and Extendable-Output Functions,&rdquo;
    FIPS PUB 202, August 2015.
  </li>
  <li id="ref-sponge">
    G. Bertoni, J. Daemen, M. Peeters, and G. Van Assche, &ldquo;Sponge Functions,&rdquo;
    ECRYPT Hash Workshop, 2007.
  </li>
  <li id="ref-gasper">
    V. Buterin, D. Hernandez, T. Kamphefner, K. Pham, Z. Qiao, D. Ryan, J. Sin, Y. Wang, and Y. X. Zhang,
    &ldquo;Combining GHOST and Casper,&rdquo; arXiv:2003.03052, 2020.
  </li>
  <li>
    R. C. Merkle, &ldquo;Protocols for Public Key Cryptosystems,&rdquo;
    in <em>Proc. IEEE Symposium on Security and Privacy</em>, 1980, pp. 122&ndash;134.
  </li>
</ol>

<footer>
  Data Integrity Platform &mdash; Proof Generation and Verification Specification v2.0
  
</footer>

</body>
</html>`;
