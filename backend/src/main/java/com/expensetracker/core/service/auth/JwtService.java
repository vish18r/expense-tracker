package com.expensetracker.core.service.auth;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;

/**
 * Service for issuing and validating JWTs used to authenticate API requests after OTP verification.
 */
@Service
public class JwtService {

    private final SecretKey signingKey;
    private final Duration expiration;

    /**
     * Creates the service, deriving the signing key from the configured secret or, if unset,
     * a randomly generated ephemeral secret.
     *
     * @param secret            the configured JWT signing secret, or blank/null to generate one at startup
     * @param expirationMinutes how many minutes an issued token remains valid
     */
    public JwtService(@Value("${app.jwt.secret}") String secret,
                       @Value("${app.jwt.expiration-minutes}") long expirationMinutes) {
        String effectiveSecret = (secret == null || secret.isBlank())
                ? generateEphemeralSecret()
                : secret;
        this.signingKey = Keys.hmacShaKeyFor(effectiveSecret.getBytes(StandardCharsets.UTF_8));
        this.expiration = Duration.ofMinutes(expirationMinutes);
    }

    /**
     * Generates a random secret for signing tokens when none is configured.
     *
     * @return a base64-encoded random secret
     */
    private String generateEphemeralSecret() {
        byte[] bytes = new byte[64];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    /**
     * Generates a signed JWT for the given subject email.
     *
     * @param subjectEmail the email to embed as the token subject
     * @return the signed, compact JWT string
     */
    public String generateToken(String subjectEmail) {
        return generateToken(subjectEmail, 0);
    }

    public boolean current(String token, int version) {
        try {
            Integer claim = Jwts.parser().verifyWith(signingKey).build().parseSignedClaims(token)
                .getPayload().get("sv", Integer.class);
            return (claim == null ? 0 : claim) == version;
        } catch (RuntimeException e) { return false; }
    }

    public String generateToken(String subjectEmail, int version) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(subjectEmail).claim("sv",version)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(expiration)))
                .signWith(signingKey)
                .compact();
    }

    /**
     * Validates a JWT's signature and extracts its subject.
     *
     * @param token the JWT to parse
     * @return the subject email if the token is valid, otherwise empty
     */
    public Optional<String> parseSubject(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            return Optional.of(claims.getSubject());
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    /**
     * Returns the issue time of a validly signed, unexpired token, so a token issued before the current
     * account with that email existed (for example before a deleted account was created again) can be rejected.
     *
     * @param token the JWT to parse
     * @return the issued-at instant, or empty if the token is invalid or has none
     */
    public Optional<Instant> parseIssuedAt(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            return Optional.ofNullable(claims.getIssuedAt()).map(Date::toInstant);
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
