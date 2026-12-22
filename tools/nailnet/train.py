import json,cv2,numpy as np,torch,torch.nn as nn,torch.nn.functional as F,sys,time
import truth
torch.manual_seed(0);np.random.seed(0);torch.set_num_threads(4)
G=truth.G;N=64;SPAN=3.0 # 패치 한 변 = 손톱 너비의 3배
def fold(f):
    h,w=cv2.imread('data/images/'+f).shape[:2]
    return 0 if (h,w)==(1079,607) else 1 if (h,w)==(512,384) else 2+(w*h)%2
def crop(img,c,u,span,out,flag=cv2.INTER_LINEAR):
    """u(손끝 방향)가 위로 가게 돌려 자른다"""
    v=np.array([-u[1],u[0]]);s=span/out;M=np.array([[v[0]*s,-u[0]*s,c[0]-(v[0]-u[0])*span/2],[v[1]*s,-u[1]*s,c[1]-(v[1]-u[1])*span/2]])
    return cv2.warpAffine(img,M,(out,out),flags=flag|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REFLECT_101)
X=[];Y=[];FO=[];SG=[]
for f in sorted(G):
    img=cv2.cvtColor(cv2.imread('data/images/'+f),cv2.COLOR_BGR2RGB);gs,m=truth.gts(f);r=G[f]
    dirs={}
    for n,g in truth.match(f): dirs[tuple(np.argwhere(g)[0])]=np.array(n['f'][:2])
    for g in gs:
        p=np.argwhere(g)[:,::-1].astype(float);c=p.mean(0);u=dirs.get(tuple(np.argwhere(g)[0]));known=u is not None and np.hypot(*u)>.4
        if not known: w,V=np.linalg.eigh(np.cov((p-c).T));u=V[:,1]
        u=u/np.hypot(*u);lo,hi,mid,wd=truth.geom(g,u)
        if wd<9: continue
        X.append(crop(img,c,u,wd*SPAN*2,192));Y.append(crop(m*255,c,u,wd*SPAN*2,192));FO.append(fold(f));SG.append(known)
X=torch.tensor(np.array(X)).permute(0,3,1,2).float()/255;Y=torch.tensor(np.array(Y))[:,None].float()/255;FO=np.array(FO);SG=np.array(SG)
print(X.shape,np.bincount(FO))
class DS(nn.Module):
    def __init__(s,a,b,st=1):
        super().__init__();s.d=nn.Conv2d(a,a,3,st,1,groups=a,bias=False);s.b=nn.BatchNorm2d(a);s.p=nn.Conv2d(a,b,1,bias=False);s.c=nn.BatchNorm2d(b)
    def forward(s,x): return F.relu(s.c(s.p(F.relu(s.b(s.d(x))))))
class Net(nn.Module):
    def __init__(s):
        super().__init__();s.i=nn.Sequential(nn.Conv2d(3,16,3,2,1,bias=False),nn.BatchNorm2d(16),nn.ReLU())
        s.a=DS(16,24);s.b=nn.Sequential(DS(24,48,2),DS(48,48));s.c=nn.Sequential(DS(48,96,2),DS(96,96),DS(96,96));s.e=nn.Sequential(DS(96,128,2),DS(128,128),DS(128,96))
        s.u1=DS(96,48);s.u2=DS(48,24);s.u3=DS(24,24);s.o=nn.Conv2d(24,1,1);s.l1=nn.Conv2d(48,48,1)
    def forward(s,x):
        up=lambda t:F.interpolate(t,scale_factor=2,mode='nearest')
        a=s.a(s.i(x));b=s.b(a);c=s.c(b);e=s.e(c);c=s.u1(up(e)+c);b=s.u2(up(c)+s.l1(b));a=s.u3(up(b)+a);return s.o(a) # 32x32
