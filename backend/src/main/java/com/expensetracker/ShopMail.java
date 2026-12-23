package com.expensetracker;

import com.expensetracker.domain.entity.user.UserEntity;
import org.springframework.beans.factory.annotation.Value;
import java.util.Objects;
import com.expensetracker.core.service.mail.MailService;
import org.slf4j.LoggerFactory;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

@Service
public class ShopMail {
    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    @Value("${APP_LOGO_URL:}") private String logo;
    private final String from, download;
    private final MailService brevo;
    private static final org.slf4j.Logger log = LoggerFactory.getLogger(ShopMail.class);

    ShopMail(@Value("${spring.mail.host:}") String host, @Value("${spring.mail.port:587}") int port,
             @Value("${spring.mail.username:}") String username, @Value("${spring.mail.password:}") String password,
             @Value("${MAIL_FROM:}") String from, @Value("${app.download-url:}") String download, MailService brevo) {
        this.brevo = brevo;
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

    public boolean canInvite() {
        return brevo.hasBrevoKey() || (!sender.getHost().isBlank() && !from.isBlank());
    }

    public boolean send(UserEntity user, String temporary, boolean reset) {
        if (!canInvite()) {
            log.warn("Invitation email unavailable. Configure Brevo or SMTP and a sender.");
            return false;
        }
        String title=reset?"Reset your Daily Khata password":"Welcome to Daily Khata";
        String intro=(reset?"Your password was reset":"Your account was created")+" for "+
            Objects.toString(user.getShopName(),"your shop")+" on Daily Khata. Login email: "+user.getEmail();
        String detail="Valid for 72 hours. You must change this password when you first sign in.";
        String link=MailLayout.secure(download)?download:"";
        String plain=intro+"\nTemporary password: "+temporary+"\n"+detail+
            (link.isEmpty()?"":"\nDownload: "+link);
        String html=MailLayout.render(logo,title,intro,temporary,detail,link,"Download the app");
        try {
            if (brevo.hasBrevoKey()) {
                brevo.sendTransactional(user.getEmail(),title,plain,html);
            } else {
                var message=new org.springframework.mail.javamail.MimeMessageHelper(sender.createMimeMessage(),true,"UTF-8");
                message.setFrom(from);
                message.setTo(user.getEmail());
                message.setSubject(title);
                message.setText(plain,html);
                sender.send(message.getMimeMessage());
            }
            return true;
        } catch (org.springframework.web.client.RestClientResponseException failure) {
            log.warn("Invitation rejected by Brevo, HTTP {}", failure.getStatusCode().value());
        } catch (jakarta.mail.MessagingException | RuntimeException failure) {
            log.warn("Invitation email failed ({})",failure.getClass().getSimpleName());
        }
        return false;
    }
}
