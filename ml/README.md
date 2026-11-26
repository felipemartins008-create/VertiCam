# VertiCam ML — Kit de Dataset e Treino (V1)

Pipeline para treinar o modelo dedicado **"pé no chão vs. pé no ar"** e exportá-lo para ONNX (`foot_contact.onnx`) rodando direto no app.

## Como adicionar novos vídeos

1. Coloque o vídeo em qualquer pasta do PC e abra [`labels.json`](./labels.json).
2. Adicione um bloco com o caminho do vídeo e os **6 tempos exatos** (em segundos) de decolagem e pouso:
   ```json
   {
     "id": "ACADEMIA_01",
     "video": "E:/VIDEOS/academia_01.MOV",
     "split": "train",
     "jumps": [
       { "takeoff": 5.120, "landing": 5.640 },
       { "takeoff": 11.300, "landing": 11.815 },
       { "takeoff": 17.450, "landing": 17.980 }
     ]
   }
   ```
   > **Dica:** mantenha ~20–30% dos vídeos com `"split": "val"` (vídeos que o modelo não vê no treino) para medir o erro real em cenários inéditos.

## 1. Extrair os recortes rotulados dos pés
```bash
python ml/build_dataset.py
```
Isso gera:
- `ml/dataset/<id>.npz` — centenas de frames `128×128` rotulados (`1 = chão`, `0 = ar`)
- `ml/dataset/preview_<id>.jpg` — imagem de conferência para você verificar se o recorte pegou bem os pés

## 2. Treinar e exportar para ONNX
Requer PyTorch (`pip install torch torchvision onnx`) — pode rodar aqui ou subir `ml/dataset/` para o Google Colab (GPU gratuita):
```bash
python ml/train.py --epochs 25 --batch 32
```
Ao final, gera `ml/model/foot_contact.onnx` e imprime o **erro em frames** de cada salto nos vídeos de validação.
