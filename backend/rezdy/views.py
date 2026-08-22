from django.shortcuts import render
from .models import Product, ProductPriceOption, ProductBookingField, ProductLocationAddress, Booking, User

# Create your views here.
import os
from rezdy.utils.geoLocation import haversine
import requests
import secrets
import string
from django.http import JsonResponse
from dj_rest_auth.registration.views import SocialLoginView
from allauth.socialaccount.providers.google.views import GoogleOAuth2Adapter
from allauth.socialaccount.providers.facebook.views import FacebookOAuth2Adapter

# Used to query all suppliers within a 25km radius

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
        "apiKey": "69f708868ddc45eaa1f9b9fad1ddeba5" # Tempkey
    }

    response = requests.get(url, headers=headers)

    if response.status_code != 200:
        return JsonResponse(response.json(), status=response.status_code)

    data = response.json()

    if "products" not in data:
        return JsonResponse({"error": "Unexpected response shape", "raw": data}, status=502)

    JSONoutputIntoDatabase(data["products"])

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

# stores the JSON/dictionary output from the API into the database
# "productJSON" argument is a list of the 100 samples from the API
def JSONoutputIntoDatabase(productsJSON):
   
    # Be careful with the variables productJSON in productsJSON, they look similar.
    # productsJSON is the 100 sample products, productJSON is just one of these.

    # Optional fields reqiire .get() instead of []



    # Product table   ----------------------------------------------------

    product_objects = []

    for productJSON in productsJSON:
        product_objects.append(
            Product(
                productType = productJSON["productType"],
                name = productJSON["name"],
                shortDescription = productJSON["shortDescription"],
                description = productJSON["description"],
                productCode = productJSON["productCode"],
                internalCode = productJSON.get("internalCode"),
                supplierId = productJSON["supplierId"],
                supplierAlias = productJSON["supplierAlias"],
                supplierName = productJSON["supplierName"],
                timezone = productJSON["timezone"],
                advertisedPrice = productJSON.get("advertisedPrice"),
                currency = productJSON["currency"],
                unitLabel = productJSON["unitLabel"],
                unitLabelPlural = productJSON["unitLabelPlural"],
                quantityRequired = productJSON["quantityRequired"],
                quantityRequiredMin = productJSON.get("quantityRequiredMin"),
                quantityRequiredMax = productJSON.get("quantityRequiredMax"),
                bookingMode = productJSON["bookingMode"],
                charter = productJSON["charter"],
                terms = productJSON.get("terms"),
                latitude = productJSON.get("latitude"),
                longitude = productJSON.get("longitude"),
                xeroAccount = productJSON.get("xeroAccount"),
                confirmMode = productJSON.get("confirmMode"),
                confirmModeMinParticipants = productJSON.get("confirmModeMinParticipants"),
                agentPaymentType = productJSON["agentPaymentType"],
                maxCommissionPercent = productJSON["maxCommissionPercent"],
                commissionIncludesExtras =productJSON["commissionIncludesExtras"],
                cancellationPolicyDays = productJSON.get("cancellationPolicyDays"),
                dateCreated = productJSON["dateCreated"],
                minimumNoticeMinutes = productJSON.get("minimumNoticeMinutes"),
                durationMinutes = productJSON.get("durationMinutes"),
                dateUpdated = productJSON.get("dateUpdated"),
                pickupId = productJSON.get("pickupId"),
                isApiBookingSupported = productJSON["isApiBookingSupported"],
                isMultiProductBookingSupported = productJSON["isMultiProductBookingSupported"]
            )
        )
    
    Product.objects.bulk_create(product_objects) # Insert into database



    # ProductPriceOption table   ----------------------------------------------------

    price_option_objects = []

    for productJSON, productObject in zip(productsJSON, product_objects):
        for priceJSON in productJSON["priceOptions"]:
            price_option_objects.append(
                ProductPriceOption(
                    product=productObject,

                    price = priceJSON["price"],
                    label = priceJSON["label"],
                    productid = priceJSON["id"],
                    seatsUsed = priceJSON["seatsUsed"],
                    productCode = priceJSON["productCode"]
                )
            )

    ProductPriceOption.objects.bulk_create(price_option_objects)

    
    # ProductBookingField table   ----------------------------------------------------
   
    booking_field_objects = []

    for productJSON, productObject in zip(productsJSON, product_objects):
        for fieldJSON in productJSON["priceOptions"]:
            booking_field_objects.append(
                ProductBookingField(
                    product=productObject,

                    label = fieldJSON["label"],
                    requiredPerParticipant = fieldJSON.get("requiredPerParticipant"),
                    requiredPerBooking = fieldJSON.get("requiredPerBooking"),
                    visiblePerParticipant = fieldJSON.get("visiblePerParticipant"),
                    visiblePerBooking = fieldJSON.get("visiblePerBooking"),
                    fieldType = fieldJSON.get("fieldType")
                )
            )

    ProductBookingField.objects.bulk_create(booking_field_objects)

    
    # ProductLocationAddress table   ----------------------------------------------------

    product_location_objects = []

    for productJSON, productObject in zip(productsJSON, product_objects):
        for locationJSON in productJSON["priceOptions"]:
            product_location_objects.append(
                ProductLocationAddress(
                    product=productObject,

                    addressLine = locationJSON.get("addressLine"),
                    postCost = locationJSON.get("postCost"),
                    city = locationJSON.get("city"),
                    state = locationJSON.get("state"),
                    countryCode = locationJSON.get("countryCode"),
                    latitude = locationJSON.get("latitude"),
                    longitude = locationJSON.get("longitude")
                )
            )

    ProductLocationAddress.objects.bulk_create(product_location_objects)

