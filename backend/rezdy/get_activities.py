"""Read-only proof-of-concept activities. Data comes ONLY from the local Activity table."""
import json
import math

from django.http import JsonResponse
from django.views.decorators.http import require_POST, require_GET
from django.views.decorators.csrf import csrf_exempt

from .models import Activity
from .tour_hotels import parse_points, distance_to_tour_km, TOUR_CORRIDOR_KM


def _serialize(activity):
    return {
        "id": activity.pk,
        "name": activity.name,
        "description": activity.description or "",
        "price": float(activity.price) if activity.price is not None else None,
        "currency": "AUD",  # The demo Activity table stores prices as AUD.
        "address": activity.address or "",
        "city": activity.city or "",
        "latitude": float(activity.latitude),
        "longitude": float(activity.longitude),
        "fullStars": activity.fullStars,
        "halfStars": activity.halfStars,
        "bookingAvailable": False,
        "source": "godrivin-db",
    }


@require_GET
def get_activities(request):
    """Legacy list endpoint, now excludes entries with no usable coordinates."""
    queryset = Activity.objects.filter(latitude__isnull=False, longitude__isnull=False)[:300]
    return JsonResponse([_serialize(activity) for activity in queryset], safe=False)


@csrf_exempt  # Native JSON POC endpoint; add user authorization and throttling before production.
@require_POST
def get_tour_activities(request):
    """Find DB activities in a 25-km straight-segment corridor of a selected tour.

    Mobile GPS filtering is applied locally afterward; this never contacts Rezdy.
    """
    try:
        payload = json.loads(request.body)
        points = parse_points(payload.get("points"))
    except (ValueError, TypeError, AttributeError) as exc:
        return JsonResponse({"error": str(exc) or "Invalid request"}, status=400)

    lats = [point[0] for point in points]
    lngs = [point[1] for point in points]
    pad_lat = TOUR_CORRIDOR_KM / 110.5
    cosine = max(0.1, min(abs(math.cos(math.radians(lat))) for lat in lats))
    pad_lng = TOUR_CORRIDOR_KM / (110.5 * cosine)
    candidates = Activity.objects.filter(
        latitude__isnull=False, longitude__isnull=False,
        latitude__gte=min(lats) - pad_lat,
        latitude__lte=max(lats) + pad_lat,
        longitude__gte=min(lngs) - pad_lng,
        longitude__lte=max(lngs) + pad_lng,
    )
    nearby = []
    for activity in candidates.iterator():
        lat, lng = float(activity.latitude), float(activity.longitude)
        distance = distance_to_tour_km(lat, lng, points)
        if distance <= TOUR_CORRIDOR_KM:
            nearby.append((distance, activity))
    nearby.sort(key=lambda item: (item[0], item[1].pk))
    return JsonResponse({
        "activities": [_serialize(activity) for _, activity in nearby[:150]],
        "source": "godrivin-db",
        "bookingAvailable": False,
    })
