"""Rastreia a borda superior do short escuro (ponto rígido) — versão configurável por vídeo."""
import subprocess,re,json,os,sys,numpy as np
P=os.environ['HOME']+'/mnt/IMPULSÃO'; D=P+'/public/assets/iPhone de Felipe Image'
CFG={
 'IMG_9681':dict(v=P+'/public/IMG_9681.MOV',fps=240,slow=1,x=(220,380),y=(200,500),thr=60,jumps=[(10.693,11.204),(14.367,14.888),(18.521,19.038)]),
 'IMG_9750':dict(v=D+'/IMG_9750.MOV',fps=30,slow=8,x=(170,310),y=(130,700),thr=55,jumps=[(4.167,8.2),(29.3,33.567),(55.033,59.4)]),
}
W,H=540,960
def run(id):
    c=CFG[id]; out=[]
    for tt,tl in c['jumps']:
        pad=0.25*c['slow']; t0=max(0,tt-pad); n=int((tl-tt+2*pad)*c['fps'])
        p=subprocess.run(['ffmpeg','-v','info','-copyts','-ss',f'{t0:.4f}','-i',c['v'],'-frames:v',str(n),'-vf',f'scale={W}:{H},format=gray,showinfo','-f','rawvideo','-pix_fmt','gray','-'],capture_output=True)
        pts=np.array([float(m) for m in re.findall(r'pts_time:([0-9.]+)',p.stderr.decode())])
        fr=np.frombuffer(p.stdout,np.uint8); m=fr.size//(W*H); fr=fr[:m*W*H].reshape(m,H,W)
        x0,x1=c['x']; y0,y1=c['y']; need=int((x1-x0)*0.25); top=[]
        for f in fr:
            cnt=(f[y0:y1,x0:x1]<c['thr']).sum(axis=1); rows=np.where(cnt>need)[0]
            if len(rows)==0: top.append(np.nan); continue
            r0=rows.min(); c0=cnt[r0-1] if r0>0 else 0; c1=cnt[r0]
            top.append(float(y0+r0-1+(need-c0)/(c1-c0)) if c1!=c0 else float(y0+r0))
        out.append(dict(label=(tt,tl),pts=pts[:m].tolist(),top=top,slow=c['slow'],fps=c['fps']))
    json.dump(out,open(f'{id}_waist.json','w')); return out
if __name__=='__main__':
    id=sys.argv[1]; r=run(id)
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig,ax=plt.subplots(len(r),1,figsize=(12,2.4*len(r)))
    for a,o in zip(ax,r):
        a.plot(np.array(o['pts']),o['top'],'.',ms=3)
        for t in o['label']: a.axvline(t,color='r',ls='--')
        a.invert_yaxis(); a.grid(alpha=.3)
    plt.tight_layout(); plt.savefig(P+f'/ml/dataset/calib/waist_{id}.png',dpi=65); print('ok')
