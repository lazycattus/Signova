"""Local DEMO backend that needs no PostgreSQL.

Runs the real Signova Flask app (same registration, summary and dashboard code as Module B)
on a small SQLite file in your home folder, so you can demo on one laptop without setting up
PostgreSQL. It is for demos and testing only; the real system uses PostgreSQL.

    cd backend
    python dev_sqlite.py

It listens on http://127.0.0.1:5002 (the port the Vite dev server already forwards /api to)
and creates a demo nurse account:  username  nurse   password  nurse1234
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for key, value in {'SECRET_KEY': 'local-demo-key-not-secret', 'DB_HOST': 'localhost', 'DB_PORT': '5432',
                   'DB_NAME': 'unused', 'DB_USER': 'unused', 'DB_PASSWORD': 'unused'}.items():
    os.environ.setdefault(key, value)

from app import create_app  # noqa: E402
from extensions import db  # noqa: E402
from models import StaffUser  # noqa: E402

DB_FILE = os.path.join(os.path.expanduser('~'), 'signova_demo.db')
app = create_app({
    'SQLALCHEMY_DATABASE_URI': f'sqlite:///{DB_FILE}',
    'SQLALCHEMY_ENGINE_OPTIONS': {},
    'RATELIMIT_ENABLED': False,
})

with app.app_context():
    db.create_all()
    if not StaffUser.query.filter_by(username='nurse').first():
        nurse = StaffUser(username='nurse', display_name='Demo nurse', role='staff')
        nurse.set_password('nurse1234')
        db.session.add(nurse)
        db.session.commit()

print(f'Demo database: {DB_FILE}')
print('Nurse login:   username "nurse"   password "nurse1234"')
app.run(host='127.0.0.1', port=5002)
