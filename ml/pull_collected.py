"""
Signova: pull the clips that people recorded on the /collect page into your training data.

    py -3.10 pull_collected.py --participant P03
    py -3.10 pull_collected.py --participant P03 --participant P04

The address and the admin token can be typed each time or kept in two environment variables:
    COLLECT_URL         e.g. https://signova-collect.onrender.com
    COLLECT_ADMIN_TOKEN the ADMIN_TOKEN you set on the collector (keep it secret, never commit it)

It writes data/sequences_<code>.npz, the same format extract_sequences.py makes, so train.py picks it up.
(Run it again later to refresh: it downloads everything for that code and overwrites the file.)
"""
import argparse
import json
import os
import urllib.error
import urllib.parse
import urllib.request

import numpy as np

from features import FEATURE_COUNT, HAND_NUMBERS

HERE = os.path.dirname(os.path.abspath(__file__))
MARGIN = 2  # same as extract_sequences.py


def fetch(url, token):
    req = urllib.request.Request(url, headers={"X-Admin-Token": token})
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            return json.load(res)
    except urllib.error.HTTPError as err:
        if err.code == 401:
            raise SystemExit("The admin token is wrong.")
        raise SystemExit(f"Server said {err.code}: {err.read().decode(errors='replace')[:200]}")
    except urllib.error.URLError as err:
        raise SystemExit(f"Cannot reach the server ({err.reason}). A free server sleeps: open <url>/health in a browser, wait a minute, and try again.")


def trim(frames):
    """First to last frame with a hand, plus a small margin (same rule as extract_sequences.py)."""
    arr = np.asarray(frames, dtype=np.float32)
    has_hand = np.abs(arr[:, :HAND_NUMBERS]).sum(axis=1) > 0
    if not has_hand.any():
        return None
    idx = np.where(has_hand)[0]
    return arr[max(0, idx[0] - MARGIN): idx[-1] + MARGIN + 1]


def pull(base, token, who, signs):
    clips, labels, names, skipped, after = [], [], [], 0, 0
    while True:
        page = fetch(f"{base}/api/collect/export?participant={urllib.parse.quote(who)}&after={after}&limit=100", token)
        if not page["clips"]:
            break
        for c in page["clips"]:
            if c["sign"] not in signs:
                print(f"  skipped clip {c['id']}: '{c['sign']}' is not a sign in collect_data.py")
                skipped += 1
                continue
            seg = trim(c["frames"])
            if seg is None or len(seg) < 4 or seg.shape[1] != FEATURE_COUNT:
                skipped += 1
                continue
            clips.append(seg)
            labels.append(c["sign"])
            names.append(f"collector#{c['id']}")
        after = page["next_after"]
    return clips, labels, names, skipped


def main():
    ap = argparse.ArgumentParser(description="Download collected clips into data/sequences_<code>.npz")
    ap.add_argument("--participant", action="append", required=True, help="signer code, e.g. P03 (use it again for more people)")
    ap.add_argument("--url", default=os.environ.get("COLLECT_URL", ""))
    ap.add_argument("--token", default=os.environ.get("COLLECT_ADMIN_TOKEN", ""))
    args = ap.parse_args()
    if not args.url or not args.token:
        raise SystemExit("Give --url and --token, or set COLLECT_URL and COLLECT_ADMIN_TOKEN.")
    from collect_data import SIGNS  # the list of signs (and the check that the names match)
    signs = set(SIGNS) | {"idle"}
    base = args.url.rstrip("/")
    for who in args.participant:
        who = who.strip().upper()
        clips, labels, names, skipped = pull(base, args.token, who, signs)
        if not clips:
            print(f"{who}: no clips found.")
            continue
        out = os.path.join(HERE, "data", f"sequences_{who}.npz")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        np.savez_compressed(out, labels=np.array(labels), names=np.array(names), feature_count=FEATURE_COUNT,
                            **{f"clip{i}": c for i, c in enumerate(clips)})
        per = {}
        for lab in labels:
            per[lab] = per.get(lab, 0) + 1
        print(f"{who}: saved {len(clips)} clips for {len(per)} signs to {out} (skipped {skipped}). Fewest per sign: {min(per.values())}")


if __name__ == "__main__":
    main()
