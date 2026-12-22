package com.expensetracker.auth;

import com.expensetracker.ApiErrors;
import com.expensetracker.api.rest.auth.GoogleAuthController;
import com.expensetracker.common.util.RateLimiter;
import com.expensetracker.core.service.auth.*;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.user.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class GoogleLoginTest {
    @Test void onlyRegisteredAccountsCanSignIn() throws Exception {
        var builder = RestClient.builder();
        var google = MockRestServiceServer.bindTo(builder).build();
        var users = mock(UserRepository.class);
        var jwt = mock(JwtService.class);
        var service = new GoogleAuthService(builder, users, jwt, "fixture");
        var mvc = MockMvcBuilders.standaloneSetup(new GoogleAuthController(service, new RateLimiter()))
                .setControllerAdvice(new ApiErrors()).build();
        String email = "member@example.test";
        var member = UserEntity.builder().email(email).verified(true).build();
        when(jwt.generateToken(email,0)).thenReturn("fixture-session");
        for (int code : new int[]{404,200,403,401}) {
            google.reset();
            google.expect(request -> {}).andRespond(withSuccess("""
                {"aud":"fixture","email":"Member@example.test","email_verified":%s,"exp":4102444800}
                """.formatted(code!=401), MediaType.APPLICATION_JSON));
            if(code==200) when(users.findByEmailIgnoreCase(email)).thenReturn(Optional.of(member));
            if(code==403) member.setEnabled(false);
            var response = mvc.perform(post("/api/auth/google").contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {"idToken":"fixture"}
                        """)).andExpect(status().is(code));
            if(code==404) {
                response.andExpect(jsonPath("$.message").value("User not found"));
                verify(users,never()).save(any());
                verifyNoInteractions(jwt);
            }
            if(code==200) response.andExpect(jsonPath("$.token").exists());
            else response.andExpect(jsonPath("$.token").doesNotExist());
        }
        verify(jwt,times(1)).generateToken(email,0);
    }
}
