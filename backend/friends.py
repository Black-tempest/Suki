from flask import Blueprint, request, jsonify
from database import (
    execute, fetch_one, fetch_all, get_user_by_id, update_user,
    create_friend_request, get_friend_request, get_friend_request_by_id,
    list_friend_requests_received, list_friend_requests_sent,
    update_friend_request_status, delete_friend_request_between,
    count_friends, list_friends, are_friends
)
from utils import now_ms, log
from auth import get_current_user

friends_bp = Blueprint("friends", __name__)


def public_user(u):
    if not u:
        return None
    return {
        "id": u["id"],
        "username": u["username"],
        "display_name": u.get("display_name"),
        "avatar": u.get("avatar"),
        "verified": u.get("verified", 0)
    }


# ============================================================
# LISTE DES AMIS
# ============================================================

@friends_bp.route("/api/friends", methods=["GET"])
def route_list_friends():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    rows = list_friends(user["id"])
    return jsonify({"ok": True, "friends": [public_user(u) for u in rows]})


# ============================================================
# DEMANDES REÇUES / ENVOYÉES
# ============================================================

@friends_bp.route("/api/friends/requests/received", methods=["GET"])
def route_requests_received():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    rows = list_friend_requests_received(user["id"])
    return jsonify({"ok": True, "requests": rows})


@friends_bp.route("/api/friends/requests/sent", methods=["GET"])
def route_requests_sent():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    rows = list_friend_requests_sent(user["id"])
    return jsonify({"ok": True, "requests": rows})


# ============================================================
# ENVOYER UNE DEMANDE
# ============================================================

@friends_bp.route("/api/friends/request/<int:target_id>", methods=["POST"])
def route_send_request(target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if target_id == user["id"]:
        return jsonify({"ok": False, "error": "Tu ne peux pas t'ajouter toi-même"}), 400

    target = get_user_by_id(target_id)
    if not target:
        return jsonify({"ok": False, "error": "Utilisateur introuvable"}), 404

    if are_friends(user["id"], target_id):
        return jsonify({"ok": False, "error": "Déjà ami(e)"}), 409

    existing = get_friend_request(user["id"], target_id)
    if existing:
        return jsonify({"ok": True, "status": "pending", "message": "Demande déjà envoyée"})

    create_friend_request(user["id"], target_id)

    # Notification pour la cible
    try:
        execute("""
            INSERT INTO notifications (user_id, type, ref_id, text, is_read, created_at)
            VALUES (?, 'friend_request', ?, ?, 0, ?)
        """, (target_id, user["id"], user["username"] + " souhaite devenir ton ami", now_ms()))
    except Exception as e:
        log("Notif friend_request error: " + str(e))

    log("Friend request: " + user["username"] + " -> " + target["username"])
    return jsonify({"ok": True, "status": "pending"})


# ============================================================
# ACCEPTER UNE DEMANDE
# ============================================================

@friends_bp.route("/api/friends/request/<int:request_id>/accept", methods=["POST"])
def route_accept_request(request_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    req = get_friend_request_by_id(request_id)
    if not req:
        return jsonify({"ok": False, "error": "Demande introuvable"}), 404

    if req["to_user"] != user["id"]:
        return jsonify({"ok": False, "error": "Pas autorisé"}), 403

    if req["status"] != "pending":
        return jsonify({"ok": False, "error": "Déjà traitée"}), 400

    from_user = req["from_user"]
    to_user = req["to_user"]

    # Relation symétrique : 2 entrées dans follows
    try:
        execute("""
            INSERT INTO follows (follower_id, following_id, created_at)
            VALUES (?, ?, ?)
        """, (from_user, to_user, now_ms()))
    except Exception:
        pass

    try:
        execute("""
            INSERT INTO follows (follower_id, following_id, created_at)
            VALUES (?, ?, ?)
        """, (to_user, from_user, now_ms()))
    except Exception:
        pass

    # Supprimer la demande + toutes les notifications liées
    update_friend_request_status(request_id, "accepted")
    delete_friend_request_between(from_user, to_user)

    try:
        execute("""
            DELETE FROM notifications
            WHERE user_id = ? AND type = 'friend_request' AND ref_id = ?
        """, (user["id"], from_user))
    except Exception:
        pass

    # Notif de confirmation pour celui qui avait envoyé la demande
    try:
        execute("""
            INSERT INTO notifications (user_id, type, ref_id, text, is_read, created_at)
            VALUES (?, 'friend_accepted', ?, ?, 0, ?)
        """, (from_user, user["id"],
              "Tu es maintenant ami(e) avec " + user["username"], now_ms()))
    except Exception as e:
        log("Notif friend_accepted error: " + str(e))

    log("Friend request accepted: " + str(from_user) + " <-> " + str(to_user))
    return jsonify({"ok": True})


# ============================================================
# REFUSER UNE DEMANDE (SILENCIEUX)
# ============================================================

@friends_bp.route("/api/friends/request/<int:request_id>/reject", methods=["POST"])
def route_reject_request(request_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    req = get_friend_request_by_id(request_id)
    if not req:
        return jsonify({"ok": False, "error": "Demande introuvable"}), 404

    if req["to_user"] != user["id"]:
        return jsonify({"ok": False, "error": "Pas autorisé"}), 403

    if req["status"] != "pending":
        return jsonify({"ok": False, "error": "Déjà traitée"}), 400

    from_user = req["from_user"]

    update_friend_request_status(request_id, "rejected")

    # Supprimer la notif côté cible (silence total, l'envoyeur ne saura rien)
    try:
        execute("""
            DELETE FROM notifications
            WHERE user_id = ? AND type = 'friend_request' AND ref_id = ?
        """, (user["id"], from_user))
    except Exception:
        pass

    log("Friend request rejected (silent): " + str(request_id))
    return jsonify({"ok": True})


# ============================================================
# RETIRER UN AMI
# ============================================================

@friends_bp.route("/api/friends/<int:target_id>", methods=["DELETE"])
def route_remove_friend(target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if target_id == user["id"]:
        return jsonify({"ok": False, "error": "Impossible"}), 400

    # Supprimer les 2 entrées follows (relation symétrique)
    execute("""
        DELETE FROM follows
        WHERE (follower_id = ? AND following_id = ?)
           OR (follower_id = ? AND following_id = ?)
    """, (user["id"], target_id, target_id, user["id"]))

    log("Friend removed: " + str(user["id"]) + " x " + str(target_id))
    return jsonify({"ok": True})


# ============================================================
# STATUT ENTRE MOI ET UN USER
# ============================================================

@friends_bp.route("/api/friends/status/<int:target_id>", methods=["GET"])
def route_friend_status(target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    is_friend = are_friends(user["id"], target_id)

    pending = get_friend_request(user["id"], target_id)
    pending_sent = False
    pending_received = False
    request_id = None

    if pending:
        request_id = pending["id"]
        if pending["from_user"] == user["id"]:
            pending_sent = True
        else:
            pending_received = True

    return jsonify({
        "ok": True,
        "is_friend": is_friend,
        "pending_sent": pending_sent,
        "pending_received": pending_received,
        "request_id": request_id
    })
