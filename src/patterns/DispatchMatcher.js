function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function hasValidCoords(coords) {
  return (
    coords &&
    typeof coords.lat === 'number' &&
    typeof coords.lng === 'number' &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng)
  );
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function tokenizeLocation(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function locationsOverlap(locA, locB) {
  const tokensA = tokenizeLocation(locA);
  const tokensB = tokenizeLocation(locB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  const setB = new Set(tokensB);
  return tokensA.some((t) => setB.has(t));
}

function finalizeMatches(scored) {
  const matched = scored.filter((item) => item.isNearbyMatch);
  if (matched.length === 0) {
    return { scope: 'none', matches: [] };
  }

  matched.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    if (a.textMatched !== b.textMatched) return a.textMatched ? -1 : 1;
    return (b.mechanic.averageRating || 0) - (a.mechanic.averageRating || 0);
  });

  return { scope: 'nearby', matches: matched };
}

/**
 * Behavioral Pattern (Strategy): Matching strategy interface.
 */
class IMatchingStrategy {
  // eslint-disable-next-line no-unused-vars
  match(mechanics, requestContext) {
    throw new Error('IMatchingStrategy.match() must be implemented.');
  }
}

/**
 * Concrete Strategy ranking mechanics using Haversine GPS distance when both coordinates exist,
 * or text overlap fallback when GPS coordinates are absent on either side.
 */
class GeoHaversineStrategy extends IMatchingStrategy {
  match(mechanics, { requestLocation = '', requestCoords = null, radiusKm = 25 } = {}) {
    const reqHasCoords = hasValidCoords(requestCoords);
    const effectiveRadius = Number(radiusKm) > 0 ? Number(radiusKm) : 25;

    const scored = mechanics.map((m) => {
      const mechHasCoords = hasValidCoords(m.coordinates);
      let distanceKm = null;
      if (reqHasCoords && mechHasCoords) {
        distanceKm = haversineKm(
          requestCoords.lat,
          requestCoords.lng,
          m.coordinates.lat,
          m.coordinates.lng
        );
      }
      const textMatched = locationsOverlap(requestLocation, m.location);
      const withinRadius = distanceKm !== null && distanceKm <= effectiveRadius;
      const isNearbyMatch =
        reqHasCoords && mechHasCoords ? withinRadius : textMatched;
      return {
        mechanic: m,
        distanceKm,
        textMatched,
        withinRadius,
        isNearbyMatch
      };
    });

    return finalizeMatches(scored);
  }
}

/**
 * Concrete Strategy matching mechanics strictly by area/city token overlap and rating.
 */
class TextOverlapStrategy extends IMatchingStrategy {
  match(mechanics, { requestLocation = '' } = {}) {
    const scored = mechanics.map((m) => {
      const textMatched = locationsOverlap(requestLocation, m.location);
      return {
        mechanic: m,
        distanceKm: null,
        textMatched,
        withinRadius: false,
        isNearbyMatch: textMatched
      };
    });

    return finalizeMatches(scored);
  }
}

/**
 * Delegator / Strategy Context encapsulating mechanic dispatch matching.
 */
class DispatchMatcher {
  #strategy;

  constructor(strategy = new GeoHaversineStrategy()) {
    this.setStrategy(strategy);
  }

  setStrategy(strategy) {
    if (!strategy || typeof strategy.match !== 'function') {
      throw new TypeError('Strategy must implement match(mechanics, requestContext).');
    }
    this.#strategy = strategy;
  }

  getStrategy() {
    return this.#strategy;
  }

  match(mechanics, requestLocation, requestCoords, radiusKm = 25) {
    return this.#strategy.match(Array.isArray(mechanics) ? mechanics : [], {
      requestLocation,
      requestCoords,
      radiusKm
    });
  }
}

module.exports = {
  IMatchingStrategy,
  GeoHaversineStrategy,
  TextOverlapStrategy,
  DispatchMatcher,
  hasValidCoords,
  haversineKm,
  locationsOverlap
};
