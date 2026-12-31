package com.expensetracker.category;

import com.expensetracker.support.TestUserFactory;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import static org.junit.jupiter.api.Assertions.*;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties="server.address=127.0.0.1")
@EnabledIfSystemProperty(named="localLoad",matches="true")
class CategoryLoadTest {
    @Autowired com.expensetracker.domain.repository.user.UserRepository users;
    @Autowired com.expensetracker.core.service.category.CategoryService categories;
    @LocalServerPort int port;
    @Autowired TestUserFactory factory;

    @Test void concurrentCategoryReads() throws Exception {
        var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        var requests = new ArrayList<HttpRequest>();
        for (int i=0;i<4;i++) {
            String identity="load-"+i+"@example.invalid";
            var token = factory.createUserAndToken(identity);
            var owner = users.findByEmailIgnoreCase(identity).orElseThrow().getId();
            for(int j=0;j<25;j++) categories.create(owner,
                    new com.expensetracker.api.rest.category.dto.CategoryRequest("Item "+j,"expense"));
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/categories?page=0&size=20"))
                    .timeout(Duration.ofSeconds(10)).header("Authorization","Bearer "+token).build();
            requests.add(request);
            var warmup=client.send(request,HttpResponse.BodyHandlers.ofString());
            assertEquals(200,warmup.statusCode());
            assertEquals(20,new com.fasterxml.jackson.databind.ObjectMapper()
                    .readTree(warmup.body()).path("content").size());
        }
        var workers = Executors.newFixedThreadPool(8);
        try {
            var jobs = new ArrayList<Callable<Long>>();
            for(int i=0;i<240;i++){
                var request = requests.get(i%requests.size());
                jobs.add(()->{
                    long start=System.nanoTime();
                    var response=client.send(request,HttpResponse.BodyHandlers.discarding());
                    assertEquals(200,response.statusCode());
                    return System.nanoTime()-start;
                });
            }
            long start=System.nanoTime();
            var timings=new ArrayList<Long>();
            for(var result:workers.invokeAll(jobs,60,TimeUnit.SECONDS)) timings.add(result.get());
            Collections.sort(timings);
            System.out.printf(Locale.ROOT,"LOCAL_LOAD n=240 workers=8 rps=%.1f p50=%.1fms p95=%.1fms p99=%.1fms%n",
                    240e9/(System.nanoTime()-start),timings.get(119)/1e6,timings.get(227)/1e6,timings.get(237)/1e6);
        } finally { workers.shutdownNow(); }
    }
}
