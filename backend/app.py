"""Flask entry point for the Personal Task Assistant backend."""

from flask import Flask, jsonify, request, send_from_directory

from ai_assistant import AssistantNotConfiguredError, prepare_suggestion
from database import connection

app = Flask(
    __name__,
    static_folder="../frontend",
    static_url_path="",
)


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    """Report API and database readiness without hiding connection failures."""
    try:
        with connection() as db:
            cursor = db.cursor()
            try:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            finally:
                cursor.close()
    except RuntimeError as exc:
        return jsonify({"api": "ready", "database": "not_connected", "detail": str(exc)}), 503
    return jsonify({"api": "ready", "database": "connected"})


@app.post("/api/assistant/suggestions")
def assistant_suggestions():
    """Expose the explicit unconfigured state; never return a fake AI result."""
    payload = request.get_json(silent=True) or {}
    message = payload.get("message", "")
    try:
        suggestion = prepare_suggestion(message, payload.get("context"))
    except AssistantNotConfiguredError as exc:
        return jsonify({"error": str(exc), "connected": False}), 503
    return jsonify({"suggestion": suggestion, "connected": True})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
