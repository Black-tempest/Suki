import os
import time
from utils import log, now_ms

TURSO_URL = os.environ.get("TURSO_URL", "").strip()
TURSO_TOKEN = os.environ.get("TURSO_TOKEN", "").strip()

_has_libsql = False
try:
    import libsql_experimental as libsql
    _has_libsql = True
except ImportError:
    pass

DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "data",
    "sukima.db"
)

_use_turso = False


def _create_conn():
    global _use_turso
    if TURSO_URL and TURSO_TOKEN and _has_libsql:
        _use_turso = True
        return libsql.connect(database=TURSO_URL, auth_token=TURSO_TOKEN)
    import sqlite3
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    _use_turso = False
    return sqlite3.connect(DB_PATH, check_same_thread=False)


def _is_stale_error(e):
    msg = str(e).lower()
    signals = [
        "stream was idle",
        "cannot commit",
        "no transaction is active",
        "sqlite_busy",
        "stream error",
        "connection closed",
        "connection reset",
        "broken pipe",
    ]
    for s in signals:
        if s in msg:
            return True
    return False


def _run_with_retry(operation):
    last_err = None
    for attempt in range(4):
        conn = None
        try:
            conn = _create_conn()
            result = operation(conn)
            try:
                conn.close()
            except Exception:
                pass
            return result
        except Exception as e:
            last_err = e
            try:
                if conn:
                    conn.close()
            except Exception:
                pass
            if _is_stale_error(e) and attempt < 3:
                wait = 0.3 * (attempt + 1)
                log("DB stale, retry " + str(attempt + 1) + "/3 in " + str(wait) + "s")
                time.sleep(wait)
                continue
            raise
    if last_err:
        raise last_err


def _row_to_dict(cur, row):
    if row is None:
        return None
    if isinstance(row, dict):
        return row
    if hasattr(row, "keys"):
        try:
            return dict(row)
        except Exception:
            pass
    if cur.description:
        cols = [d[0] for d in cur.description]
        return dict(zip(cols, row))
    return row


