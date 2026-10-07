"""Backward-compatible import shim.

The previous proof-of-concept called Hotelbeds directly from normal app requests.
That behaviour has been removed. Hotel browsing now reads from PostgreSQL via
`hotel_repository` so the Hotelbeds evaluation quota is not consumed by map loads
or product-page views.
"""

from .hotel_repository import hotel_detail, nearby_hotels

__all__ = ["nearby_hotels", "hotel_detail"]
