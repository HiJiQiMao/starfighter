"""Offline procedural skydome textures. Render through an fBm density cloud layer, atmosphere, and mountain ranges."""
from pathlib import Path
import cv2, numpy as np, math,sys,time
from PIL import Image
cv2.setNumThreads(2)
R=Path(__file__).resolve().parent
W,H=(1280,720) if '--draft' in sys.argv else (2560,1440)
rng=np.random.default_rng(4839)
f=lambda a:np.array(a,dtype=np.float32)
unit=lambda a:np.clip(a,0,1)
def smooth(a):
 a=unit(a);return a*a*(3-2*a)
def mix(x,y,k):
 return x+(y-x)*k[...,None]
def blur(a,s):return cv2.GaussianBlur(a,(0,0),s)
def ramp(y,points):
 return np.stack([np.interp(y,[p[0] for p in points],[p[1][i] for p in points]) for i in range(3)],-1).astype('f')
def noise(u,v):return cv2.remap(tex,np.asarray(u*3.7,"f"),np.asarray(v*3.7,"f"),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def fbm(u,v,n=6,r=.51):
 a=1.;z=0
 for i in range(n):
  z+=a*(noise(u,v)-.5); u,v=1.69*u+1.14*v+23.1,-1.14*u+1.69*v+1.67;a*=r
 return z
tex=rng.random((1024,1024),dtype='f')
tex=blur(cv2.resize(tex,None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC),.86)
def field(u,v,w):
 a=u*4+5.7*w;b=v*7-3.6*w
 return (.75*noise(a,b)+.46*noise(-1.85*b+.92*a+3*w,1.85*a+.92*b+6.1*w)+.20*noise(4.3*a,4.3*b+12*w)+.12*noise(9.1*a-23*w,9.1*b)+.055*noise(21*a,21*b+120*w))-.7925

def clouds(x,y,home):
 # Ray march billows in a perspective layer. Each sample estimates sunlight along the light vector.
 a=(x-.58)*2.3; b=(y-.5)*1.58
 k=.53 if home else .235
 line= (y-k)*2.5
 X=(x-.55)*3.5; Y=y*2.0
 shape=fbm(X*3.3+423,Y*3.8,4,.49)
 z=.32+.385*shape+.04*np.cos(X*6.5) - .093*np.cos(y*10)
 z-=.42*np.exp(-((x-.66)/.23)**2-((y-.5)/.17)**2)
 z-=.27*smooth((y-.55)/.15)
 z-=.34*smooth((.24-y)/.26)
 v=fbm(X*5,Y*7,4)*.03
 X=X+v;Y=Y+v-.09*np.sin(3*X)
 res=np.zeros_like(x);fog=np.zeros_like(x);powder=np.zeros_like(x)
 for w in np.linspace(-.072,.072,30,dtype="f"):
  d=field(X,Y,w)+z-.19-abs(w)*4.9
  a=unit(d*1.28)*(1-fog)
  shade=field(X+(.76-x)*.105,Y+.019,w+.008)+z-.19-abs(w+.008)*4.9
  sun=np.exp(-np.maximum(0,shade)*6.9)
  res+=a*sun
  powder+=a*(w+.072)/.144
  fog+=a
 return unit(res*1.27+.23*powder),fog

def mountain(x,y,home,pal,seed):
 line=.735 if home else .373
 layer=np.zeros((*x.shape,4),dtype='f')
 for i in range(5):
  X=x*8+i*17+seed;Y=y*9+seed
  wav=fbm(X*1.42,Y*.08,6,.585)
  ht=(line+.043*i-(.044+.019*i)*wav-.24*abs(x-.565)**1.3*(i+1)*.5)
  jag=fbm(X*5+124,Y*1.75,5,.61)
  coeff=ht-jag*(.003+i*.0007)
  valid=(y>coeff)
  n=fbm(X*1.72+(y-ht)*15,Y*1.77,6,.57)
  ridge=(ht-y)*.9+n*.27+jag*.075
  normal=cv2.Sobel(ridge,cv2.CV_32F,1,0)*W/50
  spec=smooth((normal*(.64-x))*.52+.33)
  cap=unit(((line-y)-.013*i+.036*n+jag*.012)*12-.13)
  tint=mix(f(pal[0]),f(pal[1]),spec*.28+cap*.29+cap*spec*.25)
  tint=mix(tint,f(pal[2]),unit(np.exp(-i*.77)*.78+smooth((y-ht)*8)*.21))
  if i>=3:
   dots=unit((noise(X*92,Y*123)-.89)*16)*smooth((n-.055)*6)*smooth((y-ht-.02)*28)
   tint+=dots[...,None]*f([216,146,69])
  layer[valid,:3]=tint[valid];layer[valid,3]=1
 return layer

def sky(n):
 x,y=np.meshgrid(np.linspace(0,1,W,dtype='f'),np.linspace(0,1,H,dtype='f'))
 home=n==0
 sx,sy=[(.773,.475),(.56,.192),(.69,.218),(.38,.165)][n]
 q=y if home else y*1.8+.065
 themes=[
  [(0,[12,24,50]),(.27,[30,76,112]),(.46,[149,174,179]),(.58,[255,200,144]),(.675,[255,126,71]),(.85,[49,59,79]),(1,[12,30,50])],
  [(0,[12,49,95]),(.22,[36,98,148]),(.42,[122,181,210]),(.65,[255,224,176]),(.7,[149,174,185]),(.85,[13,85,114]),(1.8,[6,23,47])],
  [(0,[45,21,69]),(.28,[144,56,72]),(.52,[255,135,70]),(.615,[255,212,139]),(.85,[103,71,94]),(1.9,[13,14,40])],
  [(0,[4,8,31]),(.28,[18,20,67]),(.52,[38,72,119]),(.64,[78,164,188]),(.8,[28,36,89]),(1.9,[8,10,32])]]
 dist=np.sqrt(((x-sx)*1.77)**2+(y-sy)**2)
 sky=ramp(q,themes[n]);sun=np.exp(-dist*5.7)
 p=fbm(x*5+17*n,q*12+3,7)
 cirrus=fbm(x*10+p*.86,q*42+p*1.7+x*9,6)
 sky+=np.maximum(0,p*.83+cirrus*.27+.13)[...,None]*f([37,27,20])
 sky+=sun[...,None]*f([132,72,24] if n!=3 else [59,22,68])
 if n==3 or home:
  # Distant planetary limb; directional scattering through upper atmosphere
  px,py,rad=(.895,-.40,.71) if home else (.686,.019,.204)
  dx=(x-px)*1.777;dy=y-py;rho=np.hypot(dx,dy)/rad
  surf=fbm(dx*13,dy*18,7)
  mountains=fbm(dx*71,dy*65,5,.62)
  rim=np.exp(-np.abs(rho-1)*(96 if home else 56))
  texl=(.5+.48*surf+.3*mountains)
  alpha=unit((1-rho)*1000)
  if home:
   sky=mix(sky,sky*.70+f([39,53,75])+texl[...,None]*21,alpha*.48)
   sky+=rim[...,None]*f([100,106,109])*(.3+sun[...,None]*.88)
  else:
   light=unit(-dx*3+dy*2+.18)
   planet=f([20,18,49])+texl[...,None]*f([154,148,187])*light[...,None]+unit(rho**6)[...,None]*f([57,54,87])
   sky=mix(sky,planet,alpha*.94)
   sky+=rim[...,None]*f([106,179,238]);sky+=np.exp(-np.abs(rho-1)*9)[...,None]*f([26,50,64])
  stars=unit((rng.random(x.shape,dtype='f')-.9991)*1600)*(1-unit(q*2.2))*(1-alpha)
  sky+=(stars+blur(stars,1)*3)[...,None]*f([201,236,245])
 if home:
  c,fog=clouds(x,y,home)
  shade=ramp(y,[(0,[11,26,47]),(.44,[55,79,108]),(.62,[127,103,117]),(1,[22,44,71])]);lit=ramp(y,[(0,[128,165,181]),(.38,[241,191,145]),(.6,[255,165,106]),(1,[88,99,129])]);shade+=sun[...,None]*f([126,47,8]);lit+=sun[...,None]*f([124,98,53])
  sky=mix(sky,mix(shade,lit,c),fog*.83)
 elif n!=3:
  cir=unit((cirrus+.48*p-.1)*2.8)*smooth(1-q)
  sky=mix(sky,f([255,226,205] if n==1 else [246,173,131]),cir*.78)
 if n!=3:
  radius=.037 if home else .018
  sky+=np.exp(-dist*10.4)[...,None]*f([184,109,42]);sky+=np.exp(-dist*35.)[...,None]*f([169,133,94]);sky+=smooth((radius-dist)*920)[...,None]*f([228,223,198])
 pal=[[[9,23,46],[144,155,179],[255,154,100]],[[11,48,68],[98,163,178],[181,205,221]],[[35,16,49],[197,81,67],[244,137,99]],[[7,11,35],[85,62,137],[74,141,174]]][n]
 mount=mountain(x,y,home,pal,388*n);sky=mix(sky,mount[:,:,:3],mount[:,:,3]);
 if not home:
  sea=.398
  sh=unit((y-sea)*110)
  wave=fbm(x*26,144/(y+.027),5,.62)
  strip=np.exp(-((x-sx+wave*.03)/(.016+.15*(y-sea).clip(0)))**2)
  surface=ramp(y,[(sea,pal[2]),(sea+.11,[(a+b*2)/3 for a,b in zip(pal[1],pal[0])]),(1,pal[0])]);surface+=wave[...,None]*f([29,32,35]);surface+=((.37+wave)*strip)[...,None]*f([232,190,133]);sky=mix(sky,surface,sh)
 else:
  sky=mix(sky,f([8,19,41]),smooth((y-.71)*3.6)*.7)
 sky+=rng.normal(0,1.12,size=x.shape).astype('f')[...,None]
 name=['origin','jade','dusk','orbit'][n];file=R/('test-out' if '--draft' in sys.argv else 'art')/(name+'.webp')
 Image.fromarray(sky.clip(0,255).astype('uint8')).save(file,quality=93,method=6)
 print(file.name,file.stat().st_size,flush=True)
if __name__=='__main__':
 for n in ([int(s) for s in sys.argv[1:] if s.isdigit()] or [0,1,2,3]):sky(n)
