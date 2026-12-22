"""Entry point for the online (hosted) backend:  gunicorn wsgi:app

Same app as app.py. It only adds ProxyFix so the app sees each visitor's real address (the site sits behind
Vercel and Render), which keeps the login / registration rate limits per person instead of shared by everyone.
"""
from werkzeug.middleware.proxy_fix import ProxyFix

from app import app

app.wsgi_app = ProxyFix(app.wsgi_app, x_for=2, x_proto=1, x_host=1)
