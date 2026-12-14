"""MySQL connection and schema helpers for the Daylight API."""

import os
from contextlib import contextmanager


def get_connection():
    """Create a MySQL connection using environment-based configuration."""
    try:
        import mysql.connector
    except ImportError as exc:
        raise RuntimeError(
            "MySQL support is unavailable. Install backend/requirements.txt."
        ) from exc

    try:
        return mysql.connector.connect(
            host=os.getenv("MYSQL_HOST", "127.0.0.1"),
            port=int(os.getenv("MYSQL_PORT", "3306")),
            user=os.getenv("MYSQL_USER", "root"),
            password=os.getenv("MYSQL_PASSWORD", ""),
            database=os.getenv("MYSQL_DATABASE", "personal_task_assistant"),
            connection_timeout=5,
        )
    except mysql.connector.Error as exc:
        raise RuntimeError(f"Could not connect to MySQL: {exc}") from exc


@contextmanager
def connection():
    """Yield a connection and reliably close it after use."""
    db = get_connection()
    try:
        yield db
    finally:
        db.close()


def initialize_schema():
    """Create the initial task and calendar-event tables if missing."""
    statements = (
        """
        CREATE TABLE IF NOT EXISTS tasks (
            id VARCHAR(64) PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            due_date DATE NOT NULL,
            due_time TIME NULL,
            priority ENUM('high', 'medium', 'low') NOT NULL DEFAULT 'medium',
            notes TEXT NULL,
            completed BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS calendar_events (
            id VARCHAR(64) PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            event_date DATE NOT NULL,
            event_time TIME NULL,
            notes TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
    )
    with connection() as db:
        cursor = db.cursor()
        try:
            for statement in statements:
                cursor.execute(statement)
            db.commit()
        finally:
            cursor.close()
