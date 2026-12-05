import json,sys,numpy as np
def events(pts,gap,fps,thr=2.0):
    gap=np.array(gap); k=np.array(pts)*fps
    pk=int(np.argmax(np.convolve(gap,np.ones(5)/5,'same')))
    # decolagem: último cruzamento de thr ANTES do pico; pouso: 1º cruzamento DEPOIS
    i=pk
    while i>0 and gap[i-1]>thr: i-=1
    t_off=k[i-1]+(thr-gap[i-1])/(gap[i]-gap[i-1])*(k[i]-k[i-1]) if i>0 else np.nan
    j=pk
    while j<len(gap)-1 and gap[j+1]>thr: j+=1
    t_land=k[j]+(gap[j]-thr)/(gap[j]-gap[j+1])*(k[j+1]-k[j]) if j<len(gap)-1 else np.nan
    return t_off,t_land,i,j+1
if __name__=='__main__':
    id=sys.argv[1]; fps=float(sys.argv[2]); out=[]
    for x in json.load(open(f'{id}_gap.json')):
        to,tl,fi,fj=events(x['pts'],x['gap'],fps)
        lt,ll=x['label']
        dur=(tl-to)/fps; f=8 if (fps==30 and dur>1.05) else 1; tr=dur/f
        h=981*tr*tr/8
        print(f"{id} s{x['jump']}: decolagem q{to:.2f} (rótulo q{lt*fps:.1f})  pouso q{tl:.2f} (rótulo q{ll*fps:.1f})  voo real {tr*1000:.1f} ms x{f} -> {h:.1f} cm | rótulo -> {981*((ll-lt)/f)**2/8:.1f} cm")
        out.append(dict(jump=x['jump'],takeoff_frame=to,landing_frame=tl,factor=f,flight_s=tr,height_cm=h))
    json.dump(out,open(f'{id}_events.json','w'))
