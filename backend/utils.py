import os
import time
import hashlib
import secrets
import unicodedata
from datetime import datetime


def log(message):
    now = datetime.now().strftime("%H:%M:%S")
    print("[" + now + "] [SUKIMA] " + str(message), flush=True)


def now_ms():
    return int(time.time() * 1000)


def now_iso():
    return datetime.now().isoformat()


def hash_password(password, salt=None):
    if salt is None:
        salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        100000
    )
    return salt + ":" + hashed.hex()


def verify_password(password, stored):
    try:
        salt, _ = stored.split(":", 1)
        return hash_password(password, salt) == stored
    except Exception:
        return False


def generate_token(length=32):
    return secrets.token_urlsafe(length)


def clean_text(text, max_length=5000):
    if not text:
        return ""
    text = str(text).strip()
    if len(text) > max_length:
        text = text[:max_length]
    return text


def safe_username(username):
    if not username:
        return ""
    u = str(username).strip().lower()
    u = "".join(c for c in u if c.isalnum() or c in "._-")
    return u[:30]


def is_valid_username(username):
    if not username:
        return False
    u = str(username).strip()
    if len(u) < 3 or len(u) > 30:
        return False
    return all(c.isalnum() or c in "._-" for c in u)


def is_valid_email(email):
    if not email:
        return False
    e = str(email).strip()
    if "@" not in e or "." not in e.split("@")[-1]:
        return False
    return len(e) <= 100


def is_valid_password(password):
    if not password:
        return False
    return len(str(password)) >= 6


def ensure_dir(path):
    if not os.path.exists(path):
        os.makedirs(path, exist_ok=True)


# ============================================================
# PROTECTION DES PSEUDOS SENSIBLES (Niveau 1)
# ============================================================

RESERVED_USERNAMES = {
    "adam", "camara", "adamcamara", "adamcamar",
    "raijin", "kaminari", "raijinkaminari",
    "blacktempest", "blacktempest",
    "sukima", "sukimaadmin", "sukimasupport",
    "admin", "administrator", "administrateur",
    "owner", "proprietaire", "proprio",
    "moderator", "moderateur", "modo",
    "support", "help", "aide", "staff", "official", "officiel",
    "root", "system", "systeme", "superuser", "superadmin",
    "nexa", "nexaadmin",
    "facebook", "instagram", "twitter", "tiktok", "whatsapp",
    "meta", "google", "apple", "microsoft", "youtube",
    "verifie", "verified", "certifie",
    "security", "securite", "securite",
    "service", "services",
}


def normalize_text(text):
    if not text:
        return ""
    text = str(text).lower().strip()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    return text


def _strip_separators(text):
    return (
        text.replace(".", "")
            .replace("_", "")
            .replace("-", "")
            .replace(" ", "")
            .replace("0", "o")
            .replace("1", "l")
            .replace("3", "e")
            .replace("4", "a")
            .replace("5", "s")
            .replace("7", "t")
            .replace("@", "a")
    )


def levenshtein(a, b):
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    if len(a) > len(b):
        a, b = b, a
    prev = list(range(len(a) + 1))
    for i, cb in enumerate(b):
        curr = [i + 1]
        for j, ca in enumerate(a):
            cost = 0 if ca == cb else 1
            curr.append(min(
                prev[j + 1] + 1,
                curr[j] + 1,
                prev[j] + cost
            ))
        prev = curr
    return prev[-1]


def is_reserved_username(username):
    if not username:
        return True
    n = _strip_separators(normalize_text(username))
    if n in RESERVED_USERNAMES:
        return True
    return False


def looks_like_reserved(username):
    if not username:
        return False

    n_clean = _strip_separators(normalize_text(username))
    if not n_clean:
        return False

    for reserved in RESERVED_USERNAMES:
        r_clean = _strip_separators(reserved)
        if not r_clean:
            continue

        if n_clean == r_clean:
            return True

        if len(r_clean) >= 5 and levenshtein(n_clean, r_clean) <= 2:
            return True

        if len(r_clean) >= 5 and r_clean in n_clean and len(n_clean) - len(r_clean) <= 3:
            return True

    return False


# ============================================================
# FINGERPRINT DE SESSION (Niveau 5)
# ============================================================

def get_client_ip():
    try:
        from flask import request
        for header in ["CF-Connecting-IP", "X-Forwarded-For", "X-Real-IP"]:
            val = request.headers.get(header, "")
            if val:
                return val.split(",")[0].strip()[:60]
        return (request.remote_addr or "")[:60]
    except Exception:
        return ""


def get_user_agent():
    try:
        from flask import request
        return (request.headers.get("User-Agent") or "")[:300]
    except Exception:
        return ""


def parse_device(user_agent=None):
    ua = (user_agent or get_user_agent() or "").lower()
    if not ua:
        return "Inconnu"
    if "android" in ua:
        return "Android"
    if "iphone" in ua or "ipad" in ua or "ios" in ua:
        return "iOS"
    if "windows" in ua:
        return "Windows"
    if "mac os" in ua or "macintosh" in ua:
        return "Mac"
    if "linux" in ua:
        return "Linux"
    return "Inconnu"


def make_session_fingerprint():
    try:
        from flask import request
        ua = get_user_agent()
        lang = (request.headers.get("Accept-Language") or "")[:50]
        device = parse_device(ua)
        raw = device + "|" + lang
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]
    except Exception:
        return ""
