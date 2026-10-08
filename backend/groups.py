import secrets
from flask import Blueprint, request, jsonify
from database import (
    execute, fetch_one, fetch_all, get_user_by_id,
    get_group_by_id, get_group_by_invite_code, update_group,
    is_group_member, is_group_admin, add_group_member,
    remove_group_member, get_group_members, count_group_members,
    list_user_groups, create_group_join_request, get_pending_request,
    list_pending_requests, update_join_request_status, delete_join_request
)
from utils import clean_text, now_ms, log
from auth import get_current_user

groups_bp = Blueprint("groups", __name__)

VALID_THEMES = ["default", "sunset", "ocean", "forest", "rose", "gold", "night"]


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


def enrich_group(group, current_uid=None):
    if not group:
        return None
    g = dict(group)
    owner = get_user_by_id(g["owner_id"])
    g["owner"] = public_user(owner)
    g["members_count"] = count_group_members(g["id"])

    if current_uid:
        member = is_group_member(g["id"], current_uid)
        g["is_member"] = bool(member)
        g["my_role"] = member["role"] if member else None
    else:
        g["is_member"] = False
        g["my_role"] = None

    return g


# ============================================================
# LISTE — uniquement mes groupes
# ============================================================

@groups_bp.route("/api/groups", methods=["GET"])
def route_list_groups():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    rows = list_user_groups(user["id"])
    result = []
    for g in rows:
        item = enrich_group(g, user["id"])
        if item:
            item["my_role"] = g.get("my_role")
            result.append(item)

    return jsonify({"ok": True, "groups": result})


