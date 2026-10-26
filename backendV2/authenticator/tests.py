from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIRequestFactory

from authenticator.views import GoogleIdTokenLoginView


class GoogleIdTokenLoginRecaptchaTests(SimpleTestCase):
    @patch("authenticator.views.verify_recaptcha", return_value=False)
    def test_android_login_rejects_failed_recaptcha_before_google_auth(
        self, verify_recaptcha
    ):
        request = APIRequestFactory().post(
            "/auth/google/idtoken/",
            {
                "id_token": "google-id-token",
                "captcha_token": "captcha-token",
                "platform": "android",
            },
            format="json",
        )

        response = GoogleIdTokenLoginView.as_view()(request)

        self.assertEqual(response.status_code, 400)
        verify_recaptcha.assert_called_once_with(
            "captcha-token",
            action="login",
            platform="android",
        )

    @patch("authenticator.views.verify_recaptcha", return_value=False)
    def test_ios_login_also_requires_recaptcha_before_google_auth(
        self, verify_recaptcha
    ):
        request = APIRequestFactory().post(
            "/auth/google/idtoken/",
            {
                "id_token": "google-id-token",
                "captcha_token": "captcha-token",
                "platform": "ios",
            },
            format="json",
        )

        response = GoogleIdTokenLoginView.as_view()(request)

        self.assertEqual(response.status_code, 400)
        verify_recaptcha.assert_called_once_with(
            "captcha-token",
            action="login",
            platform="ios",
        )
