import hashlib
import time

def generate_signature(api_key, secret):
    timestamp = str(int(time.time()))
    to_hash = api_key + secret + timestamp
    return hashlib.sha256(to_hash.encode("utf-8")).hexdigest()