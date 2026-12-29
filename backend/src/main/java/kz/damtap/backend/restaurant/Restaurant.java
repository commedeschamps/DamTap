package kz.damtap.backend.restaurant;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "restaurants")
public class Restaurant {
  @Id private UUID id;

  @Column(nullable = false, length = 120)
  private String name;

  @Column(nullable = false, unique = true)
  private UUID applicationId;

  @Column(nullable = false)
  @org.hibernate.annotations.ColumnDefault("false")
  private boolean suspended;

  boolean suspended() {
    return suspended;
  }

  void setSuspended(boolean suspended) {
    this.suspended = suspended;
  }

  protected Restaurant() {}

  Restaurant(UUID applicationId, String name) {
    this.id = UUID.randomUUID();
    this.applicationId = applicationId;
    this.name = name;
  }

  UUID id() {
    return id;
  }

  String name() {
    return name;
  }
}
