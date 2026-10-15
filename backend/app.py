import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from flask import Flask, render_template, jsonify, request, session
from flask_cors import CORS

from utils import log
import database

from auth import auth, get_current_user
from chat import chat
from posts import posts
from groups import groups_bp
from profile import profile
from uploads import uploads
from stories import stories
from admin import admin
from friends import friends_bp
from sockets import socketio


BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR = os.path.join(BASE_DIR, "static")


app = Flask(
    __name__,
    template_folder=TEMPLATES_DIR,
    static_folder=STATIC_DIR,
    static_url_path="/static"
)

app.config["SECRET_KEY"] = os.environ.get("SUKIMA_SECRET", "sukima-dev-secret-change-me")
app.config["JSON_SORT_KEYS"] = False
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024

CORS(app, supports_credentials=True)


app.register_blueprint(auth)
app.register_blueprint(chat)
app.register_blueprint(posts)
app.register_blueprint(groups_bp)
app.register_blueprint(profile)
app.register_blueprint(uploads)
app.register_blueprint(stories)
app.register_blueprint(admin)
app.register_blueprint(friends_bp)


def session_user():
    try:
        return get_current_user()
    except Exception:
        return None


@app.context_processor
def inject_session_user():
    return {"session_user": session_user()}


@app.route("/", methods=["GET"])
def index():
    return render_template("index.html")


@app.route("/login", methods=["GET"])
def page_login():
    return render_template("login.html")


@app.route("/register", methods=["GET"])
def page_register():
    return render_template("register.html")


@app.route("/feed", methods=["GET"])
def page_feed():
    return render_template("feed.html")


@app.route("/posts", methods=["GET"])
def page_posts():
    return render_template("posts.html")


@app.route("/videos", methods=["GET"])
def page_videos():
    return render_template("videos.html")


@app.route("/chat", methods=["GET"])
def page_chat():
    return render_template("chat.html")


@app.route("/groups", methods=["GET"])
def page_groups():
    return render_template("groups.html")


@app.route("/groups/<int:group_id>", methods=["GET"])
def page_group_detail(group_id):
    return render_template("group_detail.html")


@app.route("/groups/join/<code>", methods=["GET"])
def page_group_join(code):
    return render_template("group_detail.html")


@app.route("/profile", methods=["GET"])
def page_profile():
    return render_template("profile.html")


@app.route("/profile/<username>", methods=["GET"])
def page_profile_user(username):
    return render_template("profile.html")


@app.route("/settings", methods=["GET"])
def page_settings():
    return render_template("settings.html")


@app.route("/api/health", methods=["GET"])
def route_health():
    return jsonify({"ok": True, "status": "alive", "app": "Sukima"})


@app.errorhandler(404)
def not_found(e):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": "Not found"}), 404
    return render_template("404.html"), 404


@app.errorhandler(413)
def too_large(e):
    return jsonify({"ok": False, "error": "File too large"}), 413


@app.errorhandler(500)
def server_error(e):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": "Server error"}), 500
    return render_template("404.html"), 500


def main():
    port = int(os.environ.get("PORT", 5000))
    host = "0.0.0.0"

    log("Starting Sukima on " + host + ":" + str(port))

    try:
        database.init()
        log("Database ready")
    except Exception as e:
        log("Database init failed: " + str(e))

    socketio.init_app(app)
    socketio.run(
        app,
        host=host,
        port=port,
        debug=False,
        use_reloader=False,
        allow_unsafe_werkzeug=True
    )


if __name__ == "__main__":
    main()
