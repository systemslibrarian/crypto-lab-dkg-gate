# DKG Gate Python kit

The same Challenge as on the page, on your own computer. You need Python 3.10
or newer and nothing else.

## Start here

```sh
python run_game.py starters/predict.py
python run_game.py solutions/choose_mask.py --mode naive --trials 200
python run_game.py solutions/choose_mask.py --mode gjkr --trials 200
```

`--mode naive` (the default) is the page's "Naive view: final-key candidates
visible". `--mode gjkr` is the page's "Hiding view: candidate keys withheld".
`--trials` sets the number of fresh games (default 40). With 20 games or fewer,
every game is printed.

## The game

You play the rushing adversary of Exhibit 3. Every game is a fresh ceremony:
three honest dealers (P1 to P3), four corrupted dealers (P4 to P7), fresh
random secrets and a fresh random target nibble (one hex digit, `"0"` to `"f"`).

Write `def predict(scenario) -> int:`. Call `scenario.view(None)` once. It
returns a dict:

| key | value |
| --- | --- |
| `"mode"` | `"naive"` or `"gjkr"` |
| `"target_nibble"` | one hex digit |
| `"corrupted_dealers"` | `4` |
| `"candidate_keys"` | naive view: the 16 possible final public keys as hex text; `candidate_keys[m]` is the key for mask `m`. Hiding view: `[]` |
| `"hiding_commitments"` | hiding view: the 7 Pedersen commitments of P1 to P7 as hex text. Naive view: `[]` |

Return a mask from 0 to 15. Bit 0 keeps P4 in QUAL, bit 1 keeps P5, bit 2
keeps P6 and bit 3 keeps P7: 15 keeps all four, 0 keeps none.

**How to win a game:** the final public key for your mask ends in the target
nibble (its last hex digit is the target).

**Rules.** A second call to `view`, any argument other than `None`, an answer
that is not a whole number (text, bytes, a list, `True` or `False`), or a mask
outside 0 to 15 ends the game as an error, even if your program catches the
exception. A whole-number float such as `15.0` counts as `15`, as on the page.
Each game may take at most 4 seconds. An error stops the whole batch and is
never counted as a loss.

Before you run, predict: how often can a program win in each view?

## What is in the kit

- `starters/predict.py`: a program that runs, prints what arrived and returns
  15. Your work goes where it says `# TODO`.
- `solutions/choose_mask.py`: a worked answer. Read it after you have tried.
- `run_game.py`: plays fresh games and prints the success rate with its 95%
  Wilson interval, as the page does. Your program runs in a separate Python
  process and gets only `scenario.view`; the secrets stay in `run_game.py`.
- `oracle.py`: the game itself, with the page's rules and messages.
- `labkit/ristretto.py`: ristretto255 in plain Python (RFC 9496), for this
  classroom game only.
- `labkit/helpers.py`: the helpers that are also in scope on the page: `hex`,
  `xor`, `blocks`, `concat`, `equal`, `complement` and `fill`.
- `fixtures/`: four ceremonies made by the page (`bias-scenarios.json`), the
  RFC 9496 test vectors and the page's messages, for the tests.
- `tests/test_kit.py`: run `python -m unittest discover -s tests`.
