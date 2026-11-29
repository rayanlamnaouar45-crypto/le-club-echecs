#!/usr/bin/env python3
"""Offline, streaming builder for an immutable public catalogue (never runs on a web request)."""
import argparse, collections, datetime, hashlib, io, json, logging, re, sqlite3, sys
from pathlib import Path
from urllib.parse import quote
import subprocess
import chess, chess.pgn

ROOT = Path(__file__).resolve().parents[2]
SOURCES = json.loads((ROOT / "library/sources.json").read_text())
ROUNDS = json.loads((Path(__file__).parent / "rounds.json").read_text())
TITLES = {}
PAWN_REF = "72dd46bae8cd69795468983f8bf16ddd10bc4be9"
BOOK_REF = "d5931a52bb673bcf2f0bd22f1933f6a1fa773dc9"
# Scores with published post-resignation continuations, fragments or spurious doublets.
OMIT = {"66460931", "73d1b87f", "3675bf62"}
FIXES = {
    "f72b8151": dict(
        Event="Partie amicale · L’Immortelle",
        Site="Londres",
        Date="1851.06.??",
        Round="?",
        Opening="Gambit du roi accepté",
    ),
    "8d334139": dict(
        Event="Partie amicale · La Toujours Jeune",
        Site="Berlin",
        Date="1852.??.??",
        Round="?",
        Opening="Gambit Evans",
    ),
    "67024c05": dict(
        Event="Partie de l’Opéra", Black="Duc de Brunswick et comte Isouard", Opening="Défense Philidor"
    ),
    "da89b389": dict(Opening="Ouverture Bird"),
}


def value(s):
    return s.strip()[:250] if s and s.strip() not in ("", "?", "-", "??", "????.??.??") else None


def rating(s):
    return int(s) if s and s.isdigit() and 100 <= int(s) <= 4000 else None


def pace(tc):
    # 60-move estimate; duration of a stage is not an increment.
    if not tc:
        return None
    m = re.fullmatch(r"(?:\d+/)?(\d+)(?:\+(\d+))?(?::.*)?", tc)
    if not m:
        return None
    secs = int(m[1]) + 60 * int(m[2] or 0)
    return (
        "bullet" if secs < 180 else "blitz" if secs < 600 else "rapide" if secs < 3600 else "classique"
    )


def chunks(stream):
    """One standard PGN per buffer. Never load an entire monthly archive."""
    buf, size, moves = [], 0, False
    for line in stream:
        if moves and line.startswith("["):
            if size < 250000:
                yield "".join(buf)
            buf, size, moves = [], 0, False
        moves |= bool(line.strip() and not line.startswith(("[", "%")))
        size += len(line)
        if size < 250000:
            buf.append(line)
    if buf and size < 250000:
        yield "".join(buf)


def poskey(board):
    return hashlib.sha256(board.epd(en_passant="legal").encode("ascii")).digest()[:16]


def date_parts(s, source):
    if not s or not re.fullmatch(r"\d{4}\.(?:\d{2}|\?\?)\.(?:\d{2}|\?\?)", s):
        return None, None
    y, m, d = s.split(".")
    if not 1000 <= int(y) <= 9999:
        return None, None
    try:
        if m == "??" or m == "00" or (source == "pawn" and m == d == "01"):
            return y + ".??.??", int(y)
        datetime.date(int(y), int(m), 1 if d in ("??", "00") else int(d))
        return y + "." + m + "." + ("??" if d == "00" else d), int(y)
    except ValueError:
        return y + ".??.??", int(y)


def tokens(raw):
    # python-chess deliberately tolerates junk between SAN tokens. Independently
    # verify the unannotated main line so an unknown token cannot silently vanish.
    text = "\n".join(l for l in raw.splitlines() if not l.startswith(("[", "%")))
    depth, out = 0, []
    for match in re.finditer(r"\{[^}]*\}|;[^\n]*|[(){}]|[^\s(){};]+", text):
        word = match[0]
        if word.startswith(";") or word.startswith("{") and word.endswith("}"):
            continue
        if word == "(":
            depth += 1
            continue
        if word == ")":
            depth -= 1
            if depth < 0:
                return []
            continue
        if depth:
            continue
        word = re.sub(r"^\d+\.{1,3}|\$\d+|[!?]+", "", word)
        if word and word != "...":
            out.append(word)
    return out if depth == 0 else []


