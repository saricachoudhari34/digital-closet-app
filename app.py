import os
import json
import sqlite3
import base64
import time
import requests
import replicate
from flask import Flask, render_template, request, jsonify, session
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "dev-only-change-me")

DB = "closet.db"

def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS clothes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                vibes TEXT DEFAULT '[]',
                weathers TEXT DEFAULT '[]',
                color TEXT DEFAULT '',
                is_favorite INTEGER DEFAULT 0,
                in_laundry INTEGER DEFAULT 0,
                image_data TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS saved_looks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                label TEXT NOT NULL,
                item_ids TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.commit()

init_db()

@app.route("/")
def index():
    return render_template("index.html")

# ── CLOTHES ──────────────────────────────────────────
@app.route("/api/clothes", methods=["GET"])
def get_clothes():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM clothes ORDER BY created_at DESC").fetchall()
    items = []
    for r in rows:
        items.append({
            "id": r["id"],
            "name": r["name"],
            "category": r["category"],
            "vibes": json.loads(r["vibes"]),
            "weathers": json.loads(r["weathers"]),
            "color": r["color"],
            "is_favorite": bool(r["is_favorite"]),
            "in_laundry": bool(r["in_laundry"]),
            "image_data": r["image_data"],
        })
    return jsonify(items)

@app.route("/api/clothes", methods=["POST"])
def add_clothing():
    data = request.get_json()
    with get_db() as conn:
        cursor = conn.execute("""
            INSERT INTO clothes (name, category, vibes, weathers, color, is_favorite, in_laundry, image_data)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            data["name"],
            data["category"],
            json.dumps(data.get("vibes", [])),
            json.dumps(data.get("weathers", [])),
            data.get("color", ""),
            int(data.get("is_favorite", False)),
            int(data.get("in_laundry", False)),
            data.get("image_data", ""),
        ))
        conn.commit()
    return jsonify({"success": True, "id": cursor.lastrowid})

@app.route("/api/clothes/<int:item_id>", methods=["PATCH"])
def update_clothing(item_id):
    data = request.get_json()
    fields, values = [], []
    for key in ["name", "is_favorite", "in_laundry", "vibes", "weathers", "color"]:
        if key in data:
            fields.append(f"{key} = ?")
            val = data[key]
            if key in ("vibes", "weathers"):
                val = json.dumps(val)
            elif key in ("is_favorite", "in_laundry"):
                val = int(val)
            values.append(val)
    if not fields:
        return jsonify({"error": "Nothing to update"}), 400
    values.append(item_id)
    with get_db() as conn:
        conn.execute(f"UPDATE clothes SET {', '.join(fields)} WHERE id = ?", values)
        conn.commit()
    return jsonify({"success": True})

@app.route("/api/clothes/<int:item_id>", methods=["DELETE"])
def delete_clothing(item_id):
    with get_db() as conn:
        conn.execute("DELETE FROM clothes WHERE id = ?", (item_id,))
        conn.commit()
    return jsonify({"success": True})

# ── SAVED LOOKS ───────────────────────────────────────
@app.route("/api/looks", methods=["GET"])
def get_looks():
    with get_db() as conn:
        looks = conn.execute("SELECT * FROM saved_looks ORDER BY created_at DESC").fetchall()
        all_clothes = {
            r["id"]: {
                "id": r["id"],
                "name": r["name"],
                "category": r["category"],
                "image_data": r["image_data"]
            }
            for r in conn.execute("SELECT id, name, category, image_data FROM clothes").fetchall()
        }
    result = []
    for look in looks:
        ids = json.loads(look["item_ids"])
        result.append({
            "id": look["id"],
            "label": look["label"],
            "created_at": look["created_at"],
            "items": [all_clothes[i] for i in ids if i in all_clothes]
        })
    return jsonify(result)

@app.route("/api/looks", methods=["POST"])
def save_look():
    data = request.get_json()
    with get_db() as conn:
        conn.execute(
            "INSERT INTO saved_looks (label, item_ids) VALUES (?, ?)",
            (data["label"], json.dumps(data["item_ids"]))
        )
        conn.commit()
    return jsonify({"success": True})

@app.route("/api/looks/<int:look_id>", methods=["DELETE"])
def delete_look(look_id):
    with get_db() as conn:
        conn.execute("DELETE FROM saved_looks WHERE id = ?", (look_id,))
        conn.commit()
    return jsonify({"success": True})

# ── AI STYLIST (OLLAMA) ───────────────────────────────
@app.route("/api/stylist", methods=["POST"])
def ai_stylist():
    data = request.get_json()
    question = data.get("question", "")
    closet_summary = data.get("closet_summary", "")

    prompt = f"""You are a friendly personal fashion stylist AI assistant.
The user has these clothes in their closet:
{closet_summary}

User asks: {question}

Give a helpful, specific, friendly styling suggestion in 3-4 sentences. Be conversational and encouraging."""

    try:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {os.getenv('GROQ_API_KEY')}"},
            json={
                "model": os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"),
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.7,
                "max_tokens": 1024,
            },
            timeout=30,
        )
        response.raise_for_status()
        return jsonify({"reply": response.json()["choices"][0]["message"]["content"]})
    except Exception as e:
        return jsonify({"error": f"Stylist error: {e}. Check GROQ_API_KEY in your .env"}), 500

# ── VIRTUAL TRY-ON (REPLICATE) ────────────────────────
@app.route("/api/tryon", methods=["POST"])
def virtual_tryon():
    person_file = request.files.get("person")
    garment_id = request.form.get("garment_id")

    if not person_file:
        return jsonify({"error": "No person photo provided"}), 400
    if not garment_id:
        return jsonify({"error": "No garment selected"}), 400

    with get_db() as conn:
        row = conn.execute(
            "SELECT image_data FROM clothes WHERE id = ?", (garment_id,)
        ).fetchone()

    if not row or not row["image_data"]:
        return jsonify({"error": "Garment not found"}), 404

    try:
        # Convert person photo to base64 URI
        person_bytes = person_file.read()
        person_b64 = base64.b64encode(person_bytes).decode("utf-8")
        person_uri = f"data:{person_file.mimetype};base64,{person_b64}"

        # Garment is already stored as base64 data URI
        garment_uri = row["image_data"]

        # Run IDM-VTON on Replicate
        output = replicate.run(
            "cuuupid/idm-vton:906425dbca90663ff5427624839572cc56ea7d380343d13e2a4c4b09d3f0c30f",
            input={
                "human_img": person_uri,
                "garm_img": garment_uri,
                "garment_des": "clothing item",
                "is_checked": True,
                "is_checked_crop": False,
                "denoise_steps": 30,
                "seed": 42
            }
        )

        # output is a URL string
        result_url = output if isinstance(output, str) else output[0]
        return jsonify({"result_url": result_url})

    except replicate.exceptions.ReplicateError as e:
        return jsonify({"error": f"Replicate error: {str(e)}"}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=os.getenv("FLASK_DEBUG") == "1")
