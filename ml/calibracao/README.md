# Calibragem da medição de salto (gabarito 240 fps)

Scripts de bancada para medir a precisão dos métodos de cálculo de altura usando os vídeos
em câmera lenta do iPhone (240 fps) como gabarito, e simulando 30/60/120 fps por subamostragem.

- `hip.py` — rastreia a borda superior do short (ponto rígido do corpo) quadro a quadro, com subpixel.
- `bench.py` — compara "tempo de voo" (método atual) com "parábola + decolagem" (velocidade de
  decolagem) em 30/60/120/240 fps simulados. Resultado em `resultado_IMG_9681.txt`.
- `gt.py`, `events.py`, `plotgap.py` — distância sola‑chão quadro a quadro (decolagem/pouso).
- `zoom.py`, `jsheet.py` — folhas de quadros ampliados para conferência visual.

Os arquivos intermediários (quadros, gráficos) ficam em `ml/dataset/calib/` (fora do git).
