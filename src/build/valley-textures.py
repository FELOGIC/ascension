# Makes the valley's textures: seamless colour maps (.webp) and surface maps (normal x, normal y, height).
import numpy as np, os, sys, math
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
OUT=sys.argv[1] if len(sys.argv)>1 else 'tex'
def noise(n,cells,seed,octaves=5,gain=.5,ax=1,ay=1):
    r=np.random.default_rng(seed);s=np.zeros((n,n),np.float32);a=1;t=0
    for o in range(octaves):
        cx,cy=int(cells*ax*2**o),int(cells*ay*2**o)
        if max(cx,cy)>n//2:break
        g=r.random((cy,cx)).astype(np.float32);x=np.arange(n)*cx/n;y=np.arange(n)*cy/n;xi=x.astype(int);yi=y.astype(int);u=x-xi;v=y-yi;u=(u*u*(3-2*u)).astype(np.float32);v=(v*v*(3-2*v)).astype(np.float32)[:,None]
        A=g[yi][:,xi];B=g[yi][:,(xi+1)%cx];C=g[(yi+1)%cy][:,xi];D=g[(yi+1)%cy][:,(xi+1)%cx]
        s+=a*((A+(B-A)*u)*(1-v)+(C+(D-C)*u)*v);t+=a;a*=gain
    return s/t
def worley(n,cells,seed,jit=.9):
    r=np.random.default_rng(seed);p=(np.stack(np.meshgrid(np.arange(cells),np.arange(cells)),-1).reshape(-1,2)+.5+(r.random((cells*cells,2))-.5)*jit)*n/cells
    from scipy.spatial import cKDTree
    q=np.concatenate([p+[i*n,j*n] for i in(-1,0,1) for j in(-1,0,1)]);ids=np.tile(np.arange(len(p)),9)
    yy,xx=np.mgrid[0:n,0:n];d,i=cKDTree(q).query(np.stack([xx,yy],-1).reshape(-1,2),k=2);return d[:,0].reshape(n,n)*cells/n,d[:,1].reshape(n,n)*cells/n,ids[i[:,0]].reshape(n,n)
norm=lambda a:(a-a.min())/(a.max()-a.min()+1e-9)
st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def warp(a,dx,dy):
    n=a.shape[0];yy,xx=np.mgrid[0:n,0:n];return nd.map_coordinates(a,[(yy+dy)%n,(xx+dx)%n],order=1,mode='wrap')
def cav(h,s):return h-nd.gaussian_filter(h,s,mode='wrap')
def save(name,rgb,h,k,size,q=82,ns=None):
    rgb=np.clip(rgb,0,255).astype(np.uint8);Image.fromarray(rgb).resize((size,size),Image.LANCZOS).save(f'{OUT}/{name}.webp',quality=q,method=6);size=ns or size
    H=np.asarray(Image.fromarray(h.astype(np.float32)).resize((size,size),Image.BOX));gx=(np.roll(H,1,1)-np.roll(H,-1,1))*k;gy=(np.roll(H,-1,0)-np.roll(H,1,0))*k;l=np.sqrt(gx*gx+gy*gy+1)
    Image.fromarray(np.stack([(gx/l*.5+.5)*255,(gy/l*.5+.5)*255,norm(H)*255],-1).astype(np.uint8)).resize((size,size)).save(f'{OUT}/{name}_n.webp',quality=86,method=6)
mix=lambda a,b,t:np.asarray(a,np.float32)*(1-t[...,None])+np.asarray(b,np.float32)*t[...,None]
def strokes(n,count,seed,fn):
    im=Image.new('RGB',(n,n));hm=Image.new('L',(n,n));d=ImageDraw.Draw(im);e=ImageDraw.Draw(hm);r=np.random.default_rng(seed)
    def put(poly,c,z):
        xs=[p[0] for p in poly];ys=[p[1] for p in poly]
        for ox in(0,-n,n):
            for oy in(0,-n,n):
                if max(xs)+ox>0 and min(xs)+ox<n and max(ys)+oy>0 and min(ys)+oy<n:
                    q=[(a+ox,b+oy) for a,b in poly];d.polygon(q,fill=c);e.polygon(q,fill=z)
    for i in range(count):fn(r,i/count,put)
    return np.asarray(im,np.float32),np.asarray(hm,np.float32)/255
