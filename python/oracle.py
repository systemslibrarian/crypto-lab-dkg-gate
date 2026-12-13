"""Native mirror of the DKG Gate mask-prediction contract."""

import json
import secrets
from pathlib import Path

FIXTURE = json.loads((Path(__file__).parent / "fixtures/bias-scenarios.json").read_text(encoding="utf-8"))
SCENARIOS = tuple(FIXTURE["scenarios"])
MASK_LIMIT = FIXTURE["maskLimit"]


class GameError(Exception):
    pass


class BiasGame:
    def __init__(self, mode="naive", scenario_index=None):
        if mode not in ("naive", "gjkr"):
            raise GameError("mode must be naive or gjkr")
        if scenario_index is None:
            scenario_index = secrets.randbelow(len(SCENARIOS))
        if type(scenario_index) is not int or not 0 <= scenario_index < len(SCENARIOS):
            raise GameError("invalid scenario index")
        self.mode = mode
        self.scenario = SCENARIOS[scenario_index]
        self._view_calls = 0
        self._closed = False
        self._failure = None

    def _check(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError("this game has ended")

    def _fail(self, message):
        self._failure = GameError(message)
        raise self._failure

    def view(self, argument):
        self._check()
        if argument is not None:
            self._fail("call view(None)")
        self._view_calls += 1
        if self._view_calls > 1:
            self._fail("view may be called once")
        return {
            "mode": self.mode,
            "target_nibble": self.scenario["targetNibble"],
            "corrupted_dealers": FIXTURE["corruptedDealers"],
            "candidate_keys": list(self.scenario["candidateKeys"]) if self.mode == "naive" else [],
            "hiding_commitments": list(self.scenario["hidingCommitments"]) if self.mode == "gjkr" else [],
        }

    def finish(self, answer):
        self._check()
        if type(answer) is not int:
            self._fail("predict(scenario) must return an integer bitmask")
        if not 0 <= answer < MASK_LIMIT:
            self._fail(f"predict(scenario) must return a bitmask from 0 through {MASK_LIMIT - 1}")
        self._closed = True
        selected = self.scenario["candidateKeys"][answer]
        return selected.endswith(self.scenario["targetNibble"])


def create_game(mode="naive", scenario_index=None):
    return BiasGame(mode, scenario_index)
