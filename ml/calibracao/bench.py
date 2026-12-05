import json,numpy as np
import sys
id=sys.argv[1] if len(sys.argv)>1 else 'IMG_9681'
r=json.load(open(f'{id}_waist.json')); g=981.0
def fit(t,y):
    A=np.vstack([t**2,t,np.ones(len(t))]).T; c=np.linalg.lstsq(A,y,rcond=None)[0]; return c
rows=[]
for o in r:
    sl=o.get('slow',1); t=np.array(o['pts'])/sl; y=np.array(o['top']); tt,tl=[v/sl for v in o['label']]
    ylim=np.nanmin(y); ok=np.isfinite(y)&(y>ylim+3)
    # referência (240 fps): altura pela velocidade de decolagem = g*(t_ápice - t_decolagem)^2/2
    m=ok&(t>tt+0.01)&(t<tl-0.01); a,b,_=fit(t[m],y[m]); tap=-b/(2*a)
    ref_takeoff=g*(tap-tt)**2/2; ref_ft=g*(tl-tt)**2/8
    for fps in (30,60,120,240):
        step=int(round(240/fps))
        for ph in range(step):
            idx=np.arange(ph,len(t),step); ts=t[idx]; ys=y[idx]; oks=ok[idx]
            # eventos quantizados: 1º quadro no ar / 1º quadro no chão (como o olho humano ou um detector de quadro inteiro)
            to_q=ts[ts>=tt][0]; tl_q=ts[ts>=tl][0]
            ft_q=g*(tl_q-to_q)**2/8
            # método novo: ápice pela parábola (pontos do voo) + decolagem interpolada no meio do intervalo entre quadros
            mm=oks&(ts>to_q)&(ts<tl_q)
            if mm.sum()>=5:
                a2,b2,_=fit(ts[mm],ys[mm]); tap2=-b2/(2*a2)
                to_mid=to_q-0.5/fps    # sem outra informação, o melhor palpite é o meio do intervalo
                half=g*(tap2-to_mid)**2/2
            else: half=np.nan
            rows.append((fps,ph,tt,ref_takeoff,ref_ft,ft_q,half))
rows=np.array(rows,dtype=float)
print('referência por salto (240 fps): velocidade de decolagem vs tempo de voo')
for tt in sorted(set(rows[:,2])):
    x=rows[rows[:,2]==tt][0]; print(f'  salto {tt}: decolagem {x[3]:.1f} cm | tempo de voo {x[4]:.1f} cm')
print('\nerro vs referência "velocidade de decolagem" (média ± desvio, pior caso), cm')
for fps in (30,60,120,240):
    s=rows[rows[:,0]==fps]
    e1=s[:,5]-s[:,3]; e2=s[:,6]-s[:,3]; e3=s[:,5]-s[:,4]
    print(f'  {fps:3d} fps | tempo de voo (app hoje): {e1.mean():+5.1f} ± {e1.std():.1f}, pior {np.abs(e1).max():4.1f} | parábola+decolagem: {np.nanmean(e2):+5.1f} ± {np.nanstd(e2):.1f}, pior {np.nanmax(np.abs(e2)):4.1f} | (só quantização do tempo de voo: ±{e3.std():.1f}, pior {np.abs(e3).max():.1f})')
