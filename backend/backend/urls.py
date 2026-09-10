"""
URL configuration for backend project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path
<<<<<<< HEAD
from rezdy.views import GoogleIdTokenLoginView, LogoutView, VerifySessionView, rezdy_test, rezdy_Booking, rezdy_createBooking, GoogleLogin, FacebookLogin #From rezdy app.
from rezdy.views import venues
=======
from rezdy.views import rezdy_test, rezdy_Booking, rezdy_createBooking, GoogleLogin, FacebookLogin #From rezdy app.
from rezdy.views import venues, roadtrips
>>>>>>> DatabaseBackend


urlpatterns = [
    path('admin/', admin.site.urls),
    path("rezdy-test/", rezdy_test),
    path("rezdy-Booking/", rezdy_Booking),
    path("rezdy_Create/", rezdy_createBooking),
    path('api/auth/google/', GoogleLogin.as_view()),
    path('api/auth/facebook/', FacebookLogin.as_view()),
    path("auth/google/idtoken/", GoogleIdTokenLoginView.as_view(), name="google_idtoken_login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/verify/", VerifySessionView.as_view(), name="verify_session"),
    path("api/venues/", venues),
    path("api/roadtrips/", roadtrips),
]
