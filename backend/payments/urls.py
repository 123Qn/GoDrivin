from django.urls import path
from . import views

urlpatterns = [
    path("api/create-checkout-session/", views.create_checkout_session, name="create-checkout-session"),
    path("api/stripe/webhook/", views.stripe_webhook, name="stripe-webhook"),
    path("api/payment/success/", views.payment_success, name="payment_success"),
    path("api/payment/send-confirmation/", views.send_confirmation_email, name="send-confirmation"),  # ADDED
]