"""Fictional self-registration data, in isolated SQLite only."""
import unittest
from uuid import uuid4
import test_registration as original
from extensions import db
from models import Patient, Visit, VisitSummary, RegistrationConfirmation
from visits import today

class SelfRegistrationTests(unittest.TestCase):
    setUp = original.RegistrationTests.setUp
    tearDown = original.RegistrationTests.tearDown
    post = original.RegistrationTests.post
    login = original.RegistrationTests.login
    summary = original.RegistrationTests.summary

    def body(self, **patch):
        return {'request_id': str(uuid4()), 'full_name': 'Fictional self patient', 'ic_number': 'TEST-SELF01', 'preferred_language': 'en', 'details_confirmed': True, 'answers_belong_to_me': True, **patch}

    def register(self, body=None, client=None):
        result = self.post('/api/visits/self-register', body or self.body(), client)
        self.assertIn(result.status_code, (200, 201), result.get_json())
        return result.get_json()['visit']

    def test_register_save_without_nurse_and_staff_pages_remain_private(self):
        visit = self.register()
        self.assertEqual(visit['registration_source'], 'patient')
        confirmation = db.session.query(RegistrationConfirmation).one()
        self.assertIsNone(confirmation.confirmed_by)
        self.assertIsNotNone(confirmation.browser_owner)
        self.assertEqual(self.post('/api/visits/current/summaries', self.summary()).status_code, 201)
        self.assertEqual(self.client.get('/api/dashboard/daily').status_code, 401)
        self.assertEqual(self.post('/api/patients/lookup', {'ic_number': 'TEST-SELF01'}).status_code, 401)
        self.assertEqual(self.client.get(f"/api/dashboard/visits/{visit['id']}/report").status_code, 401)

    def test_idempotent_retries_bound_to_browser(self):
        body = self.body(); first = self.register(body)
        self.assertEqual(self.register(body)['id'], first['id'])
        self.assertEqual(db.session.query(Visit).count(), 1)
        other = self.app.test_client()
        self.assertEqual(self.post('/api/visits/self-register', body, other).status_code, 409)
        self.assertIsNone(other.get('/api/visits/current').get_json()['visit'])
        self.assertEqual(self.post('/api/visits/self-register', {**body, 'full_name': 'Changed name'}).status_code, 409)

    def test_identical_same_browser_registration_can_resume(self):
        first = self.register()
        self.assertEqual(self.register()['id'], first['id'])
        self.assertEqual(db.session.query(Visit).count(), 1)

    def test_existing_ic_does_not_reveal_or_overwrite_saved_identity(self):
        patient = Patient(full_name='PRIVATE EXISTING NAME', ic_number='TEST-SELF01', preferred_language='bm')
        db.session.add(patient); db.session.flush()
        old = Visit(patient_id=patient.id, visit_date=today(), queue_number='PRIVATE-QUEUE', consultation_room='PRIVATE-ROOM')
        db.session.add(old); db.session.commit()
        visit = self.register()
        self.assertNotEqual(visit['id'], old.id)
        self.assertNotIn('PRIVATE', str(visit))
        self.assertIsNone(visit['consultation_room'])
        self.assertEqual(db.session.get(Patient, patient.id).full_name, 'PRIVATE EXISTING NAME')
        self.assertEqual(db.session.query(Patient).count(), 1)
        self.login()
        row = next(r for r in self.client.get('/api/dashboard/daily').get_json()['visits'] if r['id'] == visit['id'])
        self.assertEqual(row['patient_name'], 'Fictional self patient')
        self.assertEqual(row['registration_source'], 'patient')

    def test_other_browser_never_reopens_old_visit_or_answers(self):
        first = self.register()
        self.post('/api/visits/current/summaries', self.summary())
        second = self.register(client=self.app.test_client())
        self.assertNotEqual(first['id'], second['id'])
        self.assertEqual(db.session.query(Patient).count(), 1)
        self.assertEqual(db.session.query(VisitSummary).filter_by(visit_id=second['id']).count(), 0)

    def test_validation_csrf_and_confirmation(self):
        self.assertEqual(self.client.post('/api/visits/self-register', json=self.body()).status_code, 400)
        for patch in [{'full_name': ''}, {'ic_number': 'bad'}, {'preferred_language': 'xx'}, {'details_confirmed': False}, {'answers_belong_to_me': False}, {'request_id': 'bad'}]:
            self.assertEqual(self.post('/api/visits/self-register', self.body(**patch)).status_code, 400)
        self.assertEqual(db.session.query(Visit).count(), 0)

    def test_no_ic_and_leading_zero_ic(self):
        self.register(self.body(ic_number=None))
        self.register(self.body(ic_number='000101-01-0001'))
        self.assertEqual(db.session.query(Patient).filter_by(ic_number=None).count(), 1)
        self.assertIsNotNone(db.session.query(Patient).filter_by(ic_number='000101010001').one())

    def test_register_signs_old_staff_account_out(self):
        self.login(); self.register()
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)
        self.assertEqual(self.client.get('/api/dashboard/daily').status_code, 401)
        self.assertIsNotNone(self.client.get('/api/visits/current').get_json()['visit'])

    def test_finish_preserves_records_and_revokes_device(self):
        body = self.body(); visit = self.register(body)
        self.post('/api/visits/current/summaries', self.summary())
        self.assertEqual(self.post('/api/visits/current/lock').status_code, 200)
        self.assertIsNone(self.client.get('/api/visits/current').get_json()['visit'])
        self.assertEqual(self.post('/api/visits/current/summaries', self.summary()).status_code, 403)
        self.assertEqual(self.post('/api/visits/self-register', body).status_code, 409)
        self.assertIsNotNone(db.session.get(Visit, visit['id']))
        self.assertEqual(db.session.query(VisitSummary).count(), 1)

    def test_owner_binding_survives_login_and_logout(self):
        body = self.body(); visit = self.register(body)
        self.login(); self.post('/api/auth/logout')
        self.assertEqual(self.register(body)['id'], visit['id'])
