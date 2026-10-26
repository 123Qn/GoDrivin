from unittest.mock import patch

from django.test import TestCase, SimpleTestCase, override_settings
from django.test import SimpleTestCase, override_settings

from .tour_hotels import coordinate, distance_to_tour_km, hotels_for_tour, parse_points


class TourHotelSelectionTests(SimpleTestCase):
    def test_rejects_invalid_coordinates(self):
        for latitude, longitude in [('nan', '150'), (91, 150), (-34, 181)]:
            with self.assertRaises(ValueError):
                coordinate(latitude, longitude)

    def test_tour_corridor_checks_segments_not_just_endpoints(self):
        tour = [(-33.70, 150.29), (-33.80, 150.29)]
        self.assertLess(distance_to_tour_km(-33.75, 150.29, tour), .01)
        self.assertGreater(distance_to_tour_km(-33.75, 150.60, tour), 25)

    def test_points_must_be_valid(self):
        with self.assertRaises(ValueError):
            parse_points([])
        with self.assertRaises(ValueError):
            parse_points([{'latitude': 91, 'longitude': 150}])

    @override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
    @patch('rezdy.tour_hotels.hotelbeds.configured', return_value=False)
    @patch('rezdy.tour_hotels._candidates')
    def test_no_credentials_returns_content_without_fake_price(self, candidate_loader, configured):
        candidate_loader.return_value = [{
            'code': '1234', 'name': 'Cached hotel',
            'latitude': -33.71, 'longitude': 150.29,
            'price': None, 'rateKey': None, 'source': 'hotelbeds-content',
            'checkIn': None, 'checkOut': None,
        }]
        response = hotels_for_tour([(-33.70, 150.29)])
        self.assertEqual(response['tourHotelCount'], 1)
        self.assertIsNone(response['hotels'][0]['price'])
        self.assertFalse(response['hotels'][0].get('availabilityConfirmed', False))


class DatabaseActivityEndpointTests(TestCase):
    """POC activities are local database rows, independent of external inventory APIs."""

    @classmethod
    def setUpTestData(cls):
        from .models import Activity
        cls.near = Activity.objects.create(
            name='POC Cycling', latitude=-33.728632, longitude=150.386605,
            price='52.00', description='Database example',
        )
        Activity.objects.create(name='Distant activity', latitude=-37.81, longitude=144.96, price='70')
        Activity.objects.create(name='No GPS activity', latitude=None, longitude=None)

    def test_selected_tour_uses_database_and_filters_by_route_distance(self):
        import json
        response = self.client.post(
            '/api/activities/tour/',
            data=json.dumps({'points': [
                {'latitude': -33.72, 'longitude': 150.38},
                {'latitude': -33.74, 'longitude': 150.40},
            ]}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload['source'], 'godrivin-db')
        matching = [item for item in payload['activities'] if item['name'] == 'POC Cycling']
        self.assertEqual(len(matching), 1)
        self.assertNotIn('Distant activity', [item['name'] for item in payload['activities']])
        self.assertNotIn('No GPS activity', [item['name'] for item in payload['activities']])
        self.assertIs(matching[0]['bookingAvailable'], False)
        self.assertEqual(matching[0]['price'], 52.0)

    def test_rejects_invalid_tour_points(self):
        import json
        response = self.client.post(
            '/api/activities/tour/',
            data=json.dumps({'points': [{'latitude': 95, 'longitude': 150.3}]}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
