package com.expensetracker.core.service.profile;

import com.expensetracker.api.rest.profile.dto.ProfileResponse;
import com.expensetracker.api.rest.profile.dto.StatsResponse;
import com.expensetracker.common.util.TimeSupport;
import com.expensetracker.domain.entity.user.UserEntity;
import com.expensetracker.domain.repository.transaction.TransactionRepository;
import com.expensetracker.domain.repository.user.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** The signed-in user's profile (display name, avatar initials) and headline stats. */
@Service
public class ProfileService {

    private final UserRepository userRepository;
    private final com.expensetracker.PersonalLedger personal;
    private final TransactionRepository transactionRepository;

    public ProfileService(com.expensetracker.PersonalLedger personal, UserRepository userRepository, TransactionRepository transactionRepository) {
        this.userRepository = userRepository;
        this.personal = personal;
        this.transactionRepository = transactionRepository;
    }

    public ProfileResponse profile(UserEntity user) {
        return toProfile(user);
    }

    /** Splits the display name on whitespace: first word is the first name, the rest the last name. */
    public ProfileResponse updateName(UUID userId, String name) {
        String[] parts = name.trim().replaceAll("\\s+", " ").split(" ", 2);
        if (parts[0].isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "name must not be blank");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UserEntity not found"));
        user.setFirstName(parts[0]);
        user.setLastName(parts.length > 1 ? parts[1] : null);
        return toProfile(userRepository.save(user));
    }

    public StatsResponse stats(UserEntity user) {
        UUID userId = user.getId();
        YearMonth month = YearMonth.from(TimeSupport.today());
        var totals = transactionRepository.balanceTotals(userId, month.atDay(1), month.atEndOfMonth());
        BigDecimal income = totals.getIncome();
        BigDecimal expense = totals.getExpense();
        BigDecimal balance = totals.getBalance().subtract(personal.outstanding(userId));
        return new StatsResponse(scale(balance), scale(income.subtract(expense)), scale(income), scale(expense),
                initials(user));
    }

    private ProfileResponse toProfile(UserEntity user) {
        String first = blankToNull(user.getFirstName());
        String last = blankToNull(user.getLastName());
        String name = ((first == null ? "" : first) + " " + (last == null ? "" : last)).trim();
        return new ProfileResponse(user.getEmail(), name.isEmpty() ? null : name, first, last,
                user.getPhoneNumber(), initials(user));
    }

    static String initials(UserEntity user) {
        String first = blankToNull(user.getFirstName());
        String last = blankToNull(user.getLastName());
        if (first != null && last != null) {
            return ("" + first.charAt(0) + last.charAt(0)).toUpperCase(Locale.ROOT);
        }
        if (first != null) {
            return first.substring(0, Math.min(2, first.length())).toUpperCase(Locale.ROOT);
        }
        String local = user.getEmail() == null ? "" : user.getEmail().split("@", 2)[0];
        return local.isEmpty() ? "?" : local.substring(0, Math.min(2, local.length())).toUpperCase(Locale.ROOT);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private static BigDecimal scale(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP);
    }
}
