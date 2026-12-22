import os

import psycopg

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/edi")


def get_conn():
    return psycopg.connect(DATABASE_URL)


def init_db():
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS files (
                    name TEXT PRIMARY KEY,
                    content_type TEXT,
                    data BYTEA NOT NULL
                )
                """
            )
        conn.commit()


def upload_file_to_db(name: str, data: bytes, content_type: str | None) -> None:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO files (name, content_type, data) VALUES (%s, %s, %s)",
                (name, content_type, data),
            )
        conn.commit()


def get_file_from_db(name: str):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT content_type, data FROM files WHERE name = %s", (name,))
            return cur.fetchone()
