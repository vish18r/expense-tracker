package com.expensetracker;

import java.sql.*;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import static org.junit.jupiter.api.Assertions.*;

class PromoteExistingAdminTest {
    @Test void verifiedOwnerOnlyAndNoReplacement() throws Exception {
        try(var db=DriverManager.getConnection("jdbc:h2:mem:promotion");var sql=db.createStatement()){
            sql.execute("create table users(id uuid primary key,phone_number varchar,email varchar,password_hash varchar,role varchar,verified boolean,enabled boolean,parent_admin_id uuid,locked_until timestamp,must_change_password boolean,session_version int)");
            sql.execute("create table audit_log(id uuid,occurred_at timestamp,action varchar,target_id uuid)");
            var password=UUID.randomUUID().toString();
            var hash=new BCryptPasswordEncoder(4).encode(password);
            for(int i=1;i<=2;i++){
                try(var insert=db.prepareStatement("insert into users values(random_uuid(),?,?,?,'ADMIN',true,true,null,null,false,0)")){
                    insert.setString(1,"900000000"+i);
                    insert.setString(2,"owner"+i+"@example.test");
                    insert.setString(3,hash);
                    insert.executeUpdate();
                }
            }
            String phone="9000000001",email="owner1@example.test";
            assertTrue(PromoteExistingAdmin.promote(db,phone,"different@example.test",password).startsWith("No change"));
            assertTrue(PromoteExistingAdmin.promote(db,phone,email,"wrong").startsWith("No change"));
            assertTrue(PromoteExistingAdmin.promote(db,phone,email,password).startsWith("Promoted"));
            assertTrue(PromoteExistingAdmin.promote(db,"9000000002","owner2@example.test",password).startsWith("No change"));
            try(var rows=sql.executeQuery("select session_version,password_hash,must_change_password from users join audit_log on target_id=users.id where role='SUPER_ADMIN'")){
                assertTrue(rows.next());assertEquals(1,rows.getInt(1));assertEquals(hash,rows.getString(2));
                assertTrue(rows.getBoolean(3));assertFalse(rows.next());
            }
        }
    }
}
