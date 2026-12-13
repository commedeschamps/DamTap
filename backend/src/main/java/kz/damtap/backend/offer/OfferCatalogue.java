package kz.damtap.backend.offer;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.*;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

/** SQL filtering/paging without collection fetch joins (which would paginate in memory). */
@Repository
class OfferCatalogue {
  private final EntityManager entityManager;
  private final Clock clock;

  OfferCatalogue(EntityManager entityManager, Clock clock) {
    this.entityManager = entityManager;
    this.clock = clock;
  }

  List<Offer> search(String query, String category, String sort, Pageable page) {
    return search(query, category, sort, page, CatalogueFilters.defaults());
  }

  List<Offer> search(
      String query, String category, String sort, Pageable page, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Offer.class);
    var offer = criteria.from(Offer.class);
    criteria.where(filters(cb, offer, query, category, extra));
    Expression<?> key =
        switch (sort) {
          case "price" -> offer.get("price");
          case "distance" ->
              extra.origin() == null
                  ? offer.get("distanceKm")
                  : distance(cb, offer, extra.origin());
          case "ending" -> offer.get("endsAt");
          case "discount" ->
              cb.quot(offer.get("price").as(Double.class), offer.get("oldPrice").as(Double.class));
          default -> offer.get("createdAt");
        };
    criteria.orderBy(cb.asc(key), cb.asc(offer.get("createdAt")), cb.asc(offer.get("id")));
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
    criteria.select(cb.count(offer)).where(filters(cb, offer, query, category, extra));
    return entityManager.createQuery(criteria).getSingleResult();
  }

  List<String> districts() {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(String.class);
    var offer = criteria.from(Offer.class);
    criteria
        .select(offer.get("district"))
        .distinct(true)
        .where(filters(cb, offer, "", "all", CatalogueFilters.defaults()))
        .orderBy(cb.asc(offer.get("district")));
    return entityManager.createQuery(criteria).getResultList();
  }

  OfferModels.PriceBounds priceBounds(String query, String category, CatalogueFilters extra) {
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Object[].class);
    var offer = criteria.from(Offer.class);
    criteria
        .multiselect(cb.min(offer.<Integer>get("price")), cb.max(offer.<Integer>get("price")))
        .where(filters(cb, offer, query, category, extra.withoutPrice()));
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
            cb.and(filters(cb, offer, query, category, extra.withoutLocation())),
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
    return new Predicate[] {
      extra.includeUnavailable() ? cb.conjunction() : cb.greaterThan(offer.get("quantityLeft"), 0),
      extra.includeUnavailable()
          ? cb.conjunction()
          : cb.greaterThan(offer.get("endsAt"), clock.instant()),
      extra.district().isEmpty()
          ? cb.conjunction()
          : cb.equal(offer.get("district"), extra.district()),
      extra.origin() == null
          ? cb.conjunction()
          : cb.and(
              cb.isNotNull(offer.get("latitude")),
              cb.isNotNull(offer.get("longitude")),
              cb.lessThanOrEqualTo(distance(cb, offer, extra.origin()), (double) extra.radiusKm())),
      cb.greaterThanOrEqualTo(offer.get("price"), extra.minPrice()),
      cb.lessThanOrEqualTo(offer.get("price"), extra.maxPrice()),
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
