import type { ActiveChallenge, ChallengeCategory } from './types';

export interface ConceptualQuestion {
  id: string;
  category: ChallengeCategory;
  prompt: string;
  correctOption: string;
  distractors: readonly [string, string, string, string];
}

export const CATEGORY_LABELS: Record<ChallengeCategory, string> = {
  formal_verification: 'Formal Verification',
  blockchain: 'Blockchain & Consensus',
  cryptography: 'Cryptography',
};

export const CONCEPTUAL_QUESTIONS: readonly ConceptualQuestion[] = [
  // --- Formal Verification (20) ---
  {
    id: 'fv-cook-completeness',
    category: 'formal_verification',
    prompt:
      "In Cook's Relative Completeness Theorem (1978) for Hoare Logic, what extra condition on the assertion language is required to prove every valid triple {P} C {Q}?",
    correctOption:
      'Expressiveness: the assertion language must be able to express the weakest precondition (or strongest postcondition) of any command and formula.',
    distractors: [
      'Full decidability of Peano arithmetic used inside the assertions.',
      'Restricting programs to contain no while loops or mutual recursion.',
      'That every assertion formula reduces directly to propositional logic (SAT).',
      'That operational semantics be strictly deterministic and completely free of side effects.',
    ],
  },
  {
    id: 'fv-alpern-schneider',
    category: 'formal_verification',
    prompt:
      'According to the Alpern–Schneider decomposition theorem for infinite trace properties in formal verification, which statement is correct?',
    correctOption:
      'Every trace property can be expressed as the intersection of a safety property (closed set) and a liveness property (dense set).',
    distractors: [
      'Every liveness property can be reduced to a safety invariant using bounded clock variables.',
      'Safety and liveness properties form a disjoint partition of all trace properties.',
      'Any property refutable by a finite prefix is classified as strong liveness.',
      'Fairness properties do not admit a topological decomposition into safety and liveness.',
    ],
  },
  {
    id: 'fv-curry-howard-peirce',
    category: 'formal_verification',
    prompt:
      "Under the Curry–Howard correspondence, why is the type of Peirce's Law, ((A -> B) -> A) -> A, NOT inhabited in the pure simply typed lambda calculus?",
    correctOption:
      "Because simply typed lambda calculus corresponds to intuitionistic logic, where Peirce's Law is equivalent to the law of excluded middle and requires control operators like call/cc.",
    distractors: [
      'Because higher-order types (functions taking functions) are disallowed in the simply typed lambda calculus.',
      'Because the type violates strong normalization and produces terms without a normal form.',
      "Because Peirce's Law can only be inhabited when A and B are finite inductive types.",
      'Because simply typed lambda calculus lacks System F parametric polymorphism.',
    ],
  },
  {
    id: 'fv-bisimulation-trace',
    category: 'formal_verification',
    prompt:
      'Consider two CCS/LTS processes: P = a.(b + c) and Q = a.b + a.c. Which relation between P and Q is true?',
    correctOption:
      'P and Q are trace-equivalent, but they are NOT bisimilar because they differ in branching choice timing and deadlock behavior.',
    distractors: [
      'P and Q are strongly bisimilar, yet have distinct sets of finite traces.',
      'P and Q are neither trace-equivalent nor bisimilar.',
      'P and Q are weakly bisimilar even without internal τ actions.',
      'Trace equivalence implies strong bisimulation in any finite nondeterministic LTS.',
    ],
  },
  {
    id: 'fv-ltl-vs-ctl',
    category: 'formal_verification',
    prompt:
      'Regarding the expressive power of the temporal logics LTL and CTL in model checking, which statement is true?',
    correctOption:
      'LTL and CTL are incomparable: FG p (eventually always p) is expressible in LTL but not CTL, while AG EF p (resetability) is expressible in CTL but not LTL.',
    distractors: [
      'CTL is strictly more expressive than LTL because it includes the path quantifiers A and E.',
      'LTL is strictly more expressive than CTL because it reasons over complete infinite traces.',
      'Every CTL formula translates equivalently into LTL by dropping the A and E quantifiers.',
      'AG EF p in CTL is logically equivalent to GF p in LTL on every Kripke structure.',
    ],
  },
  {
    id: 'fv-rice-theorem',
    category: 'formal_verification',
    prompt:
      "What is the precise statement of Rice's Theorem in computability theory and program verification?",
    correctOption:
      'Every non-trivial semantic property of Turing machines (satisfied by some recursively enumerable languages and not others) is undecidable.',
    distractors: [
      'Every syntactic or semantic property of a program containing loops is undecidable.',
      'Only termination properties are undecidable; output properties are decidable.',
      'Semantic properties of deterministic finite automata are undecidable whenever there are more than two states.',
      'Every non-trivial program property is semi-decidable (recursively enumerable).',
    ],
  },
  {
    id: 'fv-total-correctness-variant',
    category: 'formal_verification',
    prompt:
      'To prove TOTAL correctness (not just partial correctness) of a while loop in Hoare Logic, what must be demonstrated in addition to the loop invariant?',
    correctOption:
      'A variant (ranking) function mapping states into a well-founded set (such as ℕ with <) that strictly decreases on every iteration.',
    distractors: [
      'That the boolean loop guard references no shared mutable variables.',
      'That the postcondition implies the invariant without relying on the negated guard.',
      'That the loop body is both idempotent and commutative.',
      'That the maximum iteration count is a constant known at compile time.',
    ],
  },
  {
    id: 'fv-abstract-interpretation-widening',
    category: 'formal_verification',
    prompt:
      'In Abstract Interpretation (Cousot & Cousot), what is the role of the widening operator (∇) in abstract domains such as intervals?',
    correctOption:
      'To enforce finite-step convergence of fixed-point iteration in lattices of infinite height while preserving soundness (over-approximation).',
    distractors: [
      'To guarantee exact completeness by eliminating every false positive introduced by abstraction.',
      'To replace the Galois connection with an exact bijection between concrete and abstract states.',
      'To reduce SAT solving to polynomial time on Horn clauses.',
      'To compress counterexample traces during symbolic BDD model checking.',
    ],
  },
  {
    id: 'fv-smt-cdcl-t',
    category: 'formal_verification',
    prompt:
      'In the DPLL(T) / CDCL(T) architecture used by SMT solvers (such as Z3 and CVC5), how does the SAT core interact with the theory solver T?',
    correctOption:
      'The SAT core proposes partial assignments to boolean abstractions, and the T-solver checks theory consistency, returning theory conflict clauses (lemmas) and theory propagations.',
    distractors: [
      'The T-solver first lowers all real arithmetic formulas into equivalent boolean circuits via full bit-blasting.',
      'The SAT core runs only after the T-solver removes all quantifiers via Fourier–Motzkin elimination.',
      'Both layers execute independently without exchanging learned clauses to preserve modularity.',
      'The T-solver replaces non-chronological CDCL backtracking with breadth-first search.',
    ],
  },
  {
    id: 'fv-dependent-equality',
    category: 'formal_verification',
    prompt:
      'In proof assistants based on Dependent Type Theory (Lean / Coq), what distinguishes definitional equality from propositional equality?',
    correctOption:
      'Definitional equality is checked automatically by the type-checker via computational reduction, whereas propositional equality is a type requiring an explicit proof term.',
    distractors: [
      'Definitional equality applies only to integers, whereas propositional equality applies only to functions.',
      'Propositional equality is always decided by the kernel; definitional equality requires manual tactics.',
      'Definitional equality implies functional extensionality by default across all intensional systems.',
      'Propositional equality cannot be used for rewriting inside dependent types.',
    ],
  },
  {
    id: 'fv-goedel-incompleteness',
    category: 'formal_verification',
    prompt:
      "What does Gödel's First Incompleteness Theorem guarantee about any consistent, effectively axiomatized formal system capable of expressing basic arithmetic?",
    correctOption:
      'There exists at least one statement true in the standard model of natural numbers that is neither provable nor refutable within the system.',
    distractors: [
      'No consistent formal system can prove any theorem about prime numbers.',
      'Classical propositional logic is incomplete and admits tautologies without finite derivations.',
      'An inconsistent formal system cannot derive contradictions about arithmetic.',
      'Adding finitely many axioms permanently eliminates incompleteness in Peano arithmetic.',
    ],
  },
  {
    id: 'fv-bmc-vs-k-induction',
    category: 'formal_verification',
    prompt:
      'What is the fundamental difference between pure Bounded Model Checking (BMC) and k-induction for safety invariants?',
    correctOption:
      'Pure BMC searches for counterexamples up to depth k without proving global absence of bugs, whereas k-induction adds an inductive step over k transitions to prove the invariant for all infinite traces.',
    distractors: [
      'BMC proves arbitrary liveness properties, whereas k-induction works only on acyclic state machines.',
      'k-induction replaces SAT/SMT solving with explicit enumeration of all reachable states.',
      'BMC is complete for arbitrary infinite-state systems at k = 1 without a completeness threshold.',
      'k-induction omits the base case and checks only the inductive step from arbitrary states.',
    ],
  },
  {
    id: 'fv-separation-logic-frame',
    category: 'formal_verification',
    prompt:
      "In Separation Logic (Reynolds / O'Hearn), what is the purpose of the Frame Rule ({P} C {Q} => {P * R} C {Q * R}) for modular pointer reasoning?",
    correctOption:
      'It preserves assertions about disjoint heap regions (R) untouched by command C, enabling local reasoning without re-analyzing the entire heap.',
    distractors: [
      'It allows two distinct pointers to alias the same memory address safely.',
      'It compiles any lock-based concurrent program into an equivalent sequential program.',
      'It eliminates the need for loop invariants when verifying linked lists and trees.',
      'It guarantees that a garbage collector automatically reclaims every heap cell described by R.',
    ],
  },
  {
    id: 'fv-cegar-spurious',
    category: 'formal_verification',
    prompt:
      'In the CEGAR (Counterexample-Guided Abstraction Refinement) loop, what happens when a counterexample found in the abstract model turns out to be spurious in the concrete system?',
    correctOption:
      'The algorithm refines the abstraction by adding new predicates (for example via Craig interpolation) to rule out that spurious trace on the next iteration.',
    distractors: [
      'The verifier immediately terminates and declares the concrete system provably safe.',
      'The concrete system is simplified by deleting the transitions that diverged from the abstract model.',
      'The spurious counterexample is reported as a real bug because sound abstractions never produce false positives.',
      'The abstraction is permanently discarded in favor of random fuzzing.',
    ],
  },
  {
    id: 'fv-buchi-omega',
    category: 'formal_verification',
    prompt:
      'In automata-theoretic LTL model checking (M |= φ), how is verifying satisfaction reduced to a graph problem?',
    correctOption:
      'Construct a Büchi automaton for the negation ¬φ, take its synchronous product with M, and check language emptiness L(M × A_¬φ) = ∅ (no reachable accepting cycle).',
    distractors: [
      'Build a deterministic finite automaton for φ and check whether every accepting state is reachable in 1 step.',
      'Convert M into a context-free grammar and test equivalence of finite languages.',
      'Check that the Büchi automaton of φ contains no cycles in its state graph.',
      'Simulate M for a fixed number of steps equal to the number of subformulas of φ.',
    ],
  },
  {
    id: 'fv-pdr-ic3',
    category: 'formal_verification',
    prompt:
      'What key idea makes IC3 / PDR (Property Directed Reachability) effective at proving invariants on large state spaces?',
    correctOption:
      'It incrementally maintains frame-indexed relative inductive over-approximations and blocks bad states backward using local single-step SAT queries without unrolling the transition relation.',
    distractors: [
      'It constructs the exact BDD of the entire reachable state set before checking the property.',
      'It unrolls the transition relation up to the full system diameter into one monolithic SAT formula.',
      'It replaces boolean logic with Monte Carlo probabilistic sampling over finite traces.',
      'It requires the user to supply a fully strengthened inductive invariant upfront.',
    ],
  },
  {
    id: 'fv-coinductive-productivity',
    category: 'formal_verification',
    prompt:
      'In proof assistants supporting coinductive types (such as infinite streams), what condition replaces the structural decrease required for recursion on inductive types?',
    correctOption:
      'Productivity (guardedness): corecursive calls must be guarded under constructors so that each subsequent output element is produced in finite time.',
    distractors: [
      'Weak normalization: every coinductive expression must reduce to a finite value before evaluation.',
      'Strict linearity: each stream variable may be read at most once.',
      'Domain finiteness: the element type of the stream must be finite and enumerable.',
      'Commutativity of the generator function over all pairs of natural indices.',
    ],
  },
  {
    id: 'fv-univalence-hott',
    category: 'formal_verification',
    prompt:
      "In Homotopy Type Theory (HoTT), what does Voevodsky's Univalence Axiom state?",
    correctOption:
      'The type of equalities between two types (A = B) is equivalent to the type of equivalences between them (A ≃ B), enabling automatic transport of structures and proofs across isomorphisms.',
    distractors: [
      'Every inhabited type has at most one inhabitant (universal proof irrelevance).',
      'The classical axiom of choice implies decidable equality for every function type.',
      'All higher inductive types collapse to discrete sets at homotopy level 0.',
      'Definitional equality and function equivalence coincide without any axiom.',
    ],
  },
  {
    id: 'fv-presburger-vs-peano',
    category: 'formal_verification',
    prompt:
      'What fundamental contrast separates Presburger Arithmetic from Peano Arithmetic with respect to automated decidability?',
    correctOption:
      'Presburger Arithmetic (integer addition and order, without general multiplication) is decidable, whereas Peano Arithmetic (addition and multiplication) is undecidable.',
    distractors: [
      'Both are decidable in polynomial time via Fourier–Motzkin elimination.',
      'Peano Arithmetic is decidable thanks to mathematical induction, while Presburger Arithmetic is undecidable.',
      'Presburger Arithmetic includes multiplication of free variables but omits logical negation.',
      'No first-order arithmetic theory with quantifiers over ℤ is decidable.',
    ],
  },
  {
    id: 'fv-tla-stuttering',
    category: 'formal_verification',
    prompt:
      "In TLA+ (Temporal Logic of Actions), why are action specifications written as [A]_v (meaning A ∨ v' = v) to enforce stuttering invariance?",
    correctOption:
      'To enable compositional refinement: a lower-level implementation with finer internal steps that leave observable variables v unchanged still satisfies the abstract specification.',
    distractors: [
      'To forbid any process from executing two consecutive actions without changing state.',
      'Because the TLC model checker cannot evaluate formulas containing the temporal operator □.',
      'To ensure every TLA+ specification is automatically deadlock-free.',
      'To force all state variables to have strictly finite domains.',
    ],
  },

  // --- Blockchain & Consensus (20) ---
  {
    id: 'bc-flp-impossibility',
    category: 'blockchain',
    prompt:
      'What does the FLP impossibility theorem (Fischer–Lynch–Paterson, 1985) prove?',
    correctOption:
      'In a purely asynchronous network, no deterministic consensus protocol can guarantee both safety and liveness even with just 1 crash failure.',
    distractors: [
      'In synchronous networks, Byzantine consensus is impossible with more than 1/4 malicious nodes.',
      'Randomized consensus protocols also cannot terminate with probability 1 in asynchronous networks.',
      'Consensus is impossible in any distributed network that ever experiences temporary partitions.',
      'Proof-of-Work bypasses FLP by achieving deterministic safety in constant time.',
    ],
  },
  {
    id: 'bc-bft-3f-plus-1',
    category: 'blockchain',
    prompt:
      'In partially synchronous BFT protocols (such as PBFT, Tendermint, and HotStuff), why is n >= 3f + 1 required to tolerate f Byzantine nodes?',
    correctOption:
      'To maintain liveness without waiting for f unresponsive nodes (quorum size n - f) while ensuring any two quorums intersect in at least f + 1 nodes (at least 1 honest node).',
    distractors: [
      'Because BLS signature aggregation requires at least 3f + 1 signers to be cryptographically valid.',
      'Because with 2f + 1 nodes it would be impossible to detect corrupted packets at the TCP layer.',
      'To guarantee that the leader of each view is honest in more than 75% of views.',
      'Because Merkle trees only balance when the validator count is congruent to 1 modulo 3.',
    ],
  },
  {
    id: 'bc-casper-ffg-slashing',
    category: 'blockchain',
    prompt:
      'In Casper FFG (Ethereum finality), which two slashing conditions enforce accountable safety across finalized checkpoints?',
    correctOption:
      'Double vote (two distinct attestations for the same target epoch) and surround vote (an attestation whose source->target span strictly encloses an earlier one).',
    distractors: [
      'Being offline for more than one epoch and proposing a block below 50% of the gas limit.',
      'Voting for an orphan block and delaying blob propagation by more than 4 seconds.',
      'Reusing the same BLS key across consecutive slots and omitting mempool transactions.',
      'Attesting without syncing full historical state and joining a staking pool.',
    ],
  },
  {
    id: 'bc-weak-subjectivity',
    category: 'blockchain',
    prompt:
      'Why do Proof-of-Stake blockchains require Weak Subjectivity (a recent trusted checkpoint) unlike pure Proof-of-Work?',
    correctOption:
      'Because old validator keys whose stake has already been withdrawn can sign an alternative historical chain at near-zero cost (Long-Range Attack), indistinguishable without a recent checkpoint.',
    distractors: [
      'Because Proof-of-Stake does not use collision-resistant hash functions to link block headers.',
      'Because PoS validators cannot verify digital signatures without querying a central oracle.',
      'Because PoS block headers omit timestamps and slot numbers.',
      'Because the heaviest-chain rule requires every node to run the exact same execution client.',
    ],
  },
  {
    id: 'bc-das-erasure-coding',
    category: 'blockchain',
    prompt:
      'How does Data Availability Sampling (DAS) let light nodes verify a block’s data availability without downloading the full block?',
    correctOption:
      'By extending the data with Reed–Solomon erasure coding (e.g., 2D) and KZG commitments so hiding any portion requires withholding a large fraction of the block, which a few random samples detect with high probability.',
    distractors: [
      'By trusting a 3-of-3 multisig signed by validators elected through Proof-of-Work.',
      'By compressing the entire block with gzip until it fits inside a single 1 KB UDP datagram.',
      'By keeping the block data only inside archive-node mempools for 7 days.',
      'By replacing all transactions with optimistic fraud proofs generated by the block proposer.',
    ],
  },
  {
    id: 'bc-optimistic-vs-zk',
    category: 'blockchain',
    prompt:
      'What is the core architectural difference between Optimistic Rollups and ZK-Rollups when validating state transitions on L1?',
    correctOption:
      'Optimistic Rollups assume validity unless a fraud proof (e.g., bisection game) challenges the state during a dispute window; ZK-Rollups require a cryptographic validity proof before accepting the new state.',
    distractors: [
      'Optimistic Rollups never post transaction data to L1, whereas ZK-Rollups always keep data off-chain.',
      'ZK-Rollups require no L1 data availability because their proofs are succinct.',
      'Optimistic Rollups provide instant L1 finality but require a circuit-specific trusted setup.',
      'ZK-Rollups work only on Proof-of-Work base layers.',
    ],
  },
  {
    id: 'bc-ghost-fork-choice',
    category: 'blockchain',
    prompt:
      'What advantage does the GHOST / LMD-GHOST fork-choice rule offer over classic Nakamoto longest-chain selection?',
    correctOption:
      'It accounts for the cumulative weight of the entire subtree (including uncle blocks or recent attestations), preserving strong security even with short block intervals and higher fork rates.',
    distractors: [
      'It completely eliminates 1-block reorganizations in asynchronous networks.',
      'It delivers deterministic finality without any BFT voting mechanism.',
      'It shrinks block headers by removing the parent block hash.',
      'It replaces transaction execution with random signature sampling.',
    ],
  },
  {
    id: 'bc-nothing-at-stake',
    category: 'blockchain',
    prompt:
      'In the classic "Nothing-at-Stake" problem of naive Proof-of-Stake, what perverse incentive arises during a fork and how do modern protocols neutralize it?',
    correctOption:
      'A rational validator would sign on every competing fork simultaneously at negligible cost; modern protocols neutralize this via cryptoeconomic slashing of equivocating votes.',
    distractors: [
      'Validators automatically burn their entire stake when voting for the losing fork; the fix is removing all penalties.',
      'Miners switch hashpower across coins; the fix is raising SHA-256 difficulty.',
      'Users replay transactions with zero fee; the fix is using random nonces instead of sequential ones.',
      'Light clients accept headerless blocks; the fix is requiring 6-confirmation SPV proofs.',
    ],
  },
  {
    id: 'bc-pbs-mev',
    category: 'blockchain',
    prompt:
      'What is the primary goal of Proposer-Builder Separation (PBS) in the context of MEV?',
    correctOption:
      'To mitigate validator centralization by separating the specialized block-building/ordering market from the lightweight role of proposing and attesting to blocks.',
    distractors: [
      'To eliminate all DEX arbitrage by making every transaction encrypted by default.',
      'To replace block gas limits with off-chain priority auctions outside the EVM.',
      'To prevent solo validators from receiving priority fees or consensus rewards.',
      'To increase slot latency so orphan blocks disappear from the P2P network.',
    ],
  },
  {
    id: 'bc-verkle-trees',
    category: 'blockchain',
    prompt:
      'Why do Verkle Trees dramatically shrink state proofs for stateless clients compared to Merkle Patricia Tries?',
    correctOption:
      'Because they use vector commitments (e.g., KZG/IPA) with a high branching factor, proving a child opening without including all sibling hashes at every level along the path.',
    distractors: [
      'Because they store state purely in volatile RAM and discard inactive keys after 1 epoch.',
      'Because they replace cryptographic hashes with LZ4 compression over sequential keys.',
      'Because they always have depth 1 regardless of the number of accounts.',
      'Because every block embeds a complete snapshot of the previous state tree.',
    ],
  },
  {
    id: 'bc-ebb-and-flow',
    category: 'blockchain',
    prompt:
      'According to the Availability vs. Finality trade-off (Ebb-and-Flow protocols such as Gasper), why does Ethereum combine LMD-GHOST with Casper FFG instead of using a single protocol?',
    correctOption:
      'No single protocol can guarantee both dynamic availability (progress under fluctuating participation) and safe finality under asynchrony; combining them yields a safely finalized prefix inside a dynamically available chain.',
    distractors: [
      'Because LMD-GHOST works only with Proof-of-Work while Casper FFG requires off-chain payment channels.',
      'Because Casper FFG produces blocks every second while LMD-GHOST only audits historical blocks.',
      'To let fewer than 1/3 of validators finalize checkpoints during network partitions.',
      'Because validators cannot sign attestations and propose blocks with the same keypair.',
    ],
  },
  {
    id: 'bc-hotstuff-linear',
    category: 'blockchain',
    prompt:
      'How does HotStuff reduce steady-state and view-change communication complexity to O(n) compared to quadratic/cubic costs in classic PBFT?',
    correctOption:
      'Through star-topology leader communication using threshold signatures (O(1) Quorum Certificates) plus an extra commit phase that avoids broadcasting O(n^2) proofs during leader changes.',
    distractors: [
      'By removing the leader completely and relying on all-to-all gossip flooding every round.',
      'By lowering the safety quorum threshold from 2f + 1 down to f + 1 validators.',
      'By running consensus exclusively among 3 fixed validators selected at genesis.',
      'By replacing partial synchrony with pure asynchrony and removing timeouts.',
    ],
  },
  {
    id: 'bc-selfish-mining',
    category: 'blockchain',
    prompt:
      'In Proof-of-Work Selfish Mining (Eyal & Sirer), how can a miner capture a disproportionate share of block rewards with less than 50% of total hashpower?',
    correctOption:
      'By withholding newly mined blocks on a private branch and releasing them strategically to orphan honest blocks, raising its relative reward share once difficulty adjusts.',
    distractors: [
      'By rewriting transactions confirmed hundreds of blocks earlier with zero computational work.',
      'By modifying SHA-256 to halve the difficulty target exclusively for its own blocks.',
      'By censoring all mempool transactions to force negative fees on competing miners.',
      'By forging ECDSA signatures on honest blocks to redirect coinbase payouts.',
    ],
  },
  {
    id: 'bc-nakamoto-latency-security',
    category: 'blockchain',
    prompt:
      'In the formal security analysis of Nakamoto consensus with network propagation delay Δ and block rate λ, what happens if the product λ·Δ grows too large?',
    correctOption:
      'Natural forks (orphan blocks) increase, fragmenting honest hashpower and pushing the effective adversarial attack threshold well below 50%.',
    distractors: [
      'Mining difficulty drops to zero and every block achieves instant deterministic finality.',
      'Merkle proof sizes grow exponentially with the number of transactions per block.',
      'The protocol automatically achieves 1/3 Byzantine safety under pure asynchrony.',
      'Only light clients lose sync while longest-chain security among miners stays unchanged.',
    ],
  },
  {
    id: 'bc-eip4844-blobs',
    category: 'blockchain',
    prompt:
      'In EIP-4844 (Proto-Danksharding), why are data blobs significantly cheaper for rollups than traditional calldata?',
    correctOption:
      'They have an independent multidimensional fee market, expose only KZG versioned hashes to the EVM, and are pruned by consensus nodes after a bounded window (~18 days) rather than bloating permanent state.',
    distractors: [
      'Because blobs are never propagated over P2P and remain solely on the sequencer server.',
      'Because the EVM executes blob opcodes for zero gas and stores them forever in the state trie.',
      'Because blobs eliminate the need for fraud or validity proofs on rollups.',
      'Because blobs are checked only by the block proposer without commitments or sampling.',
    ],
  },
  {
    id: 'bc-dls-partial-synchrony',
    category: 'blockchain',
    prompt:
      'How does the Partial Synchrony model (Dwork–Lynch–Stockmeyer, 1988) circumvent FLP impossibility in practical BFT protocols?',
    correctOption:
      'It assumes an unknown Global Stabilization Time (GST) after which messages between honest nodes arrive within bound Δ; protocols preserve safety always (even before GST) and guarantee liveness after GST.',
    distractors: [
      'It assumes no Byzantine faults can occur before GST.',
      'It sacrifices safety during asynchrony in order to keep constant-time liveness.',
      'It requires GPS-synchronized physical clocks with zero drift across all nodes.',
      'It restricts the protocol to crash faults only, disallowing malicious nodes.',
    ],
  },
  {
    id: 'bc-reentrancy-cei',
    category: 'blockchain',
    prompt:
      'Why does the Checks-Effects-Interactions (CEI) pattern mitigate classic reentrancy vulnerabilities in EVM smart contracts?',
    correctOption:
      'Because it updates all critical internal state (Effects) before transferring control to external contracts (Interactions), preventing a reentrant call from exploiting stale balances or flags.',
    distractors: [
      'Because it blocks the contract from ever receiving ETH via fallback or receive functions.',
      'Because it defers external calls to a subsequent block after consensus confirmation.',
      'Because it replaces every CALL opcode with DELEGATECALL capped at 2300 gas.',
      'Because it turns all state-mutating functions into read-only view functions during execution.',
    ],
  },
  {
    id: 'bc-utxo-vs-account',
    category: 'blockchain',
    prompt:
      'What key architectural difference separates the UTXO model (Bitcoin) from the Account model (Ethereum) regarding concurrency and replay protection?',
    correctOption:
      'UTXO transactions consume unique explicit outputs (aiding parallel validation and preventing replay naturally), whereas the Account model mutates global state and requires sequential per-account nonces.',
    distractors: [
      'The UTXO model requires global sequential wallet nonces, while the Account model needs no nonces.',
      'The Account model lets any two transactions validate in parallel without conflict detection.',
      'The UTXO model cannot express conditional spending scripts or multisig.',
      'The UTXO model stores cumulative address balances inside a mutable Merkle Patricia Trie.',
    ],
  },
  {
    id: 'bc-eclipse-attack',
    category: 'blockchain',
    prompt:
      'What characterizes a P2P Eclipse Attack on a blockchain node and what is its main impact on the victim?',
    correctOption:
      'The attacker monopolizes all peer connections of the victim node, isolating it from the honest network to feed it a manipulated chain view (enabling double-spends or co-opting its mining power).',
    distractors: [
      'The attacker extracts the validator private key by sniffing unauthenticated TLS packets.',
      'The attacker floods the mempool with high-fee transactions to halt block production globally.',
      'The attacker overwrites deployed smart-contract bytecode directly inside the state trie.',
      'The attacker exploits Keccak-256 collisions to produce two distinct blocks with the same header hash.',
    ],
  },
  {
    id: 'bc-validium-vs-zkrollup',
    category: 'blockchain',
    prompt:
      'In L2 scaling, what is the primary trust-assumption difference between a ZK-Rollup and a Validium?',
    correctOption:
      'Both enforce state-transition validity via L1 ZK proofs, but a Validium keeps transaction data off-chain (e.g., with a DAC), which can block state reconstruction and forced exits if data is withheld.',
    distractors: [
      'A Validium relies on 7-day optimistic fraud proofs, whereas a ZK-Rollup uses validity proofs.',
      'A Validium lets the operator forge balances and steal funds without breaking ZK circuit soundness.',
      'A ZK-Rollup posts no state root commitments to L1, unlike a Validium.',
      'A Validium offers strictly stronger data availability guarantees than L1 itself.',
    ],
  },

  // --- Cryptography (20) ---
  {
    id: 'cr-ecdsa-nonce-reuse',
    category: 'cryptography',
    prompt:
      'In ECDSA, what happens if the same ephemeral nonce k is reused to sign two different messages with hashes z₁ != z₂ under the same private key d?',
    correctOption:
      'Both signatures share r, allowing recovery of k = (z₁ - z₂)(s₁ - s₂)^(-1) mod n and immediate extraction of the private key d = r^(-1)(s₁·k - z₁) mod n.',
    distractors: [
      'Only the second signature fails verification, while d remains completely hidden.',
      'The attacker can only forge signatures on messages having the exact byte length of z₁.',
      'The private key leaks only if the attacker also knows the hash function used for z₁.',
      'This vulnerability affects only EdDSA on Edwards curves because ECDSA computes r independently of k.',
    ],
  },
  {
    id: 'cr-zk-simulator',
    category: 'cryptography',
    prompt:
      'In the formal definition of Zero-Knowledge, how do you mathematically prove that an interactive proof reveals nothing about the witness beyond the truth of the statement?',
    correctOption:
      'By demonstrating an efficient Simulator that, without access to the witness, generates transcripts indistinguishable from real interactions with the honest prover.',
    distractors: [
      'By showing that the proof size in bits is strictly smaller than the witness size.',
      'By proving that the verifier runs in logarithmic time in the number of circuit gates.',
      'By ensuring the prover hashes every message with SHA-256 before sending it.',
      'By proving the existence of a Knowledge Extractor that recovers the witness from a single proof.',
    ],
  },
  {
    id: 'cr-knowledge-soundness',
    category: 'cryptography',
    prompt:
      'What distinguishes Knowledge Soundness (Argument of Knowledge) from ordinary Soundness in systems like zk-SNARKs?',
    correctOption:
      'Knowledge Soundness requires an Extractor capable of recovering a valid witness from any prover that convinces the verifier with non-negligible probability.',
    distractors: [
      'Knowledge Soundness means the verifier learns the witness at the end of verification.',
      'Ordinary Soundness applies only to interactive proofs, while Knowledge Soundness requires Fiat–Shamir.',
      'Knowledge Soundness gives unconditional security even against computationally unbounded provers.',
      'Ordinary Soundness prevents replay attacks, whereas Knowledge Soundness prevents malleability.',
    ],
  },
  {
    id: 'cr-fiat-shamir-frozen-heart',
    category: 'cryptography',
    prompt:
      'In the Fiat–Shamir transform (public-coin interactive -> non-interactive), what classic implementation bug causes the "Frozen Heart" vulnerability?',
    correctOption:
      'Omitting public inputs or initial commitments from the transcript hashed to derive the challenge, enabling an attacker to pick a favorable challenge and forge false proofs.',
    distractors: [
      'Using SHA-3 instead of Poseidon inside an arithmetic circuit over prime fields.',
      'Failing to apply PKCS#7 padding before hashing the Sigma-protocol challenge.',
      'Choosing a prime finite field larger than 256 bits.',
      'Verifying multiple independent proofs concurrently in parallel threads.',
    ],
  },
  {
    id: 'cr-trusted-setup-comparison',
    category: 'cryptography',
    prompt:
      'Comparing setup requirements across Groth16, PLONK (with KZG), and zk-STARKs (with FRI), which statement is accurate?',
    correctOption:
      'Groth16 requires a circuit-specific trusted setup; PLONK+KZG uses a universal/updatable setup; zk-STARKs are transparent (no trusted setup) and hash-based.',
    distractors: [
      'All three require a circuit-specific trusted setup to maintain succinct proofs.',
      'Groth16 is post-quantum and transparent, whereas STARKs require a Powers-of-Tau ceremony.',
      'PLONK+KZG needs no structured reference string (SRS), yet produces larger proofs than STARKs.',
      'Both Groth16 and STARKs rely on bilinear pairings over elliptic curves.',
    ],
  },
  {
    id: 'cr-length-extension',
    category: 'cryptography',
    prompt:
      'Why is H(key || message) vulnerable to Length Extension attacks under SHA-256, but NOT under SHA-3 (Keccak)?',
    correctOption:
      'SHA-256 uses Merkle–Damgard and exposes its entire internal state in the digest; SHA-3 uses a Sponge construction whose capacity remains hidden outside the squeezed output.',
    distractors: [
      'SHA-256 outputs 256 bits whereas SHA-3 always outputs 1024-bit digests.',
      'SHA-256 omits length padding in the final block, unlike SHA-3.',
      'SHA-3 uses internal asymmetric encryption with a public key derived from the IV.',
      'SHA-256 is vulnerable only when the message is shorter than 64 bytes.',
    ],
  },
  {
    id: 'cr-kzg-divisibility',
    category: 'cryptography',
    prompt:
      'In KZG polynomial commitments, which algebraic property enables proving f(z) = y with an O(1)-size opening proof?',
    correctOption:
      'f(z) = y if and only if (X - z) divides (f(X) - y), so the quotient polynomial q(X) is committed and verified via a bilinear pairing check.',
    distractors: [
      'The Fast Fourier Transform (FFT) compresses all coefficients of f(X) into one scalar without pairings.',
      'The verifier evaluates f(z) in the clear from a Merkle tree of polynomial coefficients.',
      'Any degree-d polynomial has a unique root modulo p that identifies y.',
      'The proof transmits d/2 random points and verifies Lagrange interpolation in O(1) time.',
    ],
  },
  {
    id: 'cr-ind-cca2',
    category: 'cryptography',
    prompt:
      'Why does "textbook" RSA (c = m^e mod n, without probabilistic padding such as OAEP) fail even IND-CPA security?',
    correctOption:
      'Because it is deterministic: given the challenge ciphertext c for one of two chosen plaintexts m₀ or m₁, the attacker simply encrypts m₀ with the public key and compares it to c.',
    distractors: [
      'Because modular exponentiation is invertible in polynomial time without knowing p and q.',
      'Because the public exponent e = 65537 leaks the least significant bits of m directly.',
      'Because RSA cannot encrypt messages numerically smaller than modulus n.',
      'Because IND-CPA requires the encryption scheme to be quantum-resistant.',
    ],
  },
  {
    id: 'cr-shor-vs-grover',
    category: 'cryptography',
    prompt:
      "What is the asymmetric impact of Shor's and Grover's quantum algorithms on modern cryptography?",
    correctOption:
      'Shor breaks RSA/ECDSA/DH in polynomial time (factoring and discrete log); Grover gives only a quadratic speedup on search, mitigated by doubling symmetric key and hash sizes.',
    distractors: [
      'Both break AES-256 and RSA-2048 in polynomial time.',
      'Grover breaks ECDSA in polynomial time, while Shor merely halves SHA-256 entropy.',
      'Shor only requires doubling RSA key lengths to restore asymptotic security.',
      'Neither algorithm affects elliptic curves—only integer factorization.',
    ],
  },
  {
    id: 'cr-commitment-impossibility',
    category: 'cryptography',
    prompt:
      'For any cryptographic Commitment Scheme, what fundamental theorem governs the Hiding and Binding properties?',
    correctOption:
      'It is impossible to achieve both Perfect (unconditional) Hiding and Perfect (unconditional) Binding simultaneously; at least one must be computational.',
    distractors: [
      'Pedersen commitments achieve both Perfect Hiding and Perfect Binding under DDH.',
      'Hiding prevents changing the committed value later; Binding conceals the value before opening.',
      'Any deterministic hash function without a random salt provides Perfect Hiding on small domains.',
      'Binding can only be achieved if the scheme uses at least 3 interactive rounds.',
    ],
  },
  {
    id: 'cr-aes-gcm-nonce-reuse',
    category: 'cryptography',
    prompt:
      'In AES-GCM authenticated encryption, what catastrophic failure occurs if the same nonce is reused across two messages encrypted under the same key?',
    correctOption:
      'It leaks the XOR of both plaintexts (repeated CTR keystream) and lets an attacker recover the GHASH authentication subkey H by solving a polynomial over GF(2^128), enabling arbitrary tag forgeries (Forbidden Attack).',
    distractors: [
      'Only the first 16-byte block becomes readable while GHASH authentication stays intact.',
      'The master 256-bit AES key appears verbatim inside the authentication tag.',
      'Nonce reuse harms security only when both plaintexts have identical byte length.',
      'GCM automatically detects nonce collisions during decryption and rotates the key.',
    ],
  },
  {
    id: 'cr-dh-mitm',
    category: 'cryptography',
    prompt:
      'Why does unauthenticated ephemeral Diffie–Hellman remain vulnerable to Man-in-the-Middle attacks even in groups where DDH is hard?',
    correctOption:
      'Because neither peer authenticates the received public share: an active attacker establishes two separate DH shared secrets (one with each party), decrypting and re-encrypting all traffic.',
    distractors: [
      'Because the attacker solves the discrete logarithm in linear time from g^a and g^b.',
      'Because the shared secret g^(ab) is sent in plaintext in the third handshake packet.',
      'Because prime-order multiplicative groups always have trivial subgroups that zero out g^(ab).',
      'Because DDH ensures integrity only, not passive confidentiality against eavesdroppers.',
    ],
  },
  {
    id: 'cr-bls-rogue-key',
    category: 'cryptography',
    prompt:
      'In BLS aggregate signature schemes, what is the Rogue-Key Attack and how do modern deployments prevent it?',
    correctOption:
      'An attacker registers a malicious public key crafted to cancel out a victim’s public key during aggregation; prevented by requiring a Proof of Possession (PoP) of the secret key or distinct/hash-weighted messages.',
    distractors: [
      'An attacker reuses a BLS nonce k to extract the private key via linear algebra.',
      'An attacker breaks the bilinear pairing by signing an empty zero-byte message.',
      'An attacker swaps BLS12-381 for a singular curve during local verification.',
      'It is prevented simply by increasing the message hash length from 256 to 512 bits.',
    ],
  },
  {
    id: 'cr-r1cs-vs-plonkish',
    category: 'cryptography',
    prompt:
      'What practical advantage does PLONKish arithmetization (with custom gates and lookup arguments) provide over traditional R1CS in ZK circuits?',
    correctOption:
      'It supports custom higher-degree polynomial gates and lookup tables that express non-algebraic operations (XOR, bit shifts, SHA-256, range checks) with far fewer constraints than pure R1CS.',
    distractors: [
      'It removes the need for polynomial commitments altogether, making proofs zero bytes long.',
      'It eliminates witness generation by the prover during proof creation.',
      'It reduces every NP-complete circuit to a single linear gate with zero multiplications.',
      'It automatically makes KZG-based proofs post-quantum resistant.',
    ],
  },
  {
    id: 'cr-fri-low-degree',
    category: 'cryptography',
    prompt:
      'In zk-STARK systems, what mathematical property does the FRI (Fast Reed–Solomon IOP of Proximity) protocol verify efficiently?',
    correctOption:
      'It verifies in polylogarithmic time and proof size that a Merkle-committed function is close (in Hamming distance) to a low-degree polynomial (< d) via recursive random domain folding.',
    distractors: [
      'It verifies bilinear pairing equalities over elliptic curves without using hash functions.',
      'It factors arbitrary polynomials over ℤ into irreducible factors in constant time.',
      'It checks that exactly half of the witness bits are zero.',
      'It replaces Merkle trees with homomorphic RSA encryption when answering queries.',
    ],
  },
  {
    id: 'cr-padding-oracle-cbc',
    category: 'cryptography',
    prompt:
      'How does a Padding Oracle attack decrypt AES-CBC (PKCS#7) ciphertext blocks without knowing the secret key?',
    correctOption:
      'By mutating bytes of the preceding ciphertext block C_{i-1} and observing whether the server distinguishes padding errors from other errors, deducing the intermediate state and recovering plaintext P_i byte by byte.',
    distractors: [
      'By directly inverting the AES S-box whenever the final plaintext byte equals 0x01.',
      'By forcing the server to reuse the same IV so the AES key is exposed directly.',
      'By exploiting hash collisions in CBC-MAC to recover the key schedule.',
      'By measuring only the total HTTP response length without altering any ciphertext bytes.',
    ],
  },
  {
    id: 'cr-random-oracle-model',
    category: 'cryptography',
    prompt:
      'What is the Random Oracle Model (ROM) in cryptographic proofs, and what is its classic theoretical limitation (Canetti–Goldreich–Halevi)?',
    correctOption:
      'It idealizes hash functions as a truly random oracle; its limitation is that contrived schemes exist which are provably secure in the ROM yet insecure when instantiated with any concrete hash function.',
    distractors: [
      'It is a physical quantum entropy source limited by requiring satellite clock synchronization.',
      'It guarantees that every ROM proof automatically implies unconditional security in the standard model.',
      'It applies exclusively to symmetric stream ciphers and cannot model the Fiat–Shamir transform.',
      'It proves SHA-256 is indistinguishable from a random permutation against unbounded adversaries.',
    ],
  },
  {
    id: 'cr-lwe-post-quantum',
    category: 'cryptography',
    prompt:
      'Why do lattice problems such as LWE / Module-LWE (ML-KEM, ML-DSA) underpin standardized post-quantum cryptography?',
    correctOption:
      'They enjoy worst-case-to-average-case reductions from hard geometric lattice problems (such as GapSVP/SIVP), for which no polynomial-time quantum algorithm is known (Shor does not apply).',
    distractors: [
      'Because they rely on factoring composite integers larger than 4096 bits.',
      'Because they offer information-theoretic security independent of an attacker’s computing power.',
      'Because they shrink public keys and signatures to under 32 bytes.',
      'Because Grover’s algorithm provides zero speedup on any lattice-related search.',
    ],
  },
  {
    id: 'cr-constant-time-side-channel',
    category: 'cryptography',
    prompt:
      'Why do hardened cryptographic implementations avoid secret-dependent branches (if) and secret-indexed memory table lookups?',
    correctOption:
      'Because execution timing differences, branch prediction, and L1 cache line hits/misses leak secret key bits through side channels, requiring constant-time execution.',
    distractors: [
      'Because modern compilers forbid conditional branches inside inline functions.',
      'Because conditional branches alter the mathematical result of modular arithmetic.',
      'Because table lookups are only vulnerable on 32-bit processors.',
      'Because constant-time code cuts the required number of AES rounds in half.',
    ],
  },
  {
    id: 'cr-merkle-second-preimage',
    category: 'cryptography',
    prompt:
      'In a naive Merkle Tree that hashes leaves and internal nodes identically without domain separation, what structural vulnerability arises?',
    correctOption:
      'A second-preimage attack: an internal node (concatenation of two child hashes) can be presented as a leaf payload yielding the same Merkle root; mitigated with distinct prefixes (e.g., 0x00 leaf, 0x01 internal).',
    distractors: [
      'Any leaf can alter the Merkle root without recomputing hashes up the tree.',
      'The tree deterministically fails to prove inclusion for odd-indexed leaves.',
      'An attacker recovers the tree author’s private key from two inclusion paths.',
      'Inclusion proof lengths degrade from O(log n) to O(n^2).',
    ],
  },
];

