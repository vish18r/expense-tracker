package com.expensetracker.api.rest.collection;

import com.expensetracker.core.service.auth.CurrentUserResolver;
import com.expensetracker.core.service.collection.*;
import java.time.LocalDate;
import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/admin/daily-collection","/admin/daily-collection"})
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminDailyController {
    private final CurrentUserResolver current;
    private final CollectionQueries queries;
    private final CollectionAdmin admin;
    public AdminDailyController(CurrentUserResolver current,CollectionQueries queries,CollectionAdmin admin){
        this.current=current;this.queries=queries;this.admin=admin;
    }
    @GetMapping
    public Object list(Authentication auth,@RequestParam Map<String,String> params){
        return queries.entries(current.resolve(auth),params,true);
    }
    @GetMapping("/summary")
    public Object summary(Authentication auth,@RequestParam Map<String,String> params){
        return queries.summary(current.resolve(auth),params);
    }
    public record Reason(String reason){}
    @PostMapping("/{id}/void")
    public void voidEntry(Authentication auth,@PathVariable("id") UUID id,@RequestBody Reason reason){
        admin.change(current.resolve(auth),id,false,reason.reason());
    }
    @PostMapping("/{id}/restore")
    public void restore(Authentication auth,@PathVariable("id") UUID id,@RequestBody Reason reason){
        admin.change(current.resolve(auth),id,true,reason.reason());
    }
    @GetMapping("/{id}/audit")
    public Object audit(Authentication auth,@PathVariable("id") UUID id,@RequestParam(name="page",defaultValue="0") int page){
        return admin.trail(current.resolve(auth),id,page);
    }
    @GetMapping(value="/export.csv",produces="text/csv;charset=UTF-8")
    public String export(Authentication auth,@RequestParam Map<String,String> params){
        return admin.csv(queries.entries(current.resolve(auth),params,false));
    }
    public record Closing(LocalDate day,long paise){}
    @PostMapping("/closing")
    public void closing(Authentication auth,@RequestBody Closing input){
        admin.close(current.resolve(auth),input.day(),input.paise());
    }
    @PostMapping("/share-total")
    public void share(Authentication auth,@RequestBody boolean enabled){
        admin.share(current.resolve(auth),enabled);
    }
}