def aliases(opening):
    op = (opening or "").lower()
    pairs = [
        ("sicil", "sicilienne"),
        ("french", "française"),
        ("ruy lopez", "espagnole"),
        ("italian", "italienne"),
        ("giuoco", "italienne"),
        ("evans", "gambit evans"),
        ("dutch", "hollandaise"),
        ("english", "anglaise"),
        ("scotch", "écossaise"),
        ("scandinav", "scandinave"),
        ("four knights", "quatre cavaliers"),
        ("two knights", "deux cavaliers"),
        ("king's gambit", "gambit du roi"),
        ("kga", "gambit du roi accepté"),
        ("qgd", "gambit dame refusé"),
        ("queen's gambit", "gambit dame"),
        ("king's indian", "est indienne"),
        ("indian", "indienne"),
    ]
    return (opening or "") + " " + " ".join(b for a, b in pairs if a in op)


def put(db, raw, source, path, theory):
    # Reject missing/truncated movetext rather than trust a Result header alone.
    end = re.search(r"(?:^|\s)(1-0|0-1|1/2-1/2)\s*$", raw)
    if not end:
        return "sans résultat final"
    game = chess.pgn.read_game(io.StringIO(raw))
    h = game.headers if game else {}
    if (
        not game
        or game.errors
        or h.get("Result") != end[1]
        or h.get("Variant", "Standard") not in ("Standard", "Chess", "Normal")
        or h.get("FEN", chess.STARTING_FEN) != chess.STARTING_FEN
    ):
        return "score non admissible"
    origin_id = h.get("HashCode", "")
    if source == "pawn":
        if not re.fullmatch("[a-f0-9]{8}", origin_id) or origin_id in OMIT:
            return "notice écartée"
        h.update(FIXES.get(origin_id, {}))
    white, black = value(h.get("White")), value(h.get("Black"))
    if (
        not white
        or not black
        or re.search(
            r"\b(analys\w*|NN|N\.N|odds|unknown)\b", white + " " + black + " " + h.get("Event", ""), re.I
        )
    ):
        return "adversaire ou partie incertains"
    seq = list(game.mainline_moves())
    if (
        not 2 <= len(seq) <= 600
        or chess.Move.null() in seq
        or (h.get("PlyCount", "").isdigit() and len(seq) != int(h["PlyCount"]))
    ):
        return "longueur non conforme"
    words = tokens(raw)
    if len(words) != len(seq) + 1 or words[-1] != end[1]:
        return "notation non intégrale"
    date, year = date_parts(h.get("Date") if value(h.get("Date")) else h.get("UTCDate"), source)

    def surname(name):
        return (name.split(",")[0] if "," in name else name.split()[-1]).casefold()

    uci = " ".join(m.uci() for m in seq)
    fingerprint = hashlib.sha256(f"{year}|{surname(white)}|{surname(black)}|{uci}".encode()).digest()[
        :20
    ]
    if db.execute("SELECT 1 FROM games WHERE fingerprint=?", (fingerprint,)).fetchone():
        return "doublon"
    if source == "pawn":
        slug, url = (
            "pawn-" + origin_id,
            "https://github.com/thechessdog/pawn/blob/"
            + PAWN_REF
            + "/pgn/"
            + quote(path.parent.name + "/" + path.name),
        )
    elif source == "chesspgn":
        slug, url = "cc0-" + fingerprint.hex()[
            :20
        ], "https://github.com/brianerdelyi/ChessPGN/blob/" + BOOK_REF + "/" + quote(path.name)
    elif source == "broadcast":
        url = h.get("GameURL", "")
        if not re.fullmatch(
            r"https://lichess\.org/broadcast/[\w%./~-]+/[a-zA-Z0-9]{8}/[a-zA-Z0-9]{8}", url
        ):
            return "diffusion sans référence"
        slug = "live-" + url.split("/")[-1]
    else:
        slug, url = h.get("ClubId", ""), h.get("Reference", "")
        if not re.fullmatch("[a-z0-9-]{3,50}", slug) or not url.startswith("https://"):
            return "référence absente"
    if db.execute("SELECT 1 FROM games WHERE slug=?", (slug,)).fetchone():
        return "doublon"
    board, positions, notation, known = chess.Board(), {}, [], {}
    for i, m in enumerate(seq):
        positions.setdefault(poskey(board), i)
        if i % 2 == 0:
            notation.append(str(i // 2 + 1) + ".")
        san = board.san(m)
        if words[i].replace("0", "O").rstrip("+#") != san.rstrip("+#"):
            try:
                if board.parse_san(words[i]) != m:
                    return "notation ambiguë"
            except ValueError:
                return "notation invalide"
        notation.append(san)
        board.push(m)
        if i < 36:
            match = theory.get(poskey(board))
            if match:
                known[match[0]] = known[None] = match
    positions.setdefault(poskey(board), len(seq))
    if (board.is_checkmate() and end[1] != ("0-1" if board.turn else "1-0")) or (
        (board.is_stalemate() or board.is_insufficient_material()) and end[1] != "1/2-1/2"
    ):
        return "résultat contradictoire"
    eco = value(h.get("ECO"))
    eco = eco if eco and re.fullmatch("[A-E]\\d{2}", eco) else None
    opening = value(h.get("Opening"))
    if value(h.get("Variation")) and opening and not FIXES.get(origin_id):
        opening += " : " + value(h["Variation"])
    matched = known.get(eco)
    if matched:
        eco, opening = eco or matched[0], opening or matched[1]
    tc = value(h.get("TimeControl"))
    speed = pace(tc) or ("classique" if source == "releve" else None)
    we, be = (
        rating(h.get(s + "Elo")) if source == "broadcast" or year and year >= 1970 else None
        for s in ("White", "Black")
    )
    event, site, rnd = (value(h.get(k)) for k in ("Event", "Site", "Round"))
    basis = None
    if source == "broadcast":
        ref = ROUNDS.get(url.split("/")[-2], {})
        broadcast = h.get("BroadcastName", "")
        if value(broadcast):
            event = value(broadcast)  # Competition name, not just the board pairing.
        if ref:
            date = ref["date"]
            year = int(date[:4])
            site = ref["site"]
            speed = ref["speed"]
            basis = "Date UTC de la ronde publiée"
        if "Norway Chess" in broadcast:
            m = re.search(r"/round-(\d+)(?:--?armageddon)?/[^/]+/[^/]+$", url)
            if m:
                rnd = m[1]  # The raw Round tag often counts individual boards/tiebreaks instead.
            # These events play classical boards and 10:7 Armageddons. Use the
            # observed first clock of BOTH players, never infer from an ECO or Elo.
            clocks = [node.clock() for node in (game.variation(0), game.variation(0).variation(0))]
            if all(t is not None for t in clocks):
                if all(6600 <= t <= 7201 for t in clocks):
                    speed = "classique"
                elif 540 <= clocks[0] <= 601 and 360 <= clocks[1] <= 421:
                    speed = "armageddon"
        if speed == "armageddon" or "/round-" in url and "armageddon/" in url:
            speed = "armageddon"
            if tc and pace(tc) == "classique":
                tc = None  # Some broadcasts copy the classical clock to tie-breaks.
        else:
            # An explicit discipline trumps ambiguous shorthand (e.g. '3+2' for a world blitz event).
            desc = broadcast.split("|")[-1].lower()
            if "blitz" in desc and "rapid" not in desc:
                speed = "blitz"
            elif "rapid" in desc and "blitz" not in desc:
                speed = "rapide"
        # Documented placeholder dates in the 2025 export; do not invent a day.
        if (
            "Norway Chess 2025" in broadcast
            and date in ("2025.05.21", "2025.05.26")
            and "/round-1/" not in url
        ):
            date = "2025.??.??"
            basis = "Jour incertain dans la diffusion"
        if (
            "Norway Chess 2025" in broadcast
            and date in ("2025.05.21", "2025.05.25")
            or "Norway Chess 2026" in broadcast
            and date == "2026.05.24"
        ):
            date = date[:4] + ".??.??"
            basis = "Jour incertain dans la diffusion"
        if year is None and (y := re.search(r"\b(20\d{2})\b", broadcast)):
            year = int(y[1])
            date = y[1] + ".??.??"
            basis = "Année indiquée dans le nom de la diffusion"
        if site and re.search(r"https?://|\.com\b", site, re.I):
            site = None
    record = (
        slug,
        fingerprint,
        white,
        black,
        we,
        be,
        date,
        year,
        site,
        event,
        rnd,
        end[1],
        opening,
        eco,
        speed,
        tc,
        len(seq),
        source,
        url,
        basis,
        " ".join(notation + [end[1]]),
    )
    gid = db.execute(
        "INSERT INTO games VALUES(NULL," + ",".join("?" * len(record)) + ")", record
    ).lastrowid

    def player_name(s):
        return s + (
            " Bobby Robert James"
            if "fischer" in s.lower() and ("robert" in s.lower() or "bobby" in s.lower())
            else ""
        )

    db.execute(
        "INSERT INTO words(rowid,white,black,event,opening,site,details) VALUES(?,?,?,?,?,?,?)",
        (
            gid,
            player_name(white),
            player_name(black),
            event,
            aliases(opening),
            site,
            f'{eco or ""} {year or ""} {TITLES.get(slug,"")}',
        ),
    )
    db.executemany(
        "INSERT INTO positions VALUES(?,?,?)", ((pos, gid, ply) for pos, ply in positions.items())
    )
    return "insérée"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("database", type=Path)
    p.add_argument("--source", choices=SOURCES, required=True)
    p.add_argument("inputs", nargs="+", help="PGN UTF-8, dossier de PGN, ou - pour stdin")
    a = p.parse_args()
    # Build on an offline copy. Transactions bound the rollback journal/working set.
    db = sqlite3.connect(a.database)
    db.execute("PRAGMA cache_size=-32000")
    db.execute("PRAGMA temp_store=FILE")
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        db.executescript((Path(__file__).parent / "schema.sql").read_text())
    elif version != 1:
        p.error("version incompatible")
    with sqlite3.connect(f"file:{ROOT}/opening-broadcasts.sqlite?mode=ro", uri=True) as eco_db:
        theory = {
            pos: (eco, name)
            for pos, eco, name in eco_db.execute("SELECT pos,eco,name FROM theory ORDER BY len,id DESC")
        }
    TITLES.update(
        json.loads(
            subprocess.check_output(
                [
                    "node",
                    "--input-type=module",
                    "-e",
                    "import {dossiers} from './library/editorial.mjs';console.log(JSON.stringify(Object.fromEntries(Object.entries(dossiers).map(([k,v])=>[k,v.title]))));",
                ],
                cwd=ROOT,
            )
        )
    )
    counts = collections.Counter()
    logging.getLogger("chess.pgn").setLevel(logging.CRITICAL)
    for name in a.inputs:
        path = Path(name)
        for f in sorted(path.rglob("*.pgn")) if path.is_dir() else [path]:
            stream = sys.stdin if name == "-" else f.open(encoding="utf-8-sig", errors="strict")
            try:
                for raw in chunks(stream):
                    counts[put(db, raw, a.source, f, theory)] += 1
                    if sum(counts.values()) % 250 == 0:
                        db.commit()
            finally:
                if stream is not sys.stdin:
                    stream.close()
    total, first, last = db.execute("SELECT count(*),min(year),max(year) FROM games").fetchone()
    meta = dict(
        total=total,
        first=first,
        last=last,
        sources=dict(db.execute("SELECT source,count(*) FROM games GROUP BY source")),
    )
    db.execute("INSERT OR REPLACE INTO metadata VALUES(?,?)", ("summary", json.dumps(meta)))
    db.execute("INSERT INTO words(words) VALUES('optimize')")
    db.execute("CREATE VIRTUAL TABLE temp.vocab USING fts5vocab(main,words,row)")
    db.execute("INSERT OR IGNORE INTO lexicon SELECT term FROM temp.vocab")
    db.execute("ANALYZE")
    db.commit()
    db.close()
    print(json.dumps(dict(report=counts, summary=meta), ensure_ascii=False))


if __name__ == "__main__":
    main()
