"""Populate *indicative* prices for existing imported hotel rows in this capstone POC.

The earlier import change only assigned a demo price on CREATE. Already-imported
hotels otherwise continued to display N/A on the map after migration.
No live availability, rate key, or real Hotelbeds booking is fabricated here.
"""
from django.db import migrations


def populate_missing_demo_prices(apps, schema_editor):
    Hotel = apps.get_model('rezdy', 'Hotel')
    for hotel in Hotel.objects.filter(price__isnull=True).iterator():
        code = int(hotel.code)
        # Stable illustrative AUD amount: consistent across reinstall/reimport.
        hotel.price = 100 + ((code * 37) % 201)
        if hotel.fullStars is None:
            hotel.fullStars = 3 + (code % 2)
        if hotel.halfStars is None:
            hotel.halfStars = (code // 3) % 2
        hotel.save(update_fields=['price', 'fullStars', 'halfStars'])


class Migration(migrations.Migration):
    dependencies = [('rezdy', '0024_auto_20261021_0803')]
    operations = [migrations.RunPython(populate_missing_demo_prices, migrations.RunPython.noop)]
