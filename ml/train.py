"""
VertiCam ML — Treino do classificador 'pé no chão vs. pé no ar' + exportação ONNX.

Requisitos:
    pip install torch torchvision onnx

Uso:
    python ml/train.py --epochs 25 --batch 32

Saída:
    ml/model/foot_contact.onnx   (pronto para rodar no app via onnxruntime-web)
    Relatório de erro em frames por salto no conjunto de validação (vídeos inéditos).
"""

import argparse
import json
import os
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATASET_DIR = os.path.join(BASE_DIR, "dataset")
MODEL_DIR = os.path.join(BASE_DIR, "model")


class FootDataset(Dataset):
    def __init__(self, X: np.ndarray, y: np.ndarray, augment: bool = False):
        self.X = X
        self.y = y.astype(np.float32)
        if augment:
            self.tf = transforms.Compose([
                transforms.ToPILImage(),
                transforms.RandomHorizontalFlip(p=0.5),
                transforms.RandomAffine(degrees=4, translate=(0.06, 0.04), scale=(0.9, 1.1)),
                transforms.ColorJitter(brightness=0.35, contrast=0.35, saturation=0.35, hue=0.08),
                transforms.ToTensor(),
                transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
            ])
        else:
            self.tf = transforms.Compose([
                transforms.ToPILImage(),
                transforms.ToTensor(),
                transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
            ])

    def __len__(self):
        return len(self.X)

    def __getitem__(self, idx):
        return self.tf(self.X[idx]), torch.tensor(self.y[idx], dtype=torch.float32)


def build_model():
    try:
        m = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.DEFAULT)
    except Exception:
        m = models.mobilenet_v3_small(weights=None)
    in_features = m.classifier[-1].in_features
    m.classifier[-1] = nn.Linear(in_features, 1)
    return m


def evaluate_frame_errors(model, val_entries, device):
    """Mede o erro real em frames (decolagem e pouso) nos vídeos de validação inéditos."""
    model.eval()
    tf = transforms.Compose([
        transforms.ToPILImage(),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    all_errs = []
    for entry in val_entries:
        z = np.load(entry["npz"])
        X, meta = z["X"], z["meta"]
        with torch.no_grad():
            batch = torch.stack([tf(im) for im in X]).to(device)
            probs = torch.sigmoid(model(batch).squeeze(-1)).cpu().numpy()

        jumps = sorted(set(int(m[0]) for m in meta))
        for ji in jumps:
            for ev_type, name in [(0, "T"), (1, "L")]:
                idxs = [i for i, m in enumerate(meta) if m[0] == ji and m[2] == ev_type]
                if not idxs:
                    continue
                ks = np.array([meta[i][1] for i in idxs])
                order = np.argsort(ks)
                ks = ks[order]
                ps = probs[idxs][order]
                gt_k = int(meta[idxs[0]][3 if ev_type == 0 else 4])
                # Suavização leve de 3 frames
                if len(ps) >= 3:
                    ps_s = np.convolve(ps, [0.25, 0.5, 0.25], mode="same")
                else:
                    ps_s = ps
                if ev_type == 0:
                    # Primeiro frame onde probabilidade de estar no chão cai abaixo de 0.5
                    below = np.where(ps_s < 0.5)[0]
                    pred_k = int(ks[below[0]]) if len(below) else int(ks[-1])
                else:
                    # Primeiro frame onde probabilidade de estar no chão sobe acima de 0.5
                    above = np.where(ps_s >= 0.5)[0]
                    pred_k = int(ks[above[0]]) if len(above) else int(ks[-1])
                err = pred_k - gt_k
                all_errs.append(abs(err))
                print(f"  [VAL {entry['id']} J{ji+1} {name}] pred={pred_k} gt={gt_k} erro={err:+d}F")
    return float(np.mean(all_errs)) if all_errs else 999.0


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=25)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    args = parser.parse_args()

    manifest_path = os.path.join(DATASET_DIR, "manifest.json")
    if not os.path.exists(manifest_path):
        raise SystemExit("Rode primeiro: python ml/build_dataset.py")

    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    train_entries = [e for e in manifest if e["split"] == "train"]
    val_entries = [e for e in manifest if e["split"] == "val"]
    if not train_entries:
        raise SystemExit("Nenhum vídeo com split='train' no manifest.")

    X_tr = np.concatenate([np.load(e["npz"])["X"] for e in train_entries], axis=0)
    y_tr = np.concatenate([np.load(e["npz"])["y"] for e in train_entries], axis=0)
    print(f"Treino: {len(X_tr)} frames de {len(train_entries)} vídeo(s) | Validação: {len(val_entries)} vídeo(s)")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = build_model().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    loss_fn = nn.BCEWithLogitsLoss()
    loader = DataLoader(FootDataset(X_tr, y_tr, augment=True), batch_size=args.batch, shuffle=True)

    os.makedirs(MODEL_DIR, exist_ok=True)
    best_mae = 999.0
    best_path = os.path.join(MODEL_DIR, "foot_contact.pt")

    for ep in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for xb, yb in loader:
            xb, yb = xb.to(device), yb.to(device)
            opt.zero_grad()
            out = model(xb).squeeze(-1)
            loss = loss_fn(out, yb)
            loss.backward()
            opt.step()
            total_loss += loss.item() * len(yb)
        avg_loss = total_loss / len(X_tr)

        if ep % 5 == 0 or ep == args.epochs:
            print(f"\nÉpoca {ep}/{args.epochs} — loss={avg_loss:.4f}")
            if val_entries:
                mae = evaluate_frame_errors(model, val_entries, device)
                print(f"  MAE validação = {mae:.2f} frames")
                if mae < best_mae:
                    best_mae = mae
                    torch.save(model.state_dict(), best_path)
            else:
                torch.save(model.state_dict(), best_path)

    # Exporta o melhor modelo para ONNX (leve para rodar no navegador/app)
    model.load_state_dict(torch.load(best_path, map_location="cpu"))
    model.to("cpu").eval()
    onnx_path = os.path.join(MODEL_DIR, "foot_contact.onnx")
    dummy = torch.randn(1, 3, 128, 128)
    torch.onnx.export(
        model,
        dummy,
        onnx_path,
        input_names=["input"],
        output_names=["logit"],
        dynamic_axes={"input": {0: "batch"}, "logit": {0: "batch"}},
        opset_version=17,
    )
    print(f"\nModelo exportado com sucesso: {onnx_path} (melhor MAE val: {best_mae:.2f}F)")


if __name__ == "__main__":
    main()
