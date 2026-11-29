#!/usr/bin/env python3
"""Recreate the public catalogue from reviewed, pinned inputs. Never runs on Render."""
import argparse
import datetime as dt
import gzip
import hashlib
import json
import re
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
PAWN = "72dd46bae8cd69795468983f8bf16ddd10bc4be9"
BOOK = "d5931a52bb673bcf2f0bd22f1933f6a1fa773dc9"
NORWAY = "7609c81fb361baabbd0fadfacfe2e10eb73d01f1"
CAND = "dd38fdda541cedb60fc6057658871e32bbba6d1e"
JU = "753d84c833955302ed50c1a521c203ac4a3083b3"
DELTA = "Delta18-Git/DBMS-Chess-State-Explorer"


def get(url):
    req = Request(
        url,
        headers={"Accept": "application/vnd.github.raw+json", "User-Agent": "Le-Club-archive-builder"},
    )
    with urlopen(req, timeout=60) as r:
        return r.read()


def file(w, repo, ref, path):
    f = w / Path(path).name
    f.write_bytes(get(f"https://api.github.com/repos/{repo}/contents/{quote(path)}?ref={ref}"))
    return f


def verify_rounds(w):
    records = {}
    for key in ["BLA70Vds", "xj4qM8Nw", "kDQUxYbE"]:
        tour = json.loads(file(w, DELTA, CAND, f"data/lichess/{key}.json").read_text())
        info = tour["tour"]["info"]
        for r in tour["rounds"]:
            date = dt.datetime.fromtimestamp(r["startsAt"] / 1000, dt.timezone.utc).strftime("%Y.%m.%d")
            records[r["id"]] = dict(
                date=date,
                site=info["location"],
                speed=(
                    "classique"
                    if info["fideTC"] == "standard" and "armageddon" not in r["name"].lower()
                    else None
                ),
            )
    if records != json.loads(Path(__file__).with_name("rounds.json").read_text()):
        raise ValueError("Réexaminer les métadonnées de ronde avant importation.")


def build(w, dest):
    if dest.exists():
        raise SystemExit("Choisir un nouveau fichier de sortie, pas la base en service.")
    w.mkdir(parents=True, exist_ok=True)
    dest.parent.mkdir(parents=True, exist_ok=True)
    verify_rounds(w)

    def ingest(source, *paths):
        subprocess.run(
            [
                sys.executable,
                str(Path(__file__).with_name("import.py")),
                str(dest),
                "--source",
                source,
                *map(str, paths),
            ],
            check=True,
        )

    archive = w / "pawn.tar.gz"
    archive.write_bytes(get(f"https://codeload.github.com/thechessdog/pawn/tar.gz/{PAWN}"))
    # Use a fresh directory: never mix a stale/local PGN into a pinned rebuild.
    with tempfile.TemporaryDirectory(dir=w) as tmp, tarfile.open(archive) as tar:
        for member in tar:
            path = Path(member.name)
            if (
                member.isfile()
                and path.suffix == ".pgn"
                and path.parent.parent.name == "pgn"
                and path.parent.name not in (".", "..")
            ):
                f = Path(tmp) / path.parent.name / path.name
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(tar.extractfile(member).read())
        ingest("pawn", tmp)
    ingest(
        "chesspgn",
        *[
            file(w, "brianerdelyi/ChessPGN", BOOK, n + ".pgn")
            for n in ["My Memorable 60", "Life and Games of Mikhail Tal"]
        ],
    )
    ingest("releve", ROOT / "library/releves.pgn")
    names = [
        "2022-norway-chess_KeMXJB4g_2022_06_10",
        "norway-chess-2023_eHDUE77y_2023_06_09",
        "norway-chess-2024-open_qkY2yAcs_2024_06_07",
        "norway-chess-2025-open_PcsMbQ9J_2025_06_06",
        "norway-chess-2026-open_kDQUxYbE_2026_06_05",
    ]
    ingest(
        "broadcast",
        *[
            file(
                w,
                "Musalimov/Norway-Chess-2026-Monte-Carlo",
                NORWAY,
                "data/raw/lichess_broadcast_" + n + ".pgn",
            )
            for n in names
        ],
    )
    ingest(
        "broadcast",
        *[file(w, DELTA, CAND, "data/lichess/" + n + ".pgn") for n in ["BLA70Vds", "xj4qM8Nw"]],
    )
    # Mixed-source collection. Whitelist ONLY the individually linked official broadcasts, never the entire file.
    f = file(w, "keluoke/china-chess-player-pgn", JU, "docs/data/pgn/by-player/fide-8603006/adult.pgn")
    subset = w / "wenjun-selected.pgn"
    subset.write_text(
        "\n\n".join(
            g
            for g in re.split(r"(?=^\[Event )", f.read_text(), flags=re.M)
            if '[GameURL "https://lichess.org/broadcast/' in g
            and re.search(
                r'^\[BroadcastName ".*(?:World Chess Championship|Norway Chess|World (?:Rapid|Blitz))',
                g,
                re.I | re.M,
            )
        )
    )
    ingest("broadcast", subset)
    with sqlite3.connect(dest) as db:
        db.execute("VACUUM")
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError("Index du catalogue invalide.")
        for tag, expected in {"pawn": 10560, "chesspgn": 158, "releve": 7, "broadcast": 566}.items():
            n = db.execute("SELECT count(*) FROM games WHERE source=?", (tag,)).fetchone()[0]
            if n != expected:
                raise ValueError(f"Réexaminer le fonds {tag} : {n} notices ({expected} attendues).")
    print("Catalogue prêt :", dest)


def pack(db):
    out = ROOT / "library/catalog-v1.sqlite.gz"
    h = hashlib.sha256()
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        gzfile = Path(tmp) / out.name
        with db.open("rb") as f, gzfile.open("wb") as gz, gzip.GzipFile(
            filename="", fileobj=gz, mode="wb", compresslevel=6, mtime=0
        ) as z:
            while block := f.read(1048576):
                h.update(block)
                z.write(block)
        manifest = Path(tmp) / "snapshot.json"
        manifest.write_text(
            json.dumps(dict(file=out.name, bytes=db.stat().st_size, sha256=h.hexdigest()), indent=2)
            + "\n"
        )
        gzfile.replace(out)
        manifest.replace(out.parent / manifest.name)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--work", type=Path, required=True)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--pack", action="store_true")
    a = p.parse_args()
    build(a.work, a.output)
    if a.pack:
        pack(a.output)
