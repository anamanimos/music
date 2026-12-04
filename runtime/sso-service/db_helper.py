import json
import sqlite3
import sys


def get_conn(db_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 15000")
    return conn


def main() -> int:
    payload = json.load(sys.stdin)
    action = payload.get("action")
    db_path = payload["dbPath"]

    conn = get_conn(db_path)
    try:
        cur = conn.cursor()

        if action == "find_or_prepare":
            email = (payload.get("email") or "").strip().lower()
            username_hint = (payload.get("usernameHint") or "").strip()

            row = cur.execute(
                "SELECT id, user_name, name, email, password, is_admin, token_epoch "
                "FROM user WHERE LOWER(email) = ? LIMIT 1",
                (email,),
            ).fetchone()
            matched_by = "email"

            if row is None and username_hint:
                row = cur.execute(
                    "SELECT id, user_name, name, email, password, is_admin, token_epoch "
                    "FROM user WHERE LOWER(user_name) = LOWER(?) AND (email IS NULL OR TRIM(email) = '') LIMIT 1",
                    (username_hint,),
                ).fetchone()
                matched_by = "username_empty_email"

            jwt_row = cur.execute(
                "SELECT value FROM property WHERE id = 'JWTSecret' LIMIT 1"
            ).fetchone()
            jwt_secret_enc = jwt_row["value"] if jwt_row else ""

            if row is not None:
                print(
                    json.dumps(
                        {
                            "found": True,
                            "matchedBy": matched_by,
                            "user": dict(row),
                            "jwtSecretEnc": jwt_secret_enc,
                        }
                    )
                )
                return 0

            # Compute a unique username that does not collide with any existing user
            base = username_hint or "user"
            candidate = base
            suffix = 2
            while (
                cur.execute(
                    "SELECT 1 FROM user WHERE LOWER(user_name) = LOWER(?) LIMIT 1",
                    (candidate,),
                ).fetchone()
                is not None
            ):
                candidate = f"{base}_{suffix}"
                suffix += 1

            print(
                json.dumps(
                    {
                        "found": False,
                        "desiredUsername": candidate,
                        "jwtSecretEnc": jwt_secret_enc,
                    }
                )
            )
            return 0

        if action == "finalize_user":
            user_name = payload["userName"]
            email = payload.get("email") or ""
            name = payload.get("name") or user_name
            set_admin = payload.get("setAdmin")
            touch_login = bool(payload.get("touchLogin", True))

            row = cur.execute(
                "SELECT id, user_name, name, email, password, is_admin, token_epoch "
                "FROM user WHERE LOWER(user_name) = LOWER(?) LIMIT 1",
                (user_name,),
            ).fetchone()
            if row is None:
                print(json.dumps({"found": False}))
                return 0

            new_email = row["email"] if (row["email"] or "").strip() else email
            new_name = name if name else row["name"]
            new_admin = row["is_admin"]
            if set_admin is True:
                new_admin = 1
            elif set_admin is False:
                new_admin = 0

            if touch_login:
                cur.execute(
                    "UPDATE user SET email = ?, name = ?, is_admin = ?, last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
                    (new_email, new_name, new_admin, row["id"]),
                )
            else:
                cur.execute(
                    "UPDATE user SET email = ?, name = ?, is_admin = ?, updated_at = datetime('now') WHERE id = ?",
                    (new_email, new_name, new_admin, row["id"]),
                )
            conn.commit()

            updated = cur.execute(
                "SELECT id, user_name, name, email, password, is_admin, token_epoch FROM user WHERE id = ? LIMIT 1",
                (row["id"],),
            ).fetchone()
            jwt_row = cur.execute(
                "SELECT value FROM property WHERE id = 'JWTSecret' LIMIT 1"
            ).fetchone()

            print(
                json.dumps(
                    {
                        "found": True,
                        "user": dict(updated),
                        "jwtSecretEnc": jwt_row["value"] if jwt_row else "",
                    }
                )
            )
            return 0

        raise ValueError(f"Unknown action: {action}")
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
