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
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Offer.class);
    var offer = criteria.from(Offer.class);
    criteria.where(filters(cb, offer, query, category));
    Expression<?> key =
        switch (sort) {
          case "price" -> offer.get("price");
          case "distance" -> offer.get("distanceKm");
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
    var cb = entityManager.getCriteriaBuilder();
    var criteria = cb.createQuery(Long.class);
    var offer = criteria.from(Offer.class);
    criteria.select(cb.count(offer)).where(filters(cb, offer, query, category));
    return entityManager.createQuery(criteria).getSingleResult();
  }

  private Predicate[] filters(
      CriteriaBuilder cb, Root<Offer> offer, String query, String category) {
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
      cb.greaterThan(offer.get("quantityLeft"), 0),
      cb.greaterThan(offer.get("endsAt"), clock.instant()),
      category.equals("all") ? cb.conjunction() : cb.equal(offer.get("category"), category),
      cb.like(cb.lower(text), "%" + search + "%", '!')
    };
  }
}
