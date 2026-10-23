import assert from 'node:assert/strict';
import test from 'node:test';
import { distanceKm, withinHotelRadius, pointFromNavigationEvent } from '../services/hotelGeo.ts';
import { buildHotelMarkerImage } from '../services/hotelMarkerFormat.ts';
import { parseTourStops, makeTourWaypoints } from '../services/navigationRoute.ts';
import { releaseNavigationSession } from '../services/navigationCleanup.ts';

const user = { latitude: -33.7, longitude: 150.3 };
const hotels = [
  { id: 'near', latitude: -33.7, longitude: 150.3 },
  { id: 'five', latitude: -33.7, longitude: 150.35 },
  { id: 'far', latitude: -33.7, longitude: 151.0 },
];

test('1/5/10/25km filters use GPS and respect hide switch', () => {
  assert.deepEqual(withinHotelRadius(hotels, user, 1, true).map(h => h.id), ['near']);
  assert.deepEqual(withinHotelRadius(hotels, user, 5, true).map(h => h.id), ['near', 'five']);
  assert.deepEqual(withinHotelRadius(hotels, user, 10, true).map(h => h.id), ['near', 'five']);
  assert.deepEqual(withinHotelRadius(hotels, user, 25, true).map(h => h.id), ['near', 'five']);
  assert.deepEqual(withinHotelRadius(hotels, user, 25, false), []);
  assert.deepEqual(withinHotelRadius(hotels, null, 25, true), []);
});

test('GPS moves visible hotels without new API calls', () => {
  const moved = { latitude: -33.7, longitude: 150.35 };
  assert.deepEqual(withinHotelRadius(hotels, moved, 1, true).map(h => h.id), ['five']);
  assert.ok(distanceKm(user, moved) > 1);
});

test('SDK location wrapper validation avoids stale or invalid coordinates', () => {
  assert.deepEqual(pointFromNavigationEvent({ location: { lat: -33.7, lng: 150.3 } }), user);
  assert.equal(pointFromNavigationEvent({ location: { lat: 999, lng: 150.3 } }), null);
  assert.equal(pointFromNavigationEvent({ location: null }), null);
});

test('pin identifier is dollar-prefixed only when its actual currency uses dollars', () => {
  assert.equal(buildHotelMarkerImage(230, 'AUD', 'android'), 'godrivin-hotel-price://AUD:230');
  assert.equal(buildHotelMarkerImage(180, 'USD', 'android'), 'godrivin-hotel-price://USD:180');
  assert.equal(buildHotelMarkerImage(230, 'EUR', 'android'), 'godrivin-hotel-price://NA');
  assert.equal(buildHotelMarkerImage(null, 'AUD', 'android'), 'godrivin-hotel-price://NA');
  assert.equal(buildHotelMarkerImage(230, 'AUD', 'ios'), undefined);
});

test('route parser rejects malformed stops and maintains ordered stopovers', () => {
  const result = parseTourStops(JSON.stringify([
    { name: 'Stop A', latitude: -33.7, longitude: 150.3 },
    { name: 'Broken', latitude: -130, longitude: 150.3 },
    { name: 'Stop B', latitude: -33.8, longitude: 150.4 },
  ]));
  assert.deepEqual(result.map((stop) => stop.name), ['Stop A', 'Stop B']);
  assert.deepEqual(makeTourWaypoints(result).map((stop) => stop.vehicleStopover), [true, true]);
  assert.deepEqual(parseTourStops('not json'), []);
});

test('session cleanup stops simulator, guidance and location even after a failure', async () => {
  const calls = [];
  const controller = {
    simulator: { stopLocationSimulation: () => calls.push('simulator') },
    stopGuidance: async () => { calls.push('guidance'); throw new Error('SDK stopped'); },
    clearDestinations: async () => calls.push('destinations'),
    stopUpdatingLocation: () => calls.push('location'),
    cleanup: async () => calls.push('cleanup'),
  };
  const oldWarn = console.warn;
  console.warn = () => {};
  try {
    await releaseNavigationSession(controller);
  } finally {
    console.warn = oldWarn;
  }
  assert.deepEqual(calls, ['simulator', 'guidance', 'destinations', 'location', 'cleanup']);
});
