from django.shortcuts import render
from .models import Product, ProductPriceOption, ProductBookingField, ProductImage, ProductLocationAddress, Booking, User
from .models import ParticipatingVenue, RoadTrip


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
from rest_framework.permissions import AllowAny

# Used to define the GoogleIdTokenLoginView and FacebookLoginView for authentication.
from allauth.socialaccount.providers.oauth2.client import OAuth2Error
from allauth.socialaccount.models import SocialToken
from allauth.socialaccount.helpers import complete_social_login
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import serializers
from rest_framework.authtoken.models import Token
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests
# Used to verify the Google ID token and extract user information.
from rest_framework.authentication import TokenAuthentication
from rest_framework.permissions import IsAuthenticated

from datetime import datetime
from django.utils import timezone
from allauth.socialaccount.models import SocialAccount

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

    
    # from database
    products = Product.objects.exclude(
        latitude__isnull=True
    ).exclude(
        longitude__isnull=True
    )

    for product in products:
        product_lat = float(product.latitude)
        product_lng = float(product.longitude)

        distance = round(
            haversine(tempLat, tempLng, product_lat, product_lng), 2
        )

        if distance <= 25: # We will change this later for a adjustable distance based on traffic.
            image = product.booking_images.first()

            results.append({
                "name": product.name,
                "productCode": product.productCode,
                "shortDescription": product.shortDescription,
                "itemUrl": image.itemUrl if image else None,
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


    for productJSON in productsJSON:    

        # Product table   ----------------------------------------------------

        product, created = Product.objects.update_or_create(
            productCode = productJSON["productCode"],
            
            defaults = {
                "productType": productJSON["productType"],
                "name": productJSON["name"],
                "shortDescription": productJSON["shortDescription"],
                "description": productJSON["description"],
                "internalCode": productJSON.get("internalCode"),
                "supplierId": productJSON["supplierId"],
                "supplierAlias": productJSON["supplierAlias"],
                "supplierName": productJSON["supplierName"],
                "timezone": productJSON["timezone"],
                "advertisedPrice": productJSON.get("advertisedPrice"),
                "currency": productJSON["currency"],
                "unitLabel": productJSON["unitLabel"],
                "unitLabelPlural": productJSON["unitLabelPlural"],
                "quantityRequired": productJSON["quantityRequired"],
                "quantityRequiredMin": productJSON.get("quantityRequiredMin"),
                "quantityRequiredMax": productJSON.get("quantityRequiredMax"),
                "bookingMode": productJSON["bookingMode"],
                "charter": productJSON["charter"],
                "terms": productJSON.get("terms"),
                "latitude": productJSON.get("latitude"),
                "longitude": productJSON.get("longitude"),
                "xeroAccount": productJSON.get("xeroAccount"),
                "confirmMode": productJSON.get("confirmMode"),
                "confirmModeMinParticipants": productJSON.get("confirmModeMinParticipants"),
                "agentPaymentType": productJSON["agentPaymentType"],
                "maxCommissionPercent": productJSON["maxCommissionPercent"],
                "commissionIncludesExtras": productJSON["commissionIncludesExtras"],
                "cancellationPolicyDays": productJSON.get("cancellationPolicyDays"),
                "dateCreated": productJSON["dateCreated"],
                "minimumNoticeMinutes": productJSON.get("minimumNoticeMinutes"),
                "durationMinutes": productJSON.get("durationMinutes"),
                "dateUpdated": productJSON.get("dateUpdated"),
                "pickupId": productJSON.get("pickupId"),
                "isApiBookingSupported": productJSON["isApiBookingSupported"],
                "isMultiProductBookingSupported": productJSON["isMultiProductBookingSupported"]
            }
        )
        

        # ProductPriceOption table   ----------------------------------------------------

        for price_data in productJSON.get("priceOptions", []):
            ProductPriceOption.objects.update_or_create(
                product=product,
                label=price_data["label"],

                defaults={
                    "price": price_data["price"],
                    "productid": price_data["id"],
                    "seatsUsed": price_data["seatsUsed"],
                    "productCode": price_data["productCode"]
                }
            )


        # ProductBookingField table ----------------------------------------------------
   
        for field_data in productJSON.get("bookingFields", []):
            ProductBookingField.objects.update_or_create(
                product=product,
                label = field_data["label"],

                defaults={
                    "requiredPerParticipant": field_data.get("requiredPerParticipant"),
                    "requiredPerBooking": field_data.get("requiredPerBooking"),
                    "visiblePerParticipant": field_data.get("visiblePerParticipant"),
                    "visiblePerBooking": field_data.get("visiblePerBooking"),
                    "fieldType": field_data.get("fieldType")  
                }
            )
        

        # ProductImage table ----------------------------------------------------
   
        for image_data in productJSON.get("images", []):
            ProductImage.objects.update_or_create(
                product=product,
                imageid=image_data["id"],

                defaults={
                    "itemUrl": image_data.get("itemUrl"),
                    "thumbnailUrl": image_data.get("thumbnailUrl"),
                    "mediumSizeUrl": image_data.get("mediumSizeUrl"),
                    "largeSizeUrl": image_data.get("largeSizeUrl")
                }
            )

        # ProductLocationAddress table  ----------------------------------------------------

        location_data = productJSON.get("locationAddress")

        if location_data:
            ProductLocationAddress.objects.update_or_create(
                product=product,
                defaults={
                    "addressLine": location_data.get("addressLine"),
                    "postCost": location_data.get("postCost"),
                    "city": location_data.get("city"),
                    "state": location_data.get("state"),
                    "countryCode": location_data.get("countryCode"),
                    "latitude": location_data.get("latitude"),
                    "longitude": location_data.get("longitude"),
                }
            )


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

# Classes for Login Authentication Viewer
class GoogleIdTokenAdapter(GoogleOAuth2Adapter):
    def complete_login(self, request, app, token, **kwargs):
        response = kwargs.get("response") or {}
        raw_id_token = response.get("id_token")

        if not raw_id_token:
            raise OAuth2Error("id_token missing from response payload")

        try:
            idinfo = google_id_token.verify_oauth2_token(
                raw_id_token,
                google_requests.Request(),
                audience=None,
            )
        except ValueError as e:
            raise OAuth2Error(f"Invalid id_token: {e}")

        allowed_audiences = {app.client_id}
        if idinfo.get("aud") not in allowed_audiences:
            raise OAuth2Error("Invalid audience in id_token")

        if idinfo.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
            raise OAuth2Error("Invalid issuer in id_token")

        if not idinfo.get("email_verified"):
            raise OAuth2Error("Email not verified by Google")

        login = self.get_provider().sociallogin_from_response(request, idinfo)
        return login
# serializer for Google ID token login
class GoogleIdTokenLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(required=True)

    def validate(self, attrs):
        request = self.context.get("request")
        adapter_class = self.context.get("adapter_class")
        adapter = adapter_class(request)
        app = adapter.get_provider().app

        token = SocialToken(app=app)

        login = adapter.complete_login(
            request,
            app,
            token,
            response={"id_token": attrs["id_token"]},
        )
        login.token = token
        attrs["login"] = login
        return attrs
# social login view for Google and Facebook
class GoogleLogin(SocialLoginView):
    adapter_class = GoogleOAuth2Adapter
    authentication_classes = []      # off SessionAuthentication no CSRF
    permission_classes = [AllowAny]  # login endpoint, no authentication required

class GoogleIdTokenLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = GoogleIdTokenLoginSerializer(
            data=request.data,
            context={"request": request, "adapter_class": GoogleIdTokenAdapter},
        )

        try:
            serializer.is_valid(raise_exception=True)
        except OAuth2Error as e:
            return Response({"error": str(e)}, status=401)

        login = serializer.validated_data["login"]

        try:
            complete_social_login(request, login)
        except OAuth2Error as e:
            return Response({"error": str(e)}, status=401)

        user = login.user
        drf_token, _ = Token.objects.get_or_create(user=user)

        return Response(
            {
                "key": drf_token.key,
                "user": {
                    "email": user.email,
                    "username": user.username,
                },
            },
            status=200,
        )
class FacebookLogin(SocialLoginView):
    adapter_class = FacebookOAuth2Adapter
    authentication_classes = []
    permission_classes = [AllowAny]
# Logout view for token-based authentication
class LogoutView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            request.user.auth_token.delete()
        except (AttributeError, Token.DoesNotExist):
            pass
        return Response({"detail": "Logged out"}, status=200)
#verify session token for authenticated users
class VerifySessionView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "valid": True,
                "user": {
                    "email": request.user.email,
                    "username": request.user.username,
                },
            },
            status=200,
        )
