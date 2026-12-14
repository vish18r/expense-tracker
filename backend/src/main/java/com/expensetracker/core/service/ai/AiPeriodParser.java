package com.expensetracker.core.service.ai;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Finds periods ("last month", "in October", "between 1 and 15 Nov") in normalised text. Asia/Kolkata days. */
final class AiPeriodParser {

    private static final String MONTHS =
            "january|february|march|april|may|june|july|august|september|sept|sep|october|november|december"
                    + "|jan|feb|mar|apr|jun|jul|aug|oct|nov|dec";

    private static final Map<String, Integer> MONTH_NUMBER = Map.ofEntries(
            Map.entry("jan", 1), Map.entry("january", 1), Map.entry("feb", 2), Map.entry("february", 2),
            Map.entry("mar", 3), Map.entry("march", 3), Map.entry("apr", 4), Map.entry("april", 4),
            Map.entry("may", 5), Map.entry("jun", 6), Map.entry("june", 6), Map.entry("jul", 7),
            Map.entry("july", 7), Map.entry("aug", 8), Map.entry("august", 8), Map.entry("sep", 9),
            Map.entry("sept", 9), Map.entry("september", 9), Map.entry("oct", 10), Map.entry("october", 10),
            Map.entry("nov", 11), Map.entry("november", 11), Map.entry("dec", 12), Map.entry("december", 12));

