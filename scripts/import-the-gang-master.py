"""Import only the exact recovered original artwork; no network or overwrite."""
from pathlib import Path
import hashlib
import json
import struct
import sys
import zipfile

EXPECTED = "ca7b169651ead1c53f7fcfbfd4841b812ee2a64ff22965c561769da5a8bf54ff"
SIZE = 1336890
EXPECTED_DIMS = (1122, 1402)
TARGET = "docs/project/assets/the-gang-series-001-master.png"


def detect_image_dimensions(raw: bytes) -> tuple[str, int, int] | None:
    if len(raw) >= 24 and raw[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", raw[16:24])
        return ("PNG", w, h)
    if (
        len(raw) >= 25
        and raw[:4] == b"RIFF"
        and raw[8:16] == b"WEBPVP8L"
        and raw[20] == 0x2F
    ):
        bits = struct.unpack("<I", raw[21:25])[0]
        w = (bits & 0x3FFF) + 1
        h = ((bits >> 14) & 0x3FFF) + 1
        return ("WEBP_VP8L", w, h)
    return None


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/import-the-gang-master.py <original master or recovery ZIP>")
    root = Path(__file__).resolve().parent.parent
    src = Path(sys.argv[1])
    if src.suffix.lower() == ".zip":
        with zipfile.ZipFile(src) as z:
            names = [n for n in ("the-gang-series-001-master.png", "assets/the-gang-series-001-master.png") if n in z.namelist()]
            if len(names) != 1 or z.getinfo(names[0]).file_size != SIZE:
                raise SystemExit("Expected exact master archive entry")
            raw = z.read(names[0])
    else:
        if src.stat().st_size != SIZE:
            raise SystemExit("Unexpected source size")
        raw = src.read_bytes()
    info = detect_image_dimensions(raw)
    if len(raw) != SIZE or hashlib.sha256(raw).hexdigest() != EXPECTED or info is None or (info[1], info[2]) != EXPECTED_DIMS:
        raise SystemExit("Original master verification failed")
    dst = root / TARGET
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        if dst.read_bytes() != raw:
            raise SystemExit("Refusing to overwrite different master")
    else:
        with dst.open("xb") as f:
            f.write(raw)
    assert hashlib.sha256(dst.read_bytes()).hexdigest() == EXPECTED
    print(f"VERIFIED ORIGINAL MASTER ({info[0]} {info[1]}x{info[2]}):", dst)
    print("Record this receipt in BRAND-ASSET-REGISTRY.json; no automatic acceptance or status change.")

if __name__ == "__main__":
    main()
