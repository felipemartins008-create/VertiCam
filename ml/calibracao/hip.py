import subprocess,re,json,os,numpy as np
V=os.environ['HOME']+'/mnt/IMPULSÃO/public/IMG_9681.MOV'; fps=240
labels=[(10.693,11.204),(14.367,14.888),(18.521,19.038)]
W,H=540,960; X0,X1=220,380
out=[]
for tt,tl in labels:
    t0=tt-0.25; n=int((tl-tt+0.45)*fps)
    p=subprocess.run(['ffmpeg','-v','info','-copyts','-ss',f'{t0:.4f}','-i',V,'-frames:v',str(n),'-vf',f'scale={W}:{H},format=gray,showinfo','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True)
    pts=np.array([float(m) for m in re.findall(r'pts_time:([0-9.]+)',p.stderr.decode())])
    fr=np.frombuffer(p.stdout,np.uint8); m=fr.size//(W*H); fr=fr[:m*W*H].reshape(m,H,W)
    band=fr[:,:,X0:X1]
    top=[]
    for f in band:
        cnt=(f[200:500]<60).sum(axis=1); rows=np.where(cnt>25)[0]
        if len(rows)==0: top.append(np.nan); continue
        r0=rows.min()
        # subpixel: interpola a borda entre a linha anterior (pele) e r0 (short preto)
        c0=cnt[r0-1] if r0>0 else 0; c1=cnt[r0]
        top.append(200+r0-1+(25-c0)/(c1-c0) if c1!=c0 else 200+r0)
    out.append(dict(label=(tt,tl),pts=pts[:m].tolist(),top=[float(x) for x in top]))
json.dump(out,open('IMG_9681_waist.json','w'))
for o in out: t=np.array(o['top']); print('salto',o['label'],'topo cabeça px: min',np.nanmin(t),'max',np.nanmax(t),'n',len(t))
