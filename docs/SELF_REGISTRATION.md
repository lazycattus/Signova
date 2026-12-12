# Patient self-registration

Flow: Register → enter details → review → Register and continue → saved queue and Symptoms / Pain / Review / AAC actions. The previous nurse waiting, login and identity-confirmation steps are removed from this patient-facing path.

The self-service endpoint is `POST /api/visits/self-register`, protected by CSRF and a per-client rate limit. It validates name, optional IC and language and requires reviewed details plus acknowledgement that temporary messages belong to this patient. GET /api/auth/csrf allocates an unpredictable browser owner in the signed session before the save request, so retries can be deduplicated even after a lost save response. A registration request ID cannot be replayed by another browser. A successful save signs any existing nurse account out before handing the interface to the patient.

Matching normalized ICs reuse a patient record, without replacing its canonical name/language. The visit stores the submitted name and language. The patient response and dashboard/report display that visit's entered name and mark it Self-registered; this does not assert nurse identity verification. Self-registration does not permit public lookup or history. Entering an existing IC from another browser creates a new visit and returns no previous names, rooms, queue or answers. Only an identical active registration belonging to this browser may be reused. This can result in multiple same-day visits for the same IC across devices; it avoids opening another person's visit solely by IC.

The separate Pain button still works before registration. The patient acknowledges that any current temporary answers belong to them. These answers remain temporary until the existing summary confirmation saves a version. Missing answers and body-map report behavior remain unchanged.

Patient Finish session uses the existing current-device lock endpoint, then clears screen state. It does not delete visits/summaries or mark consultations complete. Nurse login remains required for dashboard/report access and staff lookup.

## Migration

With Postgres.app running and the backend environment active:

```bash
python -m flask --app app db upgrade
python -m flask --app app db current
```

Expected head: c28091ab1003. Migration adds nullable registration_name/registration_language on visits and nullable browser_owner on registration_confirmations; confirmed_by becomes nullable for self-registration. Existing nurse confirmer IDs and saved records are retained. A downgrade refuses to discard self-registration provenance while self-registered confirmations exist.

## Verification

39 backend functional tests passed with fictional SQLite data, plus one migration upgrade/preservation check. 23 AAC tests, TypeScript, lint and frontend build passed. Local browser and real PostgreSQL testing still need to be completed.

Manual checks: direct registration without nurse login; optional missing IC; temporary pain acknowledgement; patient confirmation and persistence; dashboard remains private; nurse view labels the visit Self-registered; edited report versions remain correct; repeated click/request does not duplicate a visit; invalid form retains the draft; Finish clears the screen while saved records remain. Use fictional TEST- IDs.
