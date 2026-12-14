package com.expensetracker.core.service.ai;

import com.expensetracker.api.rest.ai.dto.ReplyType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Rule-based question parser: no paid AI service, no database access. It finds the intent (with a 0..1
 * confidence), the period(s), the category, the payee and an amount in a question. Small talk is detected
 * here too. It never logs or stores the message.
 */
@Component
public class AiQuestionParser {

    public static final double ANSWER_THRESHOLD = 0.6;
    public static final double CLARIFY_THRESHOLD = 0.3;

    public record UserCategory(String name, String type) {
    }

    /** What the parser knows about the user: category names and recent payee strings (lower case). */
    public record Inputs(List<UserCategory> categories, List<String> payees) {
    }

    public record Candidate(AiIntent intent, double score) {
    }

    public record Parsed(AiIntent intent, double score, List<AiPeriod> periods, String category, String categoryType,
                         String payee, String unknownTopic, BigDecimal amount, boolean followUp,
                         boolean budgetCreate, List<Candidate> candidates) {

        public ReplyType replyType() {
            if (intent.isSmallTalk()) {
                return ReplyType.SMALL_TALK;
            }
            if (intent == AiIntent.HELP) {
                return ReplyType.HELP;
            }
            if (intent == AiIntent.UNKNOWN) {
                return candidates.isEmpty() ? ReplyType.HELP : ReplyType.CLARIFY;
            }
            return ReplyType.ANSWER;
        }
    }

    private static final List<AiIntent> PRIORITY = List.of(AiIntent.CAN_AFFORD, AiIntent.COMPARE_PERIODS,
            AiIntent.BUDGET_STATUS, AiIntent.RECURRING, AiIntent.SAVING_TIPS, AiIntent.LARGEST_TRANSACTION,
            AiIntent.TOP_CATEGORIES, AiIntent.PAYEE_SEARCH, AiIntent.CATEGORY_SPENT, AiIntent.REMAINING_BALANCE,
            AiIntent.SAVINGS, AiIntent.TOTAL_INCOME, AiIntent.TOTAL_SPENT, AiIntent.HELP);

    private static final Set<AiIntent> FOLLOW_UP_INTENTS = Set.of(AiIntent.TOTAL_SPENT, AiIntent.TOTAL_INCOME,
            AiIntent.REMAINING_BALANCE, AiIntent.CATEGORY_SPENT, AiIntent.TOP_CATEGORIES,
            AiIntent.LARGEST_TRANSACTION, AiIntent.SAVINGS, AiIntent.PAYEE_SEARCH);

    private static final Map<String, List<String>> CATEGORY_SYNONYMS = new LinkedHashMap<>();

    static {
        CATEGORY_SYNONYMS.put("food", List.of("food", "foods", "groceries", "grocery", "dining", "restaurant",
                "restaurants", "eating", "meals", "lunch", "dinner", "snacks"));
        CATEGORY_SYNONYMS.put("travel", List.of("travel", "transport", "transportation", "commute", "fuel", "petrol",
                "taxi", "cab"));
        CATEGORY_SYNONYMS.put("bills", List.of("bills", "bill", "utilities", "electricity"));
        CATEGORY_SYNONYMS.put("shopping", List.of("shopping", "clothes"));
        CATEGORY_SYNONYMS.put("health", List.of("health", "medical", "medicine", "doctor", "pharmacy"));
        CATEGORY_SYNONYMS.put("entertainment", List.of("entertainment", "movies", "movie", "fun", "games"));
    }

