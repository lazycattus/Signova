"""Creates (or resets the password of) one nurse login for the ONLINE test site.

Reads TESTER_USERNAME, TESTER_PASSWORD and (optional) TESTER_DISPLAY_NAME from the environment. If they are not set it does nothing, so it is
safe to run on every start. Use fictional patient data only on the test site.
"""
import os
import sys

from app import app
from extensions import db
from models import StaffUser

username = os.environ.get('TESTER_USERNAME', '').strip()
password = os.environ.get('TESTER_PASSWORD', '')
display_name = os.environ.get('TESTER_DISPLAY_NAME', '').strip() or 'Test nurse'  # the name shown after login

if not username or not password:
    print('create_staff: TESTER_USERNAME / TESTER_PASSWORD not set, skipping.')
    sys.exit(0)

with app.app_context():
    user = StaffUser.query.filter_by(username=username).first()
    if user is None:
        user = StaffUser(username=username, display_name=display_name, role='staff')
        db.session.add(user)
    user.display_name = display_name
    user.set_password(password)
    user.is_active = True
    db.session.commit()
    print(f'create_staff: nurse login "{username}" is ready.')
