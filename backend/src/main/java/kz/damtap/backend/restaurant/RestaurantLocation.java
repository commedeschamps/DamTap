package kz.damtap.backend.restaurant;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import kz.damtap.backend.restaurant.RestaurantModels.Hours;
import kz.damtap.backend.restaurant.RestaurantModels.LocationInput;
import org.springframework.lang.Nullable;

@Entity
@Table(name = "restaurant_locations")
class RestaurantLocation {
  @Id private UUID id;

  @Column(nullable = false)
  private UUID restaurantId;

  @Column(nullable = false, length = 120)
  private String name;

  @Column(nullable = false, length = 100)
  private String district;

  @Column(nullable = false, length = 240)
  private String address;

  @Nullable private Double latitude;
  @Nullable private Double longitude;

  @ElementCollection
  @CollectionTable(name = "location_hours", joinColumns = @JoinColumn(name = "location_id"))
  @org.hibernate.annotations.BatchSize(size = 50)
  private List<Hours> hours = new ArrayList<>();

  protected RestaurantLocation() {}

  RestaurantLocation(UUID restaurantId, LocationInput input) {
    id = UUID.randomUUID();
    this.restaurantId = restaurantId;
    update(input);
  }

  final void update(LocationInput input) {
    name = input.name().strip();
    district = input.district().strip();
    address = input.address().strip();
    latitude = input.latitude();
    longitude = input.longitude();
    hours.clear();
    hours.addAll(input.hours());
  }

  RestaurantModels.LocationView view() {
    return new RestaurantModels.LocationView(
        id, name, district, address, latitude, longitude, List.copyOf(hours));
  }
}
