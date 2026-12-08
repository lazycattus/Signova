"""Exercise additive migration with an existing fictional visit and summary."""
import json
import tempfile
import unittest
from pathlib import Path
import test_registration  # Sets isolated test environment before importing app.
from app import create_app
from extensions import db
from flask_migrate import upgrade
from sqlalchemy import inspect, text

class SelfRegistrationMigrationTests(unittest.TestCase):
    def test_upgrade_preserves_existing_records(self):
        with tempfile.TemporaryDirectory(prefix='signova-migration-') as temp:
            app = create_app({'TESTING': True, 'SQLALCHEMY_DATABASE_URI': 'sqlite:///' + str(Path(temp) / 'fictional.sqlite'), 'SQLALCHEMY_ENGINE_OPTIONS': {}, 'RATELIMIT_ENABLED': False})
            with app.app_context():
                upgrade(directory='migrations', revision='b1743f91a002')
                with db.engine.begin() as connection:
                    connection.execute(text("INSERT INTO patients (id, full_name, preferred_language, created_at) VALUES ('p1','Fictional patient','en','2026-12-08 01:00:00')"))
                    connection.execute(text("INSERT INTO visits (id,patient_id,visit_date,queue_number,status,registered_at) VALUES ('v1','p1','2026-12-08','A001','waiting','2026-12-08 01:00:00')"))
                    connection.execute(text("INSERT INTO staff_users (id,username,display_name,password_hash,role,is_active,created_at) VALUES ('s1','fictional','Fictional nurse','not-a-login','staff',1,'2026-12-08 01:00:00')"))
                    connection.execute(text("INSERT INTO registration_confirmations (id,payload_digest,visit_id,confirmed_by,created_at) VALUES ('r1','digest','v1','s1','2026-12-08 01:00:00')"))
                    connection.execute(text("INSERT INTO visit_summaries (id,request_id,visit_id,version,answers,confirmed_at) VALUES ('summary1','request1','v1',1,:answers,'2026-12-08 01:00:00')"), {'answers': json.dumps([{'kind': 'typed', 'say': {'en': 'Fictional answer', 'bm': 'Jawapan rekaan'}}])})
                upgrade(directory='migrations')
                columns = {c['name']: c for c in inspect(db.engine).get_columns('registration_confirmations')}
                self.assertTrue(columns['confirmed_by']['nullable'])
                self.assertIn('browser_owner', columns)
                with db.engine.connect() as connection:
                    self.assertEqual(connection.execute(text('SELECT confirmed_by FROM registration_confirmations')).scalar(), 's1')
                    self.assertEqual(connection.execute(text('SELECT registration_name FROM visits')).scalar(), None)
                    self.assertEqual(connection.execute(text('SELECT count(*) FROM visit_summaries')).scalar(), 1)
                    self.assertEqual(connection.execute(text('SELECT version_num FROM alembic_version')).scalar(), 'c28091ab1003')
                db.session.remove()
                db.engine.dispose()
