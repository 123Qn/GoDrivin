from django.db import models


# The following 5 classes are all for storing the JSON API output:
#   Product, ProductPriceOption, ProductBookingField, ProductLocationAddress, and ProductImage.
# This is because some of the JSON data is nested (e.g. multiple pricing options per product), so multiple tables.

class Product(models.Model):
    productType = models.TextField()
    name = models.TextField()
    shortDescription = models.TextField()
    description = models.TextField()
    productCode = models.TextField()
    internalCode = models.TextField()
    supplierId = models.IntegerField()
    supplierAlias = models.TextField()
    supplierName = models.TextField()
    timezone = models.TextField()
    advertisedPrice = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3)
    unitLabel = models.TextField()
    unitLabelPlural = models.TextField()
    quantityRequired = models.BooleanField()
    quantityRequiredMin = models.IntegerField()
    bookingMode = models.TextField()
    charter = models.BooleanField()
    terms = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    xeroAccount = models.TextField()
    confirmMode = models.TextField()
    confirmModeMinParticipants = models.IntegerField()
    agentPaymentType = models.TextField()
    maxCommissionPercent = models.DecimalField(max_digits=5, decimal_places=2)
    commissionIncludesExtras = models.BooleanField()
    cancellationPolicyDays = models.IntegerField()
    dateCreated = models.DateTimeField()
    minimumNoticeMinutes = models.IntegerField()
    durationMinutes = models.IntegerField()
    dateUpdated = models.DateTimeField()
    pickupId = models.IntegerField()
    isApiBookingSupported = models.BooleanField()
    isMultiProductBookingSupported = models.BooleanField()


class ProductPriceOption(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="price_options")
    
    price = models.DecimalField(max_digits=10, decimal_places=2)
    label = models.TextField()
    priceOptionID = models.IntegerField()
    seats_used = models.IntegerField()
    productCode = models.TextField()

class ProductBookingField(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="booking_fields")
    
    label = models.TextField()
    requiredPerParticipant = models.BooleanField()
    requiredPerBooking = models.BooleanField()
    visiblePerParticipant = models.BooleanField()
    visiblePerBooking = models.BooleanField()
    fieldType = models.TextField()


class ProductLocationAddress(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="location_addresses")

    addressLine = models.TextField()
    postCost = models.TextField()
    city = models.TextField()
    state = models.TextField()
    countryCode = models.TextField()
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)


# Will need to check this. The demo JSON for the "images" is empty. Will they be URLs? 
#
# class ProductImage(models.Model):
#     product = models.ForeignKey(Product,on_delete=models.CASCADE,related_name="images")
#     item_url = models.URLField()
#     thumbnail_url = models.URLField()
#     medium_size_url = models.URLField()
#     large_size_url = models.URLField()

# Languages and Tags? Separate Tables?







#########################################################################################

# Other tables

class User(models.Model):
    providerUserID = models.TextField(unique=True) # The 3rd party login token (e.g. Google)
    provider = models.TextField()
    # No first name/last name? Counts as Personal Identifiable Information (PII)?

class Booking(models.Model):
    user = models.ForeignKey(User, to_field="providerUserID", on_delete=models.CASCADE, related_name="bookings")
    orderNumber = models.TextField() # Rezdy docs examples contain numbers + letters
    
    # These might be unnessary? Rezdy docs says you can get all booking info with GET + orderNumber
    status = models.TextField() # e.g. CONFIRMED
    dateCreated = models.DateTimeField()
    dateConfirmed = models.DateTimeField()
    datePaid = models.DateTimeField()
    




