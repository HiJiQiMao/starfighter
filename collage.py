"""Create a current contact sheet from the offline game. Only local test profiles are used."""
from pathlib import Path
from PIL import Image, ImageOps
import os, json, hashlib
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers

root = Path(__file__).resolve().parent
source = root/'test-out'/'contact-sheet'
source.mkdir(parents=True, exist_ok=True)
game = root/'星穹战机 2.0.html'
digest = hashlib.sha256(game.read_bytes()).hexdigest()
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='msedge', headless=True, args=['--mute-audio','--enable-unsafe-swiftshader'])
    page = browser.new_page(offline=True, viewport={'width':1920,'height':1080})
    page.on('console',lambda m: errors.append(m.text[:170]) if m.type=='error' else None)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url[:48]) if r.url.startswith(('http:','https:')) else None)
    page.add_init_script(clock.replace('sound:false','sound:true,quality:"high"')+';window.correct='+json.dumps(answers))
    page.goto(game.as_uri())
    page.evaluate('document.fonts.ready')
    def run(js):return page.evaluate('()=>{'+js+'}')
    def hit(s):run('ui('+json.dumps(s)+');advance(1,16)')
    def shot(label):
        assert not errors, errors
        page.wait_for_timeout(180)
        page.screenshot(path=source/(label+'.png'),animations='disabled')
        print('Captured',label,flush=True)
    def home():run('finishNow();homeNow();advance(3)')
    run('advance(9)');page.wait_for_timeout(440);run('advance(3)')
    assert run("return !!el('#world').getContext('webgl2')")
    shot('home')
    page.set_viewport_size({'width':1366,'height':768});page.wait_for_timeout(150);run('advance(3)')
    hit('#teacherBtn');shot('prepare');hit('#deskTiming');hit('#paceManual');hit('#paceLecture');shot('timing')
    hit('#modalActions .gold');hit('#modalActions .gold');run('advance(27)');hit('#deskAdvance');run('advance(5)');shot('lesson')
    page.reload();page.evaluate('document.fonts.ready');run('advance(8)');page.wait_for_timeout(320)
    hit('#routeNext');hit('#launchBtn');run('advance(23)');shot('dusk');home()
    hit('#routeNext');hit('#launchBtn');run('advance(20)');shot('space');home()
    hit('#routePrev');hit('#moreBtn');hit('[data-mode=duel]');hit('#modalActions .gold');run('challengeNow();advance(3)');shot('duel');home()
    hit('#routePrev');hit('#launchBtn')
    run('''for(let i=0;i<430&&el('#bossBar').hidden;i++){
        if(!el('#prompt').hidden)soloAnswer(true);
        if(el('#skill').classList.contains('ready'))ui('#skill');
        advance();
    }''')
    assert not page.locator('#bossBar').is_hidden()
    run('advance(14)');shot('boss')
    browser.close()
assert not errors and digest==hashlib.sha256(game.read_bytes()).hexdigest(), errors
width,height,gap = 1920,1080,8
col = (width-gap)//2
row = round(col*9/16)
result = Image.new('RGB',(width,height+3*(row+gap)),(4,15,31))
for i,name in enumerate(['home','dusk','space','duel','boss','timing','lesson']):
    x=0 if i==0 else (i-1)%2*(col+gap)
    y=0 if i==0 else height+gap+(i-1)//2*(row+gap)
    with Image.open(source/(name+'.png')) as pic:
        result.paste(ImageOps.fit(pic.convert('RGB'),(width,height) if i==0 else (col,row),method=Image.Resampling.LANCZOS),(x,y))
path = root/'实机预览.jpg'
temp = path.with_suffix('.part.jpg')
result.save(temp, quality=94, subsampling=0, optimize=True)
with Image.open(temp) as check:
    assert check.size == result.size
    check.verify()
os.replace(temp, path)
(source/'render.json').write_text(json.dumps(dict(build=digest,preview=hashlib.sha256(path.read_bytes()).hexdigest())),encoding='utf8')
print(path.name,result.size,path.stat().st_size)
