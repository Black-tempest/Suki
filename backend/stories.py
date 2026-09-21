from flask import Blueprint, request, jsonify
from database import execute, fetch_one, fetch_all, get_user_by_id
from utils import clean_text, now_ms, log
from auth import get_current_user

stories = Blueprint("stories", __name__)

STORY_DURATION_MS = 24 * 60 * 60 * 1000


def public_user(u):
    if not u:
        return None
    return {
        "id": u["id"],
        "username": u["username"],
        "display_name": u.get("display_name"),
        "avatar": u.get("avatar")
    }


def clean_expired():
    execute("DELETE FROM stories WHERE expires_at < ?", (now_ms(),))


@stories.route("/api/stories", methods=["GET"])
def route_list_stories():
    user = get_current_user()
    current_uid = user["id"] if user else None

    clean_expired()

    rows = fetch_all("""
        SELECT s.*, u.username, u.display_name, u.avatar
        FROM stories s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.expires_at > ?
        ORDER BY s.created_at DESC
    """, (now_ms(),))

    grouped = {}
    for r in rows:
        uid = r["user_id"]
        if uid not in grouped:
            grouped[uid] = {
                "user": {
                    "id": uid,
                    "username": r["username"],
                    "display_name": r["display_name"],
                    "avatar": r["avatar"]
                },
                "stories": [],
                "latest_at": r["created_at"],
                "viewed": False
            }

        story = {
            "id": r["id"],
            "media_url": r["media_url"],
            "media_type": r["media_type"],
            "caption": r["caption"],
            "created_at": r["created_at"],
            "expires_at": r["expires_at"]
        }

        if current_uid:
            view = fetch_one(
                "SELECT 1 FROM story_views WHERE story_id = ? AND user_id = ?",
                (r["id"], current_uid)
            )
            story["viewed"] = bool(view)
        else:
            story["viewed"] = False

        grouped[uid]["stories"].append(story)

        if r["created_at"] > grouped[uid]["latest_at"]:
            grouped[uid]["latest_at"] = r["created_at"]

    for uid in grouped:
        grouped[uid]["stories"].sort(key=lambda s: s["created_at"])
        grouped[uid]["viewed"] = all(s["viewed"] for s in grouped[uid]["stories"])

    result = list(grouped.values())
    result.sort(key=lambda g: (g["viewed"], -g["latest_at"]))

    if current_uid:
        own_idx = None
        for i, g in enumerate(result):
            if g["user"]["id"] == current_uid:
                own_idx = i
                break
        if own_idx is not None and own_idx > 0:
            own = result.pop(own_idx)
            result.insert(0, own)

    return jsonify({"ok": True, "stories": result})


@stories.route("/api/stories", methods=["POST"])
def route_create_story():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    try:
        data = request.get_json(force=True) or {}
        media_url = str(data.get("media_url", "")).strip()
        media_type = data.get("media_type", "image")
        caption = clean_text(data.get("caption", ""), 200)

        if not media_url:
            return jsonify({"ok": False, "error": "Media required"}), 400

        if media_type not in ("image", "video"):
            media_type = "image"

        now = now_ms()
        expires = now + STORY_DURATION_MS

        cur = execute("""
            INSERT INTO stories (user_id, media_url, media_type, caption, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (user["id"], media_url, media_type, caption, now, expires))

        story_id = cur.lastrowid
        story = fetch_one("SELECT * FROM stories WHERE id = ?", (story_id,))

        return jsonify({"ok": True, "story": story})
    except Exception as e:
        log("Create story error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500


@stories.route("/api/stories/<int:story_id>", methods=["GET"])
def route_get_story(story_id):
    clean_expired()

    row = fetch_one("""
        SELECT s.*, u.username, u.display_name, u.avatar
        FROM stories s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > ?
    """, (story_id, now_ms()))

    if not row:
        return jsonify({"ok": False, "error": "Story not found or expired"}), 404

    story = {
        "id": row["id"],
        "media_url": row["media_url"],
        "media_type": row["media_type"],
        "caption": row["caption"],
        "created_at": row["created_at"],
        "expires_at": row["expires_at"],
        "user": {
            "id": row["user_id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "avatar": row["avatar"]
        }
    }

    return jsonify({"ok": True, "story": story})


@stories.route("/api/stories/<int:story_id>/view", methods=["POST"])
def route_view_story(story_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    story = fetch_one("SELECT * FROM stories WHERE id = ?", (story_id,))
    if not story:
        return jsonify({"ok": False, "error": "Story not found"}), 404

    existing = fetch_one(
        "SELECT 1 FROM story_views WHERE story_id = ? AND user_id = ?",
        (story_id, user["id"])
    )

    if not existing:
        execute("""
            INSERT INTO story_views (story_id, user_id, viewed_at)
            VALUES (?, ?, ?)
        """, (story_id, user["id"], now_ms()))

    return jsonify({"ok": True})


@stories.route("/api/stories/<int:story_id>", methods=["DELETE"])
def route_delete_story(story_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    story = fetch_one("SELECT * FROM stories WHERE id = ?", (story_id,))
    if not story:
        return jsonify({"ok": False, "error": "Story not found"}), 404

    if story["user_id"] != user["id"]:
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    execute("DELETE FROM stories WHERE id = ?", (story_id,))
    return jsonify({"ok": True})


@stories.route("/api/stories/<int:story_id>/viewers", methods=["GET"])
def route_story_viewers(story_id):
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    story = fetch_one("SELECT * FROM stories WHERE id = ?", (story_id,))
    if not story:
        return jsonify({"ok": False, "error": "Story not found"}), 404

    if story["user_id"] != user["id"]:
        return jsonify({"ok": False, "error": "Not allowed"}), 403

    rows = fetch_all("""
        SELECT u.* FROM story_views v
        INNER JOIN users u ON u.id = v.user_id
        WHERE v.story_id = ?
        ORDER BY v.viewed_at DESC
    """, (story_id,))

    return jsonify({"ok": True, "viewers": [public_user(u) for u in rows]})
