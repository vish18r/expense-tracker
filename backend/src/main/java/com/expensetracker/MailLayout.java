package com.expensetracker;

import org.springframework.web.util.HtmlUtils;
import java.net.URI;

public final class MailLayout {
    private MailLayout() {}

    public static boolean secure(String url) {
        try {
            var uri=URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null;
        } catch (RuntimeException ex) { return false; }
    }

    public static String render(String logo,String title,String intro,String code,String detail,String link,String button) {
        String brand=secure(logo)?"<img width=\"54\" alt=\"Daily Khata\" src=\""+HtmlUtils.htmlEscape(logo)+"\">":"Daily Khata";
        String action=secure(link)?"<a style=\"display:inline-block;padding:14px 24px;background:#0B7A6B;color:#FFFFFF;border-radius:12px;text-decoration:none\" href=\""+
            HtmlUtils.htmlEscape(link)+"\">"+HtmlUtils.htmlEscape(button)+"</a>":"";
        return """
            <!doctype html><html lang="en"><body style="background:#F6F8FB;margin:0">
            <table role="presentation" width="100%" style="max-width:560px;margin:auto;background:#FFFFFF;color:#0B1B2B;font:16px Arial,sans-serif">
            <tr><td style="padding:28px;border-top:5px solid #0B7A6B">
            <strong style="color:#0B7A6B">%s</strong><h2>%s</h2><p>%s</p>%s
            <p style="color:#5B6B7C;line-height:1.5">%s</p>%s</td></tr></table></body></html>
            """.replace("100%","100%%").formatted(brand,HtmlUtils.htmlEscape(title),HtmlUtils.htmlEscape(intro),
                code.isEmpty()?"":"<div style=\"border-left:4px solid #F5A524;background:#F6F8FB;padding:16px;font:bold 22px monospace;letter-spacing:3px;border-radius:12px\">"+HtmlUtils.htmlEscape(code)+"</div>",
                HtmlUtils.htmlEscape(detail),action);
    }
}