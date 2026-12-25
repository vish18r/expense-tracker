package com.expensetracker;

import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.PersonalLedger.*;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/personal-transactions")
@lombok.RequiredArgsConstructor
public class PersonalController {
    private final CurrentUserResolver users;
    private final PersonalLedger ledger;
    private UUID owner(Authentication auth){
        var user=users.resolve(auth);
        return switch(user.getRole()){
            case ADMIN,USER,SUPER_ADMIN -> user.getId();
            default -> throw new ResponseStatusException(FORBIDDEN);
        };
    }
    @ExceptionHandler({NumberFormatException.class,java.time.format.DateTimeParseException.class})
    @ResponseStatus(BAD_REQUEST)
    Map<String,String> invalid(){return Map.of("message","Invalid page or date");}
    @ExceptionHandler(org.springframework.dao.DuplicateKeyException.class)
    @ResponseStatus(CONFLICT)
    Map<String,String> duplicate(){return Map.of("message","Submission ID already used");}
    @GetMapping("/summary")
    public Summary summary(Authentication auth){return ledger.summary(owner(auth));}
    @GetMapping("/friends")
    public Page friends(Authentication auth,@RequestParam Map<String,String> p){return ledger.list(owner(auth),null,p,false);}
    @GetMapping("/friends/{id}")
    public Object friend(Authentication auth,@PathVariable UUID id){return ledger.detail(owner(auth),id,false);}
    @PostMapping("/friends")
    public Object add(Authentication auth,@Valid @RequestBody Contact body){
        return Map.of("id",ledger.saveFriend(owner(auth),null,body));
    }
    @PutMapping("/friends/{id}")
    public Object edit(Authentication auth,@PathVariable UUID id,@Valid @RequestBody Contact body){
        return Map.of("id",ledger.saveFriend(owner(auth),id,body));
    }
    @DeleteMapping("/friends/{id}")
    public void archive(Authentication auth,@PathVariable UUID id){ledger.archive(owner(auth),id,true);}
    @DeleteMapping("/friends/{id}/permanent")
    public void erase(Authentication auth,@PathVariable UUID id){ledger.erase(owner(auth),id);}
    @PostMapping("/friends/{id}/restore")
    public void restore(Authentication auth,@PathVariable UUID id){ledger.archive(owner(auth),id,false);}
    @GetMapping("/transactions")
    public Page history(Authentication auth,@RequestParam(required=false) UUID friendId,@RequestParam Map<String,String> p){
        return ledger.list(owner(auth),friendId,p,true);
    }
    @GetMapping("/friends/{id}/transactions")
    public Page friendHistory(Authentication auth,@PathVariable UUID id,@RequestParam Map<String,String> p){
        return ledger.list(owner(auth),id,p,true);
    }
    @GetMapping("/transactions/{id}")
    public Object entry(Authentication auth,@PathVariable UUID id){return ledger.detail(owner(auth),id,true);}
    @PostMapping("/transactions")
    public Object recordEntry(Authentication auth,@Valid @RequestBody Entry body){
        return Map.of("id",ledger.save(owner(auth),null,body));
    }
    @PutMapping("/transactions/{id}")
    public Object editEntry(Authentication auth,@PathVariable UUID id,@Valid @RequestBody Entry body){
        return Map.of("id",ledger.save(owner(auth),id,body));
    }
    @DeleteMapping("/transactions/{id}")
    public void remove(Authentication auth,@PathVariable UUID id){ledger.remove(owner(auth),id);}
    @PostMapping("/preview")
    public Object preview(Authentication auth,@RequestBody Preview request){
        if(request.friendId()==null||request.amount()==null||request.transactionType()==null)
            throw new ResponseStatusException(BAD_REQUEST);
        return ledger.preview(owner(auth),request.friendId(),request.id(),request.transactionType(),request.amount());
    }
    public record Preview(UUID friendId,UUID id,Kind transactionType,java.math.BigDecimal amount){}
    @GetMapping("/reports")
    public Object reports(Authentication auth,@RequestParam(required=false) UUID friendId,@RequestParam Map<String,String> p){
        return ledger.months(owner(auth),friendId,p);
    }
    @GetMapping("/export")
    public void export(Authentication auth,@RequestParam(required=false) UUID friendId,@RequestParam Map<String,String> p,
        jakarta.servlet.http.HttpServletResponse response) throws java.io.IOException{
        UUID owner=owner(auth);
        response.setContentType("text/csv;charset=UTF-8");
        response.setHeader("Content-Disposition","attachment; filename=personal-transactions.csv");
        ledger.export(owner,friendId,p,response.getWriter());
    }
}