# ============================================================
# DÉTAIL
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>", methods=["GET"])
def route_get_group(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    member = is_group_member(group_id, user["id"])
    if not member:
        return jsonify({"ok": False, "error": "Not a member"}), 403

    return jsonify({"ok": True, "group": enrich_group(group, user["id"])})


# ============================================================
# CRÉATION
# ============================================================

@groups_bp.route("/api/groups", methods=["POST"])
def route_create_group():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    try:
        data = request.get_json(force=True) or {}
        name = clean_text(data.get("name"), 60)
        description = clean_text(data.get("description"), 500)
        avatar = str(data.get("avatar", "")).strip()[:500] or None
        theme = str(data.get("theme", "default")).strip().lower()
        join_mode = str(data.get("join_mode", "open")).strip().lower()

        if not name or len(name) < 2:
            return jsonify({"ok": False, "error": "Nom trop court"}), 400

        if theme not in VALID_THEMES:
            theme = "default"

        if join_mode not in ("open", "validation"):
            join_mode = "open"

        invite_code = secrets.token_urlsafe(12)

        cur = execute("""
            INSERT INTO groups_table (name, description, owner_id, is_private, avatar, theme, join_mode, invite_code, created_at)
            VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?)
        """, (name, description, user["id"], avatar, theme, join_mode, invite_code, now_ms()))

        group_id = cur.lastrowid

        execute("""
            INSERT INTO group_members (group_id, user_id, role, joined_at)
            VALUES (?, ?, 'owner', ?)
        """, (group_id, user["id"], now_ms()))

        group = get_group_by_id(group_id)

        log("Group created: " + name + " by " + user["username"])
        return jsonify({"ok": True, "group": enrich_group(group, user["id"])})
    except Exception as e:
        log("Create group error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


# ============================================================
# MODIFIER (admin/owner)
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>", methods=["PUT"])
def route_update_group(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    if not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    try:
        data = request.get_json(force=True) or {}
        fields = {}

        if "name" in data:
            name = clean_text(data["name"], 60)
            if name and len(name) >= 2:
                fields["name"] = name

        if "description" in data:
            fields["description"] = clean_text(data["description"], 500)

        if "avatar" in data:
            fields["avatar"] = str(data["avatar"]).strip()[:500] or None

        if "theme" in data:
            theme = str(data["theme"]).strip().lower()
            if theme in VALID_THEMES:
                fields["theme"] = theme

        if "join_mode" in data:
            mode = str(data["join_mode"]).strip().lower()
            if mode in ("open", "validation"):
                fields["join_mode"] = mode

        if fields:
            update_group(group_id, fields)

        group = get_group_by_id(group_id)
        return jsonify({"ok": True, "group": enrich_group(group, user["id"])})
    except Exception as e:
        log("Update group error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


# ============================================================
# SUPPRIMER (owner)
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/leave", methods=["POST"])
def route_leave_group(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    is_owner = (group["owner_id"] == user["id"])

    if is_owner:
        others = fetch_all(
            "SELECT user_id, role FROM group_members WHERE group_id = ? AND user_id != ? ORDER BY CASE role WHEN 'admin' THEN 1 ELSE 2 END, joined_at ASC LIMIT 1",
            (group_id, user["id"])
        )
        if not others:
            execute("DELETE FROM groups_table WHERE id = ?", (group_id,))
            log("Group auto-deleted (owner left alone): " + str(group_id))
            return jsonify({"ok": True, "group_deleted": True})

        new_owner = others[0]["user_id"]
        execute("UPDATE groups_table SET owner_id = ? WHERE id = ?", (new_owner, group_id))
        execute("UPDATE group_members SET role = 'owner' WHERE group_id = ? AND user_id = ?", (group_id, new_owner))
        log("Ownership transferred to " + str(new_owner) + " in group " + str(group_id))

    remove_group_member(group_id, user["id"])
    return jsonify({"ok": True})


# ============================================================
# QUITTER
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/leave", methods=["POST"])
def route_leave_group(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    if group["owner_id"] == user["id"]:
        return jsonify({"ok": False, "error": "Le créateur ne peut pas quitter. Supprime le groupe."}), 400

    remove_group_member(group_id, user["id"])
    return jsonify({"ok": True})


# ============================================================
# MEMBRES
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/members", methods=["GET"])
def route_group_members(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_member(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not a member"}), 403

    rows = get_group_members(group_id)

    members = []
    for r in rows:
        members.append({
            "user": public_user(r),
            "role": r["role"],
            "joined_at": r["joined_at"]
        })

    return jsonify({"ok": True, "members": members})


@groups_bp.route("/api/groups/<int:group_id>/members", methods=["POST"])
def route_add_member(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_member(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not a member"}), 403

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    try:
        data = request.get_json(force=True) or {}
        target_id = int(data.get("user_id", 0))
        if not target_id:
            return jsonify({"ok": False, "error": "user_id manquant"}), 400

        if target_id == user["id"]:
            return jsonify({"ok": False, "error": "Tu es déjà membre"}), 400

        target = get_user_by_id(target_id)
        if not target:
            return jsonify({"ok": False, "error": "Utilisateur introuvable"}), 404

        existing = is_group_member(group_id, target_id)
        if existing:
            return jsonify({"ok": False, "error": "Déjà membre"}), 409

        mode = (group.get("join_mode") or "open")

        if mode == "open":
            add_group_member(group_id, target_id, "member")
            log("Member added direct: " + target["username"] + " -> group " + str(group_id))
            return jsonify({"ok": True, "added": True, "pending": False})

        pending = get_pending_request(group_id, target_id)
        if pending:
            return jsonify({"ok": True, "added": False, "pending": True})

        create_group_join_request(group_id, target_id, invited_by=user["id"])
        log("Join request created: " + target["username"] + " -> group " + str(group_id))
        return jsonify({"ok": True, "added": False, "pending": True})
    except Exception as e:
        log("Add member error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


@groups_bp.route("/api/groups/<int:group_id>/members/<int:target_id>", methods=["DELETE"])
def route_remove_member(group_id, target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    if target_id == group["owner_id"]:
        return jsonify({"ok": False, "error": "Impossible de retirer le créateur"}), 403

    is_self = (target_id == user["id"])
    if not is_self and not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    if not is_group_member(group_id, target_id):
        return jsonify({"ok": False, "error": "Pas membre"}), 404

    remove_group_member(group_id, target_id)
    log("Member removed: " + str(target_id) + " from group " + str(group_id))
    return jsonify({"ok": True})


# ============================================================
# PROMOUVOIR / RÉTROGRADER (owner uniquement)
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/promote/<int:target_id>", methods=["POST"])
def route_promote(group_id, target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    if group["owner_id"] != user["id"]:
        return jsonify({"ok": False, "error": "Seul le créateur peut promouvoir"}), 403

    if target_id == user["id"]:
        return jsonify({"ok": False, "error": "Déjà owner"}), 400

    if not is_group_member(group_id, target_id):
        return jsonify({"ok": False, "error": "Pas membre"}), 404

    execute(
        "UPDATE group_members SET role = 'admin' WHERE group_id = ? AND user_id = ?",
        (group_id, target_id)
    )
    return jsonify({"ok": True})


@groups_bp.route("/api/groups/<int:group_id>/demote/<int:target_id>", methods=["POST"])
def route_demote(group_id, target_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_id(group_id)
    if not group:
        return jsonify({"ok": False, "error": "Group not found"}), 404

    if group["owner_id"] != user["id"]:
        return jsonify({"ok": False, "error": "Seul le créateur peut rétrograder"}), 403

    execute(
        "UPDATE group_members SET role = 'member' WHERE group_id = ? AND user_id = ?",
        (group_id, target_id)
    )
    return jsonify({"ok": True})


# ============================================================
# DEMANDES D'ADHÉSION
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/requests", methods=["GET"])
def route_list_requests(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    rows = list_pending_requests(group_id)
    return jsonify({"ok": True, "requests": rows})


@groups_bp.route("/api/groups/<int:group_id>/requests/<int:request_id>/accept", methods=["POST"])
def route_accept_request(group_id, request_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    req = fetch_one(
        "SELECT * FROM group_join_requests WHERE id = ? AND group_id = ?",
        (request_id, group_id)
    )
    if not req:
        return jsonify({"ok": False, "error": "Demande introuvable"}), 404

    if req["status"] != "pending":
        return jsonify({"ok": False, "error": "Déjà traitée"}), 400

    if not is_group_member(group_id, req["user_id"]):
        add_group_member(group_id, req["user_id"], "member")

    update_join_request_status(request_id, "accepted")
    log("Join request accepted: user " + str(req["user_id"]) + " in group " + str(group_id))
    return jsonify({"ok": True})


@groups_bp.route("/api/groups/<int:group_id>/requests/<int:request_id>/reject", methods=["POST"])
def route_reject_request(group_id, request_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    req = fetch_one(
        "SELECT * FROM group_join_requests WHERE id = ? AND group_id = ?",
        (request_id, group_id)
    )
    if not req:
        return jsonify({"ok": False, "error": "Demande introuvable"}), 404

    update_join_request_status(request_id, "rejected")
    return jsonify({"ok": True})


# ============================================================
# LIEN D'INVITATION
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/invite-code", methods=["POST"])
def route_regenerate_invite_code(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_admin(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    code = secrets.token_urlsafe(12)
    update_group(group_id, {"invite_code": code})
    return jsonify({"ok": True, "invite_code": code})


@groups_bp.route("/api/groups/join/<code>", methods=["POST"])
def route_join_by_code(code):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    group = get_group_by_invite_code(code)
    if not group:
        return jsonify({"ok": False, "error": "Lien invalide"}), 404

    existing = is_group_member(group["id"], user["id"])
    if existing:
        return jsonify({"ok": True, "group_id": group["id"], "already_member": True})

    mode = (group.get("join_mode") or "open")

    if mode == "open":
        add_group_member(group["id"], user["id"], "member")
        return jsonify({"ok": True, "group_id": group["id"], "added": True})

    pending = get_pending_request(group["id"], user["id"])
    if pending:
        return jsonify({"ok": True, "group_id": group["id"], "pending": True})

    create_group_join_request(group["id"], user["id"], invited_by=None)
    return jsonify({"ok": True, "group_id": group["id"], "pending": True})


# ============================================================
# MESSAGES
# ============================================================

@groups_bp.route("/api/groups/<int:group_id>/messages", methods=["GET"])
def route_group_messages(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_member(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not a member"}), 403

    limit = min(int(request.args.get("limit", 100)), 500)
    before = request.args.get("before")

    if before:
        rows = fetch_all("""
            SELECT * FROM group_messages
            WHERE group_id = ? AND created_at < ?
            ORDER BY created_at DESC
            LIMIT ?
        """, (group_id, int(before), limit))
    else:
        rows = fetch_all("""
            SELECT * FROM group_messages
            WHERE group_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        """, (group_id, limit))

    rows.reverse()

    for m in rows:
        m["sender"] = public_user(get_user_by_id(m["user_id"]))

    return jsonify({"ok": True, "messages": rows})


@groups_bp.route("/api/groups/<int:group_id>/messages", methods=["POST"])
def route_send_group_message(group_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if not is_group_member(group_id, user["id"]):
        return jsonify({"ok": False, "error": "Not a member"}), 403

    try:
        data = request.get_json(force=True) or {}
        content = clean_text(data.get("content"), 5000)
        if not content:
            return jsonify({"ok": False, "error": "Contenu vide"}), 400

        cur = execute("""
            INSERT INTO group_messages (group_id, user_id, content, created_at)
            VALUES (?, ?, ?, ?)
        """, (group_id, user["id"], content, now_ms()))

        msg_id = cur.lastrowid
        msg = fetch_one("SELECT * FROM group_messages WHERE id = ?", (msg_id,))
        msg["sender"] = public_user(user)

        return jsonify({"ok": True, "message": msg})
    except Exception as e:
        log("Group message error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500
