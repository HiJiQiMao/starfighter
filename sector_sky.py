"""Render the eight new 2560 x 1440 expedition panoramas. No image downloads or GPU required."""
import sys, math
from pathlib import Path
import numpy as np
import cv2
from PIL import Image,ImageDraw
from atmosphere import W,H,fbm,noise,unit,smooth,blur,mix,f,ramp
root=Path(__file__).resolve().parent
out=root/('test-out/upgrade30' if '--draft' in sys.argv else 'art')
out.mkdir(parents=True,exist_ok=True)
colors=[
    ((3,14,41),(6,65,92),(46,185,155),(142,248,244)),
    ((5,9,34),(41,42,87),(103,115,192),(175,195,255)),
    ((7,16,39),(35,51,81),(184,100,70),(248,171,93)),
    ((4,4,32),(62,26,118),(157,54,207),(132,158,255)),
    ((3,14,32),(23,56,75),(74,115,146),(247,194,110)),
    ((15,4,40),(78,14,88),(207,39,125),(105,131,252)),
    ((5,18,42),(20,64,116),(64,159,189),(151,222,255)),
    ((22,3,19),(74,16,37),(241,62,22),(255,156,68)),
]
def glow(img,x,y,rad,col,scale=1):
    d=np.hypot((X-x)*16/9,Y-y)/rad
    img+=(np.exp(-d*1.6)+np.exp(-d*6)*2.3+np.exp(-d*33)*10)[...,None]*f(col)*scale

def planet(img,x,y,r,lit,shadow,rings=False,hot=False):
    # Rotate the ecliptic before projecting the cloud deck and the annular dust bands.
    dx=(X-x)*16/9/r;dy=(Y-y)/r
    a=dx*.952-dy*.305;b=dx*.305+dy*.952
    rho=np.hypot(a,b);z=np.sqrt(unit(1-rho*rho))
    n=fbm(a*3+z*3.4,b*4+z*1.2,6,.57)
    land=fbm(a*11+9+n*.64,b*10+z*4,7,.59)
    rim=unit(rho)**8
    if hot:
        field=fbm(a*12+land,b*12+land,6,.64)
        gas=fbm(a*71+n*2,b*71+n*2,5,.58)
        mat=.41+.25*n+.26*field+.16*land+.095*gas+.27*rim
        base=ramp(mat,[(0,(135,13,2)),(.4,(247,59,11)),(.67,(255,149,24)),(1,(255,243,155))])
        wisps=unit(.65+.62*fbm(a*16+n,b*16+n,5))
        img+=np.exp(-np.abs(rho-1)*(12-10*wisps))[...,None]*f([231,66,7])
        img+=np.exp(-np.abs(rho-1.024-.053*field)*74)[...,None]*f([235,87,15])
    else:
        sun=unit(.04-.76*a+.57*b+.41*z+.07*land)
        ocean=unit(.49+land*.48+n*.42)
        if rings:
            belt=fbm(a*2.8,b*47+2*land+z*14+n,7)
            ocean=unit(.48+belt*.44+.18*np.sin(b*28+z*7+n)+.14*n)
        base=mix(f(shadow),f(lit),sun*(.39+.67*ocean))
        cloud=unit((fbm(a*7+n*2,b*18+land,6)-.18)*2.6)
        base+=(sun*cloud)[...,None]*f([51,55,67])
        base+=rim[...,None]*f([36,52,98])
        img+=np.exp(-np.abs(rho-1)*7)[...,None]*f(lit)*.29
    img[:]=mix(img,base,smooth((1-rho)*r*H))
    img+=np.exp(-np.abs(rho-1)*r*157)[...,None]*f(lit)*.68
    img+=np.exp(-np.abs(rho-1)*r*500)[...,None]*f([182,181,222])
    if rings:
        radius=np.hypot(a,b*4.8)
        bands=unit(.63+fbm(radius*52,b*1.3,5)*.75)
        for j,(lo,hi) in enumerate([(1.26,1.47),(1.52,1.68),(1.71,2),(2.11,2.14),(2.21,2.22)]):
            mask=unit((radius-lo)*175)*unit((hi-radius)*175)*((rho>1)|(b>=0))
            img[:]=mix(img,f([249,201,154] if j%2==0 else [190,212,251]),mask*bands*.83)