# return all the venues in the ParticipatingVenue table as JSON
def venues(request):
    venues = ParticipatingVenue.objects.all()

    data = [
        {
            # "id": venue.id,
            "name": venue.name,
            "address": venue.address,
            "phone": venue.phone,
            "latitude": float(venue.latitude),
            "longitude": float(venue.longitude),
            "originalPrice": float(venue.originalPrice),
            "specialPrice": float(venue.specialPrice),
        }
        for venue in venues
    ]

    return JsonResponse(data, safe=False)


# return all the venues in the ParticipatingVenue table as JSON
def roadtrips(request):
    roadtrips = RoadTrip.objects.all()

    data = [
        {
            "name": roadtrip.name,
            "region": roadtrip.region,
            "description": roadtrip.description,
            "pointsOfInterest": [
                {
                    "name": poi.name,
                    "description": poi.description,
                    "latitude": float(poi.latitude),
                    "longitude": float(poi.longitude),
                }
                for poi in roadtrip.roadtrip_POIs.all()
            ],
        }
        for roadtrip in roadtrips
    ]

    return JsonResponse(data, safe=False)

#rezdy booking FE flow
REZDY_API_KEY = "69f708868ddc45eaa1f9b9fad1ddeba5"
REZDY_BASE_URL = "https://api.rezdy-staging.com/v1"


