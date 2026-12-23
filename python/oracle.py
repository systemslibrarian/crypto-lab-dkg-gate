"""The DKG Gate Challenge game, on your own computer.

Every game is a fresh ceremony, as on the page: three honest dealers (P1 to P3)
and four corrupted dealers (P4 to P7), each with a fresh random secret a0 and a
fresh random blinding value b0, and a fresh random target nibble (one hex digit).
All of it comes from Python's `secrets` module.

    A0 = a0*G               the dealer's key contribution (Feldman commitment)
    C0 = a0*G + b0*H        the dealer's hiding Pedersen commitment

The sixteen candidate final public keys are

    candidate_keys[m] = A0(P1) + A0(P2) + A0(P3) + sum of A0(P4+i) for every bit i set in m

so a mask m keeps corrupted dealer P4+i in QUAL when bit i of m is 1. You win a
game when the last hex digit of candidate_keys[m] for your mask m equals the
target nibble. The group is ristretto255 (labkit/ristretto.py); keys and
commitments are the 64-hex-digit encodings that the page shows.

run_game.py keeps the game in this process and runs your program in a separate
one, so your program sees only scenario.view(None).
"""

import json
import secrets
from collections import namedtuple
from pathlib import Path

from labkit.ristretto import BASE, L, FixedBase, hash_to_ristretto255

HONEST_DEALERS = 3
CORRUPTED_DEALERS = 4
MASK_LIMIT = 1 << CORRUPTED_DEALERS
HEX_NIBBLES = "0123456789abcdef"
MODES = ("naive", "gjkr")
LABELS = {
    "naive": "Naive view: final-key candidates visible",
    "gjkr": "Hiding view: candidate keys withheld",
}

# The page's second generator: RFC 9380 hash_to_ristretto255 of a fixed label.
H = hash_to_ristretto255(b"crypto-lab-dkg-gate:v1:pedersen-generator-h", b"crypto-lab-dkg-gate:v1:h2g")
_G_TIMES = FixedBase(BASE)
_H_TIMES = FixedBase(H)

MESSAGES = {
    "notInteger": "predict(scenario) must return an integer mask from 0 to 15, not text, bytes, a list or True/False.",
    "range": "predict(scenario) must return a mask from 0 to 15.",
    "viewArgument": "Call scenario.view(None). The view method takes one argument, and it must be None.",
    "viewLimit": "Call scenario.view(None) only once in a game. A second call ends the game as an error.",
    "ended": "This game has ended. Start a fresh game.",
    "hitTitle": "Your mask hits the target nibble",
    "missTitle": "Your mask misses the target nibble",
}

Outcome = namedtuple("Outcome", "won title detail record")


class GameError(Exception):
    """A broken rule. The game ends as an error, never as a win or a loss."""


def detail(mask, last_nibble, target_nibble):
    return f'The final public key for mask {mask} ends in "{last_nibble}". The target nibble was "{target_nibble}".'


def random_scalar(rng):
    """A nonzero scalar from 48 random bytes, read big-endian and reduced mod L, as on the page."""
    while True:
        value = int.from_bytes(rng(48), "big") % L
        if value:
            return value


def ceremony(rng):
    """One ceremony in the page's order of draws: (a0, b0) for P1..P3, then for P4..P7.

    Returns (candidate_keys, hiding_commitments) as hex text.
    """
    contributions = []
    commitments = []
    for _ in range(HONEST_DEALERS + CORRUPTED_DEALERS):
        secret = random_scalar(rng)
        blinding = random_scalar(rng)
        a0 = _G_TIMES * secret
        contributions.append(a0)
        commitments.append((a0 + _H_TIMES * blinding).hex())
    honest_sum = contributions[0]
    for a0 in contributions[1:HONEST_DEALERS]:
        honest_sum = honest_sum + a0
    corrupted = contributions[HONEST_DEALERS:]
    keys = []
    for mask in range(MASK_LIMIT):
        key = honest_sum
        for index, a0 in enumerate(corrupted):
            if mask >> index & 1:
                key = key + a0
        keys.append(key.hex())
    return keys, commitments


class BiasGame:
    """One game. Its state stays in this process; the program gets only view()."""

    def __init__(self, mode="naive", *, rng=None, target_nibble=None):
        if mode not in MODES:
            raise ValueError("mode must be naive or gjkr")
        self.mode = mode
        self._target = HEX_NIBBLES[secrets.randbelow(16)] if target_nibble is None else target_nibble
        if len(self._target) != 1 or self._target not in HEX_NIBBLES:
            raise ValueError("the target nibble must be one hex digit")
        self._keys, self._commitments = ceremony(rng or secrets.token_bytes)
        self._views = 0
        self._over = False

    def _fail(self, message):
        self._over = True
        raise GameError(message)

    def view(self, argument):
        """The page's view(None): the first broken rule ends the game."""
        if self._over:
            raise GameError(MESSAGES["ended"])
        self._views += 1
        if self._views > 1:
            self._fail(MESSAGES["viewLimit"])
        if argument is not None:
            self._fail(MESSAGES["viewArgument"])
        return {
            "mode": self.mode,
            "target_nibble": self._target,
            "corrupted_dealers": CORRUPTED_DEALERS,
            "candidate_keys": list(self._keys) if self.mode == "naive" else [],
            "hiding_commitments": list(self._commitments) if self.mode == "gjkr" else [],
        }

    def finish(self, answer):
        """Judge the returned mask, with the page's rules in the page's order."""
        if self._over:
            raise GameError(MESSAGES["ended"])
        # The page receives every Python number as a JavaScript number, so 15.0
        # counts as 15 there. The kit does the same.
        if isinstance(answer, bool) or not isinstance(answer, (int, float)) or (isinstance(answer, float) and not answer.is_integer()):
            self._fail(MESSAGES["notInteger"])
        if not 0 <= answer < MASK_LIMIT:
            self._fail(MESSAGES["range"])
        mask = int(answer)
        self._over = True
        last = self._keys[mask][-1]
        won = last == self._target
        return Outcome(
            won,
            MESSAGES["hitTitle"] if won else MESSAGES["missTitle"],
            detail(mask, last, self._target),
            {"mode": self.mode, "selected_mask": mask, "target_nibble": self._target, "selected_last_nibble": last},
        )


def create_game(mode="naive"):
    """A fresh game with fresh random values."""
    return BiasGame(mode)


def fixture():
    return json.loads((Path(__file__).parent / "fixtures" / "bias-scenarios.json").read_text(encoding="utf-8"))
