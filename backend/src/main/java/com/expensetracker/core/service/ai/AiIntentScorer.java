package com.expensetracker.core.service.ai;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Keyword and synonym scoring: every intent gets a 0..1 confidence from the words in the question. */
final class AiIntentScorer {

    private record Kw(String text, double weight) {
    }

    private static final Map<AiIntent, List<Kw>> KEYWORDS = new EnumMap<>(AiIntent.class);

    private static void def(AiIntent intent, Object... pairs) {
        List<Kw> list = new ArrayList<>();
        for (int i = 0; i < pairs.length; i += 2) {
            list.add(new Kw((String) pairs[i], ((Number) pairs[i + 1]).doubleValue()));
        }
        KEYWORDS.put(intent, list);
    }

    static {
        def(AiIntent.TOTAL_SPENT, "spent", .7, "spend", .7, "spending", .7, "expense", .6, "expenses", .6,
                "expenditure", .6, "outgoing", .6, "outgoings", .6, "paid", .5, "pay", .4, "cost", .4,
                "total", .35, "much", .15, "money out", .5);
        def(AiIntent.REMAINING_BALANCE, "left", .7, "remaining", .75, "remain", .6, "available", .7, "avail*", .7,
                "balance", .7, "leftover", .7, "total", .15, "much", .1);
        def(AiIntent.TOTAL_INCOME, "earned", .7, "earn", .7, "earning", .7, "earnings", .7, "income", .7,
                "salary", .6, "received", .5, "receive", .4, "credited", .5, "made", .25, "total", .25,
                "much", .1, "money in", .5);
        def(AiIntent.SAVINGS, "save", .5, "saved", .6, "saving", .6, "savings", .7, "saves", .5,
                "savings rate", .9, "money", .15);
        def(AiIntent.SAVING_TIPS, "tips", .7, "tip", .7, "advice", .6, "suggestions", .5, "reduce", .5, "cut", .4,
                "improve", .3, "save more", .9, "how can i save", .9, "spend less", .8);
        def(AiIntent.TOP_CATEGORIES, "categories", .5, "breakdown", .6, "where did my money go", .95,
                "where is my money going", .95, "where does my money go", .95, "top categories", .95,
                "by category", .8, "analyze spending", .9, "analyse spending", .9, "analyze", .5, "analyse", .5,
                "where", .3, "went", .3, "going", .2, "money go", .5, "money", .1);
        def(AiIntent.LARGEST_TRANSACTION, "biggest", .7, "largest", .7, "highest", .6, "maximum", .5,
                "most expensive", .85, "expense", .2, "transaction", .2, "purchase", .2, "payment", .2);
        def(AiIntent.COMPARE_PERIODS, "compare", .8, "comparison", .8, "compared", .8, "versus", .7, "vs", .7,
                "difference", .65, "than last", .5);
        def(AiIntent.BUDGET_STATUS, "budget", .6, "budgets", .6, "over budget", .9, "overspent", .8,
                "overspending", .8, "limit", .4, "over the limit", .8, "budget status", .9);
        def(AiIntent.CAN_AFFORD, "afford", .8, "can i buy", .6, "should i buy", .6, "can i spend", .5,
                "enough money", .5);
        def(AiIntent.RECURRING, "subscription", .8, "subscriptions", .8, "recurring", .8, "every month", .6,
                "repeating", .5, "monthly payments", .7, "regular", .3);
        def(AiIntent.HELP, "help", .9, "what can you do", .95, "what can i ask", .95, "commands", .5,
                "how do you work", .6, "what do you do", .8);
    }

    /** Words the spell-corrector may turn a typo into (single keywords plus period words). */
    private static final Set<String> VOCABULARY = new HashSet<>();

    static {
        for (List<Kw> list : KEYWORDS.values()) {
            for (Kw kw : list) {
                for (String w : kw.text().split(" ")) {
                    if (!w.endsWith("*")) {
                        VOCABULARY.add(w);
                    }
                }
            }
        }
        VOCABULARY.addAll(List.of("month", "months", "week", "year", "today", "yesterday", "last", "this", "january",
                "february", "march", "april", "june", "july", "august", "september", "october", "november",
                "december", "between", "during", "previous", "current", "category", "categories", "much", "available",
                "everything", "subscription", "balance"));
    }

    private AiIntentScorer() {
    }

    static Set<String> vocabulary() {
        return VOCABULARY;
    }

    static Map<AiIntent, Double> score(List<String> tokens) {
        String text = " " + String.join(" ", tokens) + " ";
        Map<AiIntent, Double> scores = new EnumMap<>(AiIntent.class);
        for (AiIntent intent : AiIntent.values()) {
            scores.put(intent, 0d);
        }
        for (Map.Entry<AiIntent, List<Kw>> e : KEYWORDS.entrySet()) {
            double total = 0;
            for (Kw kw : e.getValue()) {
                if (kw.text().contains(" ") && text.contains(" " + kw.text() + " ")) {
                    total += kw.weight();
                }
            }
            for (String token : tokens) {
                double best = 0;
                for (Kw kw : e.getValue()) {
                    if (!kw.text().contains(" ")) {
                        best = Math.max(best, kw.weight() * matchStrength(token, kw.text()));
                    }
                }
                total += best;
            }
            scores.put(e.getKey(), Math.min(1d, total));
        }
        return scores;
    }

    /** 1.0 exact, 1.0 prefix wildcard ("avail*"), 0.5 for a truncated word ("avai" for "available"), else 0. */
    private static double matchStrength(String token, String keyword) {
        if (keyword.endsWith("*")) {
            return token.startsWith(keyword.substring(0, keyword.length() - 1)) ? 1d : 0d;
        }
        if (token.equals(keyword)) {
            return 1d;
        }
        if (token.length() >= 4 && keyword.length() >= token.length() + 2 && keyword.startsWith(token)) {
            return 0.5;
        }
        return 0d;
    }
}
