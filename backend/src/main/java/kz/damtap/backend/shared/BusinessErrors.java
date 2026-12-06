package kz.damtap.backend.shared;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
public final class BusinessErrors {
    private BusinessErrors() {}
    public static void requireCustomer(String id) {
        if (id == null || id.isBlank() || id.length() > 200)
            throw error(HttpStatus.UNAUTHORIZED, "Требуется подтверждённая личность покупателя.");
    }
    public static ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