def get_rezdy_user(auth_user):
    social_account = SocialAccount.objects.filter(user=auth_user).first()
    if social_account is None:
        return None

    rezdy_user, _ = User.objects.get_or_create(
        providerUserID=social_account.uid,
        defaults={"provider": social_account.provider},
    )
    return rezdy_user


def rezdy_product_detail(request, productCode):
    try:
        product = Product.objects.get(productCode=productCode)
    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found"}, status=404)

    image = product.booking_images.first()
    location = product.location_addresses.first()

    return JsonResponse({
        "name": product.name,
        "productCode": product.productCode,
        "shortDescription": product.shortDescription,
        "description": product.description,
        "durationMinutes": product.durationMinutes,
        "itemUrl": image.itemUrl if image else None,
        "address": location.addressLine if location else None,
        "priceOptions": [
            {"id": po.productid, "label": po.label, "price": str(po.price)}
            for po in product.price_options.all()
        ],
    })


def rezdy_availability(request, productCode):
    date_str = request.GET.get("date")
    if not date_str:
        return JsonResponse({"error": "Missing 'date' query param"}, status=400)

    try:
        datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError:
        return JsonResponse({"error": "Invalid date format, use YYYY-MM-DD"}, status=400)

    response = requests.get(
        f"{REZDY_BASE_URL}/availability",
        headers={"apiKey": REZDY_API_KEY},
        params={
            "productCode": productCode,
            "startTimeLocal": f"{date_str} 00:00:00",
            "endTimeLocal": f"{date_str} 23:59:59",
            "limit": 100,
        },
    )

    if response.status_code != 200:
        return JsonResponse(response.json(), status=response.status_code)

    sessions = response.json().get("sessions", [])

    return JsonResponse({
        "sessions": [
            {
                "id": s["id"],
                "startTimeLocal": s["startTimeLocal"],
                "endTimeLocal": s["endTimeLocal"],
                "seatsAvailable": s.get("seatsAvailable", 0),
            }
            for s in sessions
        ]
    })


class RequestCheckoutSessionView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        productCode = request.data.get("productCode")
        if not productCode:
            return Response({"error": "productCode is required"}, status=400)

        try:
            product = Product.objects.get(productCode=productCode)
        except Product.DoesNotExist:
            return Response({"error": "Product not found"}, status=404)

        rezdy_user = get_rezdy_user(request.user)
        if rezdy_user is None:
            return Response({"error": "No linked social account"}, status=400)

        order_number = generate_order_number()
        booking = Booking.objects.create(
            user=rezdy_user, orderNumber=order_number, status="PENDING_CHECKOUT"
        )

        return Response({
            "orderNumber": order_number,
            "bookingId": booking.id,
            "checkoutUrl": f"https://{product.supplierAlias}.rezdy-staging.com/view/{productCode}",
        }, status=201)


class MarkBookingConfirmedView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        order_number = request.data.get("orderNumber")
        if not order_number:
            return Response({"error": "orderNumber is required"}, status=400)

        rezdy_user = get_rezdy_user(request.user)
        if rezdy_user is None:
            return Response({"error": "No linked social account"}, status=400)

        try:
            booking = Booking.objects.get(orderNumber=order_number, user=rezdy_user)
        except Booking.DoesNotExist:
            return Response({"error": "Booking not found"}, status=404)

        booking.status = "CONFIRMED"
        booking.dateConfirmed = timezone.now()
        booking.save()

        return Response({"ok": True}, status=200)