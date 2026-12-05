import subprocess,re,sys,os,numpy as np,cv2
v,crop,fps,k0,k1,name=sys.argv[1],sys.argv[2],float(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
w,h,x,y=map(int,crop.split(':')); tw=int(sys.argv[7]) if len(sys.argv)>7 else 280; th=int(h*tw/w)
p=subprocess.run(['ffmpeg','-v','info','-copyts','-ss',f'{(k0-3)/fps:.4f}','-i',v,'-frames:v',str(k1-k0+8),'-vf',f'crop={crop},scale={tw}:{th}:flags=lanczos,showinfo','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True)
pts=[float(m) for m in re.findall(r'pts_time:([0-9.]+)',p.stderr.decode())]
fr=np.frombuffer(p.stdout,np.uint8); n=fr.size//(tw*th*3); fr=fr[:n*tw*th*3].reshape(n,th,tw,3)
tiles=[]
for im,pt in zip(fr,pts):
    k=int(round(pt*fps))
    if k0<=k<=k1:
        im=im.copy(); cv2.putText(im,str(k),(4,18),0,0.6,(0,255,255),2); tiles.append(im)
cols=7; tiles+= [np.zeros_like(tiles[0])]*((-len(tiles))%cols)
cv2.imwrite(os.environ['HOME']+f'/mnt/IMPULSÃO/ml/dataset/calib/{name}.jpg',np.vstack([np.hstack(tiles[i:i+cols]) for i in range(0,len(tiles),cols)]),[cv2.IMWRITE_JPEG_QUALITY,85]); print(name,len(tiles))
