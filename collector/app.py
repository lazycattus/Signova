"""
Signova collector: a SMALL, SEPARATE backend that only stores sign clips recorded on the /collect page.

It has its own database and its own Render service, so it never touches the nurse / report backend (backend/).
What it stores: only the numbers MediaPipe makes from the camera (153 numbers per frame). No video, no pictures.

Environment variables:
    DATABASE_URL     Neon (or any) Postgres connection string. Not set = a local SQLite file (for testing only).
    COLLECT_CODE     the access code you give to people who record (they type it on the page)
    ADMIN_TOKEN      a long secret, only you use it to pull the clips (ml/pull_collected.py)
    ALLOWED_ORIGINS  the website addresses allowed to call this, comma separated, e.g. https://signova.vercel.app
"""
import hmac
import json
import math
import os
import re
from datetime import datetime, timezone

from flask import Flask, jsonify, request
from sqlalchemy import Column, DateTime, Integer, MetaData, String, Table, Text, create_engine, delete, func, insert, select

FEATURE_COUNT = 153  # must match ml/features.py and frontend/src/lib/features.js
MIN_FRAMES, MAX_FRAMES = 4, 160
PARTICIPANT = re.compile(r"^[A-Za-z0-9_-]{1,12}$")
SIGN = re.compile(r"^[a-z_]{1,32}$")


def database_url():
    url = os.environ.get("DATABASE_URL", "").strip()
    if not url:
        return "sqlite:///" + os.path.join(os.path.dirname(os.path.abspath(__file__)), "collector_dev.db")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]  # psycopg 3
    return url


metadata = MetaData()
clips = Table(
    "collected_clips", metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("participant", String(12), nullable=False, index=True),
    Column("sign", String(32), nullable=False),
    Column("n_frames", Integer, nullable=False),
    Column("frames", Text, nullable=False),  # JSON list of lists of numbers
    Column("device", String(120)),
    Column("created_at", DateTime(timezone=True), nullable=False),
)


def create_app(engine=None):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 1024 * 1024  # one clip is about 50 KB
    engine = engine or create_engine(database_url(), pool_pre_ping=True)
    metadata.create_all(engine)
    allowed = [o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]

    @app.after_request
    def cors(resp):
        origin = request.headers.get("Origin", "")
        local = origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1")
        if origin and (origin.rstrip("/") in allowed or local):
            resp.headers["Access-Control-Allow-Origin"] = origin
            resp.headers["Vary"] = "Origin"
            resp.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Collect-Code, X-Admin-Token"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
        return resp

    def same(a, b):
        return bool(a) and bool(b) and hmac.compare_digest(a.encode(), b.encode())

    def need_code():
        expected = os.environ.get("COLLECT_CODE", "")
        if not expected:
            return jsonify(error="The server has no COLLECT_CODE set."), 503
        if not same(request.headers.get("X-Collect-Code", ""), expected):
            return jsonify(error="Wrong access code."), 401
        return None

    def need_admin():
        expected = os.environ.get("ADMIN_TOKEN", "")
        if not expected:
            return jsonify(error="The server has no ADMIN_TOKEN set."), 503
        if not same(request.headers.get("X-Admin-Token", ""), expected):
            return jsonify(error="Wrong admin token."), 401
        return None

    @app.get("/health")
    def health():
        with engine.connect() as c:
            c.execute(select(1))
        return jsonify(ok=True)

    def counts_for(participant):
        with engine.connect() as c:
            rows = c.execute(select(clips.c.sign, func.count()).where(clips.c.participant == participant).group_by(clips.c.sign)).all()
        return {sign: n for sign, n in rows}

    @app.post("/api/collect/clips")
    def add_clip():
        bad = need_code()
        if bad:
            return bad
        data = request.get_json(silent=True) or {}
        participant, sign, frames = data.get("participant"), data.get("sign"), data.get("frames")
        if not isinstance(participant, str) or not PARTICIPANT.match(participant):
            return jsonify(error="Signer code must be 1-12 letters or numbers, e.g. P03."), 400
        if not isinstance(sign, str) or not SIGN.match(sign):
            return jsonify(error="Unknown sign name."), 400
        if data.get("consent") is not True:
            return jsonify(error="Consent is required."), 400
        if not isinstance(frames, list) or not (MIN_FRAMES <= len(frames) <= MAX_FRAMES):
            return jsonify(error=f"A clip needs {MIN_FRAMES}-{MAX_FRAMES} frames."), 400
        for f in frames:
            if not isinstance(f, list) or len(f) != FEATURE_COUNT:
                return jsonify(error=f"Every frame needs {FEATURE_COUNT} numbers."), 400
            for v in f:
                if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or abs(v) > 1000:
                    return jsonify(error="Frames must contain only normal numbers."), 400
        device = str(data.get("device") or "")[:120]
        with engine.begin() as c:
            res = c.execute(insert(clips).values(
                participant=participant, sign=sign, n_frames=len(frames), frames=json.dumps(frames, separators=(",", ":")),
                device=device, created_at=datetime.now(timezone.utc)))
            new_id = res.inserted_primary_key[0]
        return jsonify(id=new_id, count=counts_for(participant).get(sign, 0)), 201

    @app.get("/api/collect/summary")
    def summary():
        bad = need_code()
        if bad:
            return bad
        participant = request.args.get("participant", "")
        if not PARTICIPANT.match(participant):
            return jsonify(error="Signer code must be 1-12 letters or numbers."), 400
        return jsonify(counts=counts_for(participant))

    @app.delete("/api/collect/clips/<int:clip_id>")
    def undo(clip_id):
        bad = need_code()
        if bad:
            return bad
        participant = request.args.get("participant", "")
        with engine.begin() as c:
            res = c.execute(delete(clips).where(clips.c.id == clip_id, clips.c.participant == participant))
        if res.rowcount == 0:
            return jsonify(error="Clip not found."), 404
        return jsonify(ok=True)

    @app.get("/api/collect/export")
    def export():
        bad = need_admin()
        if bad:
            return bad
        participant = request.args.get("participant", "")
        if not PARTICIPANT.match(participant):
            return jsonify(error="Signer code must be 1-12 letters or numbers."), 400
        after = request.args.get("after", default=0, type=int)
        limit = min(request.args.get("limit", default=100, type=int), 200)
        with engine.connect() as c:
            rows = c.execute(select(clips).where(clips.c.participant == participant, clips.c.id > after).order_by(clips.c.id).limit(limit)).all()
        out = [{"id": r.id, "sign": r.sign, "frames": json.loads(r.frames)} for r in rows]
        return jsonify(clips=out, next_after=out[-1]["id"] if out else after)

    @app.get("/api/collect/participants")
    def participants():
        bad = need_admin()
        if bad:
            return bad
        with engine.connect() as c:
            rows = c.execute(select(clips.c.participant, func.count()).group_by(clips.c.participant)).all()
        return jsonify(participants={p: n for p, n in rows})

    return app


app = create_app() if os.environ.get("COLLECTOR_NO_AUTOSTART") != "1" else None