    private static final Set<String> GREETING_WORDS = Set.of("hi", "hii", "hiii", "hello", "helo", "hellow", "hey",
            "heya", "hola", "namaste", "yo", "gm");
    private static final Set<String> THANKS_WORDS = Set.of("thanks", "thank", "thx", "ty", "tysm", "ok", "okay",
            "great", "nice", "cool", "awesome", "perfect", "alright", "noted", "fine");
    private static final Set<String> GOODBYE_WORDS = Set.of("bye", "byee", "goodbye", "cya");
    private static final List<String> GOODBYE_PHRASES = List.of("see you", "see ya", "take care", "good night",
            "talk later", "catch you later");
    private static final List<String> SMALL_TALK_PHRASES = List.of("how are you", "how r you", "how are u",
            "hows it going", "how is it going", "whats up", "who are you", "what are you", "your name",
            "who made you", "are you a bot", "are you real");
    private static final Pattern INTRODUCTION = Pattern.compile(
            "(?i)\\b(?:my name is|i am|i'm|im|this is|call me)\\s+([\\p{L}]{2,20})\\b");
    private static final Set<String> NOT_A_NAME = Set.of("a", "an", "the", "not", "so", "very", "just", "fine", "good",
            "great", "ok", "okay", "here", "back", "new", "broke", "sorry", "happy", "tired", "sure", "ready",
            "curious", "interested", "asking", "wondering", "looking", "trying", "going", "planning", "thinking",
            "saving", "spending", "worried", "confused", "stuck", "done", "late", "early");
    private static final Pattern UNKNOWN_PAYEE = Pattern.compile(
            "\\b(?:pay|paid|paying|sent|send|transferred|spent at|spend at)\\s+(?:to\\s+)?([a-z][a-z0-9]{2,20})\\b");
    private static final Pattern UNKNOWN_CATEGORY = Pattern.compile(
            "\\b(?:spend|spent|spending|expense|expenses)\\s+(?:money\\s+)?(?:on|for)\\s+([a-z][a-z ]{1,24}?)"
                    + "(?= this | last | in | on | today| yesterday| between | during | for |$)");
    private static final Set<String> TOPIC_STOP = Set.of("this", "last", "in", "on", "for", "the", "my", "a", "an",
            "today", "yesterday", "month", "week", "year", "much", "all", "it", "me", "you", "them", "between",
            "from", "during", "since", "to", "of", "by", "with", "per", "every", "each", "any", "some", "and", "or",
            "so", "still", "that", "these", "those", "more", "less", "lot", "january", "february", "march", "april",
            "may", "june", "july", "august", "september", "october", "november", "december", "jan", "feb", "mar",
            "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec");
    private static final Set<String> PAY_WORDS = Set.of("pay", "paid", "paying", "spent", "spend", "sent", "much");
    private static final Pattern BUDGET_CREATE = Pattern.compile("\\b(?:create|set|make|add|new)\\b.*\\bbudget");

    public Parsed parse(String message, Inputs inputs, LocalDate today, AiConversationContext.State prior) {
        String raw = message == null ? "" : message.trim();
        String prepped = raw.replaceAll("(\\d)\\s*[-–—]\\s*(\\d)", "$1 to $2");
        List<String> tokens = AiTextUtil.tokens(AiTextUtil.normalize(prepped));
        Set<String> protectedWords = protectedWords(inputs);
        List<String> corrected = spellCorrect(tokens, protectedWords);
        String text = String.join(" ", corrected);

        List<AiPeriod> periods = AiPeriodParser.extract(text, today);
        Map<AiIntent, Double> scores = AiIntentScorer.score(corrected);
        CategoryMatch category = matchCategory(text, corrected, inputs);
        String payee = category == null ? matchPayee(text, inputs) : null;
        BigDecimal amount = AiTextUtil.parseAmount(raw);

        String unknownTopic = null;
        double spent = scores.get(AiIntent.TOTAL_SPENT);
        double income = scores.get(AiIntent.TOTAL_INCOME);
        double base = Math.max(spent, income);
        if (category != null) {
            double catScore = base >= CLARIFY_THRESHOLD ? Math.min(1d, base + 0.2) : 0.62;
            scores.put(AiIntent.CATEGORY_SPENT, Math.max(scores.get(AiIntent.CATEGORY_SPENT), catScore));
            if (base >= CLARIFY_THRESHOLD) {
                scores.put(AiIntent.TOTAL_SPENT, Math.max(0d, spent - 0.3));
                scores.put(AiIntent.TOTAL_INCOME, Math.max(0d, income - 0.3));
            }
        } else if (payee != null) {
            boolean payWord = corrected.stream().anyMatch(PAY_WORDS::contains);
            double payScore = spent >= CLARIFY_THRESHOLD ? Math.min(1d, spent + 0.2) : 0.62;
            scores.put(AiIntent.PAYEE_SEARCH, Math.max(payWord ? 0.8 : 0.5, payScore));
            if (spent >= CLARIFY_THRESHOLD) {
                scores.put(AiIntent.TOTAL_SPENT, Math.max(0d, spent - 0.3));
            }
        } else {
            Matcher p = UNKNOWN_PAYEE.matcher(text);
            if (p.find() && !TOPIC_STOP.contains(p.group(1)) && !AiIntentScorer.vocabulary().contains(p.group(1))) {
                unknownTopic = p.group(1);
                scores.put(AiIntent.PAYEE_SEARCH, Math.max(scores.get(AiIntent.PAYEE_SEARCH), 0.7));
            } else {
                Matcher c = UNKNOWN_CATEGORY.matcher(text);
                if (c.find() && !TOPIC_STOP.contains(c.group(1).split(" ")[0])) {
                    unknownTopic = c.group(1).trim();
                    scores.put(AiIntent.CATEGORY_SPENT, Math.max(scores.get(AiIntent.CATEGORY_SPENT), 0.75));
                }
            }
        }
        if (amount != null && scores.get(AiIntent.CAN_AFFORD) > 0) {
            scores.put(AiIntent.CAN_AFFORD, Math.min(1d, scores.get(AiIntent.CAN_AFFORD) + 0.2));
        }
        boolean budgetCreate = BUDGET_CREATE.matcher(text).find();
        if (budgetCreate) {
            scores.put(AiIntent.BUDGET_STATUS, Math.max(scores.get(AiIntent.BUDGET_STATUS), 0.9));
        }

        AiIntent best = null;
        double bestScore = 0;
        for (AiIntent intent : PRIORITY) {
            double s = scores.get(intent);
            if (s > bestScore + 1e-9) {
                best = intent;
                bestScore = s;
            }
        }
        List<Candidate> candidates = candidates(scores);

        String catName = category == null ? null : category.name();
        String catType = category == null ? null : category.type();

        boolean usablePrior = prior != null && prior.lastIntent() != null
                && FOLLOW_UP_INTENTS.contains(prior.lastIntent());
        // A bare "and food?" is only a weak category match: after a previous question it is a follow-up.
        boolean weakCategoryOnly = category != null && base < CLARIFY_THRESHOLD && best == AiIntent.CATEGORY_SPENT
                && candidates.isEmpty() && unknownTopic == null;
        if (best != null && bestScore >= ANSWER_THRESHOLD && !(weakCategoryOnly && usablePrior)) {
            return new Parsed(best, bestScore, periods, catName, catType, payee, unknownTopic, amount, false,
                    budgetCreate, candidates);
        }
        AiIntent smallTalk = smallTalk(raw, corrected, text);
        if (smallTalk != null) {
            return new Parsed(smallTalk, 1d, periods, null, null, null, null, null, false, false, List.of());
        }
        if (prior != null && prior.lastIntent() != null && FOLLOW_UP_INTENTS.contains(prior.lastIntent())
                && (category != null || !periods.isEmpty())) {
            AiIntent intent = category != null ? AiIntent.CATEGORY_SPENT : prior.lastIntent();
            String cat = catName != null ? catName
                    : (intent == AiIntent.CATEGORY_SPENT ? prior.lastCategory() : null);
            List<AiPeriod> used = !periods.isEmpty() ? periods
                    : (prior.lastPeriod() == null ? List.of() : List.of(prior.lastPeriod()));
            return new Parsed(intent, 0.8, used, cat, catType, null, null, null, true, false, List.of());
        }
        return new Parsed(AiIntent.UNKNOWN, bestScore, periods, catName, catType, payee, unknownTopic, amount, false,
                false, candidates);
    }