function pickOne<T>(rng: () => number, items: readonly T[]): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index]!;
}

function shuffleWithRng<T>(rng: () => number, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function generateConceptualChallenge(
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
  avoidCategory: ChallengeCategory | null = null,
): ActiveChallenge {
  const excluded = new Set(excludeIds);
  let pool = CONCEPTUAL_QUESTIONS.filter(
    (q) => !excluded.has(q.id) && (avoidCategory === null || q.category !== avoidCategory),
  );
  if (pool.length === 0) {
    pool = CONCEPTUAL_QUESTIONS.filter((q) => !excluded.has(q.id));
  }
  if (pool.length === 0) {
    pool = [...CONCEPTUAL_QUESTIONS];
  }

  const picked = pickOne(rng, pool);
  const options = shuffleWithRng(rng, [picked.correctOption, ...picked.distractors]);
  const correctIndex = options.indexOf(picked.correctOption);

  return {
    id: picked.id,
    category: picked.category,
    prompt: picked.prompt,
    options,
    expectedAnswer: String(correctIndex),
  };
}

export function generateStepChallenge(
  _stepIndex: number,
  rng: () => number = Math.random,
  excludeIds: readonly string[] = [],
  avoidCategory: ChallengeCategory | null = null,
): ActiveChallenge {
  return generateConceptualChallenge(rng, excludeIds, avoidCategory);
}

export function rehydrateChallenge(challenge: ActiveChallenge): ActiveChallenge {
  const current = CONCEPTUAL_QUESTIONS.find((q) => q.id === challenge.id);
  if (!current || challenge.prompt === current.prompt) {
    return challenge;
  }

  const targetIdx = Number(challenge.expectedAnswer);
  if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx > current.distractors.length) {
    return challenge;
  }

  const options = [...current.distractors];
  options.splice(targetIdx, 0, current.correctOption);

  return {
    id: current.id,
    category: current.category,
    prompt: current.prompt,
    options,
    expectedAnswer: String(targetIdx),
  };
}

export function verifyChallengeAnswer(challenge: ActiveChallenge, rawAnswer: string): boolean {
  const cleaned = rawAnswer.trim();
  if (cleaned.length === 0) {
    return false;
  }
  return cleaned === challenge.expectedAnswer;
}
