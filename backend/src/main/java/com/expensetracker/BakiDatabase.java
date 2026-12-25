package com.expensetracker;

import javax.sql.DataSource;
import db.migration.V22__ReadIndexes;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ApplicationArguments;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import java.nio.charset.StandardCharsets;

/** Reuse the Flyway schema on local H2 profiles managed by Hibernate. */
@Component
class BakiDatabase implements ApplicationRunner {
    final ShopQueries db;
    BakiDatabase(DataSource source) { db=new ShopQueries(source); }

    public void run(ApplicationArguments args) throws Exception {
        try (var connection=db.getDataSource().getConnection()) {
            if (!connection.getMetaData().getDatabaseProductName().equals("H2")) return;
        }
        new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(
            new ClassPathResource("db/migration/V26__personal_transactions.sql")).execute(db.getDataSource());
        String sql=new ClassPathResource("db/migration/V21__baki_payments.sql").getContentAsString(StandardCharsets.UTF_8);
        for (String command:sql.split(";")) if (!command.isBlank())
            db.execute(command.replace("ADD COLUMN ","ADD COLUMN IF NOT EXISTS ")
                .replace("CREATE TABLE ","CREATE TABLE IF NOT EXISTS ")
                .replace("CREATE INDEX ","CREATE INDEX IF NOT EXISTS "));
        try (var connection=db.getDataSource().getConnection(); var statement=connection.createStatement()) {
            V22__ReadIndexes.createLedgerIndexes(statement);
        }
    }
}