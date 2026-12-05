"""Gabarito: distância sola-chão (px) quadro a quadro, com compensação do balanço da câmera."""
import subprocess,re,sys,os,json,numpy as np,cv2
P=os.environ['HOME']+'/mnt/IMPULSÃO'; D=P+'/public/assets/iPhone de Felipe Image'
CFG={
 'IMG_9681':dict(v=P+'/public/IMG_9681.MOV',fps=240,roi=(420,960,340,260),kind='dark',jumps=[(10.693,11.204),(14.367,14.888),(18.521,19.038)]),
 'IMG_9750':dict(v=D+'/IMG_9750.MOV',fps=30,roi=(260,1500,440,380),kind='skin',jumps=[(4.167,8.2),(29.3,33.567),(55.033,59.4)]),
 'IMG_9749':dict(v=D+'/IMG_9749.MOV',fps=30,roi=(90,1330,900,480),kind='skin',jumps=[(13.3,16.133),(30.133,32.933),(47.767,48.1)]),
}
def decode(v,t0,nfr,roi):
    x,y,w,h=roi
    p=subprocess.run(['ffmpeg','-v','info','-copyts','-ss',f'{t0:.4f}','-i',v,'-frames:v',str(nfr),'-vf',f'crop={w}:{h}:{x}:{y},showinfo','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True)
    pts=np.array([float(m) for m in re.findall(r'pts_time:([0-9.]+)',p.stderr.decode())])
    fr=np.frombuffer(p.stdout,np.uint8); n=fr.size//(w*h*3); fr=fr[:n*w*h*3].reshape(n,h,w,3)
    return fr,pts[:n]
def foot_mask(im,kind):
    b,g,r=[im[...,i].astype(np.int16) for i in range(3)]
    if kind=='dark': return (im.mean(axis=2)<70)
    return ((r-b)>35)&(r>90)          # pele vs piso/tapete
def bottom_row(mask):
    rows=np.where(mask.sum(axis=1)>max(3,mask.shape[1]*0.01))[0]
    return rows.max() if len(rows) else np.nan
def analyze(id):
    c=CFG[id]; fps=c['fps']; res=[]
    for j,(tt,tl) in enumerate(c['jumps']):
        span=tl-tt; t0=max(0,tt-0.35*span-0.1); nfr=int((span*1.7+0.2)*fps)+2
        fr,pts=decode(c['v'],t0,nfr,c['roi'])
        g=np.array([cv2.cvtColor(f,cv2.COLOR_BGR2GRAY).astype(np.float32) for f in fr])
        br=np.array([bottom_row(foot_mask(f,c['kind'])) for f in fr])
        b0=int(np.nanmedian(br[:max(5,len(br)//6)]))
        band=g[:, min(b0+10,g.shape[1]-24):, :]          # só piso, abaixo dos pés
        ref=band[0]; shift=np.zeros(len(g))
        if band.shape[1]>=16:
            win=cv2.createHanningWindow((ref.shape[1],ref.shape[0]),cv2.CV_32F)
            for i in range(len(g)):
                (dx,dy),_=cv2.phaseCorrelate(ref,band[i],win); shift[i]=dy
        gap=(b0+shift)-br
        res.append(dict(jump=j+1,pts=pts.tolist(),gap=np.nan_to_num(gap).tolist(),shift=shift.tolist(),label=(tt,tl)))
    json.dump(res,open(f'{id}_gap.json','w'))
    return res
if __name__=='__main__':
    for id in sys.argv[1:]:
        r=analyze(id)
        for x in r:
            gap=np.array(x['gap']); print(id,'salto',x['jump'],'quadros',len(gap),'gap máx',round(gap.max(),1),'px  balanço câmera máx',round(np.abs(x['shift']).max(),1),'px')
