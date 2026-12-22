package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V22__ReadIndexes extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        try (var sql = connection.createStatement()) {
            if ("PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) {
                sql.execute("CREATE INDEX users_email_upper ON users (upper(email))");
                sql.execute("CREATE INDEX income_source_lookup ON income_sources(shop_id, (client_id::varchar))");
                sql.execute("CREATE INDEX collection_source_lookup ON collection_sources(user_id, (client_id::varchar))");
                sql.execute("CREATE INDEX income_live_page ON daily_income(shop_id,occurred_at DESC,id) WHERE deleted_at IS NULL");
                sql.execute("CREATE INDEX collection_live_page ON daily_collection(user_id,occurred_at DESC,id) WHERE deleted_at IS NULL AND event_type IN ('UPI_SALE','CASH_SALE')");
            }
            createLedgerIndexes(sql);
        }
    }

    public static void createLedgerIndexes(java.sql.Statement sql) throws java.sql.SQLException {
        sql.execute("CREATE INDEX IF NOT EXISTS khata_member_page ON khata_entries(added_by,owner_admin_id,deleted_at,occurred_at DESC,id)");
        sql.execute("CREATE INDEX IF NOT EXISTS baki_member_page ON khata_payments(user_id,owner_admin_id,paid_at DESC,created_at DESC,id)");
        sql.execute("CREATE INDEX IF NOT EXISTS baki_outbox_member ON khata_outbox(user_id)");
    }
}
