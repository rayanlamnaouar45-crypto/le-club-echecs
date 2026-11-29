PRAGMA user_version=1;
CREATE TABLE games(
 id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, fingerprint BLOB NOT NULL UNIQUE,
 white TEXT NOT NULL, black TEXT NOT NULL, we INTEGER, be INTEGER, date TEXT, year INTEGER,
 site TEXT, event TEXT, round TEXT, result TEXT NOT NULL, opening TEXT, eco TEXT,
 speed TEXT, control TEXT, plies INTEGER NOT NULL, source TEXT NOT NULL, url TEXT NOT NULL, date_basis TEXT,
 score TEXT NOT NULL
);
CREATE INDEX game_year ON games(year,id);
CREATE INDEX game_eco ON games(eco,id);
CREATE INDEX game_result ON games(result,id);
CREATE INDEX game_speed ON games(speed,id);
CREATE INDEX game_elo ON games(min(we,be),id);
CREATE INDEX game_max_elo ON games(max(we,be),id);
CREATE VIRTUAL TABLE words USING fts5(white,black,event,opening,site,details,content='',tokenize='unicode61 remove_diacritics 2',prefix='1 2 3');
-- Materialized vocabulary: resolve selective prefixes once to exact FTS terms.
CREATE TABLE lexicon(term TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE positions(pos BLOB NOT NULL, game INTEGER NOT NULL, ply INTEGER NOT NULL, PRIMARY KEY(pos,game)) WITHOUT ROWID;
CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL) WITHOUT ROWID;
