export type ProxySettings = {server:string;username:string;password?:string;passwordEncrypted?:string;hasPassword?:boolean};
export type ProxyCheck = {status:'unknown'|'checking'|'ok'|'error';checkedAt?:number;ip?:string;country?:string;message?:string};

export type Fingerprint = {
  preset: string;
  userAgent: string;
  platform: string;
  languages: string[];
  timezone: string;
  acceptLanguage: string;
  secChUa: string;
  secChUaMobile: string;
  secChUaPlatform: string;
  secChUaFullVersionList?: string;
  secChUaArch?: string;
  secChUaBitness?: string;
  secChUaModel?: string;
  secChUaPlatformVersion?: string;
};

export type Profile = {
  lastFanPageName?:string;
  createdAt?:number;
  creationOrder?:number;
  proxyPresetId?:string;
  proxyCheck?:ProxyCheck;
  proxy?:ProxySettings;
  id:string;
  name:string;
  tabs?:{mobile?:boolean;id:string;url:string;title:string;pinned?:'outlook'|'backup'|'mail'|'gmx'|true}[];
  selectedTab?:string;
  color?:string;
  geo?:string;
  gender?:string;
  note?:string;
  group?:string;
  accountData?:string;
  twoFactorSecretEncrypted?:string;
  twoFactorSecretStoredAt?:number;
  fingerprint?:Fingerprint;
  useFingerprint?:boolean;
};

export type GeoStatus={running:boolean;paused?:boolean;canSkip?:boolean;city:string;phase:string;message:string;locationsDone:boolean;results:{name:string;url:string;status:string;members?:number;message?:string;participation?:string}[]};
export type SetupStatus={canNextProfile?:boolean;roleProfileName?:string;running:boolean;paused?:boolean;pausing?:boolean;phase:string;message:string;sent:number;accepted:number;failed:number;total:number;log?:string[]};
export type State = {
  workTime?:string;
 desktopUpdate?:{status:string;version:string;notes:string;progress:number;message:string;file:string;downloads?:Partial<Record<'x64'|'arm64',string>>;downloadArch?:'x64'|'arm64';availableArchs:('x64'|'arm64')[]};facebookLogin?:{profileId:string;tabId:string;running:boolean;phase:string;message:string;manualRequestId?:string;mobile?:boolean};twoFactor?:{profileId:string;tabId:string;running:boolean;phase:string;message:string};twoFactorSecretVersion?:number;outlookAutomation?:{profileId:string;tabId:string;running:boolean;phase:string;message:string;recoveryEmail?:string};creationWarnings?:{name:string;reason:string}[];photoDirectory?:string;automationStopMessage?:string;farmSaved?:{recoveryEmail?:string;entries:{id:string;kind:string;message:string;at:number}[];inoteLinks?:{id:string;runId:string;url:string;at:number}[]};farmInoteLinks?:{id:string;profileId:string;name:string;runId:string;url:string;at:number}[];farmRunReport?:{runId:string;actions:{kind:string;label:string}[];rows:{profileId:string;name:string;cells:Record<string,{status:string;value:string;detail:string}>;inoteUrl:string;rentryUrl?:string}[]};farmRunSummary?:{runId:string;selectedCount:number;inoteEnabled:boolean;bmcheckEnabled:boolean;bmResults:{profileId:string;name:string;result:string;message:string}[]};farmWorkers?:{running:boolean;workers:{id:number;alive:boolean;hasReport:boolean;status:string;profileId:string|null;profileName:string;kind:string|null;index:number;total:number;paused:boolean;blocked:boolean;needsHelp?:boolean;message:string;error:string;log:string[]}[]};farmWorkerMode?:boolean;farmAssistance?:{needed:boolean;message:string};farmQueue?:{results?:{profileId:string;name:string;result:string;message:string;checkedAt?:string;noteUrl?:string;noteStatus?:string;noteError?:string}[];running:boolean;paused:boolean;blocked:boolean;index:number;total:number;message:string;profileId?:string;kind?:string;log:{id:number;message:string}[]};cacheCleanupMessage?:string;farm?:{entries:{id:number;kind:string;message:string}[];active?:{kind:string;paused:boolean;pausing:boolean}};businessManager?:{running:boolean;name:string;phase:string;message:string};proMode?:{running:boolean;phase:string;message:string};fanPage?:{running:boolean;name:string;phase:string;created:boolean;message:string};pageZoomMode:'normal'|'large';zoomBusy:boolean;geoAutomation?:GeoStatus;setup?:SetupStatus;version:string;buildDate?:string;nameChange?:{running:boolean;message:string};fast:boolean;loadedTabs:number;savedProxies:{id:string;name:string;server:string;details?:string;check?:ProxyCheck;speed?:{status:'checking'|'ok'|'error';mbps?:number;bytes?:number;elapsedMs?:number;limited?:boolean;message?:string;checkedAt?:number}}[];tabs:{id:string;url:string;title:string;pinned?:'outlook'|'backup'|'mail'|'gmx'|true}[];activeTab:string|null;sleepEnabled:boolean; sleepMinutes:number; awake:string[]; busy:boolean; profiles:Profile[]; active:string|null; url:string; loading:boolean; back:boolean; forward:boolean; error:string; mobile:boolean; closedTabs:number};
export type API = {onCacheProgress?:(fn:(message:string)=>void)=>()=>void;studio:(action:string,payload?:unknown)=>Promise<any>;state:()=>Promise<State>; command:(action:string,value?:string)=>Promise<void|string|boolean>; subscribe:(fn:(s:State)=>void)=>()=>void};
declare global { interface Window { workspace:API } }