def blade(r,x,y,a,L,w,bend):
    pts=[];m=4
    for i in range(m+1):
        t=i/m;b=a+bend*t;pts.append((x+math.cos(b)*L*t,y+math.sin(b)*L*t,w*(1-t)**.7,b+math.pi/2))
    return [(px+math.cos(q)*ww,py+math.sin(q)*ww) for px,py,ww,q in pts]+[(px-math.cos(q)*ww,py-math.sin(q)*ww) for px,py,ww,q in pts[::-1]]
def grass():
    n=2048;tone=noise(n,3,1,3)
    def f(r,t,put):
        x,y=r.random(2)*n;L=60+r.random()*105;v=.34+.66*t+r.normal()*.07;dry=r.random()<.07+.16*max(0,tone[int(y),int(x)]-.55)*3
        c=np.array((168,158,92) if dry else (104+r.random()*34,142+r.random()*24,58+r.random()*20))*v
        put(blade(r,x,y,r.random()*6.28,L,2.6+r.random()*3,(r.random()-.5)*1.3),tuple(int(q) for q in np.clip(c,0,255)),int(40+t*205))
    c,h=strokes(n,17000,2,f);c=c*(.8+.4*tone[...,None]);save('grass',c,nd.gaussian_filter(h,1.6,mode='wrap')*6,1.6,1024,76,512)
def forest():
    n=2048;b=noise(n,5,11,5);m=st(.5,.7,noise(n,6,12,6,.62))*(.55+.45*noise(n,60,19,3));base=mix((74,56,38),(48,37,27),b);base=mix(base,np.array((82,98,46))*(1),m*.85)
    def f(r,t,put):
        x,y=r.random(2)*n;v=.5+.5*t+r.normal()*.1
        if r.random()<.03:L=70+r.random()*170;c=np.array((112,92,70))*v;w=4+r.random()*5
        else:L=26+r.random()*40;c=np.array((142,94,54) if r.random()<.6 else (96,74,50))*v;w=1.5+r.random()*1.4
        put(blade(r,x,y,r.random()*6.28,L,w,(r.random()-.5)*.5),tuple(int(max(1,q)) for q in np.clip(c,0,255)),int(60+t*195))
    c,h=strokes(n,15000,13,f);a=((h>0)*(1-m*.72)*(.45+.55*st(.35,.6,noise(n,9,15,3))))[...,None];g=noise(n,120,16,3);o=base*(.75+.5*g[...,None])*(1-a)+c*a
    save('forest',o,nd.gaussian_filter(h*a[...,0]*.8+b+g*m*.7,1.4,mode='wrap')*5,1.6,1024,78,512)
