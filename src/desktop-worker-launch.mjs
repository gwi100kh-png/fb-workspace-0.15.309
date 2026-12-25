// OS process creation requires a real directory, never Electron's virtual app.asar.
export function desktopWorkerLaunch({execPath,appPath,defaultApp,dataDirectory,bootstrapPath,env}){
 return {command:execPath,args:[...(defaultApp?[appPath]:[]),'--fbw-farm-worker='+bootstrapPath],options:{cwd:dataDirectory,env:{...env},stdio:'ignore'}};
}
