import time
from flask import Blueprint, request, jsonify, session
from database import (
    create_user, get_user_by_username, get_user_by_email,
    get_user_by_id, create_session, get_session, delete_session,
    delete_expired_sessions, update_user, update_session_last_seen,
    add_connection_history, has_connection_from
)
from utils import (
    hash_password, verify_password, generate_token,
    is_valid_username, is_valid_email, is_valid_password,
    safe_username, log,
    is_reserved_username, looks_like_reserved,
    get_client_ip, get_user_agent, parse_device, make_session_fingerprint
)

auth = Blueprint("auth", __name__)

SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000
SESSION_LONG_MS = 180 * 24 * 60 * 60 * 1000


def get_token_from_request():
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return request.cookies.get("sukima_token")


def get_current_user():
    token = get_token_from_request()
    if not token:
        return None

    s = get_session(token)
    if not s:
        return None

    if s["expires_at"] < int(time.time() * 1000):
        delete_session(token)
        return None

    user = get_user_by_id(s["user_id"])
    if not user:
        delete_session(token)
        return None

    fp_stored = s.get("fingerprint") if isinstance(s, dict) else None
    if fp_stored:
        fp_now = make_session_fingerprint()
        if fp_now and fp_now != fp_stored:
            delete_session(token)
            log("Session killed: fingerprint mismatch for user " + str(user["id"]))
            return None

    try:
        update_session_last_seen(token)
    except Exception:
        pass

    user.pop("password_hash", None)
    return user


def public_user(user):
    if not user:
        return None
    u = dict(user)
    u.pop("password_hash", None)
    u.pop("email", None)
    u["verified"] = u.get("verified", 0)
    return u


@auth.route("/api/auth/register", methods=["POST"])
def route_register():
    try:
        data = request.get_json(force=True) or {}
        username = safe_username(data.get("username"))
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        display_name = str(data.get("display_name", "")).strip() or username

        if not is_valid_username(username):
            return jsonify({"ok": False, "error": "Nom invalide (3-30 caractères, lettres/chiffres/._-)"}), 400

        if is_reserved_username(username) or looks_like_reserved(username):
            log("Register refused (reserved): " + username)
            return jsonify({
                "ok": False,
                "error": "Ce nom d'utilisateur est réservé ou trop proche d'un compte officiel."
            }), 403

        if not is_valid_email(email):
            return jsonify({"ok": False, "error": "Email invalide"}), 400

        if not is_valid_password(password):
            return jsonify({"ok": False, "error": "Mot de passe : 6 caractères minimum"}), 400

        if get_user_by_username(username):
            return jsonify({"ok": False, "error": "Nom d'utilisateur déjà pris"}), 409

        if get_user_by_email(email):
            return jsonify({"ok": False, "error": "Email déjà utilisé"}), 409

        pwd_hash = hash_password(password)
        user_id = create_user(username, email, pwd_hash, display_name)

        ip = get_client_ip()
        ua = get_user_agent()
        device = parse_device(ua)
        fp = make_session_fingerprint()

        token = generate_token()
        expires_at = int(time.time() * 1000) + SESSION_DURATION_MS
        create_session(token, user_id, expires_at, ip=ip, user_agent=ua, fingerprint=fp)
        delete_expired_sessions()

        try:
            add_connection_history(user_id, ip, ua, device)
        except Exception:
            pass

        user = get_user_by_id(user_id)
        user.pop("password_hash", None)

        log("New user registered: " + username)
        return jsonify({"ok": True, "token": token, "user": user})
    except Exception as e:
        log("Register error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


@auth.route("/api/auth/login", methods=["POST"])
def route_login():
    try:
        data = request.get_json(force=True) or {}
        login_id = str(data.get("username", "")).strip().lower()
        password = str(data.get("password", ""))

        if not login_id or not password:
            return jsonify({"ok": False, "error": "Identifiants manquants"}), 400

        user = get_user_by_username(login_id)
        if not user:
            user = get_user_by_email(login_id)

        if not user or not verify_password(password, user["password_hash"]):
            return jsonify({"ok": False, "error": "Identifiants invalides"}), 401

        ip = get_client_ip()
        ua = get_user_agent()
        device = parse_device(ua)
        fp = make_session_fingerprint()

        is_verified = bool(user.get("verified"))
        duration = SESSION_LONG_MS if is_verified else SESSION_DURATION_MS

        token = generate_token()
        expires_at = int(time.time() * 1000) + duration
        create_session(token, user["id"], expires_at, ip=ip, user_agent=ua, fingerprint=fp)
        delete_expired_sessions()

        is_known_device = True
        try:
            is_known_device = has_connection_from(user["id"], device)
            add_connection_history(user["id"], ip, ua, device)
        except Exception:
            pass

        user.pop("password_hash", None)
        log("User logged in: " + user["username"] + " (" + device + ")")

        return jsonify({
            "ok": True,
            "token": token,
            "user": user,
            "new_device": (not is_known_device)
        })
    except Exception as e:
        log("Login error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


@auth.route("/api/auth/logout", methods=["POST"])
def route_logout():
    token = get_token_from_request()
    if token:
        delete_session(token)
    return jsonify({"ok": True})


@auth.route("/api/auth/me", methods=["GET"])
def route_me():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401
    return jsonify({"ok": True, "user": user})


@auth.route("/api/auth/update", methods=["POST"])
def route_update():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    try:
        data = request.get_json(force=True) or {}
        fields = {}

        if "display_name" in data:
            dn = str(data["display_name"]).strip()
            if dn:
                fields["display_name"] = dn[:50]

        if "bio" in data:
            max_bio = 1000 if user.get("verified") else 300
            fields["bio"] = str(data["bio"]).strip()[:max_bio]

        if "location" in data:
            fields["location"] = str(data["location"]).strip()[:60]

        if "avatar" in data:
            fields["avatar"] = str(data["avatar"]).strip()[:500]

        if "cover" in data:
            fields["cover"] = str(data["cover"]).strip()[:500]

        if "password" in data and data["password"]:
            if not is_valid_password(data["password"]):
                return jsonify({"ok": False, "error": "Mot de passe trop court"}), 400
            fields["password_hash"] = hash_password(data["password"])

        if fields:
            update_user(user["id"], fields)

        updated = get_user_by_id(user["id"])
        updated.pop("password_hash", None)
        return jsonify({"ok": True, "user": updated})
    except Exception as e:
        log("Update error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500
