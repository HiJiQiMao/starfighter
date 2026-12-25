'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame) for (const [key,channel] of [['starfighterBanks','starfighter:banks'],['starfighterClasses','starfighter:classes']]) {
  contextBridge.exposeInMainWorld(key,{
    read:()=>ipcRenderer.sendSync(channel,'read'),
    save:value=>ipcRenderer.sendSync(channel,'save',value),
    open:()=>ipcRenderer.sendSync(channel,'open'),
  });
}
