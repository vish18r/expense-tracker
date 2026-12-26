package com.expensetracker.api.rest.collection;

import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.collection.DailyIncomeService;
import com.expensetracker.core.service.collection.DailyIncomeService.*;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping({"/api/daily-income","/daily-income"})
public class DailyIncomeController {
    private final CurrentUserResolver current;
    private final DailyIncomeService income;
    public DailyIncomeController(CurrentUserResolver current,DailyIncomeService income){
        this.current=current;
        this.income=income;
    }
    @GetMapping
    public Object entries(Authentication auth,@RequestParam Map<String,String> p){
        return income.list(current.resolve(auth),p);
    }
    @PostMapping
    public Object create(Authentication auth,@Valid @RequestBody Item entry){
        return income.save(current.resolve(auth),List.of(entry));
    }
    @PutMapping("/{clientId}")
    public Object edit(Authentication auth,@PathVariable UUID clientId,@Valid @RequestBody Item entry){
        if(!clientId.equals(entry.clientId()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return create(auth,entry);
    }
    @DeleteMapping("/{clientId}")
    public void remove(Authentication auth,@PathVariable UUID clientId,@RequestBody(required=false) AdminDailyController.Reason reason){
        income.remove(current.resolve(auth),clientId,reason==null?"Manual deletion":reason.reason());
    }
    @PostMapping({"/push","/ledger/push"})
    public Object push(Authentication auth,@Valid @RequestBody Batch<Item> batch){
        return income.save(current.resolve(auth),batch.items());
    }
    @GetMapping("/ledger/pull")
    public Object ledger(Authentication auth,@RequestParam(required=false) UUID cursor){
        return income.pull(current.resolve(auth),cursor,true);
    }
    @GetMapping("/pull")
    public Object pull(Authentication auth,@RequestParam(required=false) UUID cursor){
        return income.pull(current.resolve(auth),cursor);
    }
    @GetMapping({"/sources","/sources/pull"})
    public Object sources(Authentication auth,@RequestParam(required=false) UUID cursor){
        return income.sources(current.resolve(auth),cursor);
    }
    @PostMapping("/sources")
    public Object source(Authentication auth,@Valid @RequestBody Source source){
        return income.saveSources(current.resolve(auth),List.of(source));
    }
    @PostMapping("/sources/push")
    public Object sources(Authentication auth,@Valid @RequestBody Batch<Source> batch){
        return income.saveSources(current.resolve(auth),batch.items());
    }
}

@RestController
@RequestMapping({"/api/admin/daily-income","/admin/daily-income"})
@PreAuthorize("hasRole('SUPER_ADMIN')")
class IncomeAdminController {
    private final CurrentUserResolver current;
    private final DailyIncomeService income;
    IncomeAdminController(CurrentUserResolver current,DailyIncomeService income){
        this.current=current;
        this.income=income;
    }
    @GetMapping
    public Object list(Authentication auth,@RequestParam Map<String,String> p){
        return income.report(current.resolve(auth),p,true);
    }
    @GetMapping("/summary")
    public Object summary(Authentication auth,@RequestParam Map<String,String> p){
        return income.summary(current.resolve(auth),p);
    }
    @GetMapping(value="/export.csv",produces="text/csv;charset=UTF-8")
    public String csv(Authentication auth,@RequestParam Map<String,String> p){
        return income.csv(current.resolve(auth),p);
    }
    @GetMapping("/{id}/audit")
    public Object audit(Authentication auth,@PathVariable UUID id,@RequestParam(defaultValue="0") int page){
        return income.trail(current.resolve(auth),id,page);
    }
    @PostMapping("/{id}/{action:void|restore}")
    public void moderate(Authentication auth,@PathVariable UUID id,@PathVariable String action,
                         @RequestBody AdminDailyController.Reason input){
        income.moderate(current.resolve(auth),id,action.equals("restore"),input.reason());
    }
}
