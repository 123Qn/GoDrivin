from django.contrib import admin
from django.urls import path, include

from rezdy.views import (
    rezdy_test,
    rezdy_Booking,
    rezdy_createBooking,
    venues,
    roadtrips,
    rezdy_product_detail,
    rezdy_availability,
    RequestCheckoutSessionView,
    MarkBookingConfirmedView,
    RoutePolylineView,
    hotels_nearby,
    hotels_for_selected_tour,
    hotel_detail_view,
)
from rezdy.get_hotelbeds_hotels import get_hotelbeds_hotels
from rezdy.get_activities import get_activities, get_tour_activities
from payments.booking_status import confirmed_hotel_markers
from rezdy.databaseHotels import allHotels, hotelMapLocations, hotelDetails

from authenticator.views import (
    GoogleLogin,
    FacebookLogin,
    GoogleIdTokenLoginView,
    LogoutView,
    VerifySessionView,
)


urlpatterns = [
    path('admin/', admin.site.urls),

    path("", include("payments.urls")),

    path("rezdy-test/", rezdy_test),
    path("rezdy-Booking/", rezdy_Booking),
    path("rezdy_Create/", rezdy_createBooking),

    path('api/auth/google/', GoogleLogin.as_view()),
    path('api/auth/facebook/', FacebookLogin.as_view()),
    path("auth/google/idtoken/", GoogleIdTokenLoginView.as_view(), name="google_idtoken_login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/verify/", VerifySessionView.as_view(), name="verify_session"),

    path("get-hotelbeds-hotels/", get_hotelbeds_hotels), # to get hotel info from API into DB
    path("api/all-hotels/", allHotels),
    path("api/hotel-map-locations/", hotelMapLocations), # to get hotel info from DB for nav-map pins
    path("api/hotel-details/<int:code>/", hotelDetails), # to get hotel info for hotelDetail.tsx screen

    path("api/activities/", get_activities),
    path("api/activities/tour/", get_tour_activities),
    path("api/hotels/booking-status/", confirmed_hotel_markers),

    path("api/venues/", venues),
    path("api/hotels/nearby/", hotels_nearby),
    path("api/hotels/tour/", hotels_for_selected_tour),
    path("api/hotels/<str:hotel_code>/", hotel_detail_view),
    path("api/roadtrips/", roadtrips),
    path('api/route-polyline/', RoutePolylineView.as_view()),

    

    path("rezdy-Booking/checkout-session/", RequestCheckoutSessionView.as_view()),
    path("rezdy-Booking/mark-confirmed/", MarkBookingConfirmedView.as_view()),
    path("rezdy-Booking/<str:productCode>/", rezdy_product_detail),
    path("rezdy-Booking/<str:productCode>/availability/", rezdy_availability),
]