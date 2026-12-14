package com.expensetracker.common.util;

import jakarta.servlet.http.HttpServletRequest;

/** Best-effort client address: the first X-Forwarded-For hop when behind Render's proxy, else the socket address. */
public final class ClientIp {

    private ClientIp() {
    }

    public static String of(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        String ip = (forwarded != null && !forwarded.isBlank())
                ? forwarded.split(",")[0].trim()
                : request.getRemoteAddr();
        return ip == null ? null : (ip.length() > 64 ? ip.substring(0, 64) : ip);
    }
}