def aurora(img):
    for k in range(4):
        u=X+k*.025
        base=.22+.08*np.sin(u*11+k*.4)+.028*np.cos(u*30+k*.3)+.006*fbm(u*75,u*2,3)
        h=base-Y-.026*k
        rays=noise(u*118+h*14,Y*1.8)*.6+noise(u*453+h*38,Y*1.5)*.45
        a=unit((h+.01)*100)*np.exp(-np.abs(h)*13)*rays
        img+=a[...,None]*f(([40,222,139],[41,100,169],[60,244,174],[149,41,200])[k])

def vortex(img):
    dx=(X-.52)*1.77;dy=(Y-.239)*1.4;r=np.hypot(dx,dy)
    q=1.35*np.log(1+r*13)+fbm(dx*3,dy*4,4)*.32
    u=dx*np.cos(q)+dy*np.sin(q);v=-dx*np.sin(q)+dy*np.cos(q)
    d=np.sin(4*np.arctan2(v,u)+22*r+1.6*fbm(u*7,v*9,5))
    lanes=fbm(u*22+d*.11,v*32+d*.25,5,.57)
    a=unit(.35+.42*d+.32*lanes)*np.exp(-r*3.2)
    img+=a[...,None]*f([146,123,255])
    img+=np.exp(-np.abs(r-.125)*42)[...,None]*f([48,137,218])
    img+=np.exp(-np.abs(r-.092)*220)[...,None]*f([225,200,255])
    img[:]=mix(img,f([3,1,23]),smooth((.092-r)*70))

def ice(img):
    for k in range(4):
        u=X*17+k*27+Y*.9
        n=fbm(u,Y*.48,7,.589)
        height=.4+.078*k-.08*n-(np.abs(X-.53)**1.4)*.32
        slope=fbm(u*1.71+(Y-height)*7,Y*7,6,.58)
        a=unit(.14+slope*.7+.086*cv2.Sobel(slope,cv2.CV_32F,1,0)*W/80)
        snow=unit(.66-(Y-height)*9+slope*.35)
        tint=mix(f([8,28,62]),f([95,195,211]),unit(.31*a+snow*(.49+.37*a)))
        img[:]=mix(img,tint,smooth((Y-height)*H)*(.43+k*.15))

