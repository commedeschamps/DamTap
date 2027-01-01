package kz.damtap.backend.offer;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.*;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import kz.damtap.backend.pricing.PricingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Pageable;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Repository;

/** SQL filtering/paging without collection fetch joins (which would paginate in memory). */
@Repository
class OfferCatalogue {
  private final EntityManager entityManager;
  private final Clock clock;

  private final Map<String, Integer> markdowns;

  @Autowired
  OfferCatalogue(EntityManager entityManager, Clock clock) {
    this(entityManager, clock, Map.of());
  }

  private OfferCatalogue(EntityManager entityManager, Clock clock, Map<String, Integer> markdowns) {
    this.markdowns = markdowns;
    this.entityManager = entityManager;
    this.clock = clock;
  }

  // Evaluate only variable-price candidates once per request. Reuse the same quotes for
  // SQL ordering, budget predicates, facets and the returned page without changing stored prices.
  OfferCatalogue priced(String query, CatalogueFilters extra, PricingService pricing) {
    var snapshot = Clock.fixed(clock.instant(), clock.getZone());
    if ("static".equals(pricing.strategyName()))
      return new OfferCatalogue(entityManager, snapshot, Map.of());
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Offer.class);
    var offer = criteria.from(Offer.class);
    var candidates = extra.withoutPrice().withoutLocation();
    criteria.where(
        cb.and(filters(criteria, cb, offer, query, "all", candidates)),
        cb.or(
            cb.isNull(offer.get("pricingMode")),
            cb.equal(offer.get("pricingMode"), kz.damtap.backend.pricing.PricingMode.DYNAMIC)),
        cb.lessThan(offer.<Integer>get("minimumPrice"), offer.get("price")),
        cb.lessThan(offer.get("pickupStartsAt"), snapshot.instant()));
    var prices = new HashMap<String, Integer>();
    for (Offer item : entityManager.createQuery(criteria).getResultList()) {
      int effective = pricing.effectivePrice(item.pricingContext(), snapshot.instant());
      if (effective != item.price()) prices.put(item.id(), effective);
    }
    return new OfferCatalogue(entityManager, snapshot, prices);
  }

  int price(Offer item) {
    return markdowns.getOrDefault(item.id(), item.price());
  }

  private Expression<Integer> price(CriteriaBuilder cb, Root<Offer> offer) {
    if (markdowns.isEmpty()) return offer.get("price");
    var prices = cb.<String, Integer>selectCase(offer.get("id"));
    markdowns.forEach(prices::when);
    return prices.otherwise(offer.get("price"));
  }

  List<Offer> search(String query, String category, String sort, @Nullable Pageable page) {
    return search(query, category, sort, page, CatalogueFilters.defaults());
  }

  List<Offer> search(
      String query, String category, String sort, @Nullable Pageable page, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Offer.class);
    var offer = criteria.from(Offer.class);
    criteria.where(filters(criteria, cb, offer, query, category, extra));
    var origin = extra.origin();
    Expression<?> key =
        switch (sort) {
          case "price" -> price(cb, offer);
          case "distance" -> origin == null ? offer.get("distanceKm") : distance(cb, offer, origin);
          case "ending" -> offer.get("endsAt");
          case "discount", "featured" ->
              // Promote before division. Criteria as(Double.class) can leave SQL integer division.
              cb.quot(cb.prod(price(cb, offer), 1.0), offer.get("oldPrice"));
          default -> offer.get("createdAt");
        };
    var order = new java.util.ArrayList<Order>();
    order.add(cb.asc(key));
    if ("featured".equals(sort)) order.add(cb.asc(offer.get("endsAt")));
    order.add(cb.asc(offer.get("createdAt")));
    order.add(cb.asc(offer.get("id")));
    criteria.orderBy(order);
    var typed = entityManager.createQuery(criteria);
    if (page != null)
      typed.setFirstResult(Math.toIntExact(page.getOffset())).setMaxResults(page.getPageSize());
    return typed.getResultList();
  }

  long count(String query, String category) {
    return count(query, category, CatalogueFilters.defaults());
  }

  long count(String query, String category, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Long.class);
    var offer = criteria.from(Offer.class);
    criteria.select(cb.count(offer)).where(filters(criteria, cb, offer, query, category, extra));
    return entityManager.createQuery(criteria).getSingleResult();
  }

  List<String> districts() {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(String.class);
    var offer = criteria.from(Offer.class);
    criteria
        .select(offer.get("district"))
        .distinct(true)
        .where(filters(criteria, cb, offer, "", "all", CatalogueFilters.defaults()))
        .orderBy(cb.asc(offer.get("district")));
    return entityManager.createQuery(criteria).getResultList();
  }

  OfferModels.PriceBounds priceBounds(String query, String category, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Object[].class);
    var offer = criteria.from(Offer.class);
    criteria
        .multiselect(cb.min(price(cb, offer)), cb.max(price(cb, offer)))
        .where(filters(criteria, cb, offer, query, category, extra.withoutPrice()));
    Object[] bounds = entityManager.createQuery(criteria).getSingleResult();
    return new OfferModels.PriceBounds((Integer) bounds[0], (Integer) bounds[1]);
  }

  long withoutCoordinates(String query, String category, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Long.class);
    var offer = criteria.from(Offer.class);
    criteria
        .select(cb.count(offer))
        .where(
            cb.and(filters(criteria, cb, offer, query, category, extra.withoutLocation())),
            cb.or(cb.isNull(offer.get("latitude")), cb.isNull(offer.get("longitude"))));
    return entityManager.createQuery(criteria).getSingleResult();
  }

  private Expression<Double> distance(CriteriaBuilder cb, Root<Offer> offer, GeoPoint origin) {
    var lat = cb.function("radians", Double.class, offer.get("latitude"));
    var lng = cb.function("radians", Double.class, offer.get("longitude"));
    double userLat = Math.toRadians(origin.latitude());
    var cosine =
        cb.sum(
            cb.prod(Math.sin(userLat), cb.function("sin", Double.class, lat)),
            cb.prod(
                cb.prod(Math.cos(userLat), cb.function("cos", Double.class, lat)),
                cb.function(
                    "cos", Double.class, cb.diff(lng, Math.toRadians(origin.longitude())))));
    var clamped =
        cb.function(
            "least",
            Double.class,
            cb.literal(1.0),
            cb.function("greatest", Double.class, cb.literal(-1.0), cosine));
    return cb.prod(GeoPoint.EARTH_RADIUS_KM, cb.function("acos", Double.class, clamped));
  }

  private Predicate[] filters(
      CriteriaQuery<?> criteria,
      CriteriaBuilder cb,
      Root<Offer> offer,
      String query,
      String category,
      CatalogueFilters extra) {
    // Escape SQL wildcards to preserve the legacy literal substring search contract.
    String search =
        query
            .strip()
            .toLowerCase(Locale.ROOT)
            .replace("!", "!!")
            .replace("%", "!%")
            .replace("_", "!_");
    Expression<String> text =
        cb.concat(
            cb.concat(
                cb.concat(
                    cb.concat(
                        cb.concat(cb.concat(offer.get("title"), " "), offer.get("venue")), " "),
                    offer.get("district")),
                " "),
            offer.get("address"));
    text = cb.concat(text, " Астана");
    var origin = extra.origin();
    var paused = criteria.subquery(Integer.class);
    var restaurant = paused.from(kz.damtap.backend.restaurant.Restaurant.class);
    paused
        .select(cb.literal(1))
        .where(
            cb.equal(restaurant.get("id"), offer.get("restaurantId")),
            cb.isTrue(restaurant.get("suspended")));
    return new Predicate[] {
      cb.not(cb.exists(paused)),
      cb.or(
          cb.isNull(offer.get("publicationState")),
          cb.equal(offer.get("publicationState"), Offer.PublicationState.PUBLISHED)),
      extra.includeUnavailable() ? cb.conjunction() : cb.greaterThan(offer.get("quantityLeft"), 0),
      extra.includeUnavailable()
          ? cb.conjunction()
          : cb.greaterThan(offer.get("endsAt"), clock.instant()),
      extra.district().isEmpty()
          ? cb.conjunction()
          : cb.equal(offer.get("district"), extra.district()),
      origin == null
          ? cb.conjunction()
          : cb.and(
              cb.isNotNull(offer.get("latitude")),
              cb.isNotNull(offer.get("longitude")),
              cb.lessThanOrEqualTo(distance(cb, offer, origin), (double) extra.radiusKm())),
      extra.minPrice() == 0 ? cb.conjunction() : cb.ge(price(cb, offer), extra.minPrice()),
      extra.maxPrice() == 1_000_000 ? cb.conjunction() : cb.le(price(cb, offer), extra.maxPrice()),
      extra.availableNow()
          ? cb.lessThanOrEqualTo(offer.get("pickupStartsAt"), clock.instant())
          : cb.conjunction(),
      extra.soon()
          ? cb.lessThanOrEqualTo(offer.get("endsAt"), clock.instant().plusSeconds(7200))
          : cb.conjunction(),
      extra.ids().isEmpty() ? cb.conjunction() : offer.get("id").in(extra.ids()),
      categoryFilter(cb, offer, category),
      cb.like(cb.lower(text), "%" + search + "%", '!')
    };
  }

  private Predicate categoryFilter(CriteriaBuilder cb, Root<Offer> offer, String category) {
    if ("all".equals(category)) return cb.conjunction();
    if (!"desserts".equals(category)) return cb.equal(offer.get("category"), category);

    // The catalogue stores broad categories only. Keep sweet pastries in bakery as well.
    Expression<String> title = cb.lower(offer.get("title"));
    return cb.and(
        cb.equal(offer.get("category"), "bakery"),
        cb.or(
            cb.like(title, "%чизкейк%"),
            cb.like(cb.concat(cb.concat(" ", title), " "), "% торт %"),
            cb.like(title, "%десерт%"),
            cb.like(title, "%пирожное%"),
            cb.like(title, "%эклер%")));
  }
}
