package com.expensetracker.api.rest.publicpage;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** The public account-deletion page that app stores ask for. No sign-in is needed to read it. */
@RestController
public class DeleteAccountPageController {

    private final String html;

    public DeleteAccountPageController() {
        try {
            this.html = new ClassPathResource("static/delete-account.html").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not load static/delete-account.html", e);
        }
    }

    @GetMapping(path = "/delete-account", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> page() {
        return ResponseEntity.ok().contentType(MediaType.TEXT_HTML).body(html);
    }
}