def structures(image,n,random):
    d=ImageDraw.Draw(image,'RGBA')
    def poly(pts,col):d.polygon([(round(x*W),round(y*H)) for x,y in pts],fill=col)
    def segment(points,col,w=1):d.line([(int(x*W),int(y*H)) for x,y in points],fill=col,width=max(1,round(w*W/1920)))
    if n==3:
        bolts=Image.new('L',(W,H)); layer=ImageDraw.Draw(bolts)
        def strike(x,y,end,tilt,size):
            for step in range(46):
                r=step/46
                v=y+(end-y)*r
                t=x+tilt/46+random.uniform(-.009,.009)
                layer.line((x*W,v*H,t*W,(v+(end-y)/46)*H),255,width=size)
                if size>1 and random.random()<.08:strike(x,v,v+.075,-tilt*.44,1)
                x=t
        strike(.145,.034,.405,.084,2);strike(.86,.095,.52,-.098,3)
        arr=np.asarray(bolts).astype('f')/255
        return Image.fromarray((np.asarray(image)+(arr*.84+blur(arr,4)*2+blur(arr,24)*8)[...,None]*f([156,193,255])).clip(0,255).astype('uint8'))
    if n in [4,6,9]:
        # Lit facets for the fragments, staggered into three orbital planes.
        for j in range(154 if n!=9 else 52):
            x=random.uniform(-.07,1.06);y=random.uniform(.17,.5)+(.5-x)*.41
            r=random.uniform(.002,.042)*(abs(x-.5)+.2)*(.42+j/191)
            yaw=random.uniform(0,6.28)
            pts=[(x+math.cos(i*.785+yaw)*r*random.uniform(.68,1.18),y+math.sin(i*.785+yaw)*r*1.33) for i in range(8)]
            for a,b in zip(pts,pts[1:]+pts[:1]):
                k=random.uniform(.65,1.13);pol=[(x-r*.16,y-r*.35),a,b]
                color=(107,81,94) if a[1]<y else (24,25,49)
                if a[0]<x and a[1]<y:color=(192,113,73) if n!=6 else (135,150,167)
                poly(pol,tuple(round(v*k) for v in color)+(194,))
    if n==8:
        for cx,cy,r,scale in [(.154,.322,.235,.6),(.864,.103,.156,.59)]:
            def at(angle,k,dy=0):
                x=math.cos(angle)*r*k;y=math.sin(angle)*r*k*scale
                return (cx+(.871*x-.491*y)*.5625,cy+.491*x+.871*y+dy)
            for i in range(10):
                a=math.pi*i/5
                segment([at(a,.09),at(a,.9)],(18,36,68,255),6*r/.2);segment([at(a,.14),at(a,.91)],(110,149,175,225),2*r/.2)
            for j,(rad,ww) in enumerate([(.18,.12),(.74,.021),(1,.132),(1.05,.025)]):
                for i in range(128):
                    a=i*math.pi/64;b=a+.0472
                    poly([at(a,rad,0),at(b,rad,0),at(b,rad,r*.071),at(a,rad,r*.071)],(9,24,53,233))
                    col=[(132,153,178,250),(86,121,146,250),(162,186,206,255),(79,104,135,245)][i%4]
                    poly([at(a,rad),at(b,rad),at(b,rad-ww),at(a,rad-ww)],col)
                    segment([at(a,rad,.004),at(b,rad,.004)],(86,222,254,222) if i%5 else (255,187,72,247),2)
            for i in range(12):
                a=i*math.pi/6
                poly([at(a,1.12),at(a+.104,1.12),at(a+.123,.84),at(a,.84)],(23,50,77,239))
                segment([at(a,1.108),at(a+.103,1.108)],(201,223,254,255),3)
    if n not in [4,8]:return image
    # Harbor silhouettes with panelled gimbals, signal masts and paired solar arrays.
    for i in range(8 if n==4 else 12):
        x=random.choice([random.uniform(-.04,.32),random.uniform(.68,1.07)])
        y=random.uniform(.09,.65);scale=random.uniform(.12,.7)*(.58+abs(x-.5))
        if i==0 and n==4:x=.145;y=.302;scale=1.26
        if i==1 and n==4:x=.86;y=.388;scale=1.05
        if n==8:scale*=.45
        angle=random.uniform(-1.32,1.32) if n==4 else -.305
        a,b=math.cos(angle),math.sin(angle)
        def point(u,v):return (x+(a*u-b*v)*scale*.56,y+(a*v+b*u)*scale)
        def rect(u,v,w,h,c):poly([point(u,v),point(u+w,v),point(u+w,v+h),point(u,v+h)],c)
        rect(-.19,-.004,.38,.008,(22,24,51,243))
        for sign in [-1,1]:
            for k in range(4):
                if n==4 and sign<0 and i%2==1 and k>0:continue
                u=sign*(.05+k*.04)
                rect(u,-.039,.039*sign,.078,(15,37,76,246));rect(u,-.04,.039*sign,.0013,(161,196,210,203))
                for j in range(8):rect(u,-.036+j*.009,.037*sign,.002,(71,124,176,134))
                rect(u,.035,.038*sign,.002,(241,164,76,192))
        rect(-.021,-.055,.043,.121,(24,32,55,235));rect(-.019,-.055,.014,.119,(86,106,132,226))
        for j in [-.052,-.04,.038,.059]:rect(-.026,j,.052,.006,(183,163,114,247))
        for j in range(4):
            u=j*.009-.017
            rect(u,-.073-.006*j,.002,.052,(24,37,56,231));rect(u,-.075-.006*j,.003,.004,(145,240,255,240))
        segment([point(-.021,.012),point(.021,.012)],(107,225,255,227),1.5)
    return image

