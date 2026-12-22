package com.expensetracker;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.UUID;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Existing-account promotion shared by the CLI and explicitly enabled startup mode. */
public final class PromoteExistingAdmin {
    static void checkDatabase() {
        String url=System.getenv("SPRING_DATASOURCE_URL");
        if (url==null || !url.startsWith("jdbc:postgresql:"))
            throw new IllegalStateException("Expected a PostgreSQL JDBC URL.");
        try (var db=DriverManager.getConnection(url,System.getenv("SPRING_DATASOURCE_USERNAME"),
                System.getenv("SPRING_DATASOURCE_PASSWORD"))) {
            db.setReadOnly(true);
            System.out.println("PostgreSQL connected (read-only).");
            try (var query=db.createStatement();var rows=query.executeQuery("""
                    select count(*) from information_schema.columns where table_schema=current_schema()
                    and table_name='users' and column_name in ('role','session_version','must_change_password',
                    'parent_admin_id','enabled','locked_until','password_hash','verified','phone_number','email')
                    """)) {
                rows.next();
                if(rows.getInt(1)!=10) {
                    System.out.println("Account schema incomplete. Check V8, V18 and V19 before promotion.");
                    return;
                }
            }
            try (var query=db.createStatement();var rows=query.executeQuery(
                    "select count(*) from users where role='SUPER_ADMIN'")) {
                rows.next();
                System.out.println("Existing super admins: "+rows.getInt(1));
            }
        } catch(SQLException e) {
            throw new IllegalStateException("PostgreSQL check failed. SQL state "+e.getSQLState());
        }
    }

    static void run() {
        var console = System.console();
        if (console == null) throw new IllegalStateException("Run from an interactive terminal.");
        var url = System.getenv("SPRING_DATASOURCE_URL");
        if (url == null || !url.startsWith("jdbc:postgresql:"))
            throw new IllegalStateException("Set SPRING_DATASOURCE_URL for the intended PostgreSQL database.");
        String phone = console.readLine("Registered mobile: ").trim();
        String email = console.readLine("Current registered email: ").trim();
        char[] password = console.readPassword("Current account password: ");
        try (var db = DriverManager.getConnection(url, System.getenv("SPRING_DATASOURCE_USERNAME"),
                System.getenv("SPRING_DATASOURCE_PASSWORD"))) {
            console.printf("%s%n", promote(db, phone, email, java.nio.CharBuffer.wrap(password)));
        } catch (SQLException | IllegalArgumentException failure) {
            throw new IllegalStateException("Promotion failed. Check the connection and migrated schema.");
        } finally {
            Arrays.fill(password, '\0');
        }
    }

    static String promote(Connection db, String phone, String email, CharSequence password) throws SQLException {
        db.setAutoCommit(false);
        try {
            String result = apply(db, phone, email, password);
            db.commit();
            return result;
        } catch (SQLException | RuntimeException failure) {
            db.rollback();
            throw failure;
        }
    }

    /** The caller owns the transaction, including the audit insert. */
    public static String apply(Connection db, String phone, String email, CharSequence password) throws SQLException {
        if (!phone.matches("[6-9][0-9]{9}") || email.isBlank() || password.length()==0)
            return "No change. Check the registered account details.";
        UUID id;
        try (var find = db.prepareStatement("""
                select id,password_hash from users where phone_number=? and lower(email)=lower(?)
                and role='ADMIN' and verified and enabled and parent_admin_id is null
                and (locked_until is null or locked_until<=current_timestamp) for update
                """)) {
            find.setString(1,phone);
            find.setString(2,email);
            try (var rows = find.executeQuery()) {
                if (!rows.next() || rows.getString(2)==null ||
                        !new BCryptPasswordEncoder().matches(password,rows.getString(2)))
                    return "No change. Check the registered account details and eligibility.";
                id = rows.getObject(1,UUID.class);
            }
        }
        try (var update = db.prepareStatement("""
                update users set role='SUPER_ADMIN',must_change_password=true,
                session_version=session_version+1 where id=? and role='ADMIN'
                and not exists (select 1 from users where role='SUPER_ADMIN')
                """)) {
            update.setObject(1,id);
            if (update.executeUpdate()!=1) return "No change. A super admin already exists.";
        }
        try (var audit = db.prepareStatement("""
                insert into audit_log(id,occurred_at,action,target_id)
                values(?,current_timestamp,'SUPERADMIN_PROMOTED_OFFLINE',?)
                """)) {
            audit.setObject(1,UUID.randomUUID());
            audit.setObject(2,id);
            audit.executeUpdate();
        }
        return "Promoted. Sign in again and change the password.";
    }
}