    private static List<Candidate> candidates(Map<AiIntent, Double> scores) {
        List<Candidate> list = new ArrayList<>();
        for (AiIntent intent : PRIORITY) {
            double s = scores.get(intent);
            if (intent != AiIntent.HELP && s >= CLARIFY_THRESHOLD && s < ANSWER_THRESHOLD) {
                list.add(new Candidate(intent, s));
            }
        }
        list.sort(Comparator.comparingDouble(Candidate::score).reversed());
        return list.size() > 3 ? new ArrayList<>(list.subList(0, 3)) : list;
    }

    // ---- small talk -------------------------------------------------------------------------------------

    private static AiIntent smallTalk(String raw, List<String> tokens, String text) {
        String padded = " " + text + " ";
        if (tokens.stream().anyMatch(GOODBYE_WORDS::contains) || GOODBYE_PHRASES.stream().anyMatch(p -> padded.contains(" " + p + " "))) {
            return AiIntent.GOODBYE;
        }
        if (tokens.size() <= 6 && tokens.stream().anyMatch(THANKS_WORDS::contains)
                && tokens.stream().noneMatch(GREETING_WORDS::contains)) {
            return AiIntent.THANKS;
        }
        boolean greeting = !tokens.isEmpty() && (GREETING_WORDS.contains(tokens.get(0))
                || padded.startsWith(" good morning ") || padded.startsWith(" good afternoon ")
                || padded.startsWith(" good evening "));
        if (greeting) {
            return AiIntent.GREETING;
        }
        Matcher intro = INTRODUCTION.matcher(raw);
        if (intro.find() && !NOT_A_NAME.contains(intro.group(1).toLowerCase(Locale.ROOT))
                && !intro.group(1).toLowerCase(Locale.ROOT).endsWith("ing")) {
            return AiIntent.INTRODUCTION;
        }
        if (SMALL_TALK_PHRASES.stream().anyMatch(p -> padded.contains(" " + p + " "))) {
            return AiIntent.SMALL_TALK;
        }
        if (tokens.stream().anyMatch(THANKS_WORDS::contains) && tokens.size() <= 6) {
            return AiIntent.THANKS;
        }
        return null;
    }

