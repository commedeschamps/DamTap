package kz.damtap.backend.offer;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static kz.damtap.backend.shared.BusinessErrors.*;
import kz.damtap.backend.offer.OfferModels.*;
@Service
@Transactional(readOnly = true)
public class OfferService {
    private static final Set<String> CATEGORIES = Set.of("all", "ready", "bakery", "fruits", "dairy", "meat", "groceries", "drinks");
    private final OfferRepository offers;
    private final Clock clock;
    public OfferService(OfferRepository offers, Clock clock) { this.offers = offers; this.clock = clock; }
    public List<OfferView> offers(String query, String category, String sort) {
        if (!CATEGORIES.contains(category)) {
            throw error(HttpStatus.BAD_REQUEST, "Неизвестная категория.");
        }
        Comparator<Offer> comparator = switch (sort) {
            case "recommended" -> Comparator.comparing((Offer o) -> o.createdAt()).thenComparing(o -> o.id());
            case "distance" -> Comparator.comparingDouble(o -> o.distanceKm());
            case "price" -> Comparator.comparingInt(o -> o.price());
            case "ending" -> Comparator.comparing(o -> o.endsAt());
            case "discount" -> Comparator.comparingDouble(o -> (double) o.price() / o.oldPrice());
            default -> throw error(HttpStatus.BAD_REQUEST, "Неизвестная сортировка.");
        };
        String search = query.strip().toLowerCase(Locale.ROOT);
        return offers.findAvailable(clock.instant()).stream()
                .filter(o -> category.equals("all") || o.category().equals(category))
                .filter(o -> (o.title() + " " + o.venue() + " " + o.district() + " " + o.address() + " Астана")
                        .toLowerCase(Locale.ROOT).contains(search))
                .sorted(comparator)
                .map(OfferView::from).toList();
    }

    public OfferView offer(String id) {
        return OfferView.from(offers.findById(id)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено.")));
    }

    @Transactional
    public OfferView createOffer(OfferInput input) {
        if (input.oldPrice() < input.price()) {
            throw error(HttpStatus.BAD_REQUEST, "Старая цена не может быть ниже новой.");
        }
        if (!input.endsAt().isAfter(clock.instant()) || !input.pickupStartsAt().isBefore(input.endsAt())) {
            throw error(HttpStatus.BAD_REQUEST, "Проверьте начало и окончание выдачи.");
        }
        return OfferView.from(offers.save(new Offer(UUID.randomUUID().toString(), input, clock.instant())));
    }

    // Requires the caller's write transaction; lock lives until its commit/rollback.
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public Offer lockForReservation(String id) {
        return offers.findForReservation(id)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Предложение не найдено."));
    }
}
