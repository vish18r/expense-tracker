package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V19__ShopRoles extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var connection = context.getConnection();
        try (var statement = connection.createStatement()) {
            if ("PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())) {
                statement.execute("CREATE UNIQUE INDEX users_single_super ON users(role) WHERE role='SUPER_ADMIN'");
            } else {
                statement.execute("ALTER TABLE users ADD COLUMN singleton_admin INTEGER GENERATED ALWAYS AS (CASE WHEN role='SUPER_ADMIN' THEN 1 ELSE NULL END)");
                statement.execute("CREATE UNIQUE INDEX users_single_super ON users(singleton_admin)");
            }
            statement.executeUpdate("UPDATE users SET role='ADMIN' WHERE role='USER'");
        }
    }
}
