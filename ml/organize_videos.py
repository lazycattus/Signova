"""
Signova: put downloaded dictionary videos into the folders that training expects.

Your downloads are named in Malay (sakit.mp4, jururawat.mp4, terima kasih.mp4 ...) and sit in
folders like D:\\fyp\\video\\need\\. Training wants ml/videos/<sign id>/<clip>.mp4 (e.g. ml/videos/pain/sakit.mp4).
This script does the renaming for you, by copying (your originals are not touched).

    python organize_videos.py "D:\\fyp\\video"
    python organize_videos.py "D:\\fyp\\video" --dry-run      (only show what it would do)

It looks in every sub-folder, uses only the VIDEO files (the .png pictures are ignored), and prints:
  - which signs now have a video,
  - videos it did not use (words that are not one of our signs),
  - words that only have a picture and no video,
  - signs that still have NO video.
"""
import argparse
import os
import re
import shutil

from collect_data import SIGNS

HERE = os.path.dirname(os.path.abspath(__file__))
VIDEO_EXTS = (".mp4", ".mov", ".avi", ".mkv", ".m4v", ".webm", ".3gp")
PICTURE_EXTS = (".png", ".jpg", ".jpeg", ".gif", ".webp")

# Malay file name (lowercase) -> our sign id.
ALIASES = {
    # who
    "saya": "saya",
    # symptoms
    "sakit": "pain", "pening": "dizzy", "nafas": "breathe", "bernafas": "breathe",
    "sakit kepala": "headache", "demam": "fever", "alahan": "allergy", "lapar": "hungry",
    "muntah": "vomit", "batuk": "cough", "selesema": "cold",
    # body
    "kepala": "head", "dada": "chest", "perut": "stomach", "belakang": "back", "kaki": "leg", "tangan": "hand",
    # time
    "hari ini": "today", "semalam": "last_night", "pagi": "morning", "malam": "night",
    "tengah hari": "afternoon", "petang": "evening", "esok": "tomorrow",
    # amount
    "sedikit": "a_little", "sangat": "very",
    # needs
    "doktor": "doctor", "jururawat": "nurse", "ubat": "medicine", "air": "water", "tandas": "toilet",
    # questions
    "apa": "what", "bila": "when", "di mana": "where", "mana": "where",
    # replies
    "ya": "yes", "tidak": "no", "ulang": "repeat", "terima kasih": "thank_you",
    # emergency
    "kecemasan": "emergency", "tolong": "help", "ambulans": "ambulance", "berhenti": "stop",
    # help desk
    "temujanji": "appointment", "temu janji": "appointment", "daftar": "register", "mendaftar": "register",
    "farmasi": "pharmacy", "tunggu": "wait", "menunggu": "wait",
    # link words
    "ada": "ada", "mahu": "mahu", "perlu": "perlu", "sejak": "sejak",
    # extra replies and symptom words
    "betul": "correct", "salah": "wrong", "sa;ah": "wrong",  # "sa;ah" = typo in a file name
    "tekak": "throat", "mata": "eye", "telinga": "ear", "gigi": "tooth", "leher": "neck", "lengan": "arm",
    "cirit birit": "diarrhea", "ruam": "rash", "berdarah": "bleeding", "pendarahan": "bleeding", "luka": "wound",
    "bengkak": "swelling", "letih": "tired", "penat": "tired", "pengsan": "faint", "kemalangan": "accident",
    "hello": "hello", "helo": "hello", "hai": "hello",
    "belum": "not_yet", "belum pernah": "never",
    "menyakitkan": "painful", "susah": "difficult",
}


def clean(stem):
    s = stem.strip().lower().replace("_", " ").replace("-", " ")
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s*\(\d+\)$", "", s)  # "sakit (2)" -> "sakit"
    s = re.sub(r"[ _-]?\d+$", "", s).strip() if s not in ALIASES else s  # "sakit2" -> "sakit"
    return s


def sign_for(stem):
    s = clean(stem)
    if s in ALIASES:
        return ALIASES[s]
    if s.replace(" ", "_") in SIGNS:  # already an English id like thank_you
        return s.replace(" ", "_")
    return None


def main():
    ap = argparse.ArgumentParser(description="Copy downloaded sign videos into ml/videos/<sign>/")
    ap.add_argument("source", help="folder with your downloaded videos (sub-folders are searched too)")
    ap.add_argument("--out", default=os.path.join(HERE, "videos"))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if not os.path.isdir(args.source):
        raise SystemExit(f"Folder not found: {args.source}")

    videos, pictures = [], set()
    for root, _, files in os.walk(args.source):
        if os.path.abspath(root).startswith(os.path.abspath(args.out)):
            continue  # never read our own output
        for name in sorted(files):
            stem, ext = os.path.splitext(name)
            if ext.lower() in VIDEO_EXTS:
                videos.append((stem, os.path.join(root, name)))
            elif ext.lower() in PICTURE_EXTS:
                pictures.add(clean(stem))

    copied, unused = {}, []
    for stem, path in videos:
        sign = sign_for(stem)
        if sign is None:
            unused.append(os.path.relpath(path, args.source))
            continue
        folder = os.path.join(args.out, sign)
        target = os.path.join(folder, os.path.basename(path))
        copied.setdefault(sign, []).append(os.path.basename(path))
        if not args.dry_run:
            os.makedirs(folder, exist_ok=True)
            if not os.path.exists(target):
                shutil.copy2(path, target)

    have_video = {clean(stem) for stem, _ in videos}
    picture_only = sorted(p for p in pictures if p not in have_video and sign_for(p))

    print(f"{'Would copy' if args.dry_run else 'Copied'} {sum(len(v) for v in copied.values())} videos for {len(copied)} signs into {args.out}\n")
    for sign in SIGNS:
        if sign in copied:
            print(f"  {sign:<12} {len(copied[sign])} clip(s): {', '.join(copied[sign])}")
    if unused:
        print(f"\nNot used (not one of our signs): {', '.join(unused)}")
    if picture_only:
        print(f"\nOnly a picture, NO video (download the video): {', '.join(picture_only)}")
    missing = [s for s in SIGNS if s not in copied]
    print(f"\nSigns with NO video yet ({len(missing)} of {len(SIGNS)}): {', '.join(missing) if missing else 'none'}")
    few = [s for s, v in copied.items() if len(v) < 3]
    if few:
        print(f"\nOnly 1-2 clips (works, but weak live; film yourself for these): {len(few)} signs")


if __name__ == "__main__":
    main()
