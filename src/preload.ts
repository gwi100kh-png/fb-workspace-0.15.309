import {contextBridge,ipcRenderer} from 'electron';
import type {API,State} from './types';
const api:API = {
 studio:(action,payload)=>ipcRenderer.invoke('studio',action,payload),
 state:()=>ipcRenderer.invoke('state'),
 command:(action,value)=>ipcRenderer.invoke('command',action,value),
 onCacheProgress:(fn)=>{const handler=(_event:unknown,value:string)=>fn(value);ipcRenderer.on('cache-progress',handler);return ()=>ipcRenderer.removeListener('cache-progress',handler);},
 subscribe:(fn)=>{const listener=(_event:unknown,state:State)=>fn(state);ipcRenderer.on('state',listener);return ()=>ipcRenderer.removeListener('state',listener);}
};
contextBridge.exposeInMainWorld('workspace',api);