    private static final String[] MONTH_LABEL = {"January", "February", "March", "April", "May", "June", "July",
            "August", "September", "October", "November", "December"};
    private static final String[] MONTH_SHORT = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep",
            "Oct", "Nov", "Dec"};

    private static final Pattern RANGE = Pattern.compile(
            "(?:(?:between|from) )?(\\d{1,2})(?:st|nd|rd|th)?(?: (" + MONTHS + "))? (?:and|to|till|until) "
                    + "(\\d{1,2})(?:st|nd|rd|th)? (" + MONTHS + ")(?: (\\d{4}))?");
    private static final Pattern NAMED_MONTH = Pattern.compile(
            "(?:\\b(in|for|during|of|since) )?\\b(" + MONTHS + ")\\b(?: (\\d{4}))?");
    private static final Pattern LAST_N_DAYS = Pattern.compile("\\b(?:last|past) (\\d{1,3}) days\\b");

    private record Hit(int start, int end, AiPeriod period) {
    }

    private AiPeriodParser() {
    }

    /** Periods in the order they appear in the text. Empty when none is mentioned. */
    static List<AiPeriod> extract(String text, LocalDate today) {
        List<Hit> hits = new ArrayList<>();

        Matcher range = RANGE.matcher(text);
        while (range.find()) {
            hits.add(new Hit(range.start(), range.end(), rangePeriod(range, today)));
        }
        keyword(hits, text, "\\btoday\\b", AiPeriod.of("today", today, today));
        LocalDate yesterday = today.minusDays(1);
        keyword(hits, text, "\\byesterday\\b", AiPeriod.of("yesterday", yesterday, yesterday));
        LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        keyword(hits, text, "\\bthis week\\b", AiPeriod.of("this week", monday, monday.plusDays(6)));
        keyword(hits, text, "\\b(?:last|previous) week\\b",
                AiPeriod.of("last week", monday.minusDays(7), monday.minusDays(1)));
        YearMonth month = YearMonth.from(today);
        keyword(hits, text, "\\b(?:this|current) month\\b", AiPeriod.of("this month", month.atDay(1), month.atEndOfMonth()));
        YearMonth last = month.minusMonths(1);
        keyword(hits, text, "\\b(?:last|previous) month\\b", AiPeriod.of("last month", last.atDay(1), last.atEndOfMonth()));
        keyword(hits, text, "\\bthis year\\b",
                AiPeriod.of("this year", LocalDate.of(today.getYear(), 1, 1), LocalDate.of(today.getYear(), 12, 31)));
        keyword(hits, text, "\\b(?:last|previous) year\\b", AiPeriod.of("last year",
                LocalDate.of(today.getYear() - 1, 1, 1), LocalDate.of(today.getYear() - 1, 12, 31)));
        keyword(hits, text, "\\ball time\\b|\\boverall\\b|\\bso far\\b|\\bever\\b", AiPeriod.everything());

        Matcher days = LAST_N_DAYS.matcher(text);
        while (days.find()) {
            int n = Math.max(1, Math.min(366, Integer.parseInt(days.group(1))));
            hits.add(new Hit(days.start(), days.end(), AiPeriod.of("the last " + n + " days", today.minusDays(n - 1L), today)));
        }

        Matcher named = NAMED_MONTH.matcher(text);
        while (named.find()) {
            String name = named.group(2);
            boolean hasPreposition = named.group(1) != null;
            Integer year = named.group(3) == null ? null : Integer.valueOf(named.group(3));
            if ("may".equals(name) && !hasPreposition && year == null) {
                continue;
            }
            hits.add(new Hit(named.start(), named.end(), monthPeriod(MONTH_NUMBER.get(name), year, today)));
        }

        hits.sort(Comparator.comparingInt(Hit::start));
        List<AiPeriod> result = new ArrayList<>();
        int lastEnd = -1;
        for (Hit h : hits) {
            if (h.start() >= lastEnd) {
                result.add(h.period());
                lastEnd = h.end();
            }
        }
        return result;
    }

    private static void keyword(List<Hit> hits, String text, String regex, AiPeriod period) {
        Matcher m = Pattern.compile(regex).matcher(text);
        while (m.find()) {
            hits.add(new Hit(m.start(), m.end(), period));
        }
    }

    private static AiPeriod monthPeriod(int month, Integer year, LocalDate today) {
        int y = year != null ? year : (month <= today.getMonthValue() ? today.getYear() : today.getYear() - 1);
        YearMonth ym = YearMonth.of(y, month);
        String label = MONTH_LABEL[month - 1] + (y != today.getYear() ? " " + y : "");
        return AiPeriod.of(label, ym.atDay(1), ym.atEndOfMonth());
    }

    private static AiPeriod rangePeriod(Matcher m, LocalDate today) {
        int startDay = Integer.parseInt(m.group(1));
        int endDay = Integer.parseInt(m.group(3));
        int endMonth = MONTH_NUMBER.get(m.group(4));
        int startMonth = m.group(2) == null ? endMonth : MONTH_NUMBER.get(m.group(2));
        int endYear = m.group(5) != null ? Integer.parseInt(m.group(5))
                : (endMonth <= today.getMonthValue() ? today.getYear() : today.getYear() - 1);
        int startYear = startMonth > endMonth ? endYear - 1 : endYear;
        LocalDate from = clamped(startYear, startMonth, startDay);
        LocalDate to = clamped(endYear, endMonth, endDay);
        if (from.isAfter(to)) {
            LocalDate t = from;
            from = to;
            to = t;
        }
        String yearSuffix = to.getYear() != today.getYear() ? " " + to.getYear() : "";
        String label = from.getDayOfMonth() + " " + MONTH_SHORT[from.getMonthValue() - 1] + " - "
                + to.getDayOfMonth() + " " + MONTH_SHORT[to.getMonthValue() - 1] + yearSuffix;
        return AiPeriod.of(label, from, to);
    }

    private static LocalDate clamped(int year, int month, int day) {
        YearMonth ym = YearMonth.of(year, month);
        return ym.atDay(Math.max(1, Math.min(day, ym.lengthOfMonth())));
    }

    /** The period right before this one: previous month, week or year when aligned, otherwise the same length. */
    static AiPeriod previousOf(AiPeriod p, LocalDate today) {
        if (p.allTime()) {
            return p;
        }
        LocalDate from = p.from();
        LocalDate to = p.to();
        if (from.getDayOfMonth() == 1 && to.equals(YearMonth.from(from).atEndOfMonth())) {
            YearMonth prev = YearMonth.from(from).minusMonths(1);
            String label = MONTH_LABEL[prev.getMonthValue() - 1] + (prev.getYear() != today.getYear() ? " " + prev.getYear() : "");
            return AiPeriod.of(prev.equals(YearMonth.from(today).minusMonths(1)) ? "last month" : label,
                    prev.atDay(1), prev.atEndOfMonth());
        }
        if (from.getDayOfYear() == 1 && to.getMonthValue() == 12 && to.getDayOfMonth() == 31) {
            return AiPeriod.of(String.valueOf(from.getYear() - 1), from.minusYears(1), to.minusYears(1));
        }
        long length = ChronoUnit.DAYS.between(from, to) + 1;
        if (from.getDayOfWeek() == DayOfWeek.MONDAY && length == 7) {
            return AiPeriod.of("the week before", from.minusDays(7), from.minusDays(1));
        }
        if (length == 1) {
            return AiPeriod.of(from.minusDays(1).equals(today.minusDays(1)) ? "yesterday" : "the day before",
                    from.minusDays(1), from.minusDays(1));
        }
        return AiPeriod.of("the " + length + " days before", from.minusDays(length), from.minusDays(1));
    }

    static String monthName(int month) {
        return MONTH_LABEL[month - 1].toLowerCase(Locale.ROOT);
    }
}
