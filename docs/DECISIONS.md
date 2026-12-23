# Decisions

Short record of project decisions, newest first. Add a line when you and your partner decide something.

## 16 Nov 2026: Recognise signs from movement, head and face, running in the browser

- **Decision:** the model reads a 2-second window of frames, not one still picture. Per frame it gets both hands,
  where the hands are compared to the face, head turn / nod / tilt, and face expression (mouth, brows, eyes, cheeks).
  The word being signed is shown on the camera picture.
- **Why:** some signs look the same in one picture and differ by movement or by head and face (as taught in sign
  language class). The supervisor also asked to see the signed word on the camera.
- **Where it runs:** in the browser with TensorFlow.js (no network delay per sign). Training is in Python (`ml/train.py`).
  This differs from the proposal, which says a Flask classifier API. Flask is still possible for training or later use.
- **Training data:** videos (dictionary videos and our own recordings), turned into numbers by `ml/extract_sequences.py`.
  Only numbers are stored, no video or faces are kept in the repo.
- **Headshake = no (built, switched OFF):** BIM has its own sign for NO (one of the 37), so patients say "no pain"
  by signing NO + PAIN, and the sentence builder already makes "I am not in pain". An optional rule that adds "no"
  after a headshake exists (`HEADSHAKE_MEANS_NO` in `recognizer.js`) but stays off until a BIM teacher or Deaf signer
  confirms a headshake is used like that. A wrong "no" would be a risky mistake. The head and face numbers are still
  used by the model to tell signs apart.
- **40 signs, not 37 (and not the 20 in the proposal):** BIM signs the person by pointing, so `saya` (I), `awak` (you) and `dia`
  (he or she) are real signs (a "subject" group). They change who the sentence is about: "dia" + "fever" = "He or she has a fever"
  (a parent or carer speaking for someone else). Help desk words were added so common help desk sentences work:
  `appointment`, `register`, `pharmacy`, `wait`, `where`, and the times `afternoon`, `evening`, `tomorrow`
  ("My appointment is in the morning.", "Where can I register?"). The times: `pagi` = morning, `tengah hari` = afternoon, `petang` = evening.
  BIM also signs the small linking words one by one, so `ada` (have), `mahu` (want), `perlu` (need) and `sejak` (since) are signs too
  ("saya mahu air" = "I want water", "sakit sejak pagi tadi" = "in pain since this morning").
  Core vocabulary = the 20 signs of the proposal (+ `saya`), the rest is an extension. The SRS and proposal numbers still need updating.
- **Not decided:** how many recordings and people are needed for a good accuracy. Check the TEST accuracy that
  `train.py` prints and record more clips for the signs that get mixed up.
## 8 Dec 2026: Patient self-registration after lecturer feedback

- **Approved flow:** enter name/IC/language → review → Register and continue → symptoms/pain. Remove the nurse waiting, sign-in and identity-confirmation screens from this patient flow.
- **Saved provenance:** self-registration uses a nullable nurse confirmer, a browser-bound registration owner, and per-visit self-entered name/language. Existing nurse confirmations remain unchanged. The dashboard and individual report identify self-registered visits.
- **Patient records:** a normalized matching IC reuses its patient record but does not overwrite existing identity or disclose saved names, rooms, queues or answers. Only this browser's identical active self-registration may resume; a new browser registration creates a separate visit.
- **Drafts:** the patient confirms any temporary messages belong to them. Clinical answers are saved only after the existing summary review and confirmation.
- **Access:** CSRF and rate limiting apply to self-registration. Patient lookup, dashboard and reports remain nurse-only. Successful self-registration signs out an old staff session on the shared device.
- **Finish:** the patient can finish their own device session without nurse sign-in. This revokes current device access and clears temporary data, without deleting saved records or changing consultation status.
- **Migration:** upgrade to c28091ab1003 before restarting the new backend. Existing visits, nurse confirmations and summary versions are retained.

## 27 Nov 2026: Registration and patient-confirmed summaries

- **Scope approved by the project owner:** use one front-desk device for registration, nurse identity verification, and patient review. This updates the earlier no-patient-storage scope below for these specific records.
- **Saved:** nurse-confirmed patient/visit records and versioned snapshots explicitly confirmed by the patient, linked to that visit in PostgreSQL.
- **Temporary:** registration drafts and AAC/pain messages remain in browser memory until confirmation. Reloading clears drafts. No clinical drafts are written to localStorage; legacy AAC storage is removed.
- **Review:** show the patient's original messages, with missing answers displayed as “Not answered”. Corrections require another confirmation. Generated wording and staff messages are excluded.
- **Access:** patient lookup and visit registration require nurse/admin sign-in. IC entry alone does not reveal a record. The nurse verifies which patient owns temporary pain reports before linking them.
- **Handoff:** nurse sign-out preserves only the current patient's device binding. Ending the device session revokes that binding and clears the screen; it does not delete the visit or mark consultation complete.
- **Later work:** downloadable doctor handoff forms and daily reports are not implemented by this update. Retention/deployment decisions remain separate work.

## 16 Nov 2026: Help desk and patient only, no bed or ward wording

- **Decision:** for now the system is a conversation between the help desk (nurse) and the patient. It is not a
  bedside system, so the screens do not mention bed, ward or the patient's name.
- **Why:** if a doctor used it, the system would need to know which patient it is, which means a patient ID.
  There is no patient ID yet, and no patient information is stored (see 3 Nov).