def rock():
    n=1024;w=noise(n,4,21,6,.55);w2=noise(n,4,22,6,.55);big=noise(n,2,23,8,.55);rd=lambda c,k,ax=1,ay=1:1-np.abs(noise(n,c,k,7,.55,ax=ax,ay=ay)*2-1)
    h=warp(rd(3,24),(w-.5)*120,(w2-.5)*60);h2=warp(rd(6,34,1,2),(w2-.5)*90,(w-.5)*140)
    lv=warp(np.tile((np.arange(n)/n*11)[:,None]%1,(1,n)).astype(np.float32),(w-.5)*40,(w2-.5)*230);bed=st(0,.16,lv)*(1-lv*.45) # tilted, broken beds
    d1,d2,i=worley(n,5,25,1);e=warp(d2-d1,(w-.5)*260,(w2-.5)*260);tone=warp(np.random.default_rng(3).random(25)[i],(w-.5)*260,(w2-.5)*260);crack=(1-st(0,.045,e))*st(.42,.58,w)
    H=big*1.1+st(.55,1,h)*.9+h2*.55+bed*.42+tone*.3-crack*.5+noise(n,50,28,4)*.35
    c=mix((104,101,99),(164,158,150),norm(big*.6+h2*.5+bed*.35));c=mix(c,(138,122,102),st(.52,.72,noise(n,4,29,5))*.5);c=mix(c,(92,96,86),st(.56,.7,noise(n,7,30,5))*.4);c*=(.9+.2*tone)[...,None]
    lich=st(.6,.68,noise(n,24,31,5,.6))*st(.48,.62,noise(n,3,32,4));c=mix(c,(170,170,140),lich*.4);c*=(1+cav(H,16)*.6+cav(H,4)*.95)[...,None]*(.84+.32*noise(n,150,33,2))[...,None];c=mix(c,(46,43,41),np.clip(crack*.6,0,1));save('rock',c,H,5.5,1024,80)
def dirt():
    n=1024;b=noise(n,4,41,6);g=noise(n,170,42,2);H=b*.8+g*.12+noise(n,30,48,4)*.35;c=mix((134,108,78),(166,140,104),norm(b));c*=(.72+.56*g)[...,None]
    for cells,s,prob,amp in((44,43,.5,.2),(21,44,.34,.42),(11,45,.2,.7)):
        d,_,i=worley(n,cells,s,.75);r=np.random.default_rng(s+5);R=r.random(cells*cells);tone=r.random(cells*cells);rad=.2+.2*R;keep=R[::-1]<prob;d=warp(d,(noise(n,cells*2,s+9,2)-.5)*n/cells*.35,(noise(n,cells*2,s+10,2)-.5)*n/cells*.35);q=np.clip(1-d/rad[i],0,1)*keep[i];dome=np.sqrt(np.clip(q*(2-q),0,1));m=st(0,.12,q)
        shade=np.clip(1-st(.0,.22,q),0,1)*(q>0);ring=(st(rad[i]*1.35,rad[i],d)*keep[i])*(1-m);c*=(1-.42*ring)[...,None];pc=mix((122,114,104),(176,166,150),tone[i])*(.62+.5*dome)[...,None]*(.86+.28*g)[...,None];c=c*(1-m[...,None])+pc*m[...,None];H=H+dome*amp
    save('dirt',c*(1+cav(H,5)*.35)[...,None],H,4.2,1024,78)
