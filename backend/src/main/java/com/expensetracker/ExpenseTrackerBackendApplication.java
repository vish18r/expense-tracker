package com.expensetracker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * @author
 * @version 1.0
 */
@SpringBootApplication
@EnableScheduling
public class ExpenseTrackerBackendApplication {

    /**
     * Boots the Spring application context.
     *
     * @param args command-line arguments
     */
    public static void main(String[] args) {
        if (args.length == 1 && "--check-admin-database".equals(args[0])) {
            PromoteExistingAdmin.checkDatabase();
            return;
        }
        if (args.length == 1 && "--promote-existing-super-admin".equals(args[0])) {
            PromoteExistingAdmin.run();
            return;
        }
        SpringApplication.run(ExpenseTrackerBackendApplication.class, args);
    }

}
