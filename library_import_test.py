"""Run with the offline builder dependencies, not on the web server."""

import importlib.util, logging, sqlite3, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
P = ROOT / "tools/library/import.py"
spec = importlib.util.spec_from_file_location("ingest", P)
imp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(imp)


class ImportTest(unittest.TestCase):
    def setUp(self):
        logging.getLogger("chess.pgn").setLevel(logging.CRITICAL)
        self.db = sqlite3.connect(":memory:")
        self.db.executescript((P.parent / "schema.sql").read_text())
        self.pgn = """[Event "Norway Chess"]
[White "Carlsen, Magnus"]
[Black "Nakamura, Hikaru"]
[Date "2024.??.??"]
[WhiteElo "2830"]
[BlackElo "?"]
[GameURL "https://lichess.org/broadcast/example/round-1/ABCDEFGH/12345678"]
[Result "1-0"]

1. e4 {texte non autorisé} e5 (1... c5 2. Nf3) 2. Nf3 $1 Nc6 1-0"""

    def put(self, s):
        return imp.put(self.db, s, "broadcast", Path("sample.pgn"), {})

    def test_provenance_and_legal_mainline(self):
        self.assertEqual(self.put(self.pgn), "insérée")
        self.assertEqual(self.put(self.pgn), "doublon")
        self.assertEqual(
            self.db.execute("select score,be,plies from games").fetchone(),
            ("1. e4 e5 2. Nf3 Nc6 1-0", None, 4),
        )
        self.assertEqual(self.db.execute("select count(*) from positions").fetchone(), (5,))

    def test_rejections(self):
        for s in [
            self.pgn[:-3],
            self.pgn.replace("Nc6", "Nc7"),
            self.pgn.replace("Nc6", "junk Nc6"),
            self.pgn.replace('[Result "1-0"]', '[Result "0-1"]'),
            self.pgn.replace("lichess.org", "example.org"),
            self.pgn.replace("1. e4", "1. --"),
        ]:
            self.assertNotEqual(self.put(s), "insérée")
        self.assertEqual(self.db.execute("select count(*) from games").fetchone(), (0,))


if __name__ == "__main__":
    unittest.main()
