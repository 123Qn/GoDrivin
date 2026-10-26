from django.db import models

class User(models.Model):
    providerUserID = models.TextField(unique=True) # The 3rd party login token (e.g. Google)
    provider = models.TextField()
    # No first name/last name? Counts as Personal Identifiable Information (PII)?