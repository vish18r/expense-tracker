package com.expensetracker.api.rest.ai;

import com.expensetracker.api.rest.ai.dto.AiChatRequest;
import com.expensetracker.api.rest.ai.dto.AiChatResponse;
import com.expensetracker.api.rest.ai.dto.InsightCardsResponse;
import com.expensetracker.core.service.ai.AiService;
import com.expensetracker.core.service.ai.InsightService;
import com.expensetracker.core.service.auth.CurrentUserResolver;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
public class AiChatController {

    private final AiService aiService;
    private final InsightService insightService;
    private final CurrentUserResolver currentUserResolver;

    public AiChatController(AiService aiService, InsightService insightService,
                            CurrentUserResolver currentUserResolver) {
        this.aiService = aiService;
        this.insightService = insightService;
        this.currentUserResolver = currentUserResolver;
    }

    @PostMapping(path = "/chat", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AiChatResponse> chat(@Valid @RequestBody AiChatRequest request, Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(aiService.chat(userId, request.message()));
    }

    @GetMapping(path = "/history", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<List<AiChatResponse>> history(@RequestParam(defaultValue = "50") int limit,
                                                         Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(aiService.history(userId, limit));
    }

    @GetMapping(path = "/insights", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<InsightCardsResponse> insights(Authentication authentication) {
        UUID userId = currentUserResolver.resolve(authentication).getId();
        return ResponseEntity.ok(new InsightCardsResponse(insightService.cards(userId)));
    }
}
