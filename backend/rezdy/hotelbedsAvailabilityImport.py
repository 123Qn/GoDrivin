from decimal import Decimal

from django.db import transaction
from django.utils.dateparse import parse_date, parse_datetime

from rezdy.models.hotelbedsHotels import Hotel, Room
from rezdy.models.hotelbedsAvailability import (
    HotelAvailability,
    AvailableRoom,
    Rate,
    RateCancellationPolicy,
    RateTax,
    RateOffer,
)



def to_decimal(value):
    """The API sends money values as strings (e.g. "294.37"). None stays None."""
    if value is None or value == "":
        return None
    return Decimal(str(value))


def to_coordinate(value):
    """Round lat/long to the 6 decimal places the Hotel model allows."""
    d = to_decimal(value)
    return d.quantize(Decimal("0.000001")) if d is not None else None


@transaction.atomic
def save_availability(data):
    """
    Save a full hotelbeds availability response (data = response.json()).
    Returns a list of the HotelAvailability objects created.

    Wrapped in a transaction, so if anything fails nothing is half-saved.
    """
    results = data.get("hotels", {})
    hotel_list = results.get("hotels", [])  # key may be missing if total == 0
    if not hotel_list:
        return []

    check_in = parse_date(results["checkIn"])
    check_out = parse_date(results["checkOut"])

    return [save_hotel_availability(h, check_in, check_out) for h in hotel_list]


def save_hotel_availability(h, check_in, check_out):
    """Save one entry of data["hotels"]["hotels"]."""

    # 1. Find the Hotel, or create a basic one if its content hasn't been imported yet
    hotel, created = Hotel.objects.get_or_create(
        code=h["code"],
        defaults={
            "name": h.get("name", ""),
            "category_code": h.get("categoryCode", ""),
            "destination_code": h.get("destinationCode", ""),
            "zone_code": h.get("zoneCode"),
            "latitude": to_coordinate(h.get("latitude")),
            "longitude": to_coordinate(h.get("longitude")),
        },
    )



    # 2. The availability result itself
    availability = HotelAvailability.objects.create(
        hotel=hotel,
        check_in=check_in,
        check_out=check_out,
        min_rate=to_decimal(h.get("minRate")),
        max_rate=to_decimal(h.get("maxRate")),
        currency=h.get("currency", ""),
    )

    # 3. Rooms
    for room_json in h.get("rooms", []):
        room = AvailableRoom.objects.create(
            availability=availability,
            # Link to static room content if we have it (None otherwise)
            room=Room.objects.filter(hotel=hotel, room_code=room_json["code"]).first(),
            room_code=room_json["code"],
            name=room_json.get("name", ""),
        )

        # 4. Rates for this room
        for r in room_json.get("rates", []):
            save_rate(room, r)

    return availability


def save_rate(room, r):
    """Save one rate and its cancellation policies, taxes and offers."""
    taxes_json = r.get("taxes", {})  # wrapper object: {"taxes": [...], "allIncluded": ..., ...}

    rate = Rate.objects.create(
        available_room=room,
        rate_key=r["rateKey"],
        rate_class=r.get("rateClass", ""),
        rate_type=r.get("rateType", ""),
        net=to_decimal(r["net"]),
        discount=to_decimal(r.get("discount")),
        discount_pct=to_decimal(r.get("discountPCT")),
        selling_rate=to_decimal(r.get("sellingRate")),
        allotment=r.get("allotment"),
        rate_comments_id=r.get("rateCommentsId", ""),
        payment_type=r.get("paymentType", ""),
        packaging=r.get("packaging"),
        board_code=r.get("boardCode", ""),
        board_name=r.get("boardName", ""),
        rooms=r.get("rooms", 1),
        adults=r.get("adults", 0),
        children=r.get("children", 0),
        taxes_all_included=taxes_json.get("allIncluded"),
        tax_scheme=taxes_json.get("taxScheme", ""),
    )

    # bulk_create saves each list in a single query
    RateCancellationPolicy.objects.bulk_create([
        RateCancellationPolicy(
            rate=rate,
            amount=to_decimal(p["amount"]),
            from_date=parse_datetime(p["from"]),  # keeps the +02:00 offset
        )
        for p in r.get("cancellationPolicies", [])
    ])

    RateTax.objects.bulk_create([
        RateTax(
            rate=rate,
            tax_type=t.get("type", ""),
            sub_type=t.get("subType", ""),
            included=t.get("included", False),
            amount=to_decimal(t.get("amount")),
            percent=to_decimal(t.get("percent")),
            currency=t.get("currency", ""),
            client_amount=to_decimal(t.get("clientAmount")),
            client_currency=t.get("clientCurrency", ""),
        )
        for t in taxes_json.get("taxes", [])
    ])

    RateOffer.objects.bulk_create([
        RateOffer(
            rate=rate,
            code=o.get("code", ""),
            name=o.get("name", ""),
            amount=to_decimal(o["amount"]),
        )
        for o in r.get("offers", [])
    ])

    return rate