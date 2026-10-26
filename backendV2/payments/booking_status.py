"""Read-only, narrowly scoped confirmation lookup for the current device's bookings.

A Stripe checkout session ID is a high-entropy bearer capability. The app keeps it
in SecureStore and submits it over HTTPS. Never accept unverified order numbers
or a success-page status flag as proof of a booking.
"""
import json
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .models import HotelBooking


@csrf_exempt
@require_POST
def confirmed_hotel_markers(request):
    try:
        payload = json.loads(request.body)
        sessions = payload.get('sessionIds')
    except (ValueError, TypeError, AttributeError):
        return JsonResponse({'error': 'Invalid JSON'}, status=400)
    if not isinstance(sessions, list) or len(sessions) > 20 or any(
        not isinstance(s, str) or not s.startswith('cs_') or len(s) > 255
        for s in sessions
    ):
        return JsonResponse({'error': 'Provide up to 20 valid checkout session IDs'}, status=400)

    confirmed = HotelBooking.objects.filter(
        stripe_session_id__in=set(sessions),
        status='CONFIRMED',
    ).exclude(hotelbeds_reference='').values('hotel_code', 'hotelbeds_reference')
    # Explicitly confirmed demonstration bookings can be coloured in the POC,
    # but never described as real Hotelbeds reservations.
    return JsonResponse({
        'hotels': [
            {'code': b['hotel_code'], 'demo': b['hotelbeds_reference'].startswith('DEMO-')}
            for b in confirmed
        ]
    })
