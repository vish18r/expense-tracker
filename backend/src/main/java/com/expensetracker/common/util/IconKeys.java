package com.expensetracker.common.util;

import java.util.Locale;

/**
 * Maps a category name to a stable icon key the mobile app can map to an icon, so the client
 * never has to guess from free-text category names.
 */
public final class IconKeys {

    private IconKeys() {
    }

    public static String forCategory(String categoryName) {
        if (categoryName == null) {
            return "other";
        }
        String n = categoryName.toLowerCase(Locale.ROOT);
        if (n.contains("food") || n.contains("grocer") || n.contains("dining") || n.contains("restaurant")) return "food";
        if (n.contains("travel") || n.contains("transport") || n.contains("fuel") || n.contains("cab")) return "transport";
        if (n.contains("bill") || n.contains("electric") || n.contains("rent") || n.contains("utilit")) return "bills";
        if (n.contains("shop")) return "shopping";
        if (n.contains("health") || n.contains("medic")) return "health";
        if (n.contains("entertain") || n.contains("fun") || n.contains("movie")) return "entertainment";
        if (n.contains("educat") || n.contains("book") || n.contains("school")) return "education";
        if (n.contains("salary") || n.contains("income") || n.contains("wage")) return "salary";
        if (n.contains("business")) return "business";
        if (n.contains("gift")) return "gift";
        return "other";
    }
}