    // ---- spelling ---------------------------------------------------------------------------------------

    /** Fixes one-letter typos of keywords of 5+ letters ("spnd" becomes "spend"); leaves everything else alone. */
    static List<String> spellCorrect(List<String> tokens, Set<String> protectedWords) {
        Set<String> vocab = AiIntentScorer.vocabulary();
        List<String> out = new ArrayList<>(tokens.size());
        for (String token : tokens) {
            if (token.length() < 4 || vocab.contains(token) || protectedWords.contains(token)
                    || token.chars().anyMatch(Character::isDigit)) {
                out.add(token);
                continue;
            }
            String found = null;
            int matches = 0;
            for (String word : vocab) {
                if (word.length() >= 5 && Math.abs(word.length() - token.length()) <= 1
                        && AiTextUtil.editDistance(token, word) == 1) {
                    found = word;
                    matches++;
                }
            }
            out.add(matches == 1 ? found : token);
        }
        return out;
    }

    private static Set<String> protectedWords(Inputs inputs) {
        Set<String> words = new HashSet<>();
        for (UserCategory c : inputs.categories()) {
            words.addAll(AiTextUtil.tokens(AiTextUtil.normalize(c.name())));
        }
        for (String p : inputs.payees()) {
            words.addAll(AiTextUtil.tokens(AiTextUtil.normalize(p)));
        }
        return words;
    }

    // ---- category and payee -----------------------------------------------------------------------------

    private record CategoryMatch(String name, String type) {
    }

    private static CategoryMatch matchCategory(String text, List<String> tokens, Inputs inputs) {
        String padded = " " + text + " ";
        CategoryMatch best = null;
        int bestPos = Integer.MAX_VALUE;
        int bestLen = -1;
        for (UserCategory c : inputs.categories()) {
            String name = AiTextUtil.normalize(c.name());
            if (name.isEmpty() || name.equals("other") || name.equals("others")) {
                continue;
            }
            for (String form : List.of(name, name + "s")) {
                int pos = padded.indexOf(" " + form + " ");
                if (pos >= 0 && (pos < bestPos || (pos == bestPos && form.length() > bestLen))) {
                    best = new CategoryMatch(c.name(), c.type());
                    bestPos = pos;
                    bestLen = form.length();
                }
            }
        }
        if (best != null) {
            return best;
        }
        for (Map.Entry<String, List<String>> group : CATEGORY_SYNONYMS.entrySet()) {
            boolean mentioned = tokens.stream().anyMatch(group.getValue()::contains);
            if (!mentioned) {
                continue;
            }
            for (UserCategory c : inputs.categories()) {
                String name = AiTextUtil.normalize(c.name());
                if (name.contains(group.getKey()) || group.getValue().stream().anyMatch(s -> AiTextUtil.tokens(name).contains(s))) {
                    return new CategoryMatch(c.name(), c.type());
                }
            }
        }
        return null;
    }

    private static String matchPayee(String text, Inputs inputs) {
        String padded = " " + text + " ";
        Set<String> categoryWords = new HashSet<>();
        for (UserCategory c : inputs.categories()) {
            categoryWords.addAll(AiTextUtil.tokens(AiTextUtil.normalize(c.name())));
        }
        String best = null;
        for (String note : inputs.payees()) {
            String normalized = AiTextUtil.normalize(note);
            if (normalized.isEmpty()) {
                continue;
            }
            List<String> keys = new ArrayList<>();
            if (normalized.length() <= 30) {
                keys.add(normalized);
            }
            String first = AiTextUtil.tokens(normalized).get(0);
            keys.add(first);
            for (String key : keys) {
                if (key.length() < 3 || key.chars().allMatch(Character::isDigit) || TOPIC_STOP.contains(key)
                        || AiIntentScorer.vocabulary().contains(key) || categoryWords.contains(key)
                        || CATEGORY_SYNONYMS.values().stream().anyMatch(l -> l.contains(key))) {
                    continue;
                }
                if (padded.contains(" " + key + " ") && (best == null || key.length() > best.length())) {
                    best = key;
                }
            }
        }
        return best;
    }

    /** Used by tests: the order in which equal-scored intents are preferred. */
    static List<AiIntent> priority() {
        return PRIORITY;
    }

    static Map<AiIntent, Double> emptyScores() {
        return new EnumMap<>(AiIntent.class);
    }
}
