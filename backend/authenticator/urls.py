from django.urls import path
from .views import (
    GoogleLogin,
    GoogleIdTokenLoginView,
    FacebookLogin,
    LogoutView,
    VerifySessionView,
)

app_name = "authenticator"

urlpatterns = [
    path("google/", GoogleLogin.as_view(), name="google_login"),
    path("google/id-token/", GoogleIdTokenLoginView.as_view(), name="google_id_token_login"),
    path("facebook/", FacebookLogin.as_view(), name="facebook_login"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("verify/", VerifySessionView.as_view(), name="verify_session"),
]