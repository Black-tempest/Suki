import os
import time
import secrets
from flask import Blueprint, request, jsonify
from auth import get_current_user
from utils import log

uploads = Blueprint("uploads", __name__)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_DIR = os.path.join(BASE_DIR, "static", "uploads")

ALLOWED_EXTENSIONS = {
    "jpg", "jpeg", "png", "gif", "webp",
    "mp4", "webm", "mov", "avi"
}

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "gif", "webp"}
VIDEO_EXTENSIONS = {"mp4", "webm", "mov", "avi"}

MAX_FILE_SIZE = 20 * 1024 * 1024


def ensure_dir():
    if not os.path.exists(UPLOAD_DIR):
        os.makedirs(UPLOAD_DIR, exist_ok=True)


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

    file.seek(0, os.SEEK_END)
    size = file.tell()
    file.seek(0)

    if size > MAX_FILE_SIZE:
        return jsonify({"ok": False, "error": "File too large (max 20 MB)"}), 400

    try:
        ensure_dir()
        random_name = secrets.token_hex(8) + "_" + str(int(time.time()))
        filename = random_name + "." + ext
        filepath = os.path.join(UPLOAD_DIR, filename)

        file.save(filepath)

        url = "/static/uploads/" + filename
        media_type = get_media_type(ext)

        log("Upload: " + filename + " (" + str(size) + " bytes)")

        return jsonify({
            "ok": True,
            "url": url,
            "type": media_type,
            "size": size
        })
    except Exception as e:
        log("Upload error: " + str(e))
        return jsonify({"ok": False, "error": str(e)}), 500
