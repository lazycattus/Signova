# Signova collector (separate backend)

A tiny service that only stores sign clips from the website page `/collect`.
It has its **own database** and its **own Render service**, so it never touches the nurse / report backend in `backend/`.

Stores: only the numbers MediaPipe makes (153 per frame). No video, no pictures.

## Environment variables (set in Render)
| name | what |
|---|---|
| `DATABASE_URL` | connection string of a NEW Neon project (not the one the nurse backend uses) |
| `COLLECT_CODE` | the access code you give to people who record |
| `ADMIN_TOKEN` | long secret, only you use it to pull clips |
| `ALLOWED_ORIGINS` | your website address(es), e.g. `https://signova.vercel.app` (comma separated) |

## Render settings
- Root directory: `collector`
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app --workers 1 --bind 0.0.0.0:$PORT`
- Add `PYTHON_VERSION` = `3.12.8`

## Website (Vercel)
Add environment variable `VITE_COLLECT_API` = the Render address of this service, then redeploy.
People then open `https://<your site>/collect`.

## Pull the clips into training (on your laptop, in `ml/`)
    py -3.10 pull_collected.py --participant P03 --url https://<collector>.onrender.com --token <ADMIN_TOKEN>

## Run locally
    pip install -r requirements.txt
    set COLLECT_CODE=test & set ADMIN_TOKEN=admin & flask --app app run --port 5055
    python -m pytest test_collector.py
