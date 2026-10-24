"""
One place for all API rate limits, instead of a @ratelimit decorator on every view.

Rules are checked top to bottom. A request is limited by the FIRST rule whose path
prefix AND method match. If the path matches but the method does not, the request
falls through to a more general rule below.
Put specific paths first and the general catch-alls ("/api/", then "/") last.
Rate format: "10/m" = 10 per minute, "30/h" = 30 per hour, "500/d" = 500 per day.
A rule with an empty methods tuple () means "never limit this path".
OPTIONS and HEAD are not in ALL_METHODS, so CORS preflight requests are never limited.
"""
from django.http import JsonResponse
from django_ratelimit.core import is_ratelimited

ALL_METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE")

# (path prefix, rate, methods)  -- first match wins, keep specific paths on top
RULES = [
    # Stripe calls this webhook itself after every payment
    ("/api/stripe/webhook/", "", ()),

    # Payments
    ("/api/create-checkout-session/", "3/m", ("POST",)),
    ("/api/payment/send-confirmation/", "10/m", ("POST",)),
    ("/api/payment/success/", "10/m", ("GET",)),

    # Login / auth (brute force protection)
    ("/auth/", "10/m", ("POST",)),             # /auth/google/idtoken/, /auth/logout/, /auth/verify/
    ("/api/auth/", "10/m", ("POST",)),         # /api/auth/google/, /api/auth/facebook/
    ("/admin/login/", "10/m", ("POST",)),

    # Endpoints that call paid external APIs (Hotelbeds, Google Routes, Rezdy)
    ("/get-hotelbeds-hotels/", "10/m", ALL_METHODS),
    ("/api/hotels/tour/", "10/m", ("POST",)),
    ("/api/hotels/nearby/", "10/m", ALL_METHODS),
    ("/api/route-polyline/", "10/m", ALL_METHODS),
    ("/rezdy", "10/m", ALL_METHODS),           # /rezdy-test/, /rezdy-Booking/..., /rezdy_Create/

    # Everything else under /api/ (database reads: roadtrips, hotel details, activities...)
    ("/api/", "120/m", ALL_METHODS),

    # Safety net: any other URL (admin pages, future endpoints...)
    ("/", "300/m", ALL_METHODS),
]

TOO_MANY = {"error": "Too many requests. Please wait a minute and try again."}


class ApiRateLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        for prefix, rate, methods in RULES:
            if not request.path.startswith(prefix):
                continue
            if not methods:
                break          # explicit "no limit" rule (e.g. Stripe webhook)
            if request.method not in methods:
                continue       # method not covered here: fall through to a more general rule
            if is_ratelimited(
                request,
                group=f"api-rl:{prefix}",
                key="ip",
                rate=rate,
                method=methods,
                increment=True,
            ):
                return JsonResponse(TOO_MANY, status=429)
            break              # handled by the first matching rule
        return self.get_response(request)