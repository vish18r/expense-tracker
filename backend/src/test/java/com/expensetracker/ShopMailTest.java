package com.expensetracker;

import com.expensetracker.core.service.mail.MailService;
import com.expensetracker.domain.entity.user.UserEntity;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ShopMailTest {
    private final MailService provider=mock(MailService.class);
    private final UserEntity member=UserEntity.builder().email("member@example.test").shopName("Test shop").build();

    @Test void invitesWithBrevoWithoutSmtpOrDownloadUrl() {
        when(provider.hasBrevoKey()).thenReturn(true);
        var mail=new ShopMail("",587,"","","","",provider);
        assertTrue(mail.send(member,"fixture",false));
        verify(provider).sendTransactional(eq(member.getEmail()),eq("Welcome to Daily Khata"),
                contains("Temporary password: fixture"),contains("Test shop"));
    }

    @Test void rejectsMissingProviderAndReportsDeliveryFailure() {
        var mail=new ShopMail("",587,"","","","http://example.test",provider);
        assertFalse(mail.send(member,"fixture",true));
        when(provider.hasBrevoKey()).thenReturn(true);
        doThrow(new org.springframework.web.client.RestClientException("Unavailable")).when(provider)
                .sendTransactional(anyString(),anyString(),anyString(),anyString());
        assertFalse(mail.send(member,"fixture",true));
        verify(provider).sendTransactional(eq(member.getEmail()),contains("Reset"),
                org.mockito.AdditionalMatchers.not(contains("http://")),org.mockito.AdditionalMatchers.not(contains("http://example.test")));
    }
}
