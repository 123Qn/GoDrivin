#
#
# THIS FILE NEEDS TO BE MOVED 

from rezdy.models import (
    Hotel, 
    HotelPhone, 
    HotelFacility, 
    HotelInterestPoint, 
    HotelIssue, 
    HotelTerminal,
    HotelImage,
    Room,
    RoomFacility,
    RoomStay,
    RoomStayFacility,
    HotelWildcard
)

from .hotel_import import save_hotels

import os
from  rezdy.utils.secretGen import generate_signature
import requests
import secrets
from django.http import JsonResponse
from rest_framework.views import APIView
from rest_framework.response import Response


def get_hotelbeds_hotels(request):
    if request.method != "GET":
        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    url = "https://api.test.hotelbeds.com/hotel-content-api/1.0/hotels"

    api_key = os.environ["HOTELBEDS_API_KEY"]
    secret = os.environ["HOTELBEDS_SECRET"]

    headers = {
        "Api-Key": api_key, 
        "X-Signature": generate_signature(api_key, secret),
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
    }

    params = {
        "fields": "all",
        "language": "ENG",
        "from": 1,
        "to": 1000,
        "destinationCode": "SYD",
    }

    response = requests.get(
        url,
        headers=headers,
        params=params
    )

    if response.status_code != 200:
        try:
            return JsonResponse(response.json(), status=response.status_code)
        except ValueError:
            return JsonResponse(
                {
                    "error": response.text
                },
                status=response.status_code
            )

    data = response.json()

    # Store hotel data in database
    count = save_hotels(data)
    print(f"{count} new hotels were stored in the database.")


    return JsonResponse(
        data,
        status=response.status_code,
        json_dumps_params={"indent": 2}
    )