def fgmask(x,y):
    """손톱 둘레의 피부색으로 손과 배경을 나눈다. 배경을 바꿔 끼우는 데 쓴다"""
    a=(x.permute(1,2,0).numpy()*255).astype('uint8');g=(y[0].numpy()>.5).astype('uint8');lab=cv2.cvtColor(a,cv2.COLOR_RGB2LAB).astype('f4')
    ring=(cv2.dilate(g,np.ones((13,13)))>0)&(cv2.dilate(g,np.ones((5,5)))==0);ring[:80]&=False if ring[96:].sum()>80 else True
    p=lab[ring];
    if len(p)<30: return np.ones(g.shape,'f4')
    mu=np.median(p,0);d=np.sqrt((((lab-mu)/np.array([40,10,12]))**2).sum(2))
    m=np.where(d<1.6,3,2).astype('uint8');m[d>4]=0;m[g>0]=1;m[ring&(d<1.6)]=1
    try: cv2.grabCut(a[:,:,::-1].copy(),m,None,np.zeros((1,65)),np.zeros((1,65)),3,cv2.GC_INIT_WITH_MASK)
    except cv2.error: return np.ones(g.shape,'f4')
    f=((m==1)|(m==3)).astype('uint8');f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((5,5)));f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((7,7)));f|=cv2.dilate(g,np.ones((3,3)))
    return cv2.GaussianBlur(f.astype('f4'),(5,5),0)
HAND=torch.tensor(np.array([fgmask(x,y) for x,y in zip(X,Y)]))[:,None]
def tex(n,s=128):
    """배경: 밝은 면, 그라데이션, 무늬, 다른 사진 조각"""
    c=torch.rand(n,3,1,1);w=torch.rand(n,1,1,1);c=torch.where(w<.45,1-c*.18,c);out=c.expand(n,3,s,s).clone()
    out=out+F.interpolate(torch.randn(n,3,4,4),(s,s),mode='bilinear')*.15*torch.rand(n,1,1,1)+F.interpolate(torch.randn(n,1,32,32),(s,s))*.12*(torch.rand(n,1,1,1)<.3)
    # 곧은 경계(책상 모서리, 창틀, 불빛)
    t=torch.linspace(-1,1,s);yy,xx=torch.meshgrid(t,t,indexing='ij');an=torch.rand(n,1,1,1)*6.283;h=((xx*torch.cos(an)+yy*torch.sin(an)-torch.randn(n,1,1,1)*.5)>0)*(torch.rand(n,1,1,1)<.6)
    return (out+h*(torch.rand(n,3,1,1)-.4)*.8).clamp(0,1)
