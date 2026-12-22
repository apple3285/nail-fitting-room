import sys
import numpy as np,torch,cv2,truth,train as T
nets=[T.Net() for _ in range(4)]
for k,n in enumerate(nets): n.load_state_dict(torch.load(f'net{k}.pt'));n.eval()
S=T.SPAN
def seg(net,img,c,u,W):
    x=T.crop(img,c,u,W*S,64,cv2.INTER_AREA if W*S>64 else 1)
    with torch.no_grad(): return torch.sigmoid(net(torch.tensor(x).permute(2,0,1)[None].float()/255))[0,0].numpy()
def comp(p,cx=16,cy=16):
    b=(p>.5).astype('uint8');n,l,st,ce=cv2.connectedComponentsWithStats(b)
    best=None
    for k in range(1,n):
        if st[k,4]<15: continue
        d=np.hypot(ce[k][0]-15.5,ce[k][1]-15.5)-.15*np.sqrt(st[k,4])
        if best is None or d<best[0]: best=(d,k)
    return None if best is None else (l==best[1])
def fit(net,img,c,u,W,passes=2):
    for _ in range(passes):
        p=seg(net,img,c,u,W);m=comp(p)
        if m is None: return None
        q=np.argwhere(m).astype(float);y=(q[:,0]+.5)/32-.5;x=(q[:,1]+.5)/32-.5;v=np.array([-u[1],u[0]]);span=W*S
        # crop 좌표: x→v, 위(-y)→u
        w2=np.linalg.eigh(np.cov(np.stack([x,y])));ax=w2[1][:,1];el=np.sqrt(w2[0][1]/max(w2[0][0],1e-6))
        ax=ax if ax[1]<0 else -ax
        c=c+(v*x.mean()-u*y.mean())*span
        if el>1.25: a=np.clip(np.arctan2(ax[0],-ax[1]),-.45,.45);u2=u*np.cos(a)+v*np.sin(a);u=u2/np.hypot(*u2)
        W=np.clip((np.percentile(x*np.cos(0),98)-np.percentile(x,2)+1/32)*span,W*.5,W*1.8)
    return c,u,W,m,p
if __name__=='__main__':
    R=[];miss=0;tiles=[]
    for f in truth.G:
        img=cv2.cvtColor(cv2.imread('data/images/'+f),cv2.COLOR_BGR2RGB);k=truth.G[f]['k'];net=nets[T.fold(f)]
        for n,g in truth.match(f):
            u0=np.array(n['f'][:2]);L=np.hypot(*u0)
            if L<.5 or n['face']<.15: continue
            u=u0/L;v=np.array([-u[1],u[0]]);W0=n['w']/k
            O=(np.array(n['tip'])+np.array(n['f'])*n['base']*n['w']+np.array(n['d'])*.46*n['w'])[:2]/k
            lo,hi,mid,wd=truth.geom(g,u);old=((O@u-lo)/wd,(O@v-mid)/wd,W0*np.hypot(*n['l'][:2])/wd)
            r=fit(net,img,O+u*W0*.6,u,W0)
            if r is None: miss+=1;continue
            c,u1,W1,m,p=r
            back=np.zeros(img.shape[:2],'uint8');v1=np.array([-u1[1],u1[0]])
            # 예측 마스크를 원본으로
            pp=seg(net,img,c,u1,W1);mm=comp(pp)
            if mm is None: miss+=1;continue
            q=(np.argwhere(mm)+.5)/32-.5;P=c+(q[:,1:2]*v1-q[:,0:1]*u1)*W1*S
            a=P@u;b=P@v;px=W1*S/32;nlo,nhi=np.percentile(a,[1,99]);bl,bh=np.percentile(b,[1,99])
            s=np.array([-u1[1],u1[0]]);sc=W1*S/32;M=np.array([[v1[0]*sc,-u1[0]*sc,c[0]-(v1[0]-u1[0])*W1*S/2],[v1[1]*sc,-u1[1]*sc,c[1]-(v1[1]-u1[1])*W1*S/2]])
            full=cv2.warpAffine(mm.astype('float32'),M,(img.shape[1],img.shape[0]))>.5;iou=(full&g).sum()/max(1,(full|g).sum())
            R.append((n['i'],*old,(nlo-lo)/wd,((bl+bh)/2-mid)/wd,(bh-bl)/wd,iou))
    R=np.array(R);print('n',len(R),'miss',miss)
    A=lambda x:np.median(abs(x))
    for i in [0,1,2,3,4,None]:
        e=R if i is None else R[R[:,0]==i]
        print(i,len(e),'root %.2f -> %.2f | side %.2f -> %.2f | width err %.2f -> %.2f | IoU med %.2f'%(A(e[:,1]),A(e[:,4]),A(e[:,2]),A(e[:,5]),A(e[:,3]-1),A(e[:,6]-1),np.median(e[:,7])))
    print('p90 root %.2f -> %.2f side %.2f -> %.2f; IoU<.5: %d'%(*[np.percentile(abs(R[:,c]),90) for c in (1,4,2,5)],(R[:,7]<.5).sum()))
