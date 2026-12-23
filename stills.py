"""Render the project's Three.js models to transparent fallback textures in a temporary local browser."""
import base64,subprocess,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
out=root/'test-out';out.mkdir(exist_ok=True)
js=out/'studio.js'
subprocess.run(['node','-e',"require('esbuild').buildSync({entryPoints:['stills.js'],bundle:true,charset:'utf8',outfile:'test-out/studio.js'})"],cwd=root,check=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge',headless=True,args=['--enable-unsafe-swiftshader','--mute-audio']);p=b.new_page(offline=True)
 p.on('pageerror',lambda e:print(e));p.add_script_tag(path=js)
 for mode,n,levels in [('hero',3,[1]),('reverse',3,[1]),('boss',3,[0,1,2]),('drone',4,[0]),('flight',3,range(1,7)),('angle',3,range(1,7))]:
  for i in range(n):
   for level in levels:
    url=p.evaluate('arg=>window.renderVehicle(arg)',[mode,i,level]);im=Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA');box=im.getbbox()
    if not box:raise ValueError('empty image')
    if box[0]==0 or box[1]==0 or box[2]==im.width or box[3]==im.height:print('crop',mode,i,level,box,im.size)
    im.save(root/'art'/f'{mode}{i}{level}.webp',quality=94,method=5)
  print(mode,flush=True)
 b.close()