def aug(j):
    x,y,a,known=X[j],Y[j],HAND[j],torch.tensor(SG)[j];n=len(x)
    r=torch.randn(n)*.26;flip=(~known)&(torch.rand(n)<.5);r=r+flip*np.pi;s=.5*torch.exp(torch.randn(n)*.2);tx,ty=torch.randn(2,n)*.072
    far=(torch.rand(n)<.15)*(torch.rand(n)*.25+.25);an=torch.rand(n)*6.283;tx=tx+far*torch.cos(an);ty=ty+far*torch.sin(an);m=(torch.rand(n)<.5)*2.-1
    sq=torch.where(torch.rand(n)<.25,1+torch.rand(n)*1.1,torch.ones(n)) # 옆으로 눌린 손톱
    lon=torch.where(torch.rand(n)<.4,1+torch.rand(n)*1.6,torch.ones(n));tap=(lon>1)*torch.rand(n)*1.6 # 긴 손톱, 끝이 좁아짐
    t=torch.linspace(-1+1/128,1-1/128,128);gy,gx=torch.meshgrid(t,t,indexing='ij');V=lambda q:q[:,None,None]
    # 출력 좌표 → 돌린 좌표(손톱 축 기준, 위가 손끝) → 원본
    px=V(m*s)*gx+V(tx);py=V(s)*gy+V(ty)
    shift=V((lon-1)*.12);py=py-shift # 길어진 손톱의 가운데가 조각 가운데로 오게
    c,q=V(torch.cos(r)),V(torch.sin(r));ax=c*px-q*py;ay=q*px+c*py;ax=ax*V(sq);up=(-ay).clamp(min=0);ay=torch.where(ay<0,ay/V(lon),ay);ax=ax*(1+V(tap)*up)
    g=torch.stack([ax,ay],3)
    x=F.grid_sample(x,g,padding_mode='reflection',align_corners=False);y=F.grid_sample(y,g,align_corners=False);a=F.grid_sample(a,g,padding_mode='reflection',align_corners=False)
    b=(torch.rand(n,1,1,1)<.4).float();bg=tex(n);x=x*(1-b*(1-a))+b*(1-a)*bg
    # 색을 바른 손톱: 단색, 두 색, 그라데이션, 광택 줄, 반짝이
    R=lambda:torch.rand(n,1,1,1)
    p=(R()<.5).float();L=x.mean(1,keepdim=True);col=torch.rand(n,3,1,1);c2=torch.rand(n,3,1,1);th=R()*6.283;h=torch.cos(th)*gx+torch.sin(th)*gy-torch.randn(n,1,1,1)*.2
    mix=torch.sigmoid(h*(2+R()*30))*(R()<.35);base=col*(1-mix)+c2*mix
    gl=(R()<.6)*torch.exp(-(h/(.04+R()*.16))**2)*(.2+.6*R())
    sp=(R()<.35)*(F.interpolate((torch.rand(n,1,64,64)<.03).float(),(128,128)))*.5
    paint=base*(.45+.9*L)+(L>.8)*.25;paint=paint+(1-paint)*(gl+sp).clamp(0,.9)
    x=x*(1-p*y)+p*y*paint.clamp(0,1)
    x=x*(1+torch.randn(n,1,1,1)*.25)*(1+torch.randn(n,3,1,1)*.08);mu=x.mean((2,3),keepdim=True);x=(x-mu)*(1+torch.randn(n,1,1,1)*.2)+mu
    k=torch.rand(n)<.3;x=torch.where(k[:,None,None,None],F.avg_pool2d(x,5,1,2),x);x=x+torch.randn_like(x)*.03*torch.rand(n,1,1,1)
    return F.avg_pool2d(x,2).clamp(0,1),F.avg_pool2d(y,4)
def train(idx,steps):
    net=Net();opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=1e-3);sch=torch.optim.lr_scheduler.OneCycleLR(opt,6e-3,total_steps=steps)
    for t in range(steps):
        x,y=aug(torch.tensor(np.random.choice(idx,48)));o=net(x);pr=torch.sigmoid(o);loss=F.binary_cross_entropy_with_logits(o,y)+1-(2*(pr*y).sum((1,2,3))+1).div((pr+y).sum((1,2,3))+1).mean()
        opt.zero_grad();loss.backward();opt.step();sch.step()
        if t%400==0: print(t,'%.3f'%loss.item(),flush=True)
    return net.eval()
if __name__=='__main__':
    mode=sys.argv[1];t=time.time();print('params',sum(p.numel() for p in Net().parameters()))
    if mode=='cv':
        for k in map(int,sys.argv[2:] or '0123'):
            net=train(np.where(FO!=k)[0],2400);torch.save(net.state_dict(),f'net{k}.pt');te=np.where(FO==k)[0]
            with torch.no_grad():
                x=F.avg_pool2d(X[te][:,:,48-0:144,48:144],1);x=F.interpolate(x,(64,64),mode='area');y=F.interpolate(Y[te][:,:,48:144,48:144],(32,32),mode='area');p=torch.sigmoid(net(x))>.5;iou=((p&(y>.5)).sum((1,2,3))/(p|(y>.5)).sum((1,2,3)).clamp(1)).numpy()
            print('fold',k,len(te),'IoU med %.3f mean %.3f  <.5: %d'%(np.median(iou),iou.mean(),(iou<.5).sum()),int(time.time()-t),'s',flush=True)
    else: net=train(np.arange(len(X)),3000);torch.save(net.state_dict(),'full.pt');print('done',int(time.time()-t))