def wood():
    n=1024;P=4;yy=np.arange(n);row=yy*P//n;r=np.random.default_rng(51);c=np.zeros((n,n,3),np.float32);H=np.zeros((n,n),np.float32);w=noise(n,3,52,4,ax=1,ay=4);fine=noise(n,6,53,5,.7,ax=1,ay=40);fib=noise(n,10,54,4,.7,ax=1,ay=32)
    for k in range(P):
        s=row==k;v=(yy[s]%(n//P))/(n/P);gr=np.sin((v[:,None]*13+w[s]*9+r.random()*9)*2*np.pi*.5)*.5+.5
        for _ in range(1):
            kx,ky=r.random()*n,.3+.4*r.random();dx=np.abs((np.arange(n)-kx+n/2)%n-n/2)/120;dd=np.sqrt(dx[None]**2+((v[:,None]-ky)*3.3)**2);gr=gr*st(.4,1.2,dd)+(np.sin(dd*17)*.5+.5)*(1-st(.4,1.2,dd))*.8-.4*(1-st(.12,.3,dd))
        base=np.array((126,90,60))*(.8+.36*r.random())+np.array((8,2,-4))*r.normal()
        t=gr*.34+fine[s]*.62+.2;e=st(0,.028,v)*st(1,.972,v);c[s]=base*t[...,None]*1.38*(.22+.78*e[:,None,None]);H[s]=gr*.16+fine[s]*.5+e[:,None]*1.1
    crk=(fib>.735).astype(np.float32);crk=nd.gaussian_filter(crk,(.6,3),mode='wrap');c*=(1-.5*crk)[...,None];H-=crk*.5
    gy=st(.5,.75,noise(n,3,56,4));c=mix(c,c.mean(-1,keepdims=True)*1.06,gy*.4);save('wood',c,H,4,1024,80)
def plaster():
    n=1024;b=noise(n,3,61,6);t=noise(n,14,62,5,.6);tr=warp(noise(n,9,63,4,.6,ax=1,ay=2),(b-.5)*160,(t-.5)*60);H=t*.6+tr*.8+noise(n,130,64,2)*.14;d1,d2,_=worley(n,3,65);cr=(1-st(0,.012,warp(d2-d1,(t-.5)*150,(tr-.5)*150)))*st(.55,.65,b)
    c=mix((222,210,186),(240,232,214),norm(t));c=mix(c,(198,178,146),st(.52,.78,b)*.55);c*=(1+cav(H,9)*.28)[...,None];c=mix(c,(120,106,88),cr*.7);save('plaster',c,H-cr*.5,3,1024,78)
def masonry(name,rows,cols,seed,pal,gap,mort,size,rnd,amp=1.):
    n=1024;r=np.random.default_rng(seed);b=noise(n,9,seed+1,5);w=(noise(n,14,seed+2,3)-.5)*22*rnd;w2=(noise(n,14,seed+3,3)-.5)*22*rnd;yy,xx=np.mgrid[0:n,0:n];X=(xx+w)%n;Y=(yy+w2)%n;hh=n/rows;ro=(Y//hh).astype(int)%rows;v=(Y%hh)/hh
    off=(np.arange(rows)%2)*.5+(r.random(rows)-.5)*.3*rnd;cw=n/cols;X2=(X+off[ro]*cw)%n;edges=np.stack([np.sort(np.concatenate([[0],(np.arange(1,cols)+(r.random(cols-1)-.5)*.62*rnd),[cols]])) for _ in range(rows)])*cw
    co=np.zeros((n,n),int)
    for k in range(1,cols):co+=(X2>=edges[ro,k])
    x0=edges[ro,co];x1=edges[ro,co+1];dx=np.minimum(X2-x0,x1-X2);dy=np.minimum(v,1-v)*hh;R=26*rnd+3;q=np.hypot(np.clip(R-dx,0,None),np.clip(R-dy,0,None));e=np.where((dx<R)&(dy<R),R-q,np.minimum(dx,dy));m=st(gap*.5,gap*1.3,e);dome=st(0,34,e)
    idx=ro*cols+co;tone=r.random(rows*cols)[idx];k=r.integers(0,len(pal),rows*cols)[idx];c=np.array(pal,np.float32)[k]*(.8+.36*tone)[...,None];g=noise(n,90,seed+4,3);H=(dome*.8+(tone-.5)*.35+b*.75+g*.22)*m*amp;c*=(.62+.42*dome+(b-.5)*.55)[...,None]*(.82+.36*g)[...,None]
    c=mix(np.array(mort)*(.7+.6*g)[...,None],c,m);save(name,c*(1+cav(H,6)*.25)[...,None],H,4.5,size,80)
def roof():
    n=1024;rows,cols=9,8;r=np.random.default_rng(81);yy,xx=np.mgrid[0:n,0:n];g=noise(n,16,82,5,.65,ax=5,ay=1);b=noise(n,5,83,5);hh=n/rows;w=(noise(n,20,84,3)-.5)*9;best=np.full((n,n),-1.);c=np.zeros((n,n,3),np.float32)+18
    drop=r.random((rows,cols))*.24;tone=r.random((rows,cols));pal=np.array([(126,84,62),(108,76,60),(142,98,70),(98,80,70)],np.float32);pk=r.integers(0,4,(rows,cols))
    for k in(1,0): # the row above lies over the row below
        ro=((yy//hh).astype(int)-k)%rows;v=((yy%hh)/hh+k);X=(xx+w+(ro%2)*n/cols/2)%n;co=(X//(n/cols)).astype(int);u=(X%(n/cols))/(n/cols);end=1.12+drop[ro,co]*.8;ins=(v<end)&(u>.03)&(u<.97)
        z=np.where(k==1,2.,1.)-0*v+ (v/2.2)*.6;ed=np.minimum(st(0,.05,np.minimum(u-.03,.97-u)),st(0,.05,end-v));t=pal[pk[ro,co]]*(.72+.5*tone[ro,co])[...,None]*(.5+.95*g)[...,None]*(.5+.5*ed)[...,None]
        if k==1:t0=t;ins0=ins;e0=end;v0=v;ed0=ed
        else:sh=1-.62*np.clip(1-(v+1-e0)/.24,0,1)*(~ins0);t=t*sh[...,None]
        m=ins&(z>best);c[m]=t[m];best[m]=(z+ed*.35+tone[ro,co]*.2)[m]
    moss=st(.56,.7,b)*st(.42,.6,noise(n,40,85,3));c=mix(c,(92,104,56),moss*.6);save('roof',c,best*.9+g*.45+moss*.25,4.2,1024,80)
def bark():
    n=512;w=noise(n,3,91,4);a=warp(1-np.abs(noise(n,7,92,5,.6,ax=2,ay=.5 if False else 1)*2-1),(w-.5)*50,0*w);r=1-np.abs(noise(n,4,93,5,.6,ax=4,ay=1)*2-1);r=warp(r,(w-.5)*70,(a-.5)*40);H=st(.35,.95,r)*1.2+a*.3+noise(n,50,94,2)*.2;c=mix((52,40,31),(134,108,84),norm(H));c=mix(c,(96,104,70),st(.58,.72,noise(n,4,95,4))*.4);save('bark',c*(1+cav(H,6)*.35)[...,None],H,3.4,512,80)
def cut(im,name,size,q=84):
    a=np.asarray(im).astype(np.float32);al=a[...,3:]/255;rgb=a[...,:3]*al;w=al.copy()
    for s in(2,6,18):rgb=np.where(w>.02,rgb,nd.gaussian_filter(a[...,:3]*al,(s,s,0)));w=np.maximum(w,nd.gaussian_filter(al,(s,s,0)))
    mean=(a[...,:3]*al).sum((0,1))/al.sum();c=np.where(w>.004,rgb/np.maximum(w,.004),mean);Image.fromarray(np.concatenate([np.clip(c,0,255),a[...,3:]],-1).astype(np.uint8)).resize(size,Image.LANCZOS).save(f'{OUT}/{name}.webp',quality=q,alpha_quality=90,method=6,exact=True)
def needles():
    W,H=2048,1024;im=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(im);r=np.random.default_rng(101)
    # a skirt of hanging sprays, from the trunk (top) out to the tips (bottom), wrapping sideways
    N=190
    for i in range(N):
        t=i/N;x=r.random()*W;L=H*(.52+.44*r.random())*(.72+.28*(1-t));y0=-H*.05+r.random()*H*.36*(1-t);lean=(r.random()-.5)*.42;v=.42+.62*t;hue=np.array((62+r.random()*22,92+r.random()*24,46+r.random()*16))
        for ox in(0,-W,W):
            if x+ox<-260 or x+ox>W+260:continue
            rr=np.random.default_rng(1000+i);m=60
            tw=[(x+ox+math.sin(lean)*L*s/m+18*math.sin(s/m*3+i),y0+L*s/m) for s in range(m+1)];d.line(tw,fill=(70,52,36,255),width=6)
            for s in range(5,m+1):
                px,py=tw[s];f=s/m;ln=(74*(1-f)**.6+26)*(.8+.4*rr.random())
                for sd in(-1,1):
                    a=math.pi/2+lean+sd*(.95-.35*f)+rr.normal()*.1;qx,qy=px+math.cos(a)*ln,py+math.sin(a)*ln
                    for j in range(9):
                        g=j/9;nx,ny=px+(qx-px)*g,py+(qy-py)*g;b=a+(rr.random()-.5)*1.5;l=20+rr.random()*13;k=(v*(.7+.5*rr.random()))*(1+.35*f*g);d.line((nx,ny,nx+math.cos(b)*l,ny+math.sin(b)*l),fill=tuple(int(min(255,q*k)) for q in hue)+(255,),width=3)
    cut(im,'needles',(1024,512))
def leaves(name,pal,seed,shape):
    n=1024;im=Image.new('RGBA',(n,n),(0,0,0,0));d=ImageDraw.Draw(im);r=np.random.default_rng(seed)
    for i in range(16):
        a=r.random()*6.28;L=430*(.55+.45*r.random());d.line((n/2,n/2,n/2+math.cos(a)*L,n/2+math.sin(a)*L),fill=(84,66,48,255),width=7)
    N=620
    for i in range(N):
        t=i/N;a=r.random()*6.28;R=math.sqrt(r.random())*440;x,y=n/2+math.cos(a)*R,n/2+math.sin(a)*R;v=.5+.55*t;c=np.array(pal[r.integers(len(pal))])*v*(.9+.2*r.random());o=a+(r.random()-.5)*2.2;col=lambda k:tuple(int(min(255,q*k)) for q in c)+(255,)
        if shape=='leaf':
            L=44+r.random()*30;w=L*.3;p=lambda s,q:(x+math.cos(o)*s+math.cos(o+1.571)*q,y+math.sin(o)*s+math.sin(o+1.571)*q);e=[(0,0),(.2,.72),(.45,1),(.7,.74),(1,0)];up=[p(L*a1,w*b1) for a1,b1 in e];lo=[p(L*a1,-w*b1) for a1,b1 in e]
            d.polygon(up,fill=col(1.08));d.polygon(lo,fill=col(.86));d.line([p(0,0),p(L*.95,0)],fill=col(1.32),width=2)
            for s in(.25,.45,.65):
                for sd in(1,-1):d.line([p(L*s,0),p(L*(s+.16),w*.68*sd)],fill=col(1.16),width=1)
        else:
            S=19+r.random()*9
            for k in range(5):
                b=o+k*1.2566;cx,cy=x+math.cos(b)*S*.62,y+math.sin(b)*S*.62;d.ellipse((cx-S*.52,cy-S*.52,cx+S*.52,cy+S*.52),fill=col(.94+.1*(k%2)));d.line((x,y,cx,cy),fill=col(.8),width=2)
            d.ellipse((x-5,y-5,x+5,y+5),fill=(206,92,110,255));d.ellipse((x-2,y-2,x+2,y+2),fill=(246,214,120,255))
    cut(im,name,(512,512))
def leaf():leaves('leaf',[(92,134,56),(112,152,66),(78,118,50),(134,164,76)],111,'leaf')
def blossom():leaves('blossom',[(246,196,212),(252,222,230),(236,168,190),(255,238,242)],112,'flower')
def stone():masonry('stone',6,4,71,[(142,136,126),(122,120,118),(158,148,130),(132,122,108)],7,(92,86,78),1024,1)
def snow():
    n=512;b=noise(n,3,121,5);H=b+noise(n,9,122,4,ax=2,ay=1)*.5+noise(n,120,123,2)*.07;c=mix((214,224,238),(250,252,255),norm(H));save('snow',c,H,3.5,512,76)
JOBS=[grass,forest,rock,dirt,wood,plaster,stone,roof,bark,needles,leaf,blossom,snow]
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for f in [ex.submit(j) for j in JOBS]:f.result()
