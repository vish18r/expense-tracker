package com.expensetracker;

import org.junit.jupiter.api.Test;
import java.nio.file.*;
import static org.junit.jupiter.api.Assertions.*;

class MailPreviewTest {
    @Test void allStaticPagesUseSerif() throws Exception {
        assertEquals("font-family: 'Times New Roman', Times, Tinos, 'Liberation Serif', serif", MailLayout.FONT);
        try (var files = Files.walk(Path.of("src/main/resources"))) {
            for (var file : files.filter(p -> p.toString().endsWith(".html")).toList())
                assertTrue(Files.readString(file).contains(MailLayout.FONT), file.toString());
        }
    }
    @Test void preview() throws Exception {
        var examples=java.util.Map.of(
            "payment-received", MailLayout.render("","Payment received","Sample shop","","Payment recorded.","",""),
            "payment-reminder", MailLayout.render("","Payment reminder","Sample shop","","Review your balance.","",""),
            "account-deleted", MailLayout.render("","Account deleted","","","","",""),
            "otp", MailLayout.render("","Login code","","000000","","",""),
            "verification", MailLayout.render("","Verify your email","Your verification code","000000","Valid for 5 minutes. If you didn't request this, ignore this email.","",""),
            "reminder", MailLayout.render("","Daily reminder","Add your expenses for today.","","","https://example.test/add","Add today's entries"),
            "created", MailLayout.render("","Welcome to Daily Khata","Sample shop. Login email: sample@example.test","SAMPLE ONLY","You must change this password when you first sign in.","https://example.test/app","Download the app"),
            "reset", MailLayout.render("","Password reset","Your temporary password","SAMPLE ONLY","Valid for 72 hours.","https://example.test/app","Download the app"));
        for(var example:examples.entrySet()) {
            var html=example.getValue();
            assertTrue(html.contains(MailLayout.FONT));
            assertFalse(html.matches("(?is).*(monospace|Arial|sans-serif).*"));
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
