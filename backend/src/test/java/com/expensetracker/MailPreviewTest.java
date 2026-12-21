package com.expensetracker;

import org.junit.jupiter.api.Test;
import java.nio.file.*;
import static org.junit.jupiter.api.Assertions.*;

class MailPreviewTest {
    @Test void preview() throws Exception {
        var examples=java.util.Map.of(
            "verification", MailLayout.render("","Verify your email","Your verification code","000000","Valid for 5 minutes. If you didn't request this, ignore this email.","",""),
            "reminder", MailLayout.render("","Daily reminder","Add your expenses for today.","","","https://example.test/add","Add today's entries"),
            "created", MailLayout.render("","Welcome to Daily Khata","Sample shop. Login email: sample@example.test","SAMPLE ONLY","You must change this password when you first sign in.","https://example.test/app","Download the app"),
            "reset", MailLayout.render("","Password reset","Your temporary password","SAMPLE ONLY","Valid for 72 hours.","https://example.test/app","Download the app"));
        for(var example:examples.entrySet()) {
            var html=example.getValue();
            assertFalse(html.contains("<script"));
            assertFalse(html.contains("{{"));
            assertFalse(html.contains("http:"));
            if (Boolean.getBoolean("previewMail")) {
                Path dir=Files.createDirectories(Path.of("target","mail-preview"));
                Files.writeString(dir.resolve(example.getKey()+".html"),html);
            }
        }
        assertFalse(MailLayout.render("http://example.test","Test","<script>","","","javascript:alert(1)","").contains("<script>"));
    }
}
