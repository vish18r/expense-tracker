package com.expensetracker;

import java.sql.*;
import org.flywaydb.core.api.migration.Context;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ShopMigrationTest {
    @Test void existingAccountsAndSingleton() throws Exception {
        try (var db=DriverManager.getConnection("jdbc:h2:mem:shopsMigration;MODE=PostgreSQL");
             var sql=db.createStatement()) {
            sql.execute("create table users(id int primary key,role varchar(255),phone_number varchar(255))");
            sql.execute("insert into users(id,role) values(1,'USER'),(2,'STAFF'),(3,'SUPER_ADMIN')");
            try (var migration=getClass().getResourceAsStream("/db/migration/V18__shop_accounts_and_khata.sql")) {
                org.h2.tools.RunScript.execute(db,new java.io.InputStreamReader(migration));
            }
            Context context=mock(Context.class);
            when(context.getConnection()).thenReturn(db);
            new db.migration.V19__ShopRoles().migrate(context);
            try (var rows=sql.executeQuery("select role from users order by id")) {
                for(String role:new String[]{"ADMIN","STAFF","SUPER_ADMIN"}) {
                    assertTrue(rows.next());
                    assertEquals(role,rows.getString(1));
                }
            }
            assertThrows(SQLException.class,()->sql.execute("insert into users(id,role) values(4,'SUPER_ADMIN')"));
        }
    }
}
