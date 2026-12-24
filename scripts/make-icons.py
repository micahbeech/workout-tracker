#!/usr/bin/env python3
"""Generate simple PNG icons without third-party libraries."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    rows = []
    cx = cy = size / 2
    outer = size * 0.36
    inner = size * 0.16
    bar_h = size * 0.07
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            dx = x + 0.5 - cx
            dy = y + 0.5 - cy
            dist = (dx * dx + dy * dy) ** 0.5
            r, g, b = 18, 21, 26
            if abs(dy) <= bar_h and abs(dx) <= size * 0.34:
                r, g, b = 232, 196, 122
            if outer * 0.72 <= dist <= outer:
                r, g, b = 232, 196, 122
            if dist <= inner:
                r, g, b = 18, 21, 26
            row.extend((r, g, b, 255))
        rows.append(bytes(row))
    raw = b"".join(rows)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    PUBLIC.mkdir(exist_ok=True)
    write_png(PUBLIC / "icon-192.png", 192)
    write_png(PUBLIC / "icon-512.png", 512)
    write_png(PUBLIC / "apple-touch-icon.png", 180)


if __name__ == "__main__":
    main()
