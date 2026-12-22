from PIL import Image, ImageDraw, ImageFilter
import numpy as np
im=Image.open('design/logo-source.jpg').convert('RGB'); a=np.array(im).astype(float); m=a.max(2)
# extérieur = zone sombre reliée au bord
b=Image.fromarray(((m>62)*255).astype('uint8')).copy(); ImageDraw.floodfill(b,(0,0),128)
out=np.array(b)==128
solid=Image.fromarray(((~out)*255).astype('uint8')).filter(ImageFilter.MedianFilter(5))
sa=np.array(solid.filter(ImageFilter.GaussianBlur(.8))).astype(float)/255
bg=np.array([7,7,17.])
A=sa[...,None]; col=np.where(A>.02,(a-bg*(1-A))/np.maximum(A,.02),a).clip(0,255)
logo=Image.fromarray(np.dstack([col,sa*255]).astype('uint8'),'RGBA')
T=logo.crop((118,292,541,732))
bb=Image.fromarray(((sa>.2)*255).astype('uint8')).getbbox(); print(bb)
logo=logo.crop(bb); w,h=logo.size
def fit(W): return logo.resize((W,round(W*h/w)),Image.LANCZOS)
fit(480).save('site/img/logo.webp',quality=90)
def tile(S,frac,r,src=None):
    t=Image.new('RGBA',(S*4,S*4),(0,0,0,0)); ImageDraw.Draw(t).rounded_rectangle((0,0,S*4-1,S*4-1),r*S*4,fill=(13,12,30,255)); t=t.resize((S,S),Image.LANCZOS)
    l=fit(round(S*frac)) if src is None else src.resize((round(S*frac),round(S*frac*src.height/src.width)),Image.LANCZOS); t.alpha_composite(l,((S-l.width)//2,(S-l.height)//2)); return t
tile(64,.84,.22,T).save('site/img/favicon.png'); tile(180,.82,0).convert('RGB').save('site/img/apple-touch-icon.png'); tile(512,.82,0).convert('RGB').save('design/avatar-discord-roblox-512.png')
# image de partage
yy,xx=np.mgrid[0:630,0:1200]; o=np.ones((630,1200,3))*bg
for cx,cy,s,c in[(150,60,330,(109,74,230)),(1080,560,330,(40,140,175)),(620,680,230,(70,90,220))]:
    g=np.exp(-((xx-cx)**2+(yy-cy)**2)/(2*s*s))[...,None]*.6; o=o*(1-g)+np.array(c)*g
o+=np.random.default_rng(1).normal(0,1.2,o.shape)
og=Image.fromarray(o.clip(0,255).astype('uint8')).convert('RGBA'); l=fit(720); og.alpha_composite(l,((1200-720)//2,(630-l.height)//2)); og.convert('RGB').save('site/img/og.jpg',quality=88)
# planche de contrôle
s=Image.new('RGB',(1000,420),(120,120,130)); d=ImageDraw.Draw(s); d.rectangle((0,0,500,420),fill=(40,25,90))
s.paste(fit(440),(30,20),fit(440)); s.paste(fit(440),(530,20),fit(440))
x=30
for z in(16,32,64): f=Image.open('site/img/favicon.png').resize((z,z),Image.LANCZOS); s.paste(f,(x,300),f); x+=z+20
s.paste(fit(44),(200,310),fit(44)); s.paste(og.convert('RGB').resize((210,110)),(280,290)); s.save('/tmp/taeok-check.png')
from PIL import ImageEnhance
n=fit(176); r,g,b_,al=n.split(); c=Image.merge('RGB',(r,g,b_)).point(lambda v:round(255*(v/255)**.62)); c=ImageEnhance.Color(c).enhance(1.35)
n=Image.merge('RGBA',(*c.split(),al)); n.save('site/img/logo-small.webp',quality=95)
# icône d'onglet : le T seul, fond transparent
def bright(im,g=.7,s=1.35):
    r,g_,b,a=im.split(); c=Image.merge('RGB',(r,g_,b)).point(lambda v:round(255*(v/255)**g)); return Image.merge('RGBA',(*ImageEnhance.Color(c).enhance(s).split(),a))
T=T.copy(); T.paste((0,0,0,0),(300,175,T.width,T.height)); T.paste((0,0,0,0),(421,0,T.width,T.height))
t=T.crop(T.getchannel('A').point(lambda v:255*(v>40)).getbbox()); S=max(t.size); q=Image.new('RGBA',(S,S)); q.alpha_composite(t,((S-t.width)//2,(S-t.height)//2))
k=fit(128); q=Image.new('RGBA',(128,128)); q.alpha_composite(k,(0,(128-k.height)//2)); bright(q).save('site/img/favicon.png')
# image de partage : la bannière recadrée en 1200x630
B=Image.open('design/banniere-taeok.jpg').convert('RGB'); w0,h0=B.size; print(B.size); nh=round(w0*630/1200); y=(h0-nh)//2
B.crop((0,y,w0,y+nh)).resize((1200,630),Image.LANCZOS).save('site/img/og.jpg',quality=88)
s=Image.new('RGB',(760,360),(255,255,255)); d=ImageDraw.Draw(s); d.rectangle((0,120,760,240),fill=(222,225,230)); d.rectangle((0,240,760,360),fill=(32,33,36))
F=Image.open('site/img/favicon.png')
for j in range(3):
    x=10
    for z in(16,32,96): f=F.resize((z,z),Image.LANCZOS); s.paste(f,(x,j*120+12),f); x+=z+24
s.paste(Image.open('site/img/og.jpg').resize((480,252)),(270,50)); s.save('/tmp/taeok-check.png')

import os; os.remove('site/img/logo.webp')
