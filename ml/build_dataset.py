"""
VertiCam ML — Extrator automático de dataset (pé no chão vs. pé no ar).

Lê `ml/labels.json`, localiza automaticamente a região dos pés em cada salto
(usando diferença entre repouso e meio do voo) e salva recortes 128x128 RGB
rotulados (1 = no chão, 0 = no ar) em `ml/dataset/<id>.npz`, além de um
preview visual `ml/dataset/preview_<id>.jpg` para conferência.

Uso:
    python ml/build_dataset.py
"""

import json
import os
import cv2
import numpy as np

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LABELS_PATH = os.path.join(BASE_DIR, "labels.json")
OUT_DIR = os.path.join(BASE_DIR, "dataset")
IMG_SIZE = 128


def read_video_with_pts(video_path: str, needed_ranges: list[tuple[float, float]]):
    """Decodifica apenas os trechos necessários do vídeo (em segundos), retornando {k: frame} e pts."""
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f"Não foi possível abrir o vídeo: {video_path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = {}
    pts_list = []
    idx = -1
    max_t = max(t1 for _, t1 in needed_ranges) + 0.5
    while True:
        ok = cap.grab()
        if not ok:
            break
        idx += 1
        t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0
        pts_list.append(t)
        if t > max_t:
            break
        if any(t0 <= t <= t1 for t0, t1 in needed_ranges):
            ok, fr = cap.retrieve()
            if ok:
                frames[idx] = fr
    cap.release()
    return frames, np.array(pts_list, dtype=np.float64), fps


