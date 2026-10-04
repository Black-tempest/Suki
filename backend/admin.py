import os
from flask import Blueprint, request, jsonify, render_template
from database import (
    update_user, get_user_by_id, fetch_all, fetch_one,
    delete_user_sessions, get_user_sessions, get_connection_history,
    add_login_attempt, reset_login_attempts, lock_user, get_login_attempts
)
from auth import get_current_user
from utils import log, now_ms

admin = Blueprint("admin", __name__)

OWNER_USERNAME = os.environ.get("OWNER_USERNAME", "").strip()
OWNER_KEY = os.environ.get("OWNER_KEY", "").strip()

_owner_uid_raw = os.environ.get("OWNER_UID", "").strip()
try:
    OWNER_UID = int(_owner_uid_raw) if _owner_uid_raw else None
except Exception:
    OWNER_UID = None

ADMIN_MAX_ATTEMPTS = 5
ADMIN_LOCK_MS = 15 * 60 * 1000


def is_owner_account(user):
    if not user:
        return False
    if OWNER_UID is not None:
        try:
            return int(user["id"]) == int(OWNER_UID)
        except Exception:
            return False
    if OWNER_USERNAME:
        return user["username"] == OWNER_USERNAME
    return False


def check_owner_key(key):
    if not OWNER_KEY or not key:
        return False
    return key == OWNER_KEY


def require_admin(user, key):
    if not is_owner_account(user):
        return False, "Not the owner account"
    if not check_owner_key(key):
        return False, "Invalid owner key"
    return True, None


def get_key_from_request():
    key = request.headers.get("X-Owner-Key", "")
    if key:
        return key.strip()
    data = request.get_json(silent=True) or {}
    return str(data.get("owner_key", "")).strip()


def admin_lock_key(user):
    return "admin__" + str(user["id"])


def is_admin_locked(user):
    row = get_login_attempts(admin_lock_key(user))
    if not row:
        return False, 0
    locked_until = row.get("locked_until") or 0
    if locked_until > now_ms():
        seconds = int((locked_until - now_ms()) / 1000)
        return True, seconds
    return False, 0


def register_admin_failure(user):
    key = admin_lock_key(user)
    attempts = add_login_attempt(key)
    if attempts >= ADMIN_MAX_ATTEMPTS:
        lock_user(key, ADMIN_LOCK_MS)
        log("ADMIN LOCKED: user " + user["username"] + " after " + str(attempts) + " failed attempts")
    return attempts


def clear_admin_failures(user):
    reset_login_attempts(admin_lock_key(user))


@admin.route("/api/admin/whoami", methods=["GET"])
def route_whoami():
    user = get_current_user()
    return jsonify({
        "ok": True,
        "is_owner_account": is_owner_account(user),
        "owner_configured": bool((OWNER_UID is not None) or (OWNER_USERNAME and OWNER_KEY)),
        "username": user["username"] if user else None
    })


@admin.route("/api/admin/auth", methods=["POST"])
def route_admin_auth():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_owner_account(user):
        log("Admin auth failed: not owner account (" + user["username"] + ")")
        return jsonify({"ok": False, "error": "Accès refusé"}), 403

    locked, seconds = is_admin_locked(user)
    if locked:
        log("Admin auth refused: locked (" + str(seconds) + "s left)")
        return jsonify({
            "ok": False,
            "error": "Trop de tentatives. Réessaie dans " + str(int(seconds / 60) + 1) + " min.",
            "locked_seconds": seconds
        }), 429

    data = request.get_json(force=True) or {}
    key = str(data.get("key", "")).strip()

    if not check_owner_key(key):
        attempts = register_admin_failure(user)
        remaining = max(0, ADMIN_MAX_ATTEMPTS - attempts)
        log("Admin auth failed: bad key from " + user["username"] + " (" + str(attempts) + "/" + str(ADMIN_MAX_ATTEMPTS) + ")")
        if remaining <= 0:
            return jsonify({
                "ok": False,
                "error": "Compte bloqué pendant 15 minutes.",
                "locked_seconds": 900
            }), 429
        return jsonify({
            "ok": False,
            "error": "Clé incorrecte. " + str(remaining) + " essai(s) restant(s).",
            "remaining": remaining
        }), 403

    clear_admin_failures(user)
    log("Admin auth success: " + user["username"])
    return jsonify({"ok": True, "message": "Accès autorisé"})


@admin.route("/api/admin/users", methods=["GET"])
def route_users():
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    search = request.args.get("search", "").strip()

    if search:
        rows = fetch_all("""
            SELECT id, username, display_name, email, verified, created_at
            FROM users
            WHERE username LIKE ? OR email LIKE ? OR display_name LIKE ?
            ORDER BY created_at DESC
            LIMIT 100
        """, ("%" + search + "%", "%" + search + "%", "%" + search + "%"))
    else:
        rows = fetch_all("""
            SELECT id, username, display_name, email, verified, created_at
            FROM users
            ORDER BY created_at DESC
            LIMIT 200
        """)

    return jsonify({"ok": True, "users": rows})


@admin.route("/api/admin/verify/<int:user_id>", methods=["POST"])
def route_verify(user_id):
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    target = get_user_by_id(user_id)
    if not target:
        return jsonify({"ok": False, "error": "User not found"}), 404

    data = request.get_json(force=True) or {}
    verified = 1 if data.get("verified") else 0

    update_user(user_id, {"verified": verified})

    log("Admin verify user " + str(user_id) + " -> " + str(verified))
    return jsonify({"ok": True, "verified": verified})


@admin.route("/api/admin/stats", methods=["GET"])
def route_stats():
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    total_users = fetch_one("SELECT COUNT(*) AS c FROM users")
    verified_users = fetch_one("SELECT COUNT(*) AS c FROM users WHERE verified = 1")
    total_posts = fetch_one("SELECT COUNT(*) AS c FROM posts")
    total_groups = fetch_one("SELECT COUNT(*) AS c FROM groups_table")
    total_messages = fetch_one("SELECT COUNT(*) AS c FROM private_messages")
    total_stories = fetch_one("SELECT COUNT(*) AS c FROM stories")

    return jsonify({
        "ok": True,
        "stats": {
            "users": total_users["c"] if total_users else 0,
            "verified": verified_users["c"] if verified_users else 0,
            "posts": total_posts["c"] if total_posts else 0,
            "groups": total_groups["c"] if total_groups else 0,
            "messages": total_messages["c"] if total_messages else 0,
            "stories": total_stories["c"] if total_stories else 0
        }
    })


@admin.route("/api/admin/user/<int:user_id>/sessions", methods=["GET"])
def route_user_sessions(user_id):
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    sessions = get_user_sessions(user_id)
    return jsonify({"ok": True, "sessions": sessions})


@admin.route("/api/admin/user/<int:user_id>/history", methods=["GET"])
def route_user_history(user_id):
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    history = get_connection_history(user_id)
    return jsonify({"ok": True, "history": history})


@admin.route("/api/admin/user/<int:user_id>/revoke", methods=["POST"])
def route_revoke_sessions(user_id):
    user = get_current_user()
    key = get_key_from_request()
    ok, err = require_admin(user, key)
    if not ok:
        return jsonify({"ok": False, "error": err}), 403

    delete_user_sessions(user_id)
    log("Admin revoked all sessions of user " + str(user_id))
    return jsonify({"ok": True})


@admin.route("/admin", methods=["GET"])
def page_admin():
    return render_template("admin.html")
