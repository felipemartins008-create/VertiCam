import json,sys,os,numpy as np,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
id=sys.argv[1]; fps=float(sys.argv[2]); r=json.load(open(f'{id}_gap.json'))
fig,ax=plt.subplots(len(r),1,figsize=(13,2.6*len(r)))
for a,x in zip(np.atleast_1d(ax),r):
    k=np.round(np.array(x['pts'])*fps).astype(int); a.plot(k,x['gap'],'.-',ms=3,label='gap sola-chão')
    a.plot(k,x['shift'],'-',alpha=.5,label='balanço'); tt,tl=x['label']
    for t in (tt,tl): a.axvline(round(t*fps),color='r',ls='--')
    a.set_title(f"{id} salto {x['jump']}  (vermelho = rótulo atual)"); a.grid(alpha=.3); a.legend(fontsize=7)
plt.tight_layout(); plt.savefig(os.environ['HOME']+f'/mnt/IMPULSÃO/ml/dataset/calib/plot_{id}.png',dpi=70)