def detect_foot_roi(ground_frame: np.ndarray, air_frame: np.ndarray):
    """Encontra automaticamente uma caixa quadrada ao redor dos pés na metade inferior do quadro."""
    H, W = ground_frame.shape[:2]
    y_start = int(H * 0.45)
    diff = np.abs(
        ground_frame[y_start:].astype(np.int16) - air_frame[y_start:].astype(np.int16)
    ).max(axis=2)

    thr = max(35, min(90, float(np.percentile(diff[::4, ::4], 98)) * 0.55))
    mask = (diff > thr).astype(np.uint8)
    # Remove linhas finas de emenda/tremida de câmera
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)

    ys, xs = np.where(mask > 0)
    if len(ys) < 100:
        cx, cy, side = W // 2, int(H * 0.78), int(W * 0.55)
    else:
        y_bot = y_start + int(np.percentile(ys, 96))
        x_left = int(np.percentile(xs, 5))
        x_right = int(np.percentile(xs, 95))
        cx = (x_left + x_right) // 2
        span_x = max(x_right - x_left, int(W * 0.30))
        side = int(min(W, max(span_x * 1.45, H * 0.24)))
        cy = y_bot - int(side * 0.28)

    x0 = max(0, min(W - side, cx - side // 2))
    y0 = max(0, min(H - side, cy - side // 2))
    return x0, y0, x0 + side, y0 + side


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(LABELS_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    manifest = []
    for entry in cfg["videos"]:
        vid_id = entry["id"]
        vpath = entry["video"]
        split = entry.get("split", "train")
        jumps = entry["jumps"]
        if not os.path.exists(vpath):
            print(f"[AVISO] Vídeo não encontrado, pulando: {vpath}")
            continue

        # Define janelas de leitura ao redor de cada salto (com folga para pegar repouso + meio do voo)
        ranges = []
        for j in jumps:
            dt = max(0.25, j["landing"] - j["takeoff"])
            pad = max(0.35, min(1.2, dt * 0.45))
            ranges.append((max(0.0, j["takeoff"] - pad), j["landing"] + pad))

        print(f"\nProcessando {vid_id} ({split})...")
        frames, pts, fps = read_video_with_pts(vpath, ranges)

        X_imgs = []
        y_labels = []
        meta = []  # (jump_idx, k, t, is_takeoff_zone, kt, kl)
        preview_tiles = []

        for ji, j in enumerate(jumps):
            kt = int(np.searchsorted(pts, j["takeoff"] + 1e-6) - 1)
            kl = int(np.searchsorted(pts, j["landing"] + 1e-6) - 1)
            kmid = (kt + kl) // 2
            span = max(6, kl - kt)
            half_win = max(6, min(28, int(round(span * 0.32))))

            k_ground = max(0, kt - max(4, half_win // 2))
            while k_ground not in frames and k_ground < kt:
                k_ground += 1
            while kmid not in frames and kmid > kt:
                kmid -= 1
            if k_ground not in frames or kmid not in frames:
                print(f"  [AVISO] Salto {ji+1} sem frames suficientes, pulando.")
                continue

            if "foot_roi" in entry and entry["foot_roi"]:
                H, W = frames[k_ground].shape[:2]
                rx0, ry0, rx1, ry1 = entry["foot_roi"]
                x0, y0, x1, y1 = int(rx0 * W), int(ry0 * H), int(rx1 * W), int(ry1 * H)
            else:
                x0, y0, x1, y1 = detect_foot_roi(frames[k_ground], frames[kmid])

            # Coleta frames ao redor da decolagem e do pouso
            event_ranges = [
                (0, range(max(0, kt - half_win), min(len(pts), kt + half_win + 1))),
                (1, range(max(0, kl - half_win), min(len(pts), kl + half_win + 1))),
            ]
            seen_k = set()
            for ev_type, krng in event_ranges:
                for k in krng:
                    if k in seen_k or k not in frames:
                        continue
                    seen_k.add(k)
                    crop = frames[k][y0:y1, x0:x1]
                    crop_rgb = cv2.cvtColor(
                        cv2.resize(crop, (IMG_SIZE, IMG_SIZE), interpolation=cv2.INTER_AREA),
                        cv2.COLOR_BGR2RGB,
                    )
                    # 1 = no chão (antes da decolagem ou a partir do pouso), 0 = no ar
                    label = 0 if (kt <= k < kl) else 1
                    X_imgs.append(crop_rgb)
                    y_labels.append(label)
                    meta.append([ji, k, ev_type, kt, kl])

            # Preview visual: 4 frames (antes T, em T, antes L, em L)
            for tag, kp in [(f"J{ji+1} T-2", kt - 2), (f"J{ji+1} T0", kt), (f"J{ji+1} L-2", kl - 2), (f"J{ji+1} L0", kl)]:
                if kp in frames:
                    im = cv2.resize(frames[kp][y0:y1, x0:x1], (160, 160))
                    col = (0, 255, 0) if "0" in tag else (0, 255, 255)
                    cv2.putText(im, tag, (5, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.55, col, 2)
                    preview_tiles.append(im)

        if not X_imgs:
            continue

        out_npz = os.path.join(OUT_DIR, f"{vid_id}.npz")
        np.savez_compressed(
            out_npz,
            X=np.array(X_imgs, dtype=np.uint8),
            y=np.array(y_labels, dtype=np.uint8),
            meta=np.array(meta, dtype=np.int32),
            fps=np.array([fps], dtype=np.float32),
        )
        if preview_tiles:
            while len(preview_tiles) % 4:
                preview_tiles.append(np.zeros_like(preview_tiles[0]))
            rows = [np.hstack(preview_tiles[r : r + 4]) for r in range(0, len(preview_tiles), 4)]
            ok_enc, buf = cv2.imencode(".jpg", np.vstack(rows))
            if ok_enc:
                buf.tofile(os.path.join(OUT_DIR, f"preview_{vid_id}.jpg"))

        n_ground = int(sum(y_labels))
        n_air = len(y_labels) - n_ground
        print(f"  Salvo {out_npz}: {len(y_labels)} frames ({n_ground} chão / {n_air} ar)")
        manifest.append({"id": vid_id, "split": split, "npz": out_npz, "count": len(y_labels)})

    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nConcluído! {len(manifest)} vídeos processados em {OUT_DIR}")


if __name__ == "__main__":
    main()