- **Changed:** Home page wording (no "Bed 12", "Wad 5B", "Hello, Farhan", "bedside camera"). The Module B AAC
  board already had its bedside and ward identity removed.
- **Not decided:** doctor use. It would need a patient ID first.
- **Note:** the hospital / bed bar from the Stitch design (footer) should not be built with bed or ward text.

## 3 Nov 2026: No patient history is stored

- **Decision:** the system does not save session history. There is no History page and no logging of sentences,
  captions, questions or alerts to Firebase.
- **Instead:** the nurse sees the conversation of the **current visit** as a list on the screen. It lives only in
  the browser's memory and is cleared when the visit ends or the page is closed.
- **Why:** the conversation contains health information (symptoms). Keeping it needs a clear PDPA basis and
  retention rules, which are not decided yet.
- **Still stored:** queue tickets (clinic ticket number only, deleted at the end of each clinic day).
- **Future work:** optional stored history (off by default, auto-deleted, nurse sign-in) if the supervisor approves.
- **Affects:** SRS use case SRS_UC_06 and requirements FR 6.0 to FR 6.3 (moved to future work); task "Session
  history log" becomes "Visit list on screen (not saved)".

## 30 Nov 2026: Add the arms (elbows and wrists) to what the model sees

- **Why:** many BIM signs differ by where the arm is, not only the hand. The model only had hands + face.
- **What:** 8 more numbers per frame (153 in total): both elbows and both wrists compared to the shoulders (MediaPipe
  PoseLandmarker, lite model), in shoulder widths, so distance from the camera does not matter. Same maths in
  `ml/features.py` and `frontend/src/lib/features.js` (parity test covers it).
- **Needs:** the camera must show the shoulders. Old trained models do not match (features changed): extract and train again.

## 7 Dec 2026: Face and arm trackers take turns (speed)

- **Why:** measured on a laptop: hand 18 ms, face 14 ms, arms 16 ms = 48 ms per sample, too slow for smooth video.
- **What:** the face tracker runs on even samples and the arm tracker on odd samples (20 samples per second), each reusing the
  other's last result (50 ms old). `HandCamera.jsx` and `ml/extract_sequences.py` do the same, so training matches the camera.
- **Needs:** run `extract_sequences.py` and `train.py` again after this change.

## 7 Dec 2026: Vocabulary 59 -> 40 signs

- **Removed:** awak, dia (not needed for the counter demo; saya is kept). The sentence code can still read them.
- **Not added:** sore throat (sakit tekak) has no BIM sign, so it was dropped.
- **Also removed:** stomach, ambulance, hungry, painful, difficult, afternoon, never, wrong, stop, register, pharmacy, leg, hand, when, what, where, back.
- **Not recorded on purpose:** emergency (stays in the vocabulary; the model learns only the signs that have clips).
- **To check:** the exact BIM signs and the Malay/English wording need a BIM teacher check before the final demo.

## 22 Dec 2026: Sign conversation -> same visit report as the AAC board
- The Recognition page no longer stops at speaking a sentence. **"Finish and make my report"** turns every sentence the patient sent into a patient summary and saves it with the SAME backend calls as Module B (`/api/visits/self-register`, `/api/visits/current/summaries`). So a signed visit appears on the same nurse dashboard and in the same printable report.
- Report rules follow Module B ("source messages only, never infer"): a pain score is never worked out from signs like "very" (the patient taps 0-10); a pain place comes only from a body sign (head, chest) or the patient's tap; a denied symptom ("no" + dizzy) goes to other messages, not "Symptoms reported"; a bare yes / no keeps the nurse question it answered.
- Code: `frontend/src/lib/visitSummary.js` (+ tests), `visitApi.js`, `components/VisitReview.jsx`.
- Not changed: the backend and Module B files. Open point: the report header still says "Module B AAC" for signed visits (a source field would need a small backend change).

## 23 Dec 2026: Vocabulary 40 -> 38 signs (removed: very, emergency)
- **very (sangat):** BIM has no separate sign for it, so it was removed from the vocabulary and the sentence builder (a_little stays).
- **emergency:** never recorded on purpose (safety), so it was removed from the vocabulary too. `help` (tolong) stays and covers urgent calls.
- The trained model already had neither (39 outputs = 38 signs + idle), so **no retraining is needed** for this change.
- Updated: `ml/collect_data.py` (38 signs), `bimSentence.js` (+ tests), `visitSummary.test.mjs`, `organize_videos.py`.

## 23 Dec 2026: The "pain" sign is Sakit / Penyakit (sick, disease)
- The BIM dictionary sign Aina records as `pain` is **Sakit, Penyakit (Sick, Disease)**: one hand on the forehead. The BIM sign for **Pain** is a different one (Kesakitan, Menyakitkan: a shaking fist at the chest).
- The id stays `pain` so the clips, the model and the report logic do not change. Only the English wording changed: "I am sick." (was "I am in pain."). Malay stays "Saya sakit." and "sakit dada" / "sakit kepala" still mean pain in that body part.
- To check with the BIM teacher; if a separate Pain (kesakitan) sign is wanted, record it as a new sign and retrain.
- **Added `painful` (Kesakitan, Menyakitkan = Pain, Painful):** the real pain sign (a shaking fist at the chest), 39 signs now. It starts the pain report just like `pain`, and with a body sign says "Saya sakit dada" / "I have pain in my chest". Needs ~15 clips recorded, then retrain (the model does not know it until then).

