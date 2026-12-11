package com.expensetracker.common.util;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

/** Formats rupee amounts for server-generated text (insight cards, notifications, chat replies). */
public final class MoneyFormat {

    private MoneyFormat() {
    }

    @SuppressWarnings("deprecation")
    public static String inr(BigDecimal amount) {
        NumberFormat format = NumberFormat.getCurrencyInstance(new Locale("en", "IN"));
        format.setMaximumFractionDigits(2);
        format.setMinimumFractionDigits(2);
        return format.format(amount);
    }
}
