package kz.damtap.backend.restaurant;

import static kz.damtap.backend.shared.BusinessErrors.*;

import java.util.HashSet;
import java.util.UUID;
import kz.damtap.backend.restaurant.RestaurantMember.Role;
import kz.damtap.backend.restaurant.RestaurantModels.*;
import kz.damtap.backend.shared.AdministrationAccess;
import kz.damtap.backend.shared.PageResponse;
import kz.damtap.backend.shared.audit.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@Transactional(readOnly = true)
public class RestaurantService implements RestaurantAvailability {
  private final RestaurantRepository restaurants;
  private final RestaurantMemberRepository members;
  private final RestaurantLocationRepository locations;

  private final AdministrationAccess admin;
  private final AuditLog audit;

  RestaurantService(
      RestaurantRepository restaurants,
      RestaurantMemberRepository members,
      RestaurantLocationRepository locations,
      AdministrationAccess admin,
      AuditLog audit) {
    this.restaurants = restaurants;
    this.members = members;
    this.locations = locations;
    this.admin = admin;
    this.audit = audit;
  }

  // The application service locks the application before calling this operation.
  @Transactional(propagation = Propagation.MANDATORY)
  public RestaurantView approve(UUID applicationId, String name, String subject) {
    requireCustomer(subject);
    var restaurant =
        restaurants
            .findByApplicationId(applicationId)
            .orElseGet(
                () -> {
                  var created = restaurants.save(new Restaurant(applicationId, name));
                  members.save(new RestaurantMember(created.id(), subject, Role.OWNER));
                  return created;
                });
    return new RestaurantView(restaurant.id(), restaurant.name(), Role.OWNER.name());
  }

  public boolean hasApplication(UUID id) {
    return restaurants.findByApplicationId(id).isPresent();
  }

  @Override
  public boolean isActive(@Nullable UUID id) {
    return id == null || restaurants.findById(id).filter(r -> !r.suspended()).isPresent();
  }

  @Override
  @Transactional(propagation = Propagation.MANDATORY)
  public boolean lockForNewReservation(@Nullable UUID id) {
    return id == null
        || !restaurants.lockById(id).orElseThrow(RestaurantService::missing).suspended();
  }

  @Transactional
  public void changeAvailability(String actor, UUID id, boolean suspend, @Nullable String reason) {
    admin.requireSubject(actor);
    var restaurant = restaurants.lockById(id).orElseThrow(RestaurantService::missing);
    if (restaurant.suspended() == suspend) {
      throw error(HttpStatus.CONFLICT, "Статус заведения уже установлен.");
    }
    restaurant.setSuspended(suspend);
    audit.record(
        actor,
        suspend ? "SUSPEND" : "RESTORE",
        "RESTAURANT",
        id.toString(),
        reason,
        suspend ? "ACTIVE → SUSPENDED" : "SUSPENDED → ACTIVE");
  }

  public String publicName(UUID id) {
    return restaurants
        .findById(id)
        .filter(restaurant -> !restaurant.suspended())
        .orElseThrow(RestaurantService::missing)
        .name();
  }

  public PageResponse<LocationView> publicLocations(UUID restaurant, int page, int size) {
    publicName(restaurant);
    return response(
        locations
            .findByRestaurantIdOrderByNameAscIdAsc(restaurant, PageRequest.of(page, size))
            .map(RestaurantLocation::view));
  }

  public PageResponse<RestaurantView> list(String subject, int page, int size) {
    requireCustomer(subject);
    return response(restaurants.findOwned(subject, PageRequest.of(page, size)));
  }

  public void requireMember(UUID restaurant, String subject) {
    member(restaurant, subject);
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void lockMember(UUID restaurant, String subject) {
    member(restaurant, subject);
    restaurants.lockById(restaurant).orElseThrow(RestaurantService::missing);
    member(restaurant, subject);
  }

  public PageResponse<MemberView> members(UUID restaurant, String subject, int page, int size) {
    requireOwner(restaurant, subject);
    return response(
        members
            .findByRestaurantIdOrderBySubject(restaurant, PageRequest.of(page, size))
            .map(member -> new MemberView(member.subject(), member.role().name())));
  }

  @Transactional
  public MemberView addStaff(UUID restaurant, String subject, MemberInput input) {
    lockOwner(restaurant, subject);
    var staff =
        members
            .findByRestaurantIdAndSubject(restaurant, input.subject())
            .orElseGet(
                () -> members.save(new RestaurantMember(restaurant, input.subject(), Role.STAFF)));
    return new MemberView(staff.subject(), staff.role().name());
  }

  @Transactional
  public void removeStaff(UUID restaurant, String subject, String target) {
    lockOwner(restaurant, subject);
    var staff = member(restaurant, target);
    if (staff.role() != Role.STAFF)
      throw error(HttpStatus.CONFLICT, "Владельца нельзя удалить из заведения.");
    members.delete(staff);
  }

  public PageResponse<LocationView> locations(UUID restaurant, String subject, int page, int size) {
    requireMember(restaurant, subject);
    return response(
        locations
            .findByRestaurantIdOrderByNameAscIdAsc(restaurant, PageRequest.of(page, size))
            .map(RestaurantLocation::view));
  }

  @Transactional
  public LocationView saveLocation(
      UUID restaurant, String subject, @Nullable UUID id, LocationInput input) {
    lockOwner(restaurant, subject);
    validateLocation(input);
    if (id == null) return locations.save(new RestaurantLocation(restaurant, input)).view();
    var location =
        locations.findByRestaurantIdAndId(restaurant, id).orElseThrow(RestaurantService::missing);
    location.update(input);
    return location.view();
  }

  public LocationView location(UUID restaurant, UUID id) {
    return locations
        .findByRestaurantIdAndId(restaurant, id)
        .orElseThrow(RestaurantService::missing)
        .view();
  }

  private static void validateLocation(LocationInput input) {
    var latitude = input.latitude();
    var longitude = input.longitude();
    if ((latitude == null) != (longitude == null)
        || latitude != null && !Double.isFinite(latitude)
        || longitude != null && !Double.isFinite(longitude)) {
      throw error(HttpStatus.BAD_REQUEST, "Укажите обе координаты.");
    }
    var days = new HashSet<Integer>();
    for (var hours : input.hours()) {
      if (!days.add(hours.dayOfWeek()) || !hours.opensAt().isBefore(hours.closesAt()))
        throw error(HttpStatus.BAD_REQUEST, "Укажите один интервал работы на день.");
    }
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void lockOwner(UUID restaurant, String subject) {
    requireOwner(restaurant, subject);
    lockMember(restaurant, subject);
    requireOwner(restaurant, subject);
  }

  private void requireOwner(UUID restaurant, String subject) {
    if (member(restaurant, subject).role() != Role.OWNER)
      throw error(HttpStatus.FORBIDDEN, "Действие доступно владельцу заведения.");
  }

  private RestaurantMember member(UUID restaurant, String subject) {
    requireCustomer(subject);
    return members
        .findByRestaurantIdAndSubject(restaurant, subject)
        .orElseThrow(RestaurantService::missing);
  }

  private static RuntimeException missing() {
    return error(HttpStatus.NOT_FOUND, "Объект заведения не найден.");
  }

  private static <T> PageResponse<T> response(Page<T> page) {
    return new PageResponse<>(
        page.getContent(), page.getNumber(), page.getSize(), page.getTotalElements());
  }
}
