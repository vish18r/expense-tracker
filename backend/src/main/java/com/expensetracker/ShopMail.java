package com.expensetracker;

import com.expensetracker.domain.entity.user.UserEntity;
import org.springframework.beans.factory.annotation.Value;
import java.util.Objects;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

@Service
public class ShopMail {
    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    @Value("${APP_LOGO_URL:}") private String logo;
    private final String from, download;

    ShopMail(@Value("${spring.mail.host:}") String host, @Value("${spring.mail.port:587}") int port,
             @Value("${spring.mail.username:}") String username, @Value("${spring.mail.password:}") String password,
             @Value("${MAIL_FROM:}") String from, @Value("${app.download-url:}") String download) {
        this.from = from;
        this.download = download;
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        var props = sender.getJavaMailProperties();
        props.setProperty("mail.smtp.auth","true");
        if (port == 465) props.setProperty("mail.smtp.ssl.enable","true");
        else {
            props.setProperty("mail.smtp.starttls.enable","true");
            props.setProperty("mail.smtp.starttls.required","true");
        }
        for (String key : new String[]{"timeout","connectiontimeout","writetimeout"})
            props.setProperty("mail.smtp."+key,"5000");
    }

    @Value("${APP_DEEP_LINK:}") private String deepLink;

    public boolean sendBaki(UserEntity user,String body,java.util.UUID event) {
        String link=deepLink.isBlank()?download:deepLink;
        if (sender.getHost().isBlank() || from.isBlank() || !MailLayout.secure(link)) return false;
        try {
            var mime=sender.createMimeMessage();
            var message=new org.springframework.mail.javamail.MimeMessageHelper(mime,true,"UTF-8");
            message.setFrom(from);
            message.setTo(user.getEmail());
            String shop=Objects.toString(user.getShopName(),"Daily Khata");
            message.setSubject("Daily Khata · Baki update");
            message.setText(shop+"\n"+body+"\nOpen the app: "+link,
                MailLayout.render(logo,"Baki update",shop,"",body,link,"Open the app"));
            mime.setHeader("Message-ID","<baki-"+event+"@dailykhata.local>");
            sender.send(mime);
            return true;
        } catch (jakarta.mail.MessagingException | RuntimeException ignored) {return false;}
    }

    public boolean send(UserEntity user, String temporary, boolean reset) {
        if (sender.getHost().isBlank() || from.isBlank() || !MailLayout.secure(download)) return false;
        try {
            var mime=sender.createMimeMessage();
            var message=new org.springframework.mail.javamail.MimeMessageHelper(mime,true,"UTF-8");
            message.setFrom(from);
            message.setTo(user.getEmail());
            String title=reset?"Reset your Daily Khata password":"Welcome to Daily Khata";
            String intro=(reset?"Your password was reset":"Your account was created")+" for "+
                Objects.toString(user.getShopName(),"your shop")+" on Daily Khata. Login email: "+user.getEmail();
            String detail="Valid for 72 hours. You must change this password when you first sign in.";
            message.setSubject(title);
            message.setText(intro+"\nTemporary password: "+temporary+"\n"+detail+"\nDownload: "+download,
                MailLayout.render(logo,title,intro,temporary,detail,download,"Download the app"));
            sender.send(mime);
            return true;
        } catch (jakarta.mail.MessagingException | RuntimeException failure) { return false; }
    }
}
