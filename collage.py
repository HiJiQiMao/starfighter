"""Create a current contact sheet from the offline game. Only local test profiles are used."""
from pathlib import Path
from PIL import Image, ImageOps
import os, json, hashlib
from playwright.sync_api import sync_playwright
from ui_clock import clock, answers

root = Path(__file__).resolve().parent
source = root/'test-out'/'contact-sheet'
source.mkdir(parents=True, exist_ok=True)
game = root/'星穹战机 3.0.html'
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
    def reopen():
        page.reload();page.evaluate('document.fonts.ready');run('advance(7)')
        page.wait_for_timeout(250);run('advance(4)')
    run('advance(9)');page.wait_for_timeout(440);run('advance(3)')
    assert run("return !!el('#world').getContext('webgl2')")
    shot('home')
    page.set_viewport_size({'width':1366,'height':768});page.wait_for_timeout(150);run('advance(3)')
    # Use simulated progress only in this isolated browser to show late-game content.
    run("localStorage.setItem('nova.sunchase4.voyage.v1',JSON.stringify({version:1,stars:Array.from({length:99},(_,i)=>3-i%3)}))")
    reopen();hit('#quickVoyage')
    run("el('#starSector').value=6;el('#starSector').dispatchEvent(new Event('change'));advance(5)")
    hit('[data-stage="61"]');hit('[data-voyage=quiz]');hit('[data-answer-mode=fly]');shot('voyage')
    run("ui('#starLaunch');until(()=>!el('#tactics').hidden,600);advance(39)")
    assert not page.locator('#tactics').is_hidden()
    shot('gates')
    for mode in ('coop','raid','relay'):
        reopen()
        if mode!='coop':hit('#routeNext')
        hit('#quickDuel' if mode=='coop' else '#quickTeam');hit('[data-quick-mode="'+mode+'"]')
        hit('#modalActions .gold');run('challengeNow();advance(16)')
        if mode=='coop':run('twoAnswers(true);advance(3)')
        else:
            rounds=6 if mode=='raid' else 8
            run('for(let i=0;i<'+str(rounds)+';i++){twoAnswers(i!==2 && i!==5);challengeNow();advance(4)}advance(9)')
            assert page.locator('.formationSeat').count()==4
            if mode=='relay':run('twoAnswers(true);advance(2)')
        assert page.locator('#challenge').is_visible()
        shot(mode)
    reopen();hit('#fleetBtn');hit('#studentFree')
    run('''ui('[data-airframe="2"]');for (let j=0;j<5;j++){
        ui('[data-mount="'+j+'"]');ui('[data-component="'+(11+j)+'"]')
    }advance(8)''')
    shot('hangar')
    browser.close()
assert not errors and digest==hashlib.sha256(game.read_bytes()).hexdigest(), errors
width,height,gap = 1920,1080,8
col = (width-gap)//2
row = round(col*9/16)
result = Image.new('RGB',(width,height+3*(row+gap)),(4,15,31))
for i,name in enumerate(['home','voyage','gates','coop','raid','relay','hangar']):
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
