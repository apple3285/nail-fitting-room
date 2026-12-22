import torch,json,numpy as np,base64
s=open('train.py').read();a=s.index('class DS');b=s.index('def fgmask');ns={};exec("import torch,torch.nn as nn,torch.nn.functional as F\n"+s[a:b],ns)
net=ns['Net']();net.load_state_dict(torch.load('full.pt'));net.eval()
out=[]
def fold(c,bn):
    g=bn.weight/torch.sqrt(bn.running_var+bn.eps);return (c.weight*g[:,None,None,None]).detach().numpy(),(bn.bias-bn.running_mean*g).detach().numpy()
def add(w,b): out.append((w.astype('f4'),b.astype('f4')))
def ds(m): add(*fold(m.d,m.b));add(*fold(m.p,m.c))
add(*fold(net.i[0],net.i[1]));ds(net.a)
for m in list(net.b)+list(net.c)+list(net.e)+[net.u1,net.u2,net.u3]: ds(m)
for c in (net.l1,net.o): add(c.weight.detach().numpy(),c.bias.detach().numpy())
buf=b''
for w,b in out:
    for t in (w.reshape(-1),b.reshape(-1)):
        sc=np.abs(t).max()/32767+1e-12;buf+=np.float32(sc).tobytes()+np.round(t/sc).astype('<i2').tobytes()+(b'\0\0' if len(t)%2 else b'')
open('../../nailnet.bin','wb').write(buf);print(len(buf),len(out))
x=torch.rand(1,3,64,64);np.random.seed(1)
with torch.no_grad(): y=torch.sigmoid(net(x))
json.dump({'x':x.flatten().tolist(),'y':y.flatten().tolist()},open('check.json','w'))
