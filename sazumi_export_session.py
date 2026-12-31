import base64
import hashlib
import json
import os
import shutil
import sqlite3
import sys
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

def sazumi_decrypt(enc, plain, key):
    if plain:
        return plain
    if not enc:
        return ""
    if enc[:3] in (b"v10", b"v11"):
        dec = Cipher(algorithms.AES(key), modes.CBC(b" " * 16)).decryptor()
        raw = dec.update(enc[3:]) + dec.finalize()
        pad = raw[-1]
        if 1 <= pad <= 16:
            raw = raw[:-pad]
        for cand in (raw, raw[32:] if len(raw) > 32 else b""):
            if not cand:
                continue
            try:
                s = cand.decode("utf-8")
                if all(32 <= ord(c) <= 126 for c in s):
                    return s
            except Exception:
                pass
        return ""
    return enc.decode("utf-8", errors="ignore")

def sazumi_export():
    db = sys.argv[1] if len(sys.argv) > 1 else "./profile/Default/Cookies"
    uid = sys.argv[2] if len(sys.argv) > 2 else os.environ.get("SNAP_USER_ID", "")
    out_path = sys.argv[3] if len(sys.argv) > 3 else ""
    key = hashlib.pbkdf2_hmac("sha1", b"peanuts", b"saltysalt", 1, 16)
    tmp = f"/tmp/sazumi_exp_{os.getpid()}.db"
    shutil.copy2(db, tmp)
    try:
        conn = sqlite3.connect(tmp)
        rows = conn.execute("SELECT host_key, name, value, encrypted_value FROM cookies WHERE host_key LIKE '%snapchat.com'").fetchall()
        conn.close()
    finally:
        try:
            os.remove(tmp)
        except Exception:
            pass
    jar = {}
    for host, name, val, enc in rows:
        dec = sazumi_decrypt(enc, val, key)
        if dec:
            jar.setdefault(host, {})[name] = dec
    payload = {"uid": uid, "cookies": jar}
    if out_path:
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        os.chmod(out_path, 0o600)
        print("SAVED", out_path, "hosts=", len(jar))
    else:
        print(base64.b64encode(json.dumps(payload).encode("utf-8")).decode("ascii"))

if __name__ == "__main__":
    sazumi_export()
