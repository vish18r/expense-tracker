package com.expensetracker.core.service.ai;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure text helpers: normalisation, edit distance and amount parsing. */
final class AiTextUtil {

    private static final Pattern AMOUNT = Pattern.compile(
            "(₹|rs\\.?|inr|rupees?)?\\s*((?:\\d{1,3}(?:,\\d{2,3})+|\\d+)(?:\\.\\d+)?)\\s*"
                    + "(k|thousand|lakhs?|lacs?|crores?|cr)?(?![a-z])", Pattern.CASE_INSENSITIVE);

    private AiTextUtil() {
    }

    /** Lower-case, punctuation removed, whitespace collapsed. "I'm" becomes "im". */
    static String normalize(String message) {
        String s = message.toLowerCase(Locale.ROOT).replace('’', '\'').replace("'", "");
        s = s.replaceAll("[^a-z0-9\\s]", " ");
        return s.replaceAll("\\s+", " ").trim();
    }

    static List<String> tokens(String normalized) {
        return normalized.isEmpty() ? new ArrayList<>() : new ArrayList<>(Arrays.asList(normalized.split(" ")));
    }

    static int editDistance(String a, String b) {
        int[] prev = new int[b.length() + 1];
        int[] cur = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            prev[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            cur[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                cur[j] = Math.min(Math.min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            int[] t = prev;
            prev = cur;
            cur = t;
        }
        return prev[b.length()];
    }

    /**
     * First amount in the text: accepts a currency marker, Indian digit grouping, and the suffixes
     * k, thousand, lakh, crore. A number with a marker or suffix wins over a bare number.
     */
    static BigDecimal parseAmount(String message) {
        Matcher m = AMOUNT.matcher(message.toLowerCase(Locale.ROOT));
        BigDecimal bare = null;
        while (m.find()) {
            BigDecimal value = new BigDecimal(m.group(2).replace(",", ""));
            String suffix = m.group(3);
            if (suffix != null) {
                value = value.multiply(multiplier(suffix));
            }
            if (m.group(1) != null || suffix != null) {
                return value;
            }
            if (bare == null || value.compareTo(bare) > 0) {
                bare = value;
            }
        }
        return bare;
    }

    private static BigDecimal multiplier(String suffix) {
        return switch (suffix.toLowerCase(Locale.ROOT)) {
            case "k", "thousand" -> BigDecimal.valueOf(1_000);
            case "lakh", "lakhs", "lac", "lacs" -> BigDecimal.valueOf(100_000);
            default -> BigDecimal.valueOf(10_000_000);
        };
    }
}
