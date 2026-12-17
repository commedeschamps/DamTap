package kz.damtap.backend.restaurant;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(
    name = "restaurant_members",
    uniqueConstraints = @UniqueConstraint(columnNames = {"restaurant_id", "subject"}))
class RestaurantMember {
  enum Role {
    OWNER,
    STAFF
  }

  @Id private UUID id;

  @Column(nullable = false)
  private UUID restaurantId;

  @Column(nullable = false, length = 200)
  private String subject;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 8)
  private Role role;

  protected RestaurantMember() {}

  RestaurantMember(UUID restaurantId, String subject, Role role) {
    this.id = UUID.randomUUID();
    this.restaurantId = restaurantId;
    this.subject = subject;
    this.role = role;
  }

  UUID restaurantId() {
    return restaurantId;
  }

  String subject() {
    return subject;
  }

  Role role() {
    return role;
  }
}
