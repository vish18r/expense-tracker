package com.expensetracker;

import org.springframework.web.util.HtmlUtils;
import java.net.URI;

public final class MailLayout {
    public static final String FONT = "font-family: 'Times New Roman', Times, Tinos, 'Liberation Serif', serif";
    private MailLayout() {}

    public static boolean secure(String url) {
        try {
            var uri=URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null;
        } catch (RuntimeException ex) { return false; }
    }

    public static String render(String logo,String title,String intro,String code,String detail,String link,String button) {
        String brand=secure(logo)?"<img width=\"54\" alt=\"Daily Khata\" src=\""+HtmlUtils.htmlEscape(logo)+"\">":"Daily Khata";
        String action=secure(link)?"<a style=\""+FONT+";display:inline-block;padding:14px 24px;background:#0B7A6B;color:#FFFFFF;border-radius:12px;text-decoration:none\" href=\""+
            HtmlUtils.htmlEscape(link)+"\">"+HtmlUtils.htmlEscape(button)+"</a>":"";
        return """
            <!doctype html><html lang="en"><body style="__FONT__;background:#F6F8FB;margin:0">
            <table role="presentation" width="100%" style="__FONT__;max-width:560px;margin:auto;background:#FFFFFF;color:#0B1B2B;font-size:17px;line-height:1.45">
            <tr><td style="__FONT__;padding:28px;border-top:5px solid #0B7A6B">
            <strong style="__FONT__;color:#0B7A6B">%s</strong><h2>%s</h2><p>%s</p>%s
            <p style="__FONT__;color:#5B6B7C;line-height:1.5">%s</p>%s</td></tr></table></body></html>
            """.replace("__FONT__",FONT).replace("100%","100%%").formatted(brand,HtmlUtils.htmlEscape(title),HtmlUtils.htmlEscape(intro),
                code.isEmpty()?"":"<div style=\"border-left:4px solid #F5A524;background:#F6F8FB;padding:16px;font-size:22px;font-weight:bold;"+FONT+";letter-spacing:3px;border-radius:12px\">"+HtmlUtils.htmlEscape(code)+"</div>",
                HtmlUtils.htmlEscape(detail),action);
    }
}