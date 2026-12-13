import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from oracle import GameError, MASK_LIMIT, SCENARIOS, create_game
from run_game import load_program


class KitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = json.loads((ROOT / "fixtures/bias-scenarios.json").read_text(encoding="utf-8"))
        cls.solution = staticmethod(load_program(ROOT / "solutions/choose_mask.py"))
        cls.starter = staticmethod(load_program(ROOT / "starters/predict.py"))

    def test_fixture_covers_every_target_for_four_real_group_scenarios(self):
        self.assertEqual(self.fixture["group"], "ristretto255")
        self.assertEqual(len(SCENARIOS), 64)
        for offset in range(0, len(SCENARIOS), 16):
            block = SCENARIOS[offset:offset + 16]
            self.assertEqual({item["targetNibble"] for item in block}, set("0123456789abcdef"))
            self.assertTrue(all(item["candidateKeys"] == block[0]["candidateKeys"] for item in block))
            self.assertEqual(len(block[0]["candidateKeys"]), MASK_LIMIT)
            self.assertEqual(len(block[0]["hidingCommitments"]), 7)

    def test_solution_searches_every_visible_scenario_exactly(self):
        wins = 0
        expected = 0
        for index, item in enumerate(SCENARIOS):
            game = create_game("naive", index)
            wins += int(game.finish(self.solution(game)()))
            expected += int(any(key.endswith(item["targetNibble"]) for key in item["candidateKeys"]))
        self.assertEqual(wins, expected)
        self.assertGreater(wins, 4)

    def test_solution_is_exactly_one_in_sixteen_when_candidate_keys_are_hidden(self):
        wins = 0
        for index in range(len(SCENARIOS)):
            game = create_game("gjkr", index)
            wins += int(game.finish(self.solution(game)()))
        self.assertEqual(wins, 4)

    def test_starter_is_the_same_fixed_blind_control_in_both_modes(self):
        for mode in ("naive", "gjkr"):
            wins = 0
            for index in range(len(SCENARIOS)):
                game = create_game(mode, index)
                wins += int(game.finish(self.starter(game)()))
            self.assertEqual(wins, 4)

    def test_schema_limits_and_sticky_errors_fail_closed(self):
        for answer in (True, "1", b"1", -1, 16, 1.5):
            game = create_game("naive", 0)
            with self.assertRaises(GameError):
                game.finish(answer)
        game = create_game("gjkr", 0)
        game.view(None)
        with self.assertRaisesRegex(GameError, "once"):
            game.view(None)
        with self.assertRaises(GameError):
            game.finish(15)


if __name__ == "__main__":
    unittest.main()
