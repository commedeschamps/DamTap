package kz.damtap.backend.offer;

/** Request-scoped visitor position; never persisted. Distances are great-circle kilometres. */
public record GeoPoint(double latitude, double longitude) {
  static final double EARTH_RADIUS_KM = 6371.0088;

  public GeoPoint {
    if (!Double.isFinite(latitude)
        || !Double.isFinite(longitude)
        || Math.abs(latitude) > 90
        || Math.abs(longitude) > 180) throw new IllegalArgumentException("Invalid coordinates");
  }

  double distanceTo(double venueLatitude, double venueLongitude) {
    double lat1 = Math.toRadians(latitude);
    double lat2 = Math.toRadians(venueLatitude);
    double cosine =
        Math.sin(lat1) * Math.sin(lat2)
            + Math.cos(lat1)
                * Math.cos(lat2)
                * Math.cos(Math.toRadians(longitude - venueLongitude));
    return EARTH_RADIUS_KM * Math.acos(Math.max(-1, Math.min(1, cosine)));
  }
}
