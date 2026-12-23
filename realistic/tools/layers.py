# Adds the picture layers 16 (face), 17 (shirt) and 18 (leaves) to the two photo strips. Run from the project folder:
# python3 realistic/tools/layers.py <ara3d-data/assets/textures> <folder of Poly Haven models>   needs pillow, numpy, scipy
# appends the face layer to the two strips
import numpy as np, sys
from PIL import Image, ImageFilter
D='realistic/photos/'; S=sys.argv[1] + '/'
im=Image.open(S+'skin_middleage_caucasian_male_bare.jpg').convert('RGB'); W=im.width
box=(int(.63*W),int(.5172*W),W,int(.8872*W)); face=im.crop(box).resize((512,512),Image.LANCZOS)   # half a face: the other half is its mirror
c=(np.asarray(face,float)/255)**2.2
m=np.asarray(im.crop((int(.25*W),int(.2*W),int(.5*W),int(.6*W))).resize((64,64)),float)/255; m=(m**2.2).mean((0,1))
f=c/m; g=f@[.3,.55,.15]; f=np.clip((f*.95+g[...,None]*.05),.02,None)**1.25
col=np.clip(f*.5,0,1)
L=np.asarray(face.convert('L'),float); lo=np.asarray(face.convert('L').filter(ImageFilter.GaussianBlur(5)),float); rng=np.random.default_rng(3)
pore=np.asarray(Image.fromarray((rng.random((512,512))*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.1)),float); pore=(pore-pore.mean())/pore.std()
h=np.clip(.5+(L-lo)/90+pore*.05,0,1)
yy,xx=np.mgrid[0:512,0:512]/511.
r=np.clip(.5+(pore*.03),0,1)
rel=np.dstack([h,h,r])
for n,layer,q in(('colour',col,82),('relief',rel,82)):
    a=np.asarray(Image.open(D+n+'.webp').convert('RGB'))[:512*16]; o=np.vstack([a,(layer*255).round().astype('uint8')]); Image.fromarray(o).save(D+n+'.webp',lossless=True,method=2); print(n,o.shape)
# layer 17: the shirt and trousers (grey, and real folds)
import numpy as np
from PIL import Image
D='realistic/photos/'; S=sys.argv[1] + '/'
g=(np.asarray(Image.open(S+'outfit_male_casualsuit01_dye.jpg').convert('L').resize((512,512),Image.LANCZOS),float)/255)**2.2
g=np.clip(g/np.median(g),.02,None)**.8; col=np.repeat(np.clip(g*.5,0,1)[...,None],3,2)
n=np.asarray(Image.open(S+'outfit_male_casualsuit01_normal.jpg').convert('RGB').resize((512,512),Image.LANCZOS),float)/255
rel=np.dstack([n[...,0],n[...,1],np.clip(.5+(1-g)*.3,0,1)])
for name,layer,q in(('colour',col,82),('relief',rel,84)):
    a=np.asarray(Image.open(D+name+'.webp').convert('RGB'))[:512*17]; Image.fromarray(np.vstack([a,(layer*255).round().astype('uint8')])).save(D+name+'.webp',lossless=True,method=2)
# layer 18: leaves. colour = factor around 1; relief blue = where the leaf is. four quarters: broadleaf twig, feathered twig, fern/palm frond, sparse twig
import numpy as np, math, random
from PIL import Image, ImageFilter
from scipy import ndimage as nd
B='realistic/photos/'; D=sys.argv[2] + '/'
def rd(a,b):
    c=Image.open(D+a).convert('RGB'); m=Image.open(D+b).convert('L').resize(c.size); c.putalpha(m); return c
isl=rd('island_tree_01/island_tree_01_leaves_diff_1k.png','island_tree_01/island_tree_01_leaves_alpha_1k.png')
def crop(im,x0,y0,x1,y1): W=im.width/395; return im.crop([int(v*W) for v in (x0,y0,x1,y1)])
def big(im,thin=0):
    a=np.asarray(im).copy(); l,n=nd.label(nd.binary_dilation(a[...,3]>127,iterations=2) if thin else nd.binary_opening(a[...,3]>127,iterations=3)); k=1+np.argmax(nd.sum(l>0,l,range(1,n+1))); a[...,3]=np.where(nd.binary_dilation(l==k,iterations=3)&(a[...,3]>127),255,0); im=Image.fromarray(a); return im.crop(im.getbbox())
