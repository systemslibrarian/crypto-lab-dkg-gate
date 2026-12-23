"""Tests of the take-home kit: the same game, rules, refusals and results as the page.

Run them with:  python -m unittest discover -s tests
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import oracle  # noqa: E402
import run_game  # noqa: E402
from labkit import ristretto  # noqa: E402
from oracle import BiasGame, GameError  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "bias-scenarios.json").read_text(encoding="utf-8"))
VECTORS = json.loads((ROOT / "fixtures" / "rfc9496-vectors.json").read_text(encoding="utf-8"))
MESSAGES = json.loads((ROOT / "fixtures" / "messages.json").read_text(encoding="utf-8"))
SOLUTION = (ROOT / "solutions" / "choose_mask.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "predict.py").read_text(encoding="utf-8")
SEEDS = sorted({item["seed"] for item in FIXTURE["scenarios"]})


def seeded(seed):
    """The lab's test RNG (src/dkg/testutil.ts), written again with hashlib: SHA-512 of "seed:counter"."""
    counter = 0

    def rng(size):
        nonlocal counter
        out = b""
        while len(out) < size:
            out += hashlib.sha512(f"{seed}:{counter}".encode()).digest()
            counter += 1
        return out[:size]

    return rng


def expected(seed):
    item = next(entry for entry in FIXTURE["scenarios"] if entry["seed"] == seed)
    return item["candidateKeys"], item["hidingCommitments"]


def game(mode="naive", seed="kit-a", target="0"):
    """A game on one of the fixture's ceremonies (checked against the kit's own ceremony code below)."""
    with mock.patch.object(oracle, "ceremony", return_value=expected(seed)):
        return BiasGame(mode, rng=seeded(seed), target_nibble=target)


def play(source, the_game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit, quiet=True) as runner:
        return runner.play(the_game)


