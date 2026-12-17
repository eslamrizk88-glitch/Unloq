-- UNLOQ production track · migration 001 · core marketplace with integer cents
-- Run as a migration owner. Grants the application role only what it needs.
CREATE SCHEMA IF NOT EXISTS unloq;
SET search_path=unloq;

CREATE TABLE users(
 id text PRIMARY KEY, email text UNIQUE NOT NULL CHECK(email=lower(email)), pass text NOT NULL,
 role text NOT NULL CHECK(role IN('buyer','merchant','creator','admin','finance','risk')),
 name text NOT NULL, blocked boolean NOT NULL DEFAULT false, verified boolean NOT NULL DEFAULT false,
 mfa text, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE merchants(
 uid text PRIMARY KEY REFERENCES users, company text NOT NULL, reference text NOT NULL,
 status text NOT NULL CHECK(status IN('pending','approved','rejected')), reviewer text REFERENCES users,
 CHECK(reviewer IS NULL OR reviewer<>uid)
);
CREATE TABLE deals(
 id text PRIMARY KEY, merchant text NOT NULL REFERENCES users, terms jsonb NOT NULL, terms_hash text NOT NULL,
 stock integer NOT NULL CHECK(stock>0), sold integer NOT NULL DEFAULT 0, deadline timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'open' CHECK(state IN('open','closed')), locked integer CHECK(locked>0),
 paused boolean NOT NULL DEFAULT false,
 CHECK(sold>=0 AND sold<=stock)
);
CREATE TABLE offer_versions(
 deal text NOT NULL REFERENCES deals, version integer NOT NULL, terms jsonb NOT NULL, hash text NOT NULL,
 disclosure text NOT NULL, approved_by text REFERENCES users, reason text, ts timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(deal,version)
);
CREATE TABLE reservations(
 deal text NOT NULL REFERENCES deals, uid text NOT NULL REFERENCES users, cap integer NOT NULL CHECK(cap>0),
 ts timestamptz NOT NULL DEFAULT now(), state text NOT NULL CHECK(state IN('active','waiting','eligible','missed')),
 PRIMARY KEY(deal,uid)
);
CREATE TABLE orders(
 id text PRIMARY KEY, deal text NOT NULL REFERENCES deals, buyer text NOT NULL REFERENCES users,
 merchant text NOT NULL REFERENCES users, total integer NOT NULL CHECK(total>=100),
 refunded integer NOT NULL DEFAULT 0, state text NOT NULL CHECK(state IN('paid','shipped','delivered','refunded')),
 terms_hash text NOT NULL, consent timestamptz NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(deal,buyer), CHECK(refunded>=0 AND refunded<=total)
);
CREATE TABLE postings(
 id bigserial PRIMARY KEY, event text UNIQUE NOT NULL, oid text NOT NULL REFERENCES orders,
 customer integer NOT NULL, merchant integer NOT NULL, platform integer NOT NULL,
 ts timestamptz NOT NULL DEFAULT now(), CHECK(customer=merchant+platform)
);
CREATE TABLE audit(id bigserial PRIMARY KEY, uid text, action text NOT NULL, ref text, ts timestamptz NOT NULL DEFAULT now());
-- Idempotent processing of provider and scheduler events
CREATE TABLE events(key text PRIMARY KEY, kind text NOT NULL, received timestamptz NOT NULL DEFAULT now(), result jsonb);
-- Transactional outbox; a worker marks rows delivered. Nothing is sent in this track.
CREATE TABLE outbox(id bigserial PRIMARY KEY, uid text REFERENCES users, kind text NOT NULL, body jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), delivered timestamptz);

CREATE INDEX orders_buyer ON orders(buyer,created);
CREATE INDEX orders_merchant ON orders(merchant,created);
CREATE INDEX deals_due ON deals(deadline) WHERE state='open';

CREATE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'append only: %',TG_TABLE_NAME; END$$;
CREATE TRIGGER postings_append BEFORE UPDATE OR DELETE ON postings FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER audit_append BEFORE UPDATE OR DELETE ON audit FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER offers_append BEFORE UPDATE OR DELETE ON offer_versions FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE FUNCTION frozen_terms() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN
 IF NEW.terms IS DISTINCT FROM OLD.terms OR NEW.merchant<>OLD.merchant OR NEW.terms_hash<>OLD.terms_hash THEN RAISE EXCEPTION 'immutable terms'; END IF;
 IF OLD.state='closed' AND NEW.locked IS DISTINCT FROM OLD.locked THEN RAISE EXCEPTION 'locked price is final'; END IF;
 RETURN NEW; END$$;
CREATE TRIGGER deals_frozen BEFORE UPDATE ON deals FOR EACH ROW EXECUTE FUNCTION frozen_terms();

-- Least privilege. Passwords are set outside migrations by the operator.
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='unloq_app') THEN CREATE ROLE unloq_app NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='unloq_report') THEN CREATE ROLE unloq_report NOLOGIN; END IF;
END$$;
GRANT USAGE ON SCHEMA unloq TO unloq_app, unloq_report;
GRANT SELECT,INSERT,UPDATE ON users,merchants,deals,reservations,orders,events,outbox TO unloq_app;
GRANT DELETE ON reservations TO unloq_app;
GRANT SELECT,INSERT ON postings,audit,offer_versions TO unloq_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA unloq TO unloq_app;
-- Reporting sees aggregates only, never people or caps
CREATE VIEW daily_totals WITH (security_barrier) AS
 SELECT date_trunc('day',ts) AS day, sum(customer) AS customer, sum(merchant) AS merchant, sum(platform) AS platform, count(*) AS entries
 FROM postings GROUP BY 1;
GRANT SELECT ON daily_totals TO unloq_report;

-- Row security: the app sets unloq.uid and unloq.role per transaction
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY orders_scope ON orders TO unloq_app USING (
 current_setting('unloq.role',true) IN('admin','finance','risk','system')
 OR buyer=current_setting('unloq.uid',true) OR merchant=current_setting('unloq.uid',true));
CREATE POLICY reservations_scope ON reservations TO unloq_app USING (
 current_setting('unloq.role',true) IN('admin','system') OR uid=current_setting('unloq.uid',true));

-- Aggregate-only pricing inputs. Callers learn counts, never individual caps or identities.
CREATE FUNCTION tier_count(p_deal text, p_price integer) RETURNS integer
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=unloq AS
 $$SELECT count(*)::integer FROM reservations WHERE deal=p_deal AND state<>'waiting' AND cap>=p_price$$;
CREATE FUNCTION reservation_count(p_deal text) RETURNS integer
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=unloq AS
 $$SELECT count(*)::integer FROM reservations WHERE deal=p_deal AND state<>'waiting'$$;
REVOKE ALL ON FUNCTION tier_count(text,integer), reservation_count(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tier_count(text,integer), reservation_count(text) TO unloq_app;
