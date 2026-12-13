package kz.damtap.backend.offer;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;

class GeoPointTest {
  @Test
  void greatCircleDistanceHandlesIdenticalPointsAndTheAntimeridian() {
    assertThat(new GeoPoint(0, 0).distanceTo(0, 0)).isZero();
    assertThat(new GeoPoint(0, 179.99).distanceTo(0, -179.99)).isCloseTo(2.224, within(0.002));
    assertThat(new GeoPoint(90, 0).distanceTo(90, 180)).isCloseTo(0, within(0.001));
  }

  @Test
  void rejectsNonFiniteAndOutOfRangeCoordinates() {
    for (double[] coordinates :
        new double[][] {{Double.NaN, 0}, {0, Double.POSITIVE_INFINITY}, {91, 0}, {0, -181}}) {
      assertThatThrownBy(() -> new GeoPoint(coordinates[0], coordinates[1]))
          .isInstanceOf(IllegalArgumentException.class);
    }
  }
}
