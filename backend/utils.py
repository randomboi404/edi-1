from hashlib import sha256

def hash_str(text: str) -> str:
    return sha256(text.encode('utf-8')).hexdigest()[:16]