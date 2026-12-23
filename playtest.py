from preview import sync_playwright, boot, snap, pathlib,out
import time,json
answers={r[0]:r[1] for _,rows in json.loads(pathlib.Path('art/questions.json').read_text(encoding='utf-8-sig')) for r in rows}
with sync_playwright() as pw:
 b,p=boot(pw);p.set_default_timeout(5500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_viewport_size({'width':1280,'height':768});p.locator('#launchBtn').click();begin=time.monotonic();count=0;seen=set();casts=0
 def shot(name):
  p.screenshot(path=out/(name+'.jpg'),quality=93);seen.add(name)
 while time.monotonic()-begin < 190:
  p.wait_for_timeout(170);state=p.evaluate('''() => {let e=id=>document.getElementById(id); return {gate:!e('prompt').hidden,q:e('question').textContent,left:e('left').querySelector('span').textContent,danger:e('danger').hidden?'':e('danger').textContent,ready:e('charge').textContent==='释放',boss:!e('bossBar').hidden,ended:!e('modal').hidden,m:parseInt(e('meters').textContent),hp:e('health').textContent,score:e('score').textContent}}''')
  if state['ended']:break
  if state['gate']:
   count+=1
   if count in [1,4,6]: shot('gate'+str(count))
   if count==1:
    p.keyboard.press('Escape');assert p.locator('#title').inner_text()=='已暂停';old=p.locator('#topic').inner_text();p.wait_for_timeout(1200);assert old==p.locator('#topic').inner_text();p.get_by_text('继续飞行').tap()
   correct=(state['left']==answers[state['q']]);print('gate',count,state['q'],state['hp'],state['score'],flush=True);p.locator('#left' if correct != (count==3) else '#right').click();p.wait_for_timeout(250);continue
  if state['danger'] and '保持' not in state['danger']:
   pos=p.locator('#escapeLane').bounding_box()
   if pos:p.mouse.click(pos['x']+pos['width']/2,pos['y']+pos['height']/2)
   if 'danger' not in seen:shot('danger')
  if state['boss'] and not state['danger']:p.mouse.click(640,480)
  if state['boss'] and 'boss' not in seen:
   p.wait_for_timeout(1530);shot('boss')
  if state['ready']:p.keyboard.press('Space');casts+=1
  if 960<state['m']<1015 and 'wave' not in seen:shot('wave')
  if 2200<state['m']<2260 and 'wing' not in seen:shot('wing')
 snap(p,'cards');print('actions',count,casts,seen,errors,flush=True);assert count==6 and casts>0 and 'boss' in seen and not errors;assert p.locator('.gear').count()==3
 p.keyboard.press('Digit2');p.wait_for_timeout(2000);snap(p,'next');assert '落日航线' in p.locator('#distance').inner_text();p.keyboard.press('Escape');p.get_by_text('返航结算').click();snap(p,'result');assert '5 / 6' in p.locator('#body').inner_text() and '错题回顾' in p.locator('#body').inner_text();score=p.locator('.sum').inner_text();p.locator('#modalActions button').nth(1).click();snap(p,'hangar');money=int(p.locator('#wallet').text_content().replace(',',''));assert money>=30;p.locator('[data-buy="1"]').click();assert int(p.locator('#wallet').text_content().replace(',',''))==money-30;p.reload();p.wait_for_timeout(680);assert p.locator('#best').inner_text()==score;assert int(p.locator('#wallet').text_content().replace(',',''))==money-30;p.locator('#logs').click();assert p.locator('.record').count()==1;p.locator('#closeBtn').click();p.locator('#launchBtn').click();p.wait_for_timeout(480);assert '115 / 115' in p.locator('#health').inner_text();print('saved OK',score,money,money-30,'hp 115',errors,flush=True);b.close()
