const {
  IMatchingStrategy,
  GeoHaversineStrategy,
  TextOverlapStrategy,
  DispatchMatcher,
  hasValidCoords,
  haversineKm,
  locationsOverlap
} = require('../patterns/DispatchMatcher');

const defaultMatcher = new DispatchMatcher(new GeoHaversineStrategy());

function matchNearbyMechanics(mechanics, requestLocation, requestCoords, radiusKm = 25) {
  return defaultMatcher.match(mechanics, requestLocation, requestCoords, radiusKm);
}

module.exports = {
  IMatchingStrategy,
  GeoHaversineStrategy,
  TextOverlapStrategy,
  DispatchMatcher,
  hasValidCoords,
  haversineKm,
  locationsOverlap,
  matchNearbyMechanics
};
