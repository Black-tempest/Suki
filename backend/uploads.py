import os
import base64
import requests
from flask import Blueprint, request, jsonify
from auth import get_current_user
from utils import log

uploads = Blueprint("uploads", __name__)

IMGBB_KEY = os.environ.get("IMGBB_KEY", "").strip()
IMGBB_URL = "https://api.imgbb.com/1/upload"

ALLOWED_EXTENSIONS = {
    "jpg", "jpeg", "png", "gif", "webp",
    "mp4", "webm", "mov", "avi"
}

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
VIDEO_EXTENSIONS = {"mp4", "webm", "mov", "avi"}

MAX_FILE_SIZE = 32 * 1024 * 1024


def get_ext(filename):
    if "." not in filename:
        return ""
    return filename.rsplit(".", 1)[1].lower()


def get_media_type(ext):
    if ext in IMAGE_EXTENSIONS:
        return "image"
    if ext in VIDEO_EXTENSIONS:
        return "video"
    return "unknown"


def upload_to_imgbb(file_bytes, filename):
    if not IMGBB_KEY:
        raise Exception("IMGBB_KEY not configured")

    encoded = base64.b64encode(file_bytes).decode("utf-8")

    payload = {
        "key": IMGBB_KEY,
        "image": encoded,
        "name": filename
    }

    res = requests.post(IMGBB_URL, data=payload, timeout=60)
    if res.status_code != 200:
        raise Exception("imgbb HTTP " + str(res.status_code))

    data = res.json()
    if not data.get("success"):
        err = data.get("error", {}).get("message", "Unknown error")
        raise Exception("imgbb error: " + str(err))

    url = data["data"].get("url") or data["data"].get("display_url")
    if not url:
        raise Exception("imgbb no url in response")

    return url


@uploads.route("/api/upload", methods=["POST"])
def route_upload():
    user = get_current_user()
    if not user:
        return jsonify({"ok": False, "error": "Not authenticated"}), 401

    if "file" not in request.files:
        return jsonify({"ok": False, "error": "No file provided"}), 400

    file = request.files["file"]

    if not file.filename:
        return jsonify({"ok": False, "error": "Empty filename"}), 400

    ext = get_ext(file.filename)
    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"ok": False, "error": "File type not allowed"}), 400

    file_bytes = file.read()
    size = len(file_bytes)

    if size > MAX_FILE_SIZE:
        return jsonify({"ok": False, "error": "File too large (max 32 MB)"}), 400

    media_type = get_media_type(ext)

    if media_type == "video":
        return jsonify({
            "ok": False,
            "error": "Les vidéos ne sont pas encore supportées. Utilise une image."
        }), 400

    try:
        url = upload_to_imgbb(file_bytes, file.filename)
        log("Upload to imgbb: " + url + " (" + str(size) + " bytes)")

        return jsonify({
            "ok": True,
            "url": url,
            "type": media_type,
            "size": size
        })
    except Exception as e:
        log("Upload error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500
