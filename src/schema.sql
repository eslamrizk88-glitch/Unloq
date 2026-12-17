PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,pass TEXT NOT NULL,role TEXT NOT NULL
 CHECK(role IN('buyer','merchant','creator','admin','finance','risk')),
 name TEXT NOT NULL, blocked INTEGER DEFAULT 0,created INTEGER NOT NULL,
 verified INTEGER NOT NULL DEFAULT 0, mfa TEXT, mfa_pending TEXT, mfa_step INTEGER NOT NULL DEFAULT -1,
 prefs TEXT NOT NULL DEFAULT '{"email":true}'
);
CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users, expires INTEGER NOT NULL,
 elevated INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS merchants (
 uid TEXT PRIMARY KEY REFERENCES users,company TEXT NOT NULL,reference TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN('pending','approved','rejected')),reviewer TEXT REFERENCES users
);
CREATE TABLE IF NOT EXISTS deals (
 id TEXT PRIMARY KEY, merchant TEXT REFERENCES users NOT NULL, terms TEXT NOT NULL,
 deadline INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open', locked INTEGER, paused INTEGER DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS freeze BEFORE UPDATE OF merchant,terms ON deals BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TABLE IF NOT EXISTS creators (
 code TEXT PRIMARY KEY,uid TEXT REFERENCES users NOT NULL,deal TEXT REFERENCES deals NOT NULL,
 clicks INTEGER DEFAULT 0, UNIQUE(uid,deal)
);
CREATE TABLE IF NOT EXISTS reservations (
 deal TEXT REFERENCES deals, uid TEXT REFERENCES users, cap INTEGER NOT NULL CHECK(cap>0),
 ts INTEGER NOT NULL, referral TEXT REFERENCES creators, state TEXT NOT NULL, PRIMARY KEY(deal,uid)
);
CREATE TABLE IF NOT EXISTS saved (deal TEXT REFERENCES deals,uid TEXT REFERENCES users,PRIMARY KEY(deal,uid));
CREATE TABLE IF NOT EXISTS requests (
 id TEXT PRIMARY KEY, owner TEXT REFERENCES users, details TEXT NOT NULL, campaign TEXT REFERENCES deals,
 reason TEXT
);
CREATE TABLE IF NOT EXISTS votes (request TEXT REFERENCES requests ON DELETE CASCADE,uid TEXT REFERENCES users,PRIMARY KEY(request,uid));
CREATE TABLE IF NOT EXISTS proposals (
 id TEXT PRIMARY KEY,request TEXT REFERENCES requests ON DELETE CASCADE,merchant TEXT REFERENCES users,
 offer TEXT NOT NULL, UNIQUE(request,merchant)
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, deal TEXT REFERENCES deals, buyer TEXT REFERENCES users, merchant TEXT REFERENCES users,
 referral TEXT REFERENCES creators, total INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0,
 state TEXT NOT NULL, tracking TEXT, created INTEGER NOT NULL, paidout INTEGER NOT NULL DEFAULT 0,
 terms TEXT, consent INTEGER, fee INTEGER NOT NULL DEFAULT 99 CHECK(fee IN (0,99)),
 UNIQUE(deal,buyer), CHECK(refunded>=0 AND refunded<=total)
);
CREATE TABLE IF NOT EXISTS postings (
 id INTEGER PRIMARY KEY, event TEXT UNIQUE NOT NULL, oid TEXT REFERENCES orders,
 customer INTEGER NOT NULL,merchant INTEGER NOT NULL,platform INTEGER NOT NULL,
 ts INTEGER NOT NULL, CHECK(customer=merchant+platform)
);
CREATE TABLE IF NOT EXISTS cases (
 id TEXT PRIMARY KEY, oid TEXT REFERENCES orders, uid TEXT REFERENCES users,kind TEXT, body TEXT,
 status TEXT DEFAULT 'open', resolution TEXT, ts INTEGER
);
CREATE TABLE IF NOT EXISTS notes (
 id INTEGER PRIMARY KEY,uid TEXT REFERENCES users,en TEXT,ar TEXT,ts INTEGER
);
CREATE TABLE IF NOT EXISTS audit (
 id INTEGER PRIMARY KEY,uid TEXT, action TEXT NOT NULL, ref TEXT, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settlements (
 id TEXT PRIMARY KEY,oid TEXT REFERENCES orders UNIQUE, maker TEXT REFERENCES users,
 amount INTEGER NOT NULL, checker TEXT REFERENCES users, state TEXT DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS reconciliation (
 id TEXT PRIMARY KEY,oid TEXT REFERENCES orders,expected INTEGER,reported INTEGER,ts INTEGER
);
CREATE TABLE IF NOT EXISTS subscriptions (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users, plan TEXT NOT NULL, price INTEGER NOT NULL,
 started INTEGER NOT NULL, until INTEGER NOT NULL, canceled INTEGER, mode TEXT NOT NULL DEFAULT 'simulated'
);
CREATE INDEX IF NOT EXISTS my_plus ON subscriptions(uid,until);
CREATE INDEX IF NOT EXISTS my_orders ON orders(buyer,created);
CREATE INDEX IF NOT EXISTS merchant_orders ON orders(merchant,created);
CREATE INDEX IF NOT EXISTS notes_user ON notes(uid,id);
CREATE INDEX IF NOT EXISTS recent ON audit(uid,ts);
-- M1 · identity, evidence and consumer controls (user_version 2)
CREATE TABLE IF NOT EXISTS tokens (
 digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users, purpose TEXT NOT NULL CHECK(purpose IN('verify','recover')),
 expires INTEGER NOT NULL, used INTEGER, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox (
 id INTEGER PRIMARY KEY, uid TEXT REFERENCES users, kind TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS offer_versions (
 id INTEGER PRIMARY KEY, deal TEXT NOT NULL REFERENCES deals, version INTEGER NOT NULL, merchant TEXT NOT NULL REFERENCES users,
 seller TEXT NOT NULL, terms TEXT NOT NULL, hash TEXT NOT NULL, disclosure TEXT NOT NULL, region TEXT NOT NULL,
 approved_by TEXT, reason TEXT, ts INTEGER NOT NULL, UNIQUE(deal,version)
);
CREATE TABLE IF NOT EXISTS privacy (
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users, kind TEXT NOT NULL CHECK(kind IN('export','erase')),
 status TEXT NOT NULL DEFAULT 'open', ts INTEGER NOT NULL, reviewer TEXT REFERENCES users, decided INTEGER
);
CREATE INDEX IF NOT EXISTS outbox_user ON outbox(uid,id);
PRAGMA user_version=2;
