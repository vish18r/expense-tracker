package com.expensetracker.api.rest.mail;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;

/**
 * Temporary diagnostic endpoint. Returns only a one-way hash and length of the configured
 * Brevo API key -- never the key itself -- so a 401 can be diagnosed without exposing secrets.
 * TODO: remove once the Brevo 401 issue is resolved.
 */
@RestController
public class DebugMailKeyController {

    private final String apiKey;

    public DebugMailKeyController(@Value("${app.mail.brevo-api-key:}") String apiKey) {
        this.apiKey = apiKey;
    }

    @GetMapping("/api/debug/mail-key")
    public Map<String, Object> debugMailKey() throws NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(apiKey.getBytes(StandardCharsets.UTF_8));
        return Map.of(
                "length", apiKey.length(),
                "sha256", HexFormat.of().formatHex(hash)
        );
    }
}