L=[big(crop(isl,*b)) for b in ((3,3,60,162),(62,3,136,158),(272,3,325,165),(3,245,73,390),(82,225,142,392),(166,236,224,392))]
def twig(n,seed,S=768,size=.3):
    r=random.Random(seed); o=Image.new('RGBA',(S,S),(0,0,0,0)); from PIL import ImageDraw
    d=ImageDraw.Draw(o); pts=[(S*(.5+.05*math.sin(t*4)),S*(.99-.8*t)) for t in [i/20 for i in range(21)]]; d.line(pts,fill=(92,74,48,255),width=9)
    items=[]
    for i in range(n):
        t=.12+.88*i/(n-1); q=pts[min(20,int(t*20))]; s=1 if i%2 else -1; a=s*(72-46*t+r.uniform(-14,14)) if i<n-1 else r.uniform(-8,8); items.append((q,a,size*(1.05-.3*t)*r.uniform(.85,1.12),r.choice(L),r.uniform(.82,1.12)))
    for q,a,z,im,b in items:
        h=int(S*z); w=max(8,int(im.width*h/im.height)); im=im.resize((w,h),Image.LANCZOS); im=Image.fromarray(np.dstack([np.clip(np.asarray(im)[...,:3]*b,0,255).astype('uint8'),np.asarray(im)[...,3]])); c=Image.new('RGBA',(2*h,2*h),(0,0,0,0)); c.paste(im,(h-w//2,0),im); c=c.rotate(-a,Image.BICUBIC); o.alpha_composite(c,(0,0)) if 0 else o.paste(c,(int(q[0]-h),int(q[1]-h)),c)
    return o
jac=rd('jacaranda_tree/jacaranda_tree_leaves_diff_1k.png','jacaranda_tree/jacaranda_tree_leaves_alpha_1k.png'); j=big(crop(jac,60,2,395,190),1).rotate(90,expand=True); j=j.crop(j.getbbox())
f=rd('fern_02/fern_02_diff_1k.png','fern_02/fern_02_alpha_1k.png'); f=big(crop(f,120,5,175,305),1)
out=Image.new('RGBA',(512,512),(0,0,0,0)); K=[twig(17,3),j,f,twig(9,8,size=.36)]
for i,im in enumerate(K):
    im=im.crop(im.getbbox())
    q=im.resize((244,250),Image.LANCZOS); out.paste(q,(i%2*256+6,i//2*256+4))
a=np.asarray(out).astype(float).copy(); a[296:303,0:106,3]=0; a[78:90,256:350,3]*=nd.binary_opening(a[78:90,256:350,3]>127,np.ones((3,1))); al=a[...,3]/255; c=(a[...,:3]/255)**2.2; w=nd.gaussian_filter(al,1); 
sol=al>.5; ix=nd.distance_transform_edt(~sol,return_indices=True)[1]; c=c[ix[0],ix[1]]
for y in(0,1):
    for x in(0,1):
        s=(slice(y*256,y*256+256),slice(x*256,x*256+256)); m=c[s][sol[s]].mean(0); g=m.mean(); c[s]/=(m*.75+g*.25)*1.02
l=c.mean(-1,keepdims=True); c=(l+(c-l)*.55)**.8; col=np.clip(c*.5,0,1); h=np.full(al.shape,.5); rel=np.dstack([h,h,al])
for name,layer,q in(('colour',col,84),('relief',rel,88)):
    A=np.asarray(Image.open(B+name+'.webp').convert('RGB'))[:512*18]; Image.fromarray(np.vstack([A,(layer*255).round().astype('uint8')])).save(B+name+'.webp',quality=q + 4,method=6)
