-- Enforce "append-only" in the database itself (PostgreSQL only; the H2 dev/test profile has Flyway
-- disabled, where the same guarantee comes from the immutable JPA entity and a repository without
-- update/delete methods).
--
-- Rules:
--   * DELETE and TRUNCATE are always rejected.
--   * UPDATE is rejected, with exactly ONE exception: setting entered_by from a value to NULL while every
--     other column stays identical. That is how deleting a user account anonymises its ledger entries
--     without ever removing or altering the money record.
CREATE OR REPLACE FUNCTION ledger_entries_guard() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
      IF OLD.entered_by IS NOT NULL
       AND NEW.entered_by IS NULL
       AND (NEW.id, NEW.entry_number, NEW.occurred_at, NEW.payer_name, NEW.amount, NEW.direction, NEW.event_type,
            NEW.source, NEW.note, NEW.idempotency_key, NEW.reverses_entry_id, NEW.reversed_event_type,
            NEW.reversal_reason, NEW.created_at)
           IS NOT DISTINCT FROM
           (OLD.id, OLD.entry_number, OLD.occurred_at, OLD.payer_name, OLD.amount, OLD.direction, OLD.event_type,
            OLD.source, OLD.note, OLD.idempotency_key, OLD.reverses_entry_id, OLD.reversed_event_type,
            OLD.reversal_reason, OLD.created_at)
      THEN
        RETURN NEW;
      END IF;
    END IF;
    RAISE EXCEPTION 'ledger_entries is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_entries_no_update ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_no_update
    BEFORE UPDATE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION ledger_entries_guard();

DROP TRIGGER IF EXISTS trg_ledger_entries_no_delete ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_no_delete
    BEFORE DELETE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION ledger_entries_guard();

DROP TRIGGER IF EXISTS trg_ledger_entries_no_truncate ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_no_truncate
    BEFORE TRUNCATE ON ledger_entries
    FOR EACH STATEMENT EXECUTE FUNCTION ledger_entries_guard();
