'use strict';
const {app,BrowserWindow,session,ipcMain,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const title='星穹战机';
const selfTest=process.argv.includes('--nova-sunchase-check');
const testing=!app.isPackaged&&process.env.NOVA_TEST==='1';
app.setName(title);
if(process.platform==='win32')app.setAppUserModelId('Nova.Sunchase');
const profile=selfTest?path.join(app.getPath('temp'),'NovaSunchase-StartupCheck'):path.join(app.getPath('appData'),'NovaSunchase');
app.setPath('userData',profile);
if(selfTest){setTimeout(()=>{console.error('Startup check timed out');app.exit(2)},25000).unref();app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');}
const base=fs.existsSync(path.join(__dirname,'index.html'))?__dirname:path.join(__dirname,'..');
const index=path.join(base,'index.html');
let main;
const {pathToFileURL}=require('node:url');
const folder=path.join(app.isPackaged?path.resolve(__dirname,'../../..'):base,'课堂数据');
for (const channel of ['banks','classes']){
 const store=require('./portable.cjs').createStore(folder,channel==='classes');
 ipcMain.on('starfighter:'+channel,(event,action,value)=>{
  let reply=null;
  try {
    if(main && event.sender===main.webContents && event.senderFrame===main.webContents.mainFrame &&
       event.senderFrame.url===pathToFileURL(index).href){
      if(action==='read')reply=store.read();
      if(action==='save')reply=store.save(value);
      if(action==='open'){
        fs.mkdirSync(folder,{recursive:true});
        shell.openPath(folder).catch(()=>{});
        reply=true;
      }
    }
  } catch {reply=null;}
  event.returnValue=reply;
});
}
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{if(main){if(main.isMinimized())main.restore();main.focus()}});
 function openGame(){
  main=new BrowserWindow({title,show:!testing&&!selfTest,width:1366,height:768,useContentSize:true,minWidth:820,minHeight:540,backgroundColor:'#101a39',autoHideMenuBar:true,icon:path.join(__dirname,'icon.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),session:selfTest?session.fromPartition('check'):session.defaultSession,nodeIntegration:false,contextIsolation:true,sandbox:true,webviewTag:false,backgroundThrottling:!testing&&!selfTest,devTools:testing}});
  main.removeMenu();
  const page=main.webContents;
  page.setWindowOpenHandler(()=>({action:'deny'}));
  page.on('will-navigate',event=>event.preventDefault());
  page.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.key==='F11'&&!input.isAutoRepeat){event.preventDefault();main.setFullScreen(!main.isFullScreen())}});
  page.loadFile(index).then(async()=>{if(selfTest){await require('./check.cjs')(main);app.exit(0)}}).catch(error=>{console.error(error);if(selfTest)app.exit(1)});
  main.on('closed',()=>{main=null});
 }
 app.whenReady().then(()=>{
  const ses=selfTest?session.fromPartition('check'):session.defaultSession;
  ses.setPermissionRequestHandler((_wc,permission,respond)=>respond(permission==='fullscreen'));
  ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,respond)=>respond({cancel:true}));
  openGame();
 });
}
if(!selfTest)app.on('window-all-closed',()=>app.quit());
