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
        Long avatarVersion = user.getAvatarUpdatedAt() == null ? null : user.getAvatarUpdatedAt().toEpochMilli();
        return new ProfileResponse(user.getEmail(), name.isEmpty() ? null : name, first, last,
                user.getPhoneNumber(), initials(user), avatarVersion);
    }

    private static final int MAX_AVATAR_BYTES = 6_000_000;

    /** Stores the profile photo (base64 JPEG or PNG) and returns its version, the timestamp in epoch millis. */
    public long setAvatar(UUID userId, String base64) {
        byte[] bytes;
        try {
            bytes = java.util.Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Photo is not valid");
        }
        if (bytes.length > MAX_AVATAR_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Photo is too large");
        }
        if (avatarType(bytes) == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Photo must be a JPEG or PNG");
        }
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UserEntity not found"));
        java.time.Instant now = java.time.Instant.now();
        user.setAvatarData(base64);
        user.setAvatarUpdatedAt(now);
        userRepository.save(user);
        return now.toEpochMilli();
    }

    public void removeAvatar(UUID userId) {
        UserEntity user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UserEntity not found"));
        user.setAvatarData(null);
        user.setAvatarUpdatedAt(null);
        userRepository.save(user);
    }

    /** The stored photo as bytes plus its content type, or null when the user has none. */
    public record Avatar(byte[] bytes, String contentType) {}

    public Avatar avatar(UserEntity user) {
        if (user.getAvatarData() == null) return null;
        byte[] bytes = java.util.Base64.getDecoder().decode(user.getAvatarData());
        return new Avatar(bytes, avatarType(bytes));
    }

    private static String avatarType(byte[] b) {
        if (b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (b.length > 4 && b[0] == (byte) 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        return null;
    }

    static String initials(UserEntity user) {
        String first = blankToNull(user.getFirstName());
        String last = blankToNull(user.getLastName());
        if (first != null && last != null) {
            return ("" + first.charAt(0) + last.charAt(0)).toUpperCase(Locale.ROOT);
        }
        if (first != null) {
            return ("" + first.charAt(0)).toUpperCase(Locale.ROOT);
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
