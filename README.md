# DKG Gate

**Joint-Feldman teaching ceremony · Gennaro–Jarecki–Krawczyk–Rabin (GJKR) bias model**

A dealerless distributed key generation you can run, break, and bias in the browser. `n` parties jointly produce one public key and a `t`-of-`n` secret sharing of the matching private key — with no trusted dealer, and with nobody ever holding the whole secret. Then you get to cheat as a dealer and watch the protocol catch you, and mount the specific attack GJKR wrote their paper to close.

**Live demo → https://systemslibrarian.github.io/crypto-lab-dkg-gate/**

## What It Is

Threshold cryptography always begins with the same hand-wave: *"assume the parties already hold shares of a secret key."* **DKG is how those shares come to exist without anyone being trusted to deal them.**

The primitives, exactly:

- **Joint-Feldman-style teaching ceremony**, a simplified form of Pedersen DKG: every party runs a **Feldman VSS** as a dealer toward all the others, and the `n` independent sharings are summed coefficient-wise into one joint sharing. The group public key is `PK = Σ A₀` over the qualified dealers; each party's long-term share is the sum of the shares it received.
- **Feldman VSS** is the per-dealer commitment layer: the dealer broadcasts `A_j = a_j·G` ("the polynomial in the exponent") so any share `s` is publicly checkable via `s·G = Σ_j iʲ·A_j`. Provable cheating, not trusted honesty.
- **The GJKR fix.** Naive Pedersen DKG is *biasable*: a rushing adversary who controls `k` dealers sees every contribution before choosing which of its own dealers to sacrifice to the complaint round, and that choice steers the "random" key among `2ᵏ` values. GJKR's fix is **commit-then-reveal** with *hiding* **Pedersen commitments** `C_j = a_j·G + b_j·H` — the qualified set is fixed while every contribution is still information-theoretically hidden.

