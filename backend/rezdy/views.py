from django.shortcuts import render

# Create your views here.
import os
from rezdy.utils.geoLocation import haversine
import requests
from django.http import JsonResponse

def rezdy_test(request):
    if request.method != "GET":
        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    url = "https://api.rezdy-staging.com/v1/products/marketplace"

    headers = {
        #"apiKey": os.environ["REZDY_API_KEY"]
        "apiKey": "69f708868ddc45eaa1f9b9fad1ddeba5" #Tempkey
    }

    response = requests.get(url, headers=headers)

    if response.status_code != 200:
        return JsonResponse(
            response.json(),
            status=response.status_code
        )

    data = response.json()

    tempLat = -33.8688 #Example Latitude
    tempLng = 151.2093 #Example Longitude

    results = []

    for product in data.get("products", []):
        product_lat = product.get("latitude")
        product_lng = product.get("longitude")

        if product_lat is None or product_lng is None:
            continue  # skip products with no Latitude/Longitude data

        distance = round(
            haversine(tempLat, tempLng, product_lat, product_lng), 2
        )

        if distance <= 25: # We will change this later for a adjustable distance based on traffic.
            results.append({
                "name": product.get("name"),
                "productCode": product.get("productCode"),
                "Latitude": product_lat,
                "longitude": product_lng,
                "distance_km": distance
            })

    # Sort closest first
    results.sort(key=lambda p: p["distance_km"])

    return JsonResponse(
        {
            "Testing_Location_Point": {"lat": tempLat, "lng": tempLng}, #THIS IS THE STARTING POINT USED FOR COMPARISON.
            "count": len(results),
            "products": results
        },
        status=response.status_code,
        json_dumps_params={"indent": 2}
    )