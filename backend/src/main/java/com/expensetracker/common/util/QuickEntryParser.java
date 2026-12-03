package com.expensetracker.common.util;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses a short free-text phrase (e.g. "lunch 250 cash") into transaction fields, for the
 * POST /api/transactions/quick endpoint. Mirrors the mobile app's offline fallback parser
 * (src/quickEntry.ts) so results are consistent whether parsed on-device or on the server.
 */
public final class QuickEntryParser {

    private static final Pattern AMOUNT_RE = Pattern.compile("(\\d+(?:\\.\\d{1,2})?)");
    private static final Pattern PAYMENT_RE = Pattern.compile("\\b(cash|upi|card|bank)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern INCOME_RE = Pattern.compile("\\b(salary|received|got|credit|income)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern YESTERDAY_RE = Pattern.compile("\\byesterday\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern RS_RE = Pattern.compile("\\brs\\.?\\b", Pattern.CASE_INSENSITIVE);

    private static final List<CategoryRule> CATEGORY_RULES = List.of(
            new CategoryRule("\\b(lunch|dinner|breakfast|food|coffee|restaurant|pizza|snack|cafe)\\b", "Food"),
            new CategoryRule("\\b(uber|ola|taxi|cab|bus|train|flight|travel|fuel|petrol|diesel)\\b", "Travel"),
            new CategoryRule("\\b(bill|electricity|water bill|recharge|internet|rent|wifi)\\b", "Bills"),
            new CategoryRule("\\b(shopping|clothes|amazon|flipkart|mall)\\b", "Shopping"),
            new CategoryRule("\\b(medicine|doctor|hospital|pharmacy|health)\\b", "Health"),
            new CategoryRule("\\b(movie|netflix|game|entertainment|party)\\b", "Entertainment"),
            new CategoryRule("\\bsalary\\b", "Salary"),
            new CategoryRule("\\bbusiness\\b", "Business"),
            new CategoryRule("\\bgift\\b", "Gift")
    );

    private record CategoryRule(Pattern pattern, String category) {
        CategoryRule(String regex, String category) {
            this(Pattern.compile(regex, Pattern.CASE_INSENSITIVE), category);
        }
    }

    private QuickEntryParser() {
    }

    /**
     * The result of successfully parsing a quick-entry phrase.
     */
    public record Parsed(BigDecimal amount, String category, String payment, LocalDate date, String note, String type) {
    }

    /**
     * Parses the given phrase, returning the parsed fields, or empty if no amount could be found.
     *
     * @param rawText the free-text phrase, e.g. "lunch 250 cash"
     * @return the parsed fields, or {@link Optional#empty()} if no amount was found
     */
    public static Optional<Parsed> parse(String rawText) {
        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty()) {
            return Optional.empty();
        }

        Matcher amountMatcher = AMOUNT_RE.matcher(text);
        if (!amountMatcher.find()) {
            return Optional.empty();
        }
        BigDecimal amount = new BigDecimal(amountMatcher.group(1));

        String type = INCOME_RE.matcher(text).find() ? "income" : "expense";

        Matcher paymentMatcher = PAYMENT_RE.matcher(text);
        String payment = paymentMatcher.find() ? normalizePayment(paymentMatcher.group(1)) : "UPI";

        LocalDate date = YESTERDAY_RE.matcher(text).find() ? LocalDate.now().minusDays(1) : LocalDate.now();

        String category = "Other";
        for (CategoryRule rule : CATEGORY_RULES) {
            if (rule.pattern().matcher(text).find()) {
                category = rule.category();
                break;
            }
        }

        String note = AMOUNT_RE.matcher(text).replaceAll("");
        note = PAYMENT_RE.matcher(note).replaceAll("");
        note = YESTERDAY_RE.matcher(note).replaceAll("");
        note = RS_RE.matcher(note).replaceAll("");
        note = note.replaceAll("\\s+", " ").trim();
        if (note.isEmpty()) {
            note = text;
        }

        return Optional.of(new Parsed(amount, category, payment, date, note, type));
    }

    private static String normalizePayment(String rawMatch) {
        String lower = rawMatch.toLowerCase();
        if (lower.equals("upi")) {
            return "UPI";
        }
        return Character.toUpperCase(lower.charAt(0)) + lower.substring(1);
    }
}
