"""
Signova: record your OWN sign clips with the webcam, straight into the training folders.

    py -3.10 record_clips.py pain help doctor        (these words, in this order)
    py -3.10 record_clips.py --core                  (the main words, one after another)
    py -3.10 record_clips.py idle --count 5          (hands up, NOT signing: the "idle" clips)

Keys (click on the camera window first):
    SPACE  start recording (3-2-1 countdown), SPACE again = stop and save
    D      delete the clip you just saved
    N      skip to the next word
    Q      quit

Clips are saved as ml/videos/<word>/me1.mp4, me2.mp4 ... (it continues the numbering).
Then run:  py -3.10 extract_sequences.py --participant P01   and   py -3.10 train.py --per-clip 150

Tips: sit back so your SHOULDERS and ELBOWS are in the picture, face the camera, good light,
same place every time. Start with your hands DOWN, raise them, sign once, put them DOWN, then press SPACE.
Do each word 3-5 times, a bit differently (slower, faster, a little left or right).
"""
import argparse
import os
import time

import cv2

from collect_data import SIGNS

HERE = os.path.dirname(os.path.abspath(__file__))
CORE = ["pain", "help", "doctor", "nurse", "medicine", "water", "yes", "no", "thank_you", "repeat",
        "saya", "awak", "dia", "dizzy", "breathe", "headache", "appointment", "ada", "mahu", "perlu", "sejak",
        "last_night", "morning", "afternoon", "evening", "night", "correct", "wrong", "not_yet", "never",
        "painful", "difficult", "hello"]
WIDTH, HEIGHT, FPS = 640, 480, 30


def next_number(folder):
    n = 1
    while os.path.exists(os.path.join(folder, f"me{n}.mp4")):
        n += 1
    return n


def put(frame, text, y, color=(255, 255, 255), scale=0.8):
    cv2.putText(frame, text, (14, y), cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(frame, text, (14, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def main():
    ap = argparse.ArgumentParser(description="Record your own sign clips with the webcam")
    ap.add_argument("signs", nargs="*", help="words to record, e.g. pain help idle")
    ap.add_argument("--core", action="store_true", help="record the main words one after another")
    ap.add_argument("--count", type=int, default=4, help="clips per word (default 4)")
    ap.add_argument("--camera", type=int, default=0, help="webcam number (try 1 if 0 is wrong)")
    ap.add_argument("--out", default=os.path.join(HERE, "videos"))
    args = ap.parse_args()

    words = CORE if args.core else args.signs
    if not words:
        raise SystemExit("Say which words, e.g.:  py -3.10 record_clips.py pain help   (or use --core)")
    allowed = set(SIGNS) | {"idle"}
    bad = [w for w in words if w not in allowed]
    if bad:
        raise SystemExit(f"Not a sign name: {', '.join(bad)}. Use the English names (e.g. thank_you, last_night).")

    cap = cv2.VideoCapture(args.camera, cv2.CAP_DSHOW) if os.name == "nt" else cv2.VideoCapture(args.camera)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, WIDTH)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, HEIGHT)
    if not cap.isOpened():
        raise SystemExit("Could not open the webcam. Close other apps using it, or try --camera 1")

    win = "Signova recorder (SPACE record/stop, D delete, N next, Q quit)"
    writer, started, count_from, last_saved = None, 0.0, 0.0, None
    quit_all = False
    for word in words:
        folder = os.path.join(args.out, word)
        os.makedirs(folder, exist_ok=True)
        done = 0
        while done < args.count and not quit_all:
            ok, frame = cap.read()
            if not ok:
                continue
            h, w = frame.shape[:2]
            now = time.time()
            recording = writer is not None
            if recording:
                writer.write(frame)  # saved as it is (NOT mirrored)
            show = cv2.flip(frame, 1)  # the preview is mirrored so it feels natural
            put(show, f"{word}   clip {done + 1} of {args.count}", 32, (0, 255, 255))
            if count_from and now < count_from:
                put(show, str(int(count_from - now) + 1), h // 2 + 30, (0, 200, 255), 3.0)
            elif count_from:  # countdown over: start writing
                count_from = 0.0
                n = next_number(folder)
                last_saved = os.path.join(folder, f"me{n}.mp4")
                writer = cv2.VideoWriter(last_saved, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (w, h))
                started = now
            if recording:
                put(show, f"REC {now - started:0.1f}s  (SPACE to stop)", h - 20, (0, 0, 255))
            else:
                put(show, "SPACE = record   N = next word   Q = quit", h - 20)
            cv2.imshow(win, show)
            key = cv2.waitKey(1) & 0xFF
            if key == ord(" "):
                if recording:
                    writer.release()
                    writer = None
                    done += 1
                    print(f"saved {last_saved}")
                elif not count_from:
                    count_from = time.time() + 3
            elif key in (ord("d"), ord("D")) and not recording and last_saved and os.path.exists(last_saved):
                os.remove(last_saved)
                print(f"deleted {last_saved}")
                done = max(0, done - 1)
                last_saved = None
            elif key in (ord("n"), ord("N")) and not recording:
                break
            elif key in (ord("q"), ord("Q")):
                quit_all = True
        if quit_all:
            break
    if writer is not None:
        writer.release()
    cap.release()
    cv2.destroyAllWindows()
    print("Done. Next:  py -3.10 extract_sequences.py --participant P01")


if __name__ == "__main__":
    main()
