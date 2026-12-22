import json,cv2,numpy as np
G=json.load(open('geo.json'))
def gts(f):
    m=(cv2.imread('data/labels/'+f,0)>127).astype('uint8');n,lab,st,ce=cv2.connectedComponentsWithStats(m)
    return [(lab==k) for k in range(1,n) if st[k,4]>40],m
def match(f):
    """nail 추정마다 같은 자리의 정답 손톱"""
    r=G[f];gs,_=gts(f);cs=[np.argwhere(g)[:,::-1].mean(0) for g in gs];out=[]
    for h in r['hands']:
        for n in h:
            fx=np.array(n['f'][:2]);e=np.array(n['tip'][:2])/r['k']-fx*n['w']*.4/r['k'];d=[np.hypot(*(c-e)) for c in cs]
            if d and min(d)<n['w']/r['k']*1.0: out.append((n,gs[int(np.argmin(d))]))
    return out
def geom(g,u):
    p=np.argwhere(g)[:,::-1].astype(float);v=np.array([-u[1],u[0]]);a=p@u;b=p@v
    lo,hi=np.percentile(a,[1,99]);bl,bh=np.percentile(b,[1,99]);return lo,hi,(bl+bh)/2,bh-bl
if __name__=='__main__':
    E=[];tot=0
    for f in G:
        gs,_=gts(f);tot+=len(gs)
        for n,g in match(f):
            k=G[f]['k'];u=np.array(n['f'][:2]);L=np.hypot(*u)
            if L<.5 or n['face']<.15: continue
            u/=L;lo,hi,mid,wd=geom(g,u);O=(np.array(n['tip'])+np.array(n['f'])*n['base']*n['w']+np.array(n['d'])*.46*n['w'])[:2]/k
            v=np.array([-u[1],u[0]]);W=n['w']/k
            E.append((n['i'],(O@u-lo)/wd,(O@v-mid)/wd,W*np.hypot(*n['l'][:2])/wd,(hi-lo)/wd))
    E=np.array(E);print('gt nails',tot,'matched visible',len(E))
    for i in list(range(5))+[None]:
        e=E if i is None else E[E[:,0]==i]
        print(i,len(e),'root off med %.2f |med| %.2f  side |med| %.2f  width ratio med %.2f (p10 %.2f p90 %.2f)'%(np.median(e[:,1]),np.median(abs(e[:,1])),np.median(abs(e[:,2])),np.median(e[:,3]),*np.percentile(e[:,3],[10,90])))
