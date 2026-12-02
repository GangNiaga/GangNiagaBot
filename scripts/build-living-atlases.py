#!/usr/bin/env python3
"""
Deterministic PIX-02 Petdex Sprite Atlas Builder for THE GANG.

Derives six 1536x1872 transparent RGBA PNG atlases (8 columns x 9 rows,
192x208 cell, 57 active frames per character = 342 total active frames)
strictly from the verified owner-approved high-resolution RGBA masters in
docs/project/assets/living-masters/ (plus the verified boss-working.png strip
for THE BOSS row 7). Zero procedural body synthesis, zero paid APIs.
"""

from __future__ import annotations

import hashlib
import json
import math
import pathlib
import sys
from PIL import Image, ImageDraw

CELL_W = 192
CELL_H = 208
COLS = 8
ROWS = 9
ATLAS_W = CELL_W * COLS   # 1536
ATLAS_H = CELL_H * ROWS   # 1872
BASELINE_Y = 200
TARGET_CHAR_H = 168

# Exact PETDEX_ROWS & PETDEX_FRAME_COUNTS contract (app/src/lib/living-agent-state.ts & living-agent-atlas.ts)
ROW_SPEC = [
    ("idle", 6),
    ("running-right", 8),
    ("running-left", 8),
    ("waving", 4),
    ("jumping", 5),
    ("failed", 8),
    ("waiting", 6),
    ("running", 6),
    ("review", 6),
]

CHARACTERS = [
    ("boss", (255, 122, 0, 255)),       # Signal Orange
    ("operator", (0, 209, 255, 255)),   # Operator Cyan
    ("broker", (255, 196, 0, 255)),     # Broker Gold
    ("engineer", (74, 222, 128, 255)),  # Engineer Emerald
    ("archivist", (192, 132, 252, 255)),# Archivist Violet
    ("runner", (251, 113, 133, 255)),   # Runner Coral
]

ORANGE = (255, 122, 0, 255)
DARK_OUTLINE = (16, 16, 18, 255)
WHITE = (245, 245, 245, 255)
RED_ALERT = (239, 68, 68, 255)
GREEN_OK = (34, 197, 94, 255)


def crop_and_normalize_master(path: pathlib.Path, target_h: int = TARGET_CHAR_H) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    bbox = im.getbbox()
    if bbox is None:
        raise ValueError(f"Empty master image: {path}")
    cropped = im.crop(bbox)
    cw, ch = cropped.size
    scale = target_h / ch
    nw = max(1, int(round(cw * scale)))
    nh = target_h
    # Preserve crisp silhouette edges with NEAREST/LANCZOS blend: LANCZOS on high-res master keeps clean anti-aliased pixel proportions without blocky artifacts
    return cropped.resize((nw, nh), Image.Resampling.LANCZOS)


def transform_character(
    base: Image.Image,
    *,
    flip_x: bool = False,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    shear_x: float = 0.0,
    rotate_deg: float = 0.0,
) -> Image.Image:
    im = base.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip_x else base.copy()
    w, h = im.size
    nw = max(1, int(round(w * scale_x)))
    nh = max(1, int(round(h * scale_y)))
    if (nw, nh) != (w, h):
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    if abs(shear_x) > 1e-4:
        pad = int(abs(shear_x) * nh) + 4
        canvas = Image.new("RGBA", (nw + pad * 2, nh), (0, 0, 0, 0))
        canvas.alpha_composite(im, (pad, 0))
        # Anchor bottom edge when shearing so feet stay planted
        x_shift = -shear_x * nh
        im = canvas.transform(
            canvas.size,
            Image.Transform.AFFINE,
            (1.0, shear_x, x_shift, 0.0, 1.0, 0.0),
            resample=Image.Resampling.BICUBIC,
        )
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
    if abs(rotate_deg) > 1e-4:
        im = im.rotate(rotate_deg, resample=Image.Resampling.BICUBIC, expand=True)
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
    return im