def create(n):
    random=np.random.default_rng(31835+n)
    top,mid,low,key=colors[n-2]
    img=ramp(Y,[(0,top),(.21,mid),(.41,low),(.68,mid),(1,top)])
    u=X*6+n*53;v=Y*7
    swirl=fbm(u*.68,v*.76,5)
    mist=fbm(u+swirl*1.15,v+swirl*.9,7,.59)
    clouds=fbm(u*4+mist*1.57,v*6+swirl*4+mist*1.34,6,.58)
    stars=unit((random.random(X.shape,dtype='f')-.99843)*890)
    img+=(stars+blur(stars,1)*3+blur(stars,4)*8)[...,None]*f([195,225,255])
    for j in range(48):
        px,py=random.integers(1,W-1),random.integers(1,H-1);k=int(random.integers(2,10))
        img[py,max(px-k,0):px+k]+=f([66,82,123]);img[max(0,py-k):py+k,px]+=f([74,84,98]);img[py,px]+=177
    dust=unit(.41+swirl*.83+mist*.54+clouds*.16)
    if n==7: dust=unit(.11+swirl*1.2+mist*.52+clouds*.48)
    img+=(dust**2)[...,None]*f(key)*(.71 if n==7 else .34)
    img*=.65+.35*dust[...,None]
    if n==2:
        planet(img,.77,.06,.18,[142,211,224],[6,23,57]);aurora(img);ice(img);glow(img,.42,.365,.24,key,.59)
    if n==3:
        thick=fbm(X*6+135, Y*13+43+mist*.72,7,.54)
        tint=mix(f([9,15,35]),f([130,131,185]),unit(.22+thick+.33*clouds))
        img=mix(img,tint,unit((.4-Y+thick*.26)*6))
        glow(img,.32,.26,.13,key,.51);glow(img,.82,.24,.11,key,.72)
    if n==4:
        planet(img,.16,.01,.31,[236,128,71],[10,20,44]);glow(img,.303,.191,.29,key,.59)
    if n==5:vortex(img)
    if n==6:planet(img,.67,.076,.284,[255,180,97],[12,32,54],rings=True);glow(img,.504,.171,.21,[255,178,78],.76)
    if n==7:
        glow(img,.21,.19,.285,[249,79,134],.67);glow(img,.78,.226,.268,[92,169,243],.68)
        planet(img,.73,.099,.136,[204,177,255],[19,7,46]);planet(img,.205,.29,.083,[255,121,198],[25,8,48])
    if n==8:
        planet(img,.21,-.26,.6,[117,206,255],[17,40,71]);glow(img,.67,.201,.255,[218,231,255],1.23)
        img+=np.exp(-np.abs(Y-.2)*122)[...,None]*f([93,132,199])
    if n==9:
        planet(img,.476,-.162,.467,key,[47,17,44],hot=True);glow(img,.375,.26,.213,key,.83)
    img=mix(img,f(top),smooth((Y-.42)*1.77)*.45)
    img+=random.normal(0,1.02,X.shape).astype('f')[...,None]
    image=structures(Image.fromarray(img.clip(0,255).astype('uint8')),n,random)
    dest=out/f'sector{n}.webp';image.save(dest,quality=93,method=6)
    print(dest.name,dest.stat().st_size,flush=True)

if __name__=='__main__':
    X,Y=np.meshgrid(np.linspace(0,1,W,dtype='f'),np.linspace(0,1,H,dtype='f'))
    for n in [int(v) for v in sys.argv[1:] if v.isdigit()] or range(2,10):create(n)
