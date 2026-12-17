-- Rollback for 001. Destroys data: run only on an isolated or restored copy.
DROP SCHEMA IF EXISTS unloq CASCADE;
DO $$BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='unloq_report') THEN REVOKE ALL ON SCHEMA public FROM unloq_report; END IF;
END$$;
