# uso: jsheet.py video crop(w:h:x:y) fps_nominal t_takeoff t_landing nameout [half]
import subprocess,re,sys,os,numpy as np,cv2
v,crop,fps,tt,tl,name=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5]),sys.argv[6]
half=int(sys.argv[7]) if len(sys.argv)>7 else 8
w,h,x,y=map(int,crop.split(':')); tw=150; th=int(h*tw/w)
def grab(tc):
    t0=max(0,tc-(half+2)/fps); dur=(2*half+5)/fps
    p=subprocess.run(['ffmpeg','-v','info','-copyts','-ss',f'{t0:.4f}','-i',v,'-frames:v',str(2*half+6),'-vf',f'crop={crop},scale={tw}:{th},showinfo','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True)
    pts=[float(m) for m in re.findall(r'pts_time:([0-9.]+)',p.stderr.decode())]
    fr=np.frombuffer(p.stdout,np.uint8); n=fr.size//(tw*th*3); fr=fr[:n*tw*th*3].reshape(n,th,tw,3)
    k0=int(round(tc*fps)); out=[]
    for im,pt in zip(fr,pts):
        k=int(round(pt*fps))
        if k0-half<=k<=k0+half:
            im=im.copy(); cv2.putText(im,str(k),(3,14),0,0.45,(0,255,255),1); 
            if k==k0: cv2.rectangle(im,(0,0),(tw-1,th-1),(0,0,255),2)
            out.append(im)
    return np.hstack(out)
a=grab(tt); b=grab(tl); W=max(a.shape[1],b.shape[1])
pad=lambda m: np.hstack([m,np.zeros((m.shape[0],W-m.shape[1],3),np.uint8)])
cv2.imwrite(os.environ['HOME']+f'/mnt/IMPULSÃO/ml/dataset/calib/{name}.jpg',np.vstack([pad(a),pad(b)]),[cv2.IMWRITE_JPEG_QUALITY,82]); print(name,a.shape,b.shape)
