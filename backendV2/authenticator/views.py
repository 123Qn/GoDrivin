from dj_rest_auth.registration.views import SocialLoginView
from allauth.socialaccount.providers.google.views import GoogleOAuth2Adapter
from allauth.socialaccount.providers.facebook.views import FacebookOAuth2Adapter
from allauth.socialaccount.providers.oauth2.client import OAuth2Error
from allauth.socialaccount.models import SocialToken
from allauth.socialaccount.helpers import complete_social_login

from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import serializers
from rest_framework.authtoken.models import Token
from rest_framework.authentication import TokenAuthentication

from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests
from .recaptcha import verify_recaptcha


# ---------------------------------------------------------------------------
# Google ID Token login
# ---------------------------------------------------------------------------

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


class GoogleLogin(SocialLoginView):
    adapter_class = GoogleOAuth2Adapter
    authentication_classes = []      # off SessionAuthentication no CSRF
    permission_classes = [AllowAny]  # login endpoint, no authentication required


class GoogleIdTokenLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        platform = request.data.get("platform")
        if platform in {"android", "ios"} and not verify_recaptcha(
            request.data.get("captcha_token"),
            action="login",
            platform=platform,
        ):
            return Response({"error": "Captcha verification failed"}, status=400)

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


# ---------------------------------------------------------------------------
# Facebook login
# ---------------------------------------------------------------------------

class FacebookLogin(SocialLoginView):
    adapter_class = FacebookOAuth2Adapter
    authentication_classes = []
    permission_classes = [AllowAny]


# ---------------------------------------------------------------------------
# Logout / Session verification
# ---------------------------------------------------------------------------

class LogoutView(APIView):
    authentication_classes = [TokenAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            request.user.auth_token.delete()
        except (AttributeError, Token.DoesNotExist):
            pass
        return Response({"detail": "Logged out"}, status=200)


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