package com.expensetracker.core.service.receipt;

import com.expensetracker.api.rest.receipt.dto.ReceiptParseResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Heuristic parser for OCR text of a receipt: merchant = first line with letters, amount = the
 * amount on the TOTAL line (else the largest amount on the receipt), date = first recognizable
 * date (day-first when ambiguous). Pure function: it stores nothing and logs nothing.
 */
@Component
public class ReceiptParser {

    private static final Pattern TOTAL_LINE = Pattern.compile(
            "(?i)\\b(grand\\s*total|total\\s*(due|amount|payable)?|amount\\s*(due|payable)|net\\s*(total|amount))\\b");
    private static final Pattern SUBTOTAL_LINE = Pattern.compile("(?i)sub\\s*-?\\s*total");
    private static final Pattern AMOUNT = Pattern.compile(
            "(?<![\\d.,])(\\d{1,3}(?:,\\d{2,3})*|\\d+)\\.(\\d{2})(?!\\d)(?!\\.\\d)");
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("10000000");

    private static final Pattern YMD = Pattern.compile("\\b(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})\\b");
    private static final Pattern DMY = Pattern.compile("\\b(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4}|\\d{2})\\b");
    private static final String MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
    private static final Pattern D_MON_Y = Pattern.compile(
            "(?i)\\b(\\d{1,2})\\s+(" + MONTHS + ")[a-z]*\\.?,?\\s+(\\d{4})\\b");
    private static final Pattern MON_D_Y = Pattern.compile(
            "(?i)\\b(" + MONTHS + ")[a-z]*\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})\\b");
    private static final Map<String, Integer> MONTH_INDEX = Map.ofEntries(
            Map.entry("jan", 1), Map.entry("feb", 2), Map.entry("mar", 3), Map.entry("apr", 4),
            Map.entry("may", 5), Map.entry("jun", 6), Map.entry("jul", 7), Map.entry("aug", 8),
            Map.entry("sep", 9), Map.entry("oct", 10), Map.entry("nov", 11), Map.entry("dec", 12));

    public ReceiptParseResponse parse(String text) {
        List<String> lines = new ArrayList<>();
        for (String raw : text.split("\\R")) {
            String line = raw.trim();
            if (!line.isEmpty()) {
                lines.add(line);
            }
        }
        return new ReceiptParseResponse(merchant(lines), amount(lines), date(text));
    }

    private String merchant(List<String> lines) {
        for (String line : lines) {
            long letters = line.chars().filter(Character::isLetter).count();
            if (letters >= 2 && !AMOUNT.matcher(line).find() && !looksLikeDate(line)) {
                return line.length() > 60 ? line.substring(0, 60).trim() : line;
            }
        }
        return null;
    }

    private BigDecimal amount(List<String> lines) {
        BigDecimal fromTotalLine = null;
        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            if (!TOTAL_LINE.matcher(line).find() || SUBTOTAL_LINE.matcher(line).find()) {
                continue;
            }
            BigDecimal found = lastAmount(line);
            if (found == null && i + 1 < lines.size()) {
                found = lastAmount(lines.get(i + 1));
            }
            if (found != null) {
                fromTotalLine = found;
            }
        }
        if (fromTotalLine != null) {
            return fromTotalLine;
        }
        BigDecimal largest = null;
        for (String line : lines) {
            Matcher m = AMOUNT.matcher(line);
            while (m.find()) {
                BigDecimal value = parseAmount(m);
                if (value != null && (largest == null || value.compareTo(largest) > 0)) {
                    largest = value;
                }
            }
        }
        return largest;
    }

    private BigDecimal lastAmount(String line) {
        Matcher m = AMOUNT.matcher(line);
        BigDecimal last = null;
        while (m.find()) {
            BigDecimal value = parseAmount(m);
            if (value != null) {
                last = value;
            }
        }
        return last;
    }

    private BigDecimal parseAmount(Matcher m) {
        BigDecimal value = new BigDecimal(m.group(1).replace(",", "") + "." + m.group(2));
        return value.signum() > 0 && value.compareTo(MAX_AMOUNT) <= 0 ? value : null;
    }

    private LocalDate date(String text) {
        Matcher m = YMD.matcher(text);
        while (m.find()) {
            LocalDate d = safeDate(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
                    Integer.parseInt(m.group(3)));
            if (d != null) {
                return d;
            }
        }
        m = DMY.matcher(text);
        while (m.find()) {
            int a = Integer.parseInt(m.group(1));
            int b = Integer.parseInt(m.group(2));
            int y = Integer.parseInt(m.group(3));
            if (m.group(3).length() == 2) {
                y += 2000;
            }
            boolean monthFirst = b > 12 && a <= 12;
            LocalDate d = monthFirst ? safeDate(y, a, b) : safeDate(y, b, a);
            if (d != null) {
                return d;
            }
        }
        m = D_MON_Y.matcher(text);
        while (m.find()) {
            LocalDate d = safeDate(Integer.parseInt(m.group(3)), monthOf(m.group(2)), Integer.parseInt(m.group(1)));
            if (d != null) {
                return d;
            }
        }
        m = MON_D_Y.matcher(text);
        while (m.find()) {
            LocalDate d = safeDate(Integer.parseInt(m.group(3)), monthOf(m.group(1)), Integer.parseInt(m.group(2)));
            if (d != null) {
                return d;
            }
        }
        return null;
    }

    private static int monthOf(String name) {
        return MONTH_INDEX.get(name.substring(0, 3).toLowerCase(Locale.ROOT));
    }

    private static boolean looksLikeDate(String line) {
        return YMD.matcher(line).find() || DMY.matcher(line).find();
    }

    private static LocalDate safeDate(int year, int month, int day) {
        try {
            return LocalDate.of(year, month, day);
        } catch (java.time.DateTimeException e) {
            return null;
        }
    }
}
