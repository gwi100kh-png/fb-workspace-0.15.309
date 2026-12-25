import {contextBridge,ipcRenderer} from 'electron';
contextBridge.exposeInMainWorld('crmLogin',{
 login:(username:string,password:string,remember:boolean)=>ipcRenderer.invoke('crm:login',{username,password,remember}),
 remembered:()=>ipcRenderer.invoke('crm:remembered'),
 forget:()=>ipcRenderer.invoke('crm:forget')
});

