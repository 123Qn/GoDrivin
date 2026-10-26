"""Booking pin colours reflect persisted CONFIRMED server status, not UI flags."""
import json
from decimal import Decimal
from django.test import TestCase
from .models import HotelBooking


class BookedMarkerStatusTests(TestCase):
    def make_booking(self, status, reference, session_id):
        return HotelBooking.objects.create(
            order_number='H' + session_id[-6:].upper(),
            status=status,
            hotel_code='9876', hotel_name='Demo Hotel',
            price=Decimal('230.00'),
            guest_first_name='Demo', guest_last_name='Visitor',
            guest_email='demo@example.com',
            stripe_session_id=session_id,
            hotelbeds_reference=reference,
        )

    def test_only_confirmed_session_colours_hotel(self):
        self.make_booking('CONFIRMED', 'DEMO-ABC', 'cs_test_good123')
        self.make_booking('PENDING_PAYMENT', '', 'cs_test_pending123')
        response = self.client.post(
            '/api/hotels/booking-status/',
            data=json.dumps({'sessionIds': ['cs_test_good123', 'cs_test_pending123']}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['hotels'], [{'code': '9876', 'demo': True}])

    def test_missing_checkout_capability_cannot_retrieve_status(self):
        self.make_booking('CONFIRMED', '123-456', 'cs_test_private123')
        response = self.client.post(
            '/api/hotels/booking-status/',
            data=json.dumps({'sessionIds': ['cs_test_unknown123']}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['hotels'], [])

    def test_rejects_invalid_session_ids(self):
        response = self.client.post('/api/hotels/booking-status/',
            data=json.dumps({'sessionIds': ['not-a-stripe-session']}),
            content_type='application/json')
        self.assertEqual(response.status_code, 400)