def rezdy_Booking(request):
    if request.method != "GET":
        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    products = Product.objects.all()

    results = [
        {
            "name": p.name,
            "productCode": p.productCode,
            "latitude": p.latitude,
            "longitude": p.longitude,
        }
        for p in products
    ]

    return JsonResponse( # Outputs the RESULTS mentioned above.
        {
            "count": len(results),
            "products": results
        },
        json_dumps_params={"indent": 2}
    )

# Generates a random Order_Number.

def generate_order_number():
    characters = string.ascii_uppercase + string.digits

    while True:
        order_number = ''.join(
            secrets.choice(characters)
            for _ in range(6)
        )

        if not Booking.objects.filter(orderNumber=order_number).exists():
            return order_number


def rezdy_createBooking(request):
    if request.method != "GET":  # Temporary testing
        return JsonResponse(
            {"error": "Only GET requests are allowed"},
            status=405
        )

    product = Product.objects.first()

    if product is None:
        return JsonResponse(
            {"error": "No products in database yet"},
            status=404
        )
    
    user = User.objects.first()

    if user is None:
        return JsonResponse(
        {"error": "No users in database yet"},
        status=404
    )

    order_number = generate_order_number()

    booking = Booking.objects.create(
        user=user,
        orderNumber=order_number,
        status="HELD"
    )

    return JsonResponse(
        {
            "bookingId": booking.id,
            "productCode": product.productCode,
            "orderNumber": booking.orderNumber,
            "status": "held",
        },
        status=201
    )

# Classes for Login Authentication Viewer. This is used to open third-party authenticators.
# These authenticators generate a DRF auth token (by django) to create a app session for FRONTEND.

class GoogleLogin(SocialLoginView): # Uses a JWT Login Method. 
    adapter_class = GoogleOAuth2Adapter

class FacebookLogin(SocialLoginView): # Unknown and has not been implemented yet.
    adapter_class = FacebookOAuth2Adapter
        
# Some Future implementation needed:
# - Login Verification via Authorization: Token. 
# - Re-Login Scenarios to ensure same user.




    