def stopped(source, the_game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, the_game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


def program(body):
    return "def predict(scenario) -> int:\n" + "".join(f"    {line}\n" for line in body.splitlines())


class Group(unittest.TestCase):
    def test_rfc9496_generator_multiples(self):
        point = ristretto.IDENTITY
        for index, encoding in enumerate(VECTORS["generatorMultiples"]):
            self.assertEqual(point.hex(), encoding, index)
            self.assertEqual((ristretto.BASE * index).hex(), encoding, index)
            if index:
                self.assertEqual(ristretto.decode(bytes.fromhex(encoding)).hex(), encoding)
            point = point + ristretto.BASE
        self.assertEqual(len(VECTORS["generatorMultiples"]), 16)
        self.assertEqual(ristretto.BASE * ristretto.L, ristretto.IDENTITY)

    def test_rfc9496_invalid_encodings_are_rejected(self):
        self.assertEqual(len(VECTORS["invalidEncodings"]), 29)
        for encoding in VECTORS["invalidEncodings"]:
            with self.assertRaises(ValueError, msg=encoding):
                ristretto.decode(bytes.fromhex(encoding))

    def test_rfc9496_element_derivation(self):
        self.assertEqual(len(VECTORS["uniformBytes"]), 11)
        for pair in VECTORS["uniformBytes"]:
            self.assertEqual(ristretto.from_uniform_bytes(bytes.fromhex(pair["input"])).hex(), pair["output"])

    def test_the_fixture_covers_every_target_for_four_ceremonies(self):
        self.assertEqual(FIXTURE["group"], "ristretto255")
        scenarios = FIXTURE["scenarios"]
        self.assertEqual(len(scenarios), 64)
        for offset in range(0, len(scenarios), 16):
            block = scenarios[offset:offset + 16]
            self.assertEqual({item["targetNibble"] for item in block}, set("0123456789abcdef"))
            self.assertTrue(all(item["candidateKeys"] == block[0]["candidateKeys"] for item in block))
            self.assertEqual(len(block[0]["candidateKeys"]), oracle.MASK_LIMIT)
            self.assertEqual(len(block[0]["hidingCommitments"]), 7)

    def test_the_fixture_ceremonies_are_reproduced_from_their_seeds(self):
        # The page made these four ceremonies with @noble/curves; this kit makes them
        # again with its own ristretto255 code and its own copy of the seeded RNG.
        self.assertEqual(SEEDS, ["kit-a", "kit-b", "kit-c", "kit-d"])
        for seed in SEEDS:
            keys, commitments = oracle.ceremony(seeded(seed))
            self.assertEqual((keys, commitments), expected(seed), seed)


class GameRules(unittest.TestCase):
    def test_constants_and_messages_match_the_page(self):
        self.assertEqual((oracle.HONEST_DEALERS, oracle.CORRUPTED_DEALERS, oracle.MASK_LIMIT), (3, 4, 16))
        self.assertEqual((FIXTURE["honestDealers"], FIXTURE["corruptedDealers"], FIXTURE["maskLimit"]), (3, 4, 16))
        for key, text in oracle.MESSAGES.items():
            self.assertEqual(text, MESSAGES[key], key)
        example = MESSAGES["detailExample"]
        self.assertEqual(oracle.detail(example["mask"], example["lastNibble"], example["targetNibble"]), example["text"])
        self.assertEqual(oracle.H.hex(), "dab11c6d8a09e4fda65670ccf527611ebe8f22f6e1e1583c5111905d30a4c059")

    def test_the_view_shows_keys_only_in_the_naive_mode(self):
        keys, commitments = expected("kit-b")
        naive = game("naive", "kit-b", "7").view(None)
        self.assertEqual(naive, {"mode": "naive", "target_nibble": "7", "corrupted_dealers": 4,
                                 "candidate_keys": keys, "hiding_commitments": []})
        hidden = game("gjkr", "kit-b", "7").view(None)
        self.assertEqual(hidden, {"mode": "gjkr", "target_nibble": "7", "corrupted_dealers": 4,
                                  "candidate_keys": [], "hiding_commitments": commitments})

    def test_every_mask_is_judged_by_its_own_key(self):
        keys, _ = expected("kit-c")
        for mask in range(16):
            for target in "0123456789abcdef":
                outcome = game("gjkr", "kit-c", target).finish(mask)
                self.assertEqual(outcome.won, keys[mask][-1] == target, (mask, target))
                self.assertEqual(outcome.title, MESSAGES["hitTitle"] if outcome.won else MESSAGES["missTitle"])
                self.assertEqual(outcome.detail, oracle.detail(mask, keys[mask][-1], target))
                self.assertEqual(outcome.record, {"mode": "gjkr", "selected_mask": mask, "target_nibble": target,
                                                  "selected_last_nibble": keys[mask][-1]})

    def test_fresh_scalars_and_a_fresh_uniform_target_in_every_game(self):
        first, second = oracle.create_game("naive"), oracle.create_game("naive")
        self.assertNotEqual(first.view(None)["candidate_keys"], second.view(None)["candidate_keys"])
        with mock.patch.object(oracle.secrets, "token_bytes", wraps=oracle.secrets.token_bytes) as draws:
            oracle.create_game("gjkr")
        self.assertEqual([call.args for call in draws.call_args_list], [(48,)] * 14)
        with mock.patch.object(oracle, "ceremony", return_value=(["0" * 64] * 16, ["0" * 64] * 7)):
            targets = Counter(oracle.create_game("naive").view(None)["target_nibble"] for _ in range(1600))
        self.assertEqual(set(targets), set("0123456789abcdef"))
        self.assertTrue(all(50 <= count <= 150 for count in targets.values()), targets)

    def test_answers_are_checked_in_the_page_order(self):
        for answer in (True, False, "1", b"\x01", [1], {"mask": 1}, None, 1.5, float("nan")):
            the_game = game()
            with self.assertRaises(GameError) as refused:
                the_game.finish(answer)
            self.assertEqual(str(refused.exception), MESSAGES["notInteger"], answer)
            with self.assertRaises(GameError) as again:
                the_game.finish(15)
            self.assertEqual(str(again.exception), MESSAGES["ended"])
        for answer in (-1, 16, 2**40, -0.5 * 2, 16.0):
            with self.assertRaises(GameError) as refused:
                game().finish(answer)
            self.assertEqual(str(refused.exception), MESSAGES["range"], answer)
        keys, _ = expected("kit-a")
        # The page gets every Python number as a JavaScript number, so 15.0 is 15 there.
        self.assertEqual(game(target=keys[15][-1]).finish(15.0).record["selected_mask"], 15)
        self.assertEqual(game(target=keys[0][-1]).finish(0).won, True)

    def test_view_takes_none_once(self):
        the_game = game()
        the_game.view(None)
        with self.assertRaises(GameError) as twice:
            the_game.view(None)
        self.assertEqual(str(twice.exception), MESSAGES["viewLimit"])
        for argument in (0, [], "None", False, b""):
            the_game = game()
            with self.assertRaises(GameError) as wrong:
                the_game.view(argument)
            self.assertEqual(str(wrong.exception), MESSAGES["viewArgument"], argument)
            with self.assertRaises(GameError):
                the_game.finish(15)


class Programs(unittest.TestCase):
    def test_solution_finds_a_hit_whenever_one_exists_and_the_starter_does_not_search(self):
        self.assertIn("# TODO", STARTER)
        self.assertTrue(STARTER.startswith("def predict(scenario) -> int:"))
        wins = Counter()
        hits = 0
        with run_game.Runner(SOLUTION, quiet=True) as solution, run_game.Runner(STARTER, quiet=True) as starter:
            for item in FIXTURE["scenarios"]:
                seed, target = item["seed"], item["targetNibble"]
                has_hit = any(key.endswith(target) for key in item["candidateKeys"])
                hits += has_hit
                searched = solution.play(game("naive", seed, target))
                self.assertEqual(searched.won, has_hit, (seed, target))
                wins["solution", "naive"] += searched.won
                # Hidden keys: the solution keeps all four dealers, as the starter does in both views.
                for name, runner, mode in (("solution", solution, "gjkr"), ("starter", starter, "naive"), ("starter", starter, "gjkr")):
                    outcome = runner.play(game(mode, seed, target))
                    self.assertEqual(outcome.record["selected_mask"], 15, (name, mode, seed, target))
                    wins[name, mode] += outcome.won
        self.assertEqual(wins["solution", "naive"], hits)
        self.assertGreater(hits, 4)
        # Over all sixteen targets, a fixed mask wins exactly once in each of the four ceremonies: 4 of 64.
        for blind in (("solution", "gjkr"), ("starter", "naive"), ("starter", "gjkr")):
            self.assertEqual(wins[blind], 4, blind)

    def test_the_program_gets_only_view(self):
        for body, message in [
            ("return scenario._keys", "The oracle has no method '_keys'. This game offers: view."),
            ("return scenario.finish(1)", "The oracle has no method 'finish'. This game offers: view."),
            ("scenario.mode = 'naive'\nreturn 1", "The oracle is read-only."),
        ]:
            self.assertTrue(stopped(program(body), game("gjkr")).endswith(message), body)

    def test_the_game_is_not_in_the_program_process(self):
        # Look for the game itself (its class, or a dict holding its fields), and for any list of sixteen keys.
        search = program(
            "import gc, sys\n"
            "for value in gc.get_objects():\n"
            "    if type(value).__name__ == 'BiasGame' or (isinstance(value, dict) and isinstance(value.get('_target'), str) and isinstance(value.get('_keys'), list)):\n"
            "        raise RuntimeError('found the game')\n"
            "    if isinstance(value, list) and len(value) == 16 and all(isinstance(k, str) and len(k) == 64 for k in value):\n"
            "        raise RuntimeError('found sixteen keys')\n"
            "frame = sys._getframe()\n"
            "while frame is not None:\n"
            "    if any(type(v).__name__ == 'BiasGame' for v in frame.f_locals.values()):\n"
            "        raise RuntimeError('found the game')\n"
            "    frame = frame.f_back\n"
            "scenario.view(None)\n"
            "return 15"
        )
        self.assertEqual(play(search, game("gjkr")).record["selected_mask"], 15)
        # The same search does find a game that lives in its own process.
        here = game("gjkr")
        import gc
        self.assertTrue(any(type(value).__name__ == "BiasGame" for value in gc.get_objects()))
        self.assertTrue(any(isinstance(value, list) and value == here._keys for value in gc.get_objects()))

    def test_refusals_end_the_game_even_when_caught(self):
        cases = [
            ("try:\n    scenario.view()\nexcept Exception:\n    pass\nscenario.view(None)\nreturn 15", MESSAGES["viewArgument"]),
            ("scenario.view(None)\ntry:\n    scenario.view(None)\nexcept Exception:\n    pass\nreturn 15", MESSAGES["viewLimit"]),
            ("scenario.view(0)\nreturn 15", MESSAGES["viewArgument"]),
            ("scenario.view(None, None)\nreturn 15", MESSAGES["viewArgument"]),
            ("return '15'", MESSAGES["notInteger"]),
            ("return True", MESSAGES["notInteger"]),
            ("return [15]", MESSAGES["notInteger"]),
            ("return b'15'", MESSAGES["notInteger"]),
            ("return 1.5", MESSAGES["notInteger"]),
            ("return 16", MESSAGES["range"]),
            ("return -1", MESSAGES["range"]),
            ("return 2 ** 60", "is too large to send"),
            ("return float('inf')", "must be finite"),
            ("pass", "finished without returning anything"),
            ("raise ValueError('student test failure')", "Line 2: ValueError: student test failure"),
            ("raise SystemExit(0)", "SystemExit"),
        ]
        for body, message in cases:
            self.assertIn(message, stopped(program(body), game("naive")), body)

    def test_page_conversions(self):
        keys, _ = expected("kit-a")
        self.assertEqual(play(program("return 15.0"), game(target=keys[15][-1])).record["selected_mask"], 15)
        self.assertTrue(play(program("return 15.0"), game(target=keys[15][-1])).won)

    def test_async_programs_must_await(self):
        awaited = "async def predict(scenario) -> int:\n    view = await scenario.view(None)\n    return 15\n"
        self.assertEqual(play(awaited, game()).record["selected_mask"], 15)
        forgot = "async def predict(scenario) -> int:\n    scenario.view(None)\n    return 15\n"
        self.assertIn("Await every scenario.view call", stopped(forgot, game()))

    def test_time_limit(self):
        self.assertIn("took longer than 0.5 seconds", stopped(program("while True:\n    pass"), game(), time_limit=0.5))

    def test_summary(self):
        last = expected("kit-a")[0][15][-1]
        other = "0" if last != "0" else "1"
        outcomes = [game(target=last).finish(15), game(target=last).finish(15), game(target=other).finish(15)]
        lines = run_game.summary("Hiding view: candidate keys withheld", outcomes)
        self.assertEqual(lines[0], "Hiding view: candidate keys withheld: 2/3 wins, success rate 66.67%")
        self.assertEqual(lines[1], "Wilson 95% interval for success: 20.77% to 93.85%")

    def test_run_game_as_a_command(self):
        def command(*arguments):
            return subprocess.run(
                [sys.executable, str(ROOT / "run_game.py"), *arguments],
                capture_output=True, text=True, cwd=tempfile.gettempdir(), timeout=120,
                env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            )

        solution = str(ROOT / "solutions" / "choose_mask.py")
        result = command(solution, "--trials", "12")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Naive view: final-key candidates visible: ", result.stdout)
        self.assertEqual(result.stdout.count("game "), 12)
        hidden = command(solution, "--mode", "gjkr", "--trials", "30")
        self.assertEqual(hidden.returncode, 0, hidden.stderr)
        self.assertIn("Hiding view: candidate keys withheld: ", hidden.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("return scenario._keys"), encoding="utf-8")
            refused = command(str(cheat), "--trials", "3")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1 stopped: Line 2: AttributeError: The oracle has no method '_keys'", refused.stdout)
        self.assertIn("never counted as a loss", refused.stdout)
        self.assertNotEqual(command(solution, "--trials", "0").returncode, 0)
        self.assertNotEqual(command(solution, "--mode", "hidden").returncode, 0)


if __name__ == "__main__":
    unittest.main()
