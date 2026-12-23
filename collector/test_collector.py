import os
os.environ["COLLECTOR_NO_AUTOSTART"] = "1"
os.environ["COLLECT_CODE"] = "letmein"
os.environ["ADMIN_TOKEN"] = "adminsecret"
os.environ["ALLOWED_ORIGINS"] = "https://signova.example"
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
import app as collector

client = collector.create_app(create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})).test_client()
H = {"X-Collect-Code": "letmein"}
A = {"X-Admin-Token": "adminsecret"}
frames = lambda n=30: [[0.1] * 153 for _ in range(n)]
body = lambda **k: {"participant": "P03", "sign": "chest", "consent": True, "frames": frames(), **k}


def test_health():
    assert client.get("/health").json == {"ok": True}


def test_needs_code():
    assert client.post("/api/collect/clips", json=body()).status_code == 401
    assert client.post("/api/collect/clips", json=body(), headers={"X-Collect-Code": "no"}).status_code == 401


def test_save_count_and_summary():
    r = client.post("/api/collect/clips", json=body(), headers=H)
    assert r.status_code == 201 and r.json["count"] == 1
    r = client.post("/api/collect/clips", json=body(), headers=H)
    assert r.json["count"] == 2
    assert client.get("/api/collect/summary?participant=P03", headers=H).json["counts"] == {"chest": 2}
    assert client.get("/api/collect/summary?participant=P04", headers=H).json["counts"] == {}


def test_rejects_bad_clips():
    for bad in (body(consent=False), body(participant="bad code!"), body(sign="Chest!"), body(frames=frames(2)),
                body(frames=[[0.1] * 152] * 30), body(frames=[["x"] * 153] * 30), body(frames=[[float("nan")] * 153] * 30)):
        assert client.post("/api/collect/clips", json=bad, headers=H).status_code == 400, bad["sign"]


def test_undo_only_own_clip():
    cid = client.post("/api/collect/clips", json=body(participant="P09"), headers=H).json["id"]
    assert client.delete(f"/api/collect/clips/{cid}?participant=P08", headers=H).status_code == 404
    assert client.delete(f"/api/collect/clips/{cid}?participant=P09", headers=H).status_code == 200
    assert client.get("/api/collect/summary?participant=P09", headers=H).json["counts"] == {}


def test_export_needs_admin_and_pages():
    assert client.get("/api/collect/export?participant=P03", headers=H).status_code == 401
    first = client.get("/api/collect/export?participant=P03&limit=1", headers=A).json
    assert len(first["clips"]) == 1 and len(first["clips"][0]["frames"]) == 30
    second = client.get(f"/api/collect/export?participant=P03&after={first['next_after']}", headers=A).json
    assert all(c["id"] > first["next_after"] for c in second["clips"])


def test_cors_only_for_allowed_sites():
    r = client.get("/health", headers={"Origin": "https://signova.example"})
    assert r.headers["Access-Control-Allow-Origin"] == "https://signova.example"
    assert "Access-Control-Allow-Origin" not in client.get("/health", headers={"Origin": "https://evil.example"}).headers
    pre = client.options("/api/collect/clips", headers={"Origin": "https://signova.example", "Access-Control-Request-Method": "POST"})
    assert pre.status_code in (200, 204)
    assert "X-Collect-Code" in pre.headers["Access-Control-Allow-Headers"]
