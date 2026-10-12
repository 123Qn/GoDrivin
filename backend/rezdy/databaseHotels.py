from django.forms.models import model_to_dict
from django.http import JsonResponse
from django.views.decorators.http import require_GET
from rezdy.utils.geoLocation import haversine
from .models import Hotel
import random


def _to_float(value):
    """Decimals would be sent as strings in JSON; send numbers instead."""
    return float(value) if value is not None else None


def _rows(related_manager, parent_field):
    """Turn a set of related objects into a list of dicts, dropping the
    foreign key back to the parent (it's already implied by the nesting)."""
    return [model_to_dict(obj, exclude=[parent_field]) for obj in related_manager.all()]


@require_GET
def allHotels(request):
    hotels = (
        Hotel.objects
        #.filter(zone_code=34)
        .filter(zone_code__in=[34]) # 34 Katoomba, 35 Leura, 36 Wentworth Falls
        .order_by("name")
        # Load all related rows in a few queries instead of several per hotel
        .prefetch_related(
            "phones",
            "facilities",
            "interest_points",
            "issues",
            "terminals",
            "images",
            "wildcards",
            "rooms__room_facilities",
            "rooms__room_stays__room_stay_facilities",
        )
    )

    result = []
    for hotel in hotels:
        hotel_data = model_to_dict(hotel)
        hotel_data["latitude"] = _to_float(hotel.latitude)
        hotel_data["longitude"] = _to_float(hotel.longitude)
        hotel_data["phones"] = _rows(hotel.phones, "hotel")
        hotel_data["interest_points"] = _rows(hotel.interest_points, "hotel")
        hotel_data["issues"] = _rows(hotel.issues, "hotel")
        hotel_data["terminals"] = _rows(hotel.terminals, "hotel")
        hotel_data["images"] = _rows(hotel.images, "hotel")
        hotel_data["wildcards"] = _rows(hotel.wildcards, "hotel")

        facilities = _rows(hotel.facilities, "hotel")
        for facility in facilities:
            facility["amount"] = _to_float(facility["amount"])
        hotel_data["facilities"] = facilities

        rooms = []
        for room in hotel.rooms.all():
            room_data = model_to_dict(room, exclude=["hotel"])
            room_data["room_facilities"] = _rows(room.room_facilities, "room")
            room_data["room_stays"] = [
                {
                    **model_to_dict(stay, exclude=["room"]),
                    "room_stay_facilities": _rows(stay.room_stay_facilities, "room_stay"),
                }
                for stay in room.room_stays.all()
            ]
            rooms.append(room_data)
        hotel_data["rooms"] = rooms

        result.append(hotel_data)

    return JsonResponse({"hotels": result})

# Returns the info needed for navigation-map pins
@require_GET
def hotelMapLocations(request):
    hotels = (
        Hotel.objects
        .filter(zone_code__in=[34])
        .values("code", "name", "latitude", "longitude")
    )

    
    result = [
        {
            "code": hotel["code"],
            "name": hotel["name"],
            "latitude": float(hotel["latitude"]),
            "longitude": float(hotel["longitude"]),
            #"price": 205.05
        }
        for hotel in hotels
        if hotel["latitude"] is not None
        and hotel["longitude"] is not None
        # Use Andy's haversine function. Radius 15 km
        # First lat/long are the hard-coded co-ords used by front-end
        and haversine(-33.7031, 150.2907, float(hotel["latitude"]), float(hotel["longitude"])) < 15
    ]
    print(len(result))
    print("---------------------------------")

    # Only return 8 hotels to avoid clutter on map
    #result = result[:8]

    for hotel in hotels:
        distance = haversine(-33.7031, 150.2907, float(hotel["latitude"]), float(hotel["longitude"]))
        print(f"{hotel["name"]}")
        print(f"Distance: {distance} km.")

    # Only return these hotels to avoid clutter:
    partialHotelList = [4,6,12,14,19,21,22]
    result = [result[i] for i in partialHotelList]

    return JsonResponse({"hotels": result})



from django.shortcuts import get_object_or_404
# For hotelDetail.tsx screen, when user clicks a hotel pin
@require_GET
def hotelDetails(request, code):
    hotel = get_object_or_404(
        Hotel.objects.prefetch_related("images"),
        code=code
    )

    hotel_data = model_to_dict(hotel)

    hotel_data["images"] = _rows(hotel.images, "hotel")

    return JsonResponse(hotel_data)