Group arithmetic is **ristretto255** (RFC 9496) via [`@noble/curves`](https://github.com/paulmillr/noble-curves); every field, polynomial, VSS, complaint, and attack is hand-rolled in `src/dkg/` so the mechanism is inspectable.

**Not production crypto — a teaching demo.** One browser tab plays all `n` parties, so the "private channels" between them are deliberately visible; a real deployment runs one party per machine over authenticated broadcast. The math is real; the isolation is simulated on purpose, and labelled where it is.

## Exhibits

1. **The ceremony (with break-it cheating)** — step Pedersen's DKG round by round for your choice of `n` and `t`: round 1 (every party deals), round 2 (everyone verifies against public commitments), complaints & reveals, the qualified set, and key assembly. The share-delivery matrix shows every dealt share; the assembly panel shows `PK` built as a live sum of contributions. Arm one dealer to send a corrupted share and watch the victim raise a public **complaint**: the dealer either **doubles down** (its reveal fails the same public check → disqualified, entire contribution discarded) or **backs down** (reveals the correct share → stays qualified, victim adopts it). With `t = n`, one disqualification drops `QUAL` below `t` and the ceremony **aborts with no key** — fail closed.
2. **Prove the threshold** — pick any subset of the real final shares, Lagrange-reconstruct, and **compare `reconstructed·G` against the ceremony's `PK` byte for byte.** `t` shares regenerate the key; `t−1` land on a wrong secret — shown, not asserted.
3. **Bias the key — the GJKR attack & fix** — run the real rushing-adversary attack against naive commitments: all `2ᵏ` candidate keys are enumerated as genuine subset sums, and the adversary steers the final key to a target. Flip on the GJKR hiding commitments and the same lever produces only blind `1/16` luck. A ×20 batch counts the empirical success rate against theory.
4. **Challenge** — write Python that plays the rushing adversary of Exhibit 3 with four corrupted dealers (P4 to P7). It gets a fresh target nibble (one hex digit) and returns a mask from 0 to 15 that says which corrupted dealers stay in QUAL; it wins a game when the final public key for that mask ends in the target nibble. In the naive view it sees all sixteen possible final keys (`candidate_keys[m]` is the key for mask `m`); in the hiding view it sees only the seven hiding Pedersen commitments. Each run reports the success rate with a Wilson interval. The worked search wins about 64% of naive games (1 − (15/16)^16 ≈ 64% is a close guide); in the hiding view every program wins exactly 1 in 16.

The visible **Further reading** section follows the Challenge and stays outside `<main>`, with **Related demos** after it. Its exhibit labels, citations, DOI or official-source links, and “what to look for” notes live in `src/reading.json`, with the catalog identifiers and check dates; the Challenge cards take their source from the same file. The related labs live in `src/related.json`. `npm run reading:write` writes both lists into the page and this README, and the build checks that they match.

**A note on scope.** The runnable ceremony (Exhibit 1) is **a synchronous Joint-Feldman-style ceremony** — every party deals a Feldman VSS and the sharings sum into one key, with public complaints and fail-closed qualification. Exhibit 3 then **models the specific attack GJKR (1999) closes and its fix**: it uses real hiding Pedersen commitments and real subset-sum key math to show why a rushing adversary can bias the naive key and why commit-then-reveal removes the information to aim with. It is a faithful model of the bias and the fix, **not** a second full commit-then-reveal ceremony with a separate Feldman-extraction phase — the insight is the teaching target, and it is exact.

The browser supplies the authenticated channels and reliable broadcast assumed by the ceremony. Its agreement checks apply within this one-tab model. A universal-composability claim would also require a specified setup, adversary, environment and proof for the composed protocol.

## When to Use It

- **Use DKG** whenever a threshold system needs a key that no single party is trusted to have generated: threshold wallets, validator/consensus keys, distributed randomness beacons, MPC signing setups.
- **Do NOT use a hand-rolled DKG in production**, and do not use *this* one anywhere real. Use an audited implementation of a well-specified variant (e.g. FROST's DKG, or a GJKR implementation) with authenticated channels and the security model your deployment actually faces.
- **Do NOT reach for DKG when a trusted dealer is acceptable** — if one party may generate and split the key, plain [Shamir](https://systemslibrarian.github.io/crypto-lab-shamir-gate/) or [VSS](https://systemslibrarian.github.io/crypto-lab-vss-gate/) is simpler.

## Live Demo

At the [live site](https://systemslibrarian.github.io/crypto-lab-dkg-gate/) you can choose `n`, `t`, and a cheating configuration; step the ceremony or run it all at once; reconstruct the secret from any share subset; and run the biasing attack with and without the fix. Everything computes in-browser on real ristretto255 points — no backend, no persistence.

## What Can Go Wrong

- **A malicious dealer** deals shares inconsistent with its commitments. Caught by the public complaint round; the same equation every honest party can run decides the outcome, so honesty is not a matter of trust. (Exhibit 1.)
- **A rushing adversary** biases the joint key by choosing which of its own dealers survive to `QUAL` after seeing all contributions. This is the real flaw in naive Pedersen DKG, and the reason GJKR exists. (Exhibit 3.)
- **Too many disqualifications** leave fewer than `t` honest dealers. The protocol **aborts with no key** rather than emitting a weak one.
- **Reconstructing the secret** onto one machine — which this demo does in Exhibit 2 as an X-ray — is exactly what threshold *use* protocols avoid; doing it in production would defeat the entire point.

## Threat Model, Property by Property

Two different numbers govern the claims: `t` is the **reconstruction threshold** (`t` shares rebuild the secret, `t−1` do not); `f` is **how many parties the adversary corrupts**. They are not the same quantity, and each property has its own bound on `f`:

- **Correctness & agreement** (all finishers agree on `QUAL` and `PK`): any number of cheating dealers, because complaints are decided by a public equation — but only under the synchronous rounds and reliable broadcast this demo simulates in one tab. Implemented and tested.
- **Secrecy of the group secret**: a coalition of `f ≤ t−1` share holders cannot reconstruct (Shamir's bound); secrecy is computational (discrete log) because Feldman commitments publish each dealer's `A₀ = a₀·G`. Exhibit 2's reconstruction X-ray deliberately violates it on screen, and says so.
- **Output uniformity**: fails against a rushing adversary with even one corrupted dealer in the naive flow (Exhibit 3's attack); restored by GJKR commit-then-reveal, which Exhibit 3 models.
- **Availability** (finishing; later `t`-of-`n` use): needs `≥ t` qualified dealers and later `≥ t` responsive holders, so tolerates `f ≤ n−t` withholding or crashed parties. Message loss is otherwise unmodeled.
- **Channels**: authenticated private dealer-to-holder channels and reliable synchronous broadcast are assumed; one tab playing all parties makes equivocation impossible by construction here, not defended against.
- **Corruption model**: static, fixed before the run. Rushing appears only in Exhibit 3; adaptive corruption and denial of service are unmodeled.

## Real-World Usage

DKG underpins production threshold systems: FROST and GG20 threshold signatures (custody, multi-party wallets), distributed validator keys in proof-of-stake, DKG-based randomness beacons (e.g. drand-style), and MPC key-management services. The Pedersen/GJKR line is the classical synchronous, honest-majority foundation those build on.

## Python Kit

Download `dkg-gate-python-kit.zip` from the Challenge panel, unzip it, and run `python run_game.py solutions/choose_mask.py --mode naive --trials 200` (or `--mode gjkr`). The kit needs only the Python standard library (3.10 or newer). It plays the same game as the page: every game is a fresh ceremony made with Python's `secrets` module and a small ristretto255 implementation (`labkit/ristretto.py`, checked against the RFC 9496 test vectors and against the page's pinned ceremonies in `fixtures/bias-scenarios.json`). Your program runs in a separate Python process and gets only `scenario.view(None)`, so it cannot read the hidden keys; the rules, refusals and messages are the page's.

## How to Run Locally

```bash
npm install
npm run dev        # serve at the Vite dev URL
npm test           # Vitest unit tests + spec KATs, then the Python-kit tests
npm run build      # typecheck (tsc --noEmit) + production build
npm run test:a11y  # axe-core WCAG gate on the production build (needs: npx playwright install chromium)
npm run test:python                # the Python-kit tests alone
npm run test:challenge-mutation    # the deliberate mistakes in the Challenge game
npm run reading:write              # after editing src/reading.json or src/related.json
```

## Build & Verify

- **111 unit tests** (Vitest), colocated under `src/**/*.test.ts`, and **20 Python-kit tests** (`npm run test:python`; `npm test` runs both). The Challenge tests reproduce its pinned Ristretto fixture, check each win rule on its own (the key of the returned mask, the target nibble, the mask range and type, one `view(None)` call), check the fresh crypto randomness of every game, and prove the hidden fixed-mask baseline exactly across every target nibble. The kit tests check its ristretto255 code against RFC 9496, reproduce the page's pinned ceremonies, and play cheating programs that must not reach the game.
- **52 spec KATs** from **RFC 9496** (ristretto255): 16 generator multiples, 29 rejected invalid encodings, 7 one-way-map vectors — in `src/dkg/rfc9496.test.ts`. The scalar field constant `L` is pinned to the library's group order in `src/dkg/field.test.ts`.
- Correctness suites prove: every honest share verifies and every bad one is rejected (`feldman.test.ts`, `pedersen.test.ts`); any `t` final shares reconstruct `PK` while `t−1` do not (`dkg.test.ts`); a doubling-down cheater is disqualified and a backing-down one is absorbed; `|QUAL| < t` aborts fail-closed; and the rushing-adversary bias is real against naive commitments and neutralized under the GJKR fix (`bias.test.ts`).
- **14 browser tests:** the original exhibit/reflow suite plus the Python runtime, both Challenge views, result lifecycle, timeout and load recovery, source-only sharing, visible Further reading, and the old reading address. The accessibility gate scans the production build for zero WCAG 2.1 A/AA violations in the lab’s configured dark theme at desktop and narrow widths; the Tier B Challenge’s completed and fail-closed states are included in one complete configuration.
- **Mutation gate:** `npm run test:challenge-mutation` makes one deliberate mistake at a time in the Challenge game (each part of the win rule, each limit, the fresh randomness and each value of the view), requires the production artifact hash to move and the named owner test to fail, then restores the source and the original hash exactly.

## Performance

Everything is a handful of ristretto255 scalar multiplications per interaction — imperceptible in-browser. The bias exhibit enumerates `2ᵏ` (≤ 32) subset sums per run; the ×20 batch is still instant.

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Exhibit 1: synchronous ceremony.** Paul Feldman, “A practical scheme for non-interactive verifiable secret sharing,” 28th Annual Symposium on Foundations of Computer Science (SFCS 1987), 1987, pp. 427–438. [doi:10.1109/sfcs.1987.4](https://doi.org/10.1109/sfcs.1987.4). Exhibit 1: synchronous ceremony: Presents an efficient non-interactive verifiable secret sharing protocol, the Feldman VSS that every dealer runs in Exhibit 1 and that the complaint round checks shares against.
- **Exhibit 1: synchronous ceremony.** Torben Pryds Pedersen, “A Threshold Cryptosystem without a Trusted Party,” Advances in Cryptology — EUROCRYPT ’91, Lecture Notes in Computer Science, 1991, pp. 522–526. [doi:10.1007/3-540-46416-6_47](https://doi.org/10.1007/3-540-46416-6_47). Exhibit 1: synchronous ceremony: Proposes a threshold cryptosystem that needs no trusted party to set up its key, the Pedersen DKG that Exhibit 1 runs in simplified Joint-Feldman form.
- **Exhibit 3: bias and hiding.** Torben Pryds Pedersen, “Non-Interactive and Information-Theoretic Secure Verifiable Secret Sharing,” Advances in Cryptology — CRYPTO ’91, Lecture Notes in Computer Science, 1992, pp. 129–140. [doi:10.1007/3-540-46766-1_9](https://doi.org/10.1007/3-540-46766-1_9). Exhibit 3: bias and hiding: Gives a non-interactive verifiable secret sharing scheme with information-theoretic secrecy, the source of the hiding Pedersen commitments behind Exhibit 3’s fix and the Challenge’s hiding view.
- **Exhibit 3: bias and hiding.** Rosario Gennaro, Stanisław Jarecki, Hugo Krawczyk and Tal Rabin, “Secure Distributed Key Generation for Discrete-Log Based Cryptosystems,” Journal of Cryptology, vol. 20, no. 1, 2007, pp. 51–83. [doi:10.1007/s00145-006-0347-3](https://doi.org/10.1007/s00145-006-0347-3). Exhibit 3: bias and hiding: Shows that a rushing adversary can bias the key of Pedersen’s Joint-Feldman DKG and fixes it with a commit-then-reveal protocol on hiding Pedersen commitments, the attack and fix of Exhibit 3 and the Challenge.
- **Exhibit 3: bias and hiding, Challenge: visible subset keys, Challenge: hiding commitments.** Karim Baghery and Hossein Moghaddas, “Fully Secure DKG Protocols for Discrete Logarithm Revisited,” IACR Cryptology ePrint Archive, Report 2026/042, 2026. [Official source (no DOI)](https://eprint.iacr.org/2026/042). Exhibit 3: bias and hiding: The introduction revisits the GJKR bias in robust discrete-log DKG and separates statistically uniform output from more efficient protocol variants. Challenge: visible subset keys: The abstract restates the GJKR result that this exercise measures: in the Pedersen robust DKG, an adversary can bias the distribution of the final public key. Challenge: hiding commitments: The abstract describes the GJKR variant as fully secure and statistically unbiased: its final public key is statistically uniform, which is why no mask does better than chance here.
- **Exhibit 1: synchronous ceremony.** Aniket Kate, Yizhou Huang and Ian Goldberg, “Distributed Key Generation in the Wild,” IACR Cryptology ePrint Archive, Report 2012/377, 2012. [Official source (no DOI)](https://eprint.iacr.org/2012/377). Exhibit 1: synchronous ceremony: The system model and protocol discussion show why an Internet deployment needs agreement and network assumptions absent from this one-tab synchronous ceremony.
- **Security-model boundaries.** Douglas Wikström, “Universally Composable DKG with Linear Number of Exponentiations,” Lecture Notes in Computer Science, 2005, pp. 263–277. [doi:10.1007/978-3-540-30598-9_19](https://doi.org/10.1007/978-3-540-30598-9_19). Security-model boundaries: The construction and proof make the ideal functionality and composition model explicit rather than deriving universal composability from a classroom transcript.
- **Security-model boundaries.** Hanwen Feng, Yuan Lu, Tiancheng Mai and Qiang Tang, “Circular Dragon: Optimal Adaptively Secure Distributed Randomness/Key Generation and Parallel Broadcast,” IACR Cryptology ePrint Archive, Report 2026/2534, 2026. [Official source (no DOI)](https://eprint.iacr.org/2026/2534). Security-model boundaries: The abstract and introduction state a strongly adaptive model with resilience, setup and network conditions beyond this lab’s static adversary.
- **Security-model boundaries.** Linghe Yang, Jian Liu, Jingyi Cui, Guangquan Xu, Zhongshan Li, Lei Zhang, Mingzi Zuo and Kaitai Liang, “Robust and Scalable Lattice-Based Distributed Key Generation for Asynchronous Networks,” IACR Cryptology ePrint Archive, Report 2025/1946, 2025. [Official source (no DOI)](https://eprint.iacr.org/2025/1946). Security-model boundaries: The asynchronous lattice construction uses a different key family, agreement layer and post-quantum assumption set from this Ristretto lesson. Quantum computers already exist. Fault tolerance controls errors. Q-Day for this lesson would also require the scale and speed to compromise a deployed elliptic-curve system. Post-quantum designs aim to stay secure even then.

<!-- END GENERATED FURTHER READING -->

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [VSS Gate](https://systemslibrarian.github.io/crypto-lab-vss-gate/)
- [FROST Threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/)
- [Threshold Decrypt](https://systemslibrarian.github.io/crypto-lab-threshold-decrypt/)
- [Reshare Circle](https://systemslibrarian.github.io/crypto-lab-reshare-circle/)
- [GG20 Wallet](https://systemslibrarian.github.io/crypto-lab-gg20-wallet/)

<!-- END GENERATED RELATED DEMOS -->

### How the related labs connect to this one

- [crypto-lab-vss-gate](https://systemslibrarian.github.io/crypto-lab-vss-gate/) — one dealer, verifiable secret sharing; the layer this demo composes `n` times.
- [crypto-lab-frost-threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/) — threshold Schnorr signing that *consumes* DKG shares.
- [crypto-lab-threshold-decrypt](https://systemslibrarian.github.io/crypto-lab-threshold-decrypt/) — threshold decryption over shared keys.
- [crypto-lab-reshare-circle](https://systemslibrarian.github.io/crypto-lab-reshare-circle/) — proactive share refresh, the "re-deal to heal compromise" step.
- [crypto-lab-gg20-wallet](https://systemslibrarian.github.io/crypto-lab-gg20-wallet/) — an ECDSA threshold wallet end to end.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