def draw_shadow(cell: Image.Image, cx: int, y: int, rx: int, ry: int, alpha: int = 70) -> None:
    overlay = Image.new("RGBA", cell.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    d.ellipse((cx - rx, y - ry, cx + rx, y + ry), fill=(10, 10, 14, alpha))
    cell.alpha_composite(overlay)


def draw_pixel_rect(draw: ImageDraw.ImageDraw, x: int, y: int, w: int, h: int, color: tuple[int, int, int, int]) -> None:
    draw.rectangle((x, y, x + w - 1, y + h - 1), fill=color)


def draw_badge_alert(cell: Image.Image, cx: int, top_y: int, frame: int) -> None:
    # Crisp pixel '!' alert badge (no body synthesis, strictly status indicator)
    d = ImageDraw.Draw(cell)
    pulse = 1 if frame % 2 == 0 else 0
    y0 = max(6, top_y - 24 - pulse * 2)
    draw_pixel_rect(d, cx - 8, y0, 16, 18, DARK_OUTLINE)
    draw_pixel_rect(d, cx - 6, y0 + 2, 12, 14, RED_ALERT if frame % 4 < 2 else ORANGE)
    draw_pixel_rect(d, cx - 2, y0 + 4, 4, 6, WHITE)
    draw_pixel_rect(d, cx - 2, y0 + 12, 4, 3, WHITE)


def draw_badge_waiting(cell: Image.Image, cx: int, top_y: int, frame: int) -> None:
    # Crisp 3-dot pixel waiting/approval bubble
    d = ImageDraw.Draw(cell)
    y0 = max(6, top_y - 22)
    draw_pixel_rect(d, cx - 16, y0, 32, 14, DARK_OUTLINE)
    draw_pixel_rect(d, cx - 14, y0 + 2, 28, 10, WHITE)
    active = frame % 3
    for i in range(3):
        dx = cx - 9 + i * 8
        dy = y0 + 5 - (2 if i == active else 0)
        draw_pixel_rect(d, dx, dy, 4, 4, ORANGE if i == active else DARK_OUTLINE)


def draw_badge_spark(cell: Image.Image, cx: int, top_y: int, frame: int, accent: tuple[int, int, int, int]) -> None:
    # Crisp pixel spark for active working / waving
    d = ImageDraw.Draw(cell)
    y0 = max(8, top_y - 16 - (frame % 2) * 3)
    ox = cx + 28 + ((frame % 3) - 1) * 4
    draw_pixel_rect(d, ox - 2, y0 - 6, 4, 12, accent)
    draw_pixel_rect(d, ox - 6, y0 - 2, 12, 4, accent)
    draw_pixel_rect(d, ox - 2, y0 - 2, 4, 4, WHITE)


def draw_badge_check(cell: Image.Image, cx: int, top_y: int, frame: int) -> None:
    # Crisp pixel check badge for review row
    d = ImageDraw.Draw(cell)
    y0 = max(6, top_y - 22 - (frame % 2) * 2)
    draw_pixel_rect(d, cx - 10, y0, 20, 16, DARK_OUTLINE)
    draw_pixel_rect(d, cx - 8, y0 + 2, 16, 12, GREEN_OK)
    draw_pixel_rect(d, cx - 5, y0 + 7, 3, 3, WHITE)
    draw_pixel_rect(d, cx - 2, y0 + 9, 3, 3, WHITE)
    draw_pixel_rect(d, cx + 1, y0 + 6, 3, 3, WHITE)
    draw_pixel_rect(d, cx + 4, y0 + 4, 3, 3, WHITE)


def place_in_cell(
    sprite: Image.Image,
    *,
    dx: int = 0,
    dy: int = 0,
    shadow_scale: float = 1.0,
) -> tuple[Image.Image, int]:
    cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
    cx = CELL_W // 2 + dx
    rx = max(14, int(round(34 * shadow_scale)))
    ry = max(4, int(round(8 * shadow_scale)))
    draw_shadow(cell, cx, BASELINE_Y, rx, ry, alpha=int(65 * shadow_scale))
    sw, sh = sprite.size
    x = cx - sw // 2
    y = BASELINE_Y - sh + dy
    # Keep strictly inside cell bounds
    x = max(2, min(CELL_W - sw - 2, x))
    y = max(2, min(CELL_H - sh - 2, y))
    cell.alpha_composite(sprite, (x, y))
    return cell, y


def render_frame(
    base: Image.Image,
    row_name: str,
    frame_idx: int,
    total_frames: int,
    accent: tuple[int, int, int, int],
) -> Image.Image:
    phase = (2.0 * math.pi * frame_idx) / max(1, total_frames)

    if row_name == "idle":
        # Gentle breathing cycle
        sy = 1.0 + 0.022 * math.sin(phase)
        sx = 1.0 - 0.014 * math.sin(phase)
        dy = int(round(-2 * math.sin(phase)))
        sp = transform_character(base, scale_x=sx, scale_y=sy)
        cell, _ = place_in_cell(sp, dy=dy)
        return cell

    if row_name in ("running-right", "running-left"):
        flip = row_name == "running-left"
        sign = -1 if flip else 1
        # Crisp 8-frame stride bounce + forward lean
        bounce = abs(math.sin(phase))
        dy = int(round(-10 * bounce))
        dx = int(round(sign * 5 * math.cos(phase)))
        shear = -sign * (0.07 + 0.04 * math.sin(phase))
        sy = 0.96 + 0.05 * bounce
        sx = 1.03 - 0.04 * bounce
        sp = transform_character(base, flip_x=flip, scale_x=sx, scale_y=sy, shear_x=shear)
        cell, _ = place_in_cell(sp, dx=dx, dy=dy, shadow_scale=1.0 - 0.22 * bounce)
        return cell

    if row_name == "waving":
        tilt = [-5.0, 4.0, -3.0, 2.0][frame_idx % 4]
        dy = [0, -5, -3, -1][frame_idx % 4]
        sp = transform_character(base, rotate_deg=tilt, scale_y=1.02 if dy < 0 else 0.99)
        cell, top_y = place_in_cell(sp, dy=dy)
        if frame_idx in (1, 2):
            draw_badge_spark(cell, CELL_W // 2, top_y, frame_idx, accent)
        return cell

    if row_name == "jumping":
        # 5 frames: crouch, launch, apex, descend, land
        specs = [
            (1.08, 0.88, 0, 1.15),
            (0.95, 1.06, -14, 0.80),
            (0.98, 1.03, -24, 0.62),
            (0.97, 1.04, -11, 0.82),
            (1.07, 0.91, 0, 1.10),
        ]
        sx, sy, dy, sh = specs[frame_idx % 5]
        sp = transform_character(base, scale_x=sx, scale_y=sy)
        cell, _ = place_in_cell(sp, dy=dy, shadow_scale=sh)
        return cell

    if row_name == "failed":
        dx = [-6, 6, -5, 5, -3, 3, -1, 0][frame_idx % 8]
        tilt = [-4.0, 4.0, -3.0, 3.0, -2.0, 2.0, 0.0, 0.0][frame_idx % 8]
        sy = 0.95 + 0.03 * (frame_idx % 2)
        sp = transform_character(base, scale_x=1.03, scale_y=sy, rotate_deg=tilt)
        cell, top_y = place_in_cell(sp, dx=dx, dy=2)
        draw_badge_alert(cell, CELL_W // 2 + dx, top_y, frame_idx)
        return cell

    if row_name == "waiting":
        sy = 1.0 + 0.018 * math.sin(phase)
        sp = transform_character(base, scale_y=sy)
        cell, top_y = place_in_cell(sp, dy=0)
        draw_badge_waiting(cell, CELL_W // 2, top_y, frame_idx)
        return cell

    if row_name == "running":
        # Active focused work stance (row 7)
        pulse = math.sin(phase)
        sy = 0.98 + 0.03 * abs(pulse)
        sx = 1.02 - 0.02 * abs(pulse)
        shear = -0.05 - 0.025 * pulse
        dy = int(round(-4 * abs(pulse)))
        sp = transform_character(base, scale_x=sx, scale_y=sy, shear_x=shear)
        cell, top_y = place_in_cell(sp, dy=dy)
        draw_badge_spark(cell, CELL_W // 2, top_y, frame_idx, accent)
        return cell

    if row_name == "review":
        nod = [0.0, 3.0, 5.0, 3.0, 0.0, -2.0][frame_idx % 6]
        dy = [0, -2, -4, -2, 0, 0][frame_idx % 6]
        sp = transform_character(base, rotate_deg=nod)
        cell, top_y = place_in_cell(sp, dy=dy)
        draw_badge_check(cell, CELL_W // 2, top_y, frame_idx)
        return cell

    raise ValueError(f"Unknown row: {row_name}")


def build_all(repo_root: pathlib.Path, qa_out: pathlib.Path | None = None) -> dict:
    masters_dir = repo_root / "docs/project/assets/living-masters"
    out_dir = repo_root / "app/src/assets/brand/pixel/living"
    out_dir.mkdir(parents=True, exist_ok=True)

    boss_working_path = out_dir / "boss-working.png"
    boss_working_strip = Image.open(boss_working_path).convert("RGBA") if boss_working_path.exists() else None
    if boss_working_strip and boss_working_strip.size != (CELL_W * 6, CELL_H):
        boss_working_strip = None

    results = {}
    qa_samples = []

    for char_id, accent in CHARACTERS:
        master_path = masters_dir / f"{char_id}-master.png"
        base = crop_and_normalize_master(master_path)
        atlas = Image.new("RGBA", (ATLAS_W, ATLAS_H), (0, 0, 0, 0))
        active_count = 0

        row_previews = [base.copy()]
        for row_idx, (row_name, count) in enumerate(ROW_SPEC):
            for col_idx in range(count):
                if char_id == "boss" and row_name == "running" and boss_working_strip is not None:
                    cell = boss_working_strip.crop((col_idx * CELL_W, 0, (col_idx + 1) * CELL_W, CELL_H))
                else:
                    cell = render_frame(base, row_name, col_idx, count, accent)
                if cell.getbbox() is None:
                    raise RuntimeError(f"Empty active frame {char_id} row={row_name} col={col_idx}")
                atlas.alpha_composite(cell, (col_idx * CELL_W, row_idx * CELL_H))
                active_count += 1
                if col_idx == 1:
                    row_previews.append(cell)

        # Verify trailing unused cells are strictly transparent
        for row_idx, (_, count) in enumerate(ROW_SPEC):
            for col_idx in range(count, COLS):
                empty_cell = atlas.crop((col_idx * CELL_W, row_idx * CELL_H, (col_idx + 1) * CELL_W, (row_idx + 1) * CELL_H))
                if empty_cell.getbbox() is not None:
                    raise RuntimeError(f"Non-empty unused cell {char_id} r={row_idx} c={col_idx}")

        out_path = out_dir / f"{char_id}-atlas.png"
        atlas.save(out_path, format="PNG", optimize=True)
        raw = out_path.read_bytes()
        sha = hashlib.sha256(raw).hexdigest()
        results[char_id] = {
            "path": f"app/src/assets/brand/pixel/living/{char_id}-atlas.png",
            "width": ATLAS_W,
            "height": ATLAS_H,
            "activeFrames": active_count,
            "bytes": len(raw),
            "sha256": sha,
            "sourceMaster": f"docs/project/assets/living-masters/{char_id}-master.png",
        }
        qa_samples.append((char_id, row_previews))

    # Render Visual QA Contact Sheet (6 characters x [Master + 9 Petdex row samples])
    if qa_out is not None:
        thumb_w, thumb_h = 128, 144
        cols_qa = 10  # Master + 9 rows
        header_h = 34
        label_w = 110
        sheet = Image.new("RGBA", (label_w + cols_qa * thumb_w, header_h + len(qa_samples) * thumb_h), (22, 22, 26, 255))
        d = ImageDraw.Draw(sheet)
        col_labels = ["MASTER"] + [name for name, _ in ROW_SPEC]
        for ci, lbl in enumerate(col_labels):
            d.text((label_w + ci * thumb_w + 8, 10), lbl[:13].upper(), fill=ORANGE if ci == 0 else WHITE)
        for ri, (char_id, thumbs) in enumerate(qa_samples):
            y0 = header_h + ri * thumb_h
            d.line((0, y0, sheet.width, y0), fill=(48, 48, 56, 255))
            d.text((10, y0 + 62), char_id.upper(), fill=WHITE)
            for ci, im in enumerate(thumbs):
                x0 = label_w + ci * thumb_w
                # Checkerboard subtle tile background to prove alpha transparency
                tile = Image.new("RGBA", (thumb_w - 4, thumb_h - 4), (32, 32, 38, 255))
                if ci == 0:
                    # Master thumbnail centered
                    copy = im.copy()
                    copy.thumbnail((thumb_w - 16, thumb_h - 16), Image.Resampling.LANCZOS)
                    tile.alpha_composite(copy, ((tile.width - copy.width) // 2, (tile.height - copy.height) // 2))
                else:
                    copy = im.resize((thumb_w - 4, thumb_h - 4), Image.Resampling.LANCZOS)
                    tile.alpha_composite(copy, (0, 0))
                sheet.alpha_composite(tile, (x0 + 2, y0 + 2))
        qa_out.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(qa_out, format="PNG")

    return results


if __name__ == "__main__":
    root = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path.cwd()
    qa_path = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
    summary = build_all(root, qa_path)
    print(json.dumps(summary, indent=2))
