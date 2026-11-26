"""
VertiCam ML — Baixa os recortes dos pés coletados no Supabase para `ml/dataset/supabase_collected.npz`.

Lê `EXPO_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` do `.env` na raiz do projeto,
baixa as tirinhas 4x3 do bucket privado `jump-training-crops`, fatia cada uma em 12 quadros
128x128 rotulados (1 = no chão, 0 = no ar) e adiciona ao `ml/dataset/manifest.json` para
o próximo retreino (`python ml/train.py`).

Uso:
    python ml/pull_supabase.py                 # baixa apenas amostras com approved=true
    python ml/pull_supabase.py --include-all   # baixa todas as amostras (útil para revisar/testar)
"""

import argparse
import json
import os
import urllib.request
import urllib.parse
import cv2
import numpy as np

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)
DATASET_DIR = os.path.join(BASE_DIR, "dataset")


def load_env(path: str) -> dict[str, str]:
    env = {}
    if not os.path.exists(path):
        return env
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def api_get(url: str, key: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--include-all", action="store_true", help="Inclui amostras ainda não aprovadas")
    args = parser.parse_args()

    env = load_env(os.path.join(ROOT_DIR, ".env"))
    base_url = (env.get("EXPO_PUBLIC_SUPABASE_URL") or "https://beqonvotausteldwvhyz.supabase.co").rstrip("/")
    service_key = env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not service_key:
        raise SystemExit("SUPABASE_SERVICE_ROLE_KEY não encontrada no .env")

    query = "select=*&order=created_at.desc&limit=500"
    if not args.include_all:
        query += "&approved=eq.true"

    rows = json.loads(api_get(f"{base_url}/rest/v1/jump_training_samples?{query}", service_key).decode("utf-8"))
    if not rows:
        print("Nenhuma amostra encontrada no Supabase (dica: use --include-all se ainda não aprovou manualmente).")
        return

    X_imgs = []
    y_labels = []
    meta = []

    for idx, r in enumerate(rows):
        strip_path = r["strip_path"]
        enc_path = urllib.parse.quote(strip_path, safe="/")
        img_bytes = api_get(f"{base_url}/storage/v1/object/jump-training-crops/{enc_path}", service_key)
        arr = np.frombuffer(img_bytes, dtype=np.uint8)
        strip_bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if strip_bgr is None:
            continue
        strip_rgb = cv2.cvtColor(strip_bgr, cv2.COLOR_BGR2RGB)

        cols = int(r.get("cols", 4))
        tile = int(r.get("tile_size", 128))
        n_frames = int(r.get("frame_count", 12))
        ev_idx = int(r.get("event_tile_index", 6))
        ev_type = 0 if r["event_kind"] == "takeoff" else 1

        for i in range(n_frames):
            col = i % cols
            row = i // cols
            crop = strip_rgb[row * tile : (row + 1) * tile, col * tile : (col + 1) * tile]
            if crop.shape[:2] != (tile, tile):
                continue
            # takeoff: < ev_idx está no chão (1), >= ev_idx está no ar (0)
            # landing: < ev_idx está no ar (0), >= ev_idx está no chão (1)
            label = (1 if i < ev_idx else 0) if ev_type == 0 else (0 if i < ev_idx else 1)
            X_imgs.append(crop)
            y_labels.append(label)
            meta.append([idx, i, ev_type, ev_idx, ev_idx])

    if not X_imgs:
        print("Nenhuma imagem válida decodificada.")
        return

    os.makedirs(DATASET_DIR, exist_ok=True)
    out_npz = os.path.join(DATASET_DIR, "supabase_collected.npz")
    np.savez_compressed(
        out_npz,
        X=np.array(X_imgs, dtype=np.uint8),
        y=np.array(y_labels, dtype=np.uint8),
        meta=np.array(meta, dtype=np.int32),
    )

    manifest_path = os.path.join(DATASET_DIR, "manifest.json")
    manifest = []
    if os.path.exists(manifest_path):
        with open(manifest_path, "r", encoding="utf-8") as f:
            manifest = [m for m in json.load(f) if m.get("id") != "supabase_collected"]
    manifest.append({
        "id": "supabase_collected",
        "split": "train",
        "npz": out_npz,
        "count": len(y_labels),
    })
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print(f"Baixadas {len(rows)} tirinhas -> {len(y_labels)} frames salvos em {out_npz} e registrados no manifest.json!")


if __name__ == "__main__":
    main()