def _safe_alter(cur, table, column, definition):
    try:
        cur.execute("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition)
    except Exception:
        pass


def init():
    def op(conn):
        cur = conn.cursor()

        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                display_name TEXT,
                avatar TEXT,
                cover TEXT,
                bio TEXT DEFAULT '',
                location TEXT,
                verified INTEGER DEFAULT 0,
                relation_mode TEXT DEFAULT 'friends',
                created_at INTEGER
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at INTEGER,
                expires_at INTEGER,
                ip TEXT,
                user_agent TEXT,
                last_seen INTEGER,
                fingerprint TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS follows (
                follower_id INTEGER NOT NULL,
                following_id INTEGER NOT NULL,
                created_at INTEGER,
                PRIMARY KEY (follower_id, following_id),
                FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS friend_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                from_user INTEGER NOT NULL,
                to_user INTEGER NOT NULL,
                status TEXT DEFAULT 'pending',
                created_at INTEGER,
                FOREIGN KEY (from_user) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (to_user) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                content TEXT NOT NULL,
                image TEXT,
                media_url TEXT,
                media_type TEXT,
                created_at INTEGER,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS post_likes (
                post_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                reaction TEXT DEFAULT '❤️',
                created_at INTEGER,
                PRIMARY KEY (post_id, user_id),
                FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS post_comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                content TEXT NOT NULL,
                created_at INTEGER,
                FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS groups_table (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                owner_id INTEGER NOT NULL,
                is_private INTEGER DEFAULT 0,
                avatar TEXT,
                theme TEXT DEFAULT 'default',
                join_mode TEXT DEFAULT 'open',
                invite_code TEXT,
                created_at INTEGER,
                FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS group_members (
                group_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                role TEXT DEFAULT 'member',
                joined_at INTEGER,
                PRIMARY KEY (group_id, user_id),
                FOREIGN KEY (group_id) REFERENCES groups_table(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS group_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                group_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                content TEXT NOT NULL,
                created_at INTEGER,
                FOREIGN KEY (group_id) REFERENCES groups_table(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS group_join_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                group_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                invited_by INTEGER,
                status TEXT DEFAULT 'pending',
                created_at INTEGER,
                FOREIGN KEY (group_id) REFERENCES groups_table(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS private_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                from_user INTEGER NOT NULL,
                to_user INTEGER NOT NULL,
                content TEXT NOT NULL,
                is_read INTEGER DEFAULT 0,
                created_at INTEGER,
                FOREIGN KEY (from_user) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (to_user) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                ref_id INTEGER,
                text TEXT,
                is_read INTEGER DEFAULT 0,
                created_at INTEGER,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS stories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                media_url TEXT NOT NULL,
                media_type TEXT DEFAULT 'image',
                caption TEXT DEFAULT '',
                created_at INTEGER,
                expires_at INTEGER,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS story_views (
                story_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                viewed_at INTEGER,
                PRIMARY KEY (story_id, user_id),
                FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS login_attempts (
                username TEXT PRIMARY KEY,
                attempts INTEGER DEFAULT 0,
                locked_until INTEGER DEFAULT 0,
                last_attempt INTEGER
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS connection_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                ip TEXT,
                user_agent TEXT,
                device TEXT,
                created_at INTEGER,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        cur.execute("""
            CREATE TABLE IF NOT EXISTS password_resets (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at INTEGER,
                used INTEGER DEFAULT 0,
                created_at INTEGER,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        _safe_alter(cur, "users", "cover", "TEXT")
        _safe_alter(cur, "users", "location", "TEXT")
        _safe_alter(cur, "users", "verified", "INTEGER DEFAULT 0")
        _safe_alter(cur, "users", "relation_mode", "TEXT DEFAULT 'friends'")
        _safe_alter(cur, "posts", "media_url", "TEXT")
        _safe_alter(cur, "posts", "media_type", "TEXT")
        _safe_alter(cur, "post_likes", "reaction", "TEXT DEFAULT '❤️'")
        _safe_alter(cur, "sessions", "ip", "TEXT")
        _safe_alter(cur, "sessions", "user_agent", "TEXT")
        _safe_alter(cur, "sessions", "last_seen", "INTEGER")
        _safe_alter(cur, "sessions", "fingerprint", "TEXT")
        _safe_alter(cur, "groups_table", "avatar", "TEXT")
        _safe_alter(cur, "groups_table", "theme", "TEXT DEFAULT 'default'")
        _safe_alter(cur, "groups_table", "join_mode", "TEXT DEFAULT 'open'")
        _safe_alter(cur, "groups_table", "invite_code", "TEXT")

        conn.commit()

    _run_with_retry(op)
    log("Database initialized (" + ("Turso" if _use_turso else "SQLite local") + ")")


def execute(query, params=(), commit=True):
    def op(conn):
        cur = conn.cursor()
        cur.execute(query, params)
        if commit:
            conn.commit()
        return cur
    return _run_with_retry(op)


def execute_last_id(query, params=()):
    def op(conn):
        cur = conn.cursor()
        cur.execute(query, params)
        conn.commit()

        if _use_turso:
            try:
                cur.execute("SELECT last_insert_rowid() AS lid")
                row = cur.fetchone()
                d = _row_to_dict(cur, row)
                if d and d.get("lid") is not None:
                    return d["lid"]
            except Exception:
                pass

        return getattr(cur, "lastrowid", None)
    return _run_with_retry(op)


def fetch_one(query, params=()):
    def op(conn):
        cur = conn.cursor()
        cur.execute(query, params)
        row = cur.fetchone()
        return _row_to_dict(cur, row)
    return _run_with_retry(op)


def fetch_all(query, params=()):
    def op(conn):
        cur = conn.cursor()
        cur.execute(query, params)
        rows = cur.fetchall()
        return [_row_to_dict(cur, r) for r in rows]
    return _run_with_retry(op)


def get_user_by_id(uid):
    if uid is None:
        return None
    return fetch_one("SELECT * FROM users WHERE id = ?", (uid,))


def get_user_by_username(username):
    return fetch_one("SELECT * FROM users WHERE username = ?", (username,))


def get_user_by_email(email):
    return fetch_one("SELECT * FROM users WHERE email = ?", (email,))


def create_user(username, email, password_hash, display_name):
    user_id = execute_last_id(
        "INSERT INTO users (username, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)",
        (username, email, password_hash, display_name, now_ms())
    )
    if user_id:
        return user_id
    user = get_user_by_username(username)
    return user["id"] if user else None


def update_user(uid, fields):
    allowed = ["display_name", "avatar", "cover", "bio", "location", "password_hash", "verified", "relation_mode"]
    sets = []
    values = []
    for k, v in fields.items():
        if k in allowed:
            sets.append(k + " = ?")
            values.append(v)
    if not sets:
        return False
    values.append(uid)
    execute("UPDATE users SET " + ", ".join(sets) + " WHERE id = ?", tuple(values))
    return True


def create_session(token, user_id, expires_at, ip=None, user_agent=None, fingerprint=None):
    execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at, ip, user_agent, last_seen, fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (token, user_id, now_ms(), expires_at, ip, user_agent, now_ms(), fingerprint)
    )


def get_session(token):
    return fetch_one("SELECT * FROM sessions WHERE token = ?", (token,))


def update_session_last_seen(token):
    execute("UPDATE sessions SET last_seen = ? WHERE token = ?", (now_ms(), token))


def delete_session(token):
    execute("DELETE FROM sessions WHERE token = ?", (token,))


def delete_user_sessions(user_id, except_token=None):
    if except_token:
        execute("DELETE FROM sessions WHERE user_id = ? AND token != ?", (user_id, except_token))
    else:
        execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def delete_expired_sessions():
    execute("DELETE FROM sessions WHERE expires_at < ?", (now_ms(),))


def get_user_sessions(user_id):
    return fetch_all(
        "SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen DESC",
        (user_id, now_ms())
    )


def add_login_attempt(username):
    row = fetch_one("SELECT * FROM login_attempts WHERE username = ?", (username,))
    if row:
        attempts = (row["attempts"] or 0) + 1
        execute(
            "UPDATE login_attempts SET attempts = ?, last_attempt = ? WHERE username = ?",
            (attempts, now_ms(), username)
        )
        return attempts
    execute(
        "INSERT INTO login_attempts (username, attempts, last_attempt) VALUES (?, 1, ?)",
        (username, now_ms())
    )
    return 1


def reset_login_attempts(username):
    execute("DELETE FROM login_attempts WHERE username = ?", (username,))


def lock_user(username, duration_ms):
    row = fetch_one("SELECT * FROM login_attempts WHERE username = ?", (username,))
    if row:
        execute(
            "UPDATE login_attempts SET locked_until = ? WHERE username = ?",
            (now_ms() + duration_ms, username)
        )
    else:
        execute(
            "INSERT INTO login_attempts (username, attempts, locked_until, last_attempt) VALUES (?, 0, ?, ?)",
            (username, now_ms() + duration_ms, now_ms())
        )


def get_login_attempts(username):
    return fetch_one("SELECT * FROM login_attempts WHERE username = ?", (username,))


def add_connection_history(user_id, ip, user_agent, device):
    execute(
        "INSERT INTO connection_history (user_id, ip, user_agent, device, created_at) VALUES (?, ?, ?, ?, ?)",
        (user_id, ip, user_agent, device, now_ms())
    )


def has_connection_from(user_id, device):
    if not device:
        return True
    row = fetch_one(
        "SELECT 1 FROM connection_history WHERE user_id = ? AND device = ? LIMIT 1",
        (user_id, device)
    )
    return bool(row)


def get_connection_history(user_id):
    return fetch_all(
        "SELECT * FROM connection_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20",
        (user_id,)
    )


def create_password_reset(token, user_id, expires_at):
    execute(
        "INSERT INTO password_resets (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (token, user_id, expires_at, now_ms())
    )


def get_password_reset(token):
    return fetch_one("SELECT * FROM password_resets WHERE token = ?", (token,))


def mark_password_reset_used(token):
    execute("UPDATE password_resets SET used = 1 WHERE token = ?", (token,))


def delete_expired_password_resets():
    execute("DELETE FROM password_resets WHERE expires_at < ? OR used = 1", (now_ms(),))


# ============================================================
# GROUPES — helpers
# ============================================================

def get_group_by_id(group_id):
    return fetch_one("SELECT * FROM groups_table WHERE id = ?", (group_id,))


def get_group_by_invite_code(code):
    if not code:
        return None
    return fetch_one("SELECT * FROM groups_table WHERE invite_code = ?", (code,))


def update_group(group_id, fields):
    allowed = ["name", "description", "avatar", "theme", "join_mode", "invite_code", "is_private"]
    sets = []
    values = []
    for k, v in fields.items():
        if k in allowed:
            sets.append(k + " = ?")
            values.append(v)
    if not sets:
        return False
    values.append(group_id)
    execute("UPDATE groups_table SET " + ", ".join(sets) + " WHERE id = ?", tuple(values))
    return True


def is_group_member(group_id, user_id):
    row = fetch_one(
        "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
        (group_id, user_id)
    )
    return row


def is_group_admin(group_id, user_id):
    row = is_group_member(group_id, user_id)
    if not row:
        return False
    return row["role"] in ("owner", "admin")


def add_group_member(group_id, user_id, role="member"):
    execute("""
        INSERT INTO group_members (group_id, user_id, role, joined_at)
        VALUES (?, ?, ?, ?)
    """, (group_id, user_id, role, now_ms()))


def remove_group_member(group_id, user_id):
    execute(
        "DELETE FROM group_members WHERE group_id = ? AND user_id = ?",
        (group_id, user_id)
    )


def get_group_members(group_id):
    return fetch_all("""
        SELECT u.*, m.role, m.joined_at FROM group_members m
        INNER JOIN users u ON u.id = m.user_id
        WHERE m.group_id = ?
        ORDER BY
            CASE m.role
                WHEN 'owner' THEN 1
                WHEN 'admin' THEN 2
                ELSE 3
            END,
            m.joined_at ASC
    """, (group_id,))


def count_group_members(group_id):
    row = fetch_one(
        "SELECT COUNT(*) AS c FROM group_members WHERE group_id = ?",
        (group_id,)
    )
    return row["c"] if row else 0


def list_user_groups(user_id):
    return fetch_all("""
        SELECT g.*, m.role AS my_role FROM groups_table g
        INNER JOIN group_members m ON m.group_id = g.id
        WHERE m.user_id = ?
        ORDER BY g.created_at DESC
    """, (user_id,))


def create_group_join_request(group_id, user_id, invited_by=None):
    execute("""
        INSERT INTO group_join_requests (group_id, user_id, invited_by, status, created_at)
        VALUES (?, ?, ?, 'pending', ?)
    """, (group_id, user_id, invited_by, now_ms()))


def get_pending_request(group_id, user_id):
    return fetch_one("""
        SELECT * FROM group_join_requests
        WHERE group_id = ? AND user_id = ? AND status = 'pending'
        LIMIT 1
    """, (group_id, user_id))


def list_pending_requests(group_id):
    return fetch_all("""
        SELECT r.*, u.username, u.display_name, u.avatar, u.verified
        FROM group_join_requests r
        INNER JOIN users u ON u.id = r.user_id
        WHERE r.group_id = ? AND r.status = 'pending'
        ORDER BY r.created_at DESC
    """, (group_id,))


def update_join_request_status(request_id, status):
    execute(
        "UPDATE group_join_requests SET status = ? WHERE id = ?",
        (status, request_id)
    )


def delete_join_request(group_id, user_id):
    execute(
        "DELETE FROM group_join_requests WHERE group_id = ? AND user_id = ?",
        (group_id, user_id)
    )


# ============================================================
# AMIS — helpers
# ============================================================

def create_friend_request(from_user, to_user):
    existing = get_friend_request(from_user, to_user)
    if existing:
        return existing
    execute("""
        INSERT INTO friend_requests (from_user, to_user, status, created_at)
        VALUES (?, ?, 'pending', ?)
    """, (from_user, to_user, now_ms()))


def get_friend_request(from_user, to_user):
    return fetch_one("""
        SELECT * FROM friend_requests
        WHERE ((from_user = ? AND to_user = ?)
            OR (from_user = ? AND to_user = ?))
          AND status = 'pending'
        LIMIT 1
    """, (from_user, to_user, to_user, from_user))


def get_friend_request_by_id(request_id):
    return fetch_one("SELECT * FROM friend_requests WHERE id = ?", (request_id,))


def list_friend_requests_received(user_id):
    return fetch_all("""
        SELECT r.id, r.from_user, r.created_at,
               u.username, u.display_name, u.avatar, u.verified
        FROM friend_requests r
        INNER JOIN users u ON u.id = r.from_user
        WHERE r.to_user = ? AND r.status = 'pending'
        ORDER BY r.created_at DESC
    """, (user_id,))


def list_friend_requests_sent(user_id):
    return fetch_all("""
        SELECT r.id, r.to_user, r.created_at,
               u.username, u.display_name, u.avatar, u.verified
        FROM friend_requests r
        INNER JOIN users u ON u.id = r.to_user
        WHERE r.from_user = ? AND r.status = 'pending'
        ORDER BY r.created_at DESC
    """, (user_id,))


def update_friend_request_status(request_id, status):
    execute(
        "UPDATE friend_requests SET status = ? WHERE id = ?",
        (status, request_id)
    )


def delete_friend_request_between(user1, user2):
    execute("""
        DELETE FROM friend_requests
        WHERE (from_user = ? AND to_user = ?)
           OR (from_user = ? AND to_user = ?)
    """, (user1, user2, user2, user1))


def count_friends(user_id):
    row = fetch_one("""
        SELECT COUNT(*) AS c FROM follows
        WHERE follower_id = ? OR following_id = ?
    """, (user_id, user_id))
    return row["c"] if row else 0


def list_friends(user_id):
    return fetch_all("""
        SELECT u.* FROM users u
        WHERE u.id IN (
            SELECT CASE
                WHEN follower_id = ? THEN following_id
                ELSE follower_id
            END AS friend_id
            FROM follows
            WHERE follower_id = ? OR following_id = ?
        )
        AND u.id != ?
        ORDER BY u.display_name ASC
    """, (user_id, user_id, user_id, user_id))


def are_friends(user1, user2):
    row = fetch_one("""
        SELECT 1 FROM follows
        WHERE follower_id = ? AND following_id = ?
        LIMIT 1
    """, (user1, user2))
    return bool(row)
