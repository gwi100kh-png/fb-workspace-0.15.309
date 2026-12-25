import {WorkTime} from './work-time.mjs';
import {DesktopUpdates} from './desktop-updates.mjs';
import {desktopWorkerLaunch} from './desktop-worker-launch.mjs';
import {initializeCrmAccess,assertCrmAccess,fetchDesktopUpdate,reportWorkTime} from './crm-auth';
import {facebookCookieExport} from './facebook-cookie-export.mjs';
import {rentryLiteral,rentryVerifyScript} from './rentry-text.mjs';
import {facebookProfileLink} from './facebook-profile-link.mjs';
import {savedFacebookScript} from './facebook-saved-login.mjs';
import {LinkedOutlookRecovery} from './outlook-linked.mjs';
import {measureProxySpeed} from './proxy-speed.mjs';
import {bulkProxyPlans} from './bulk-proxy-plans.mjs';
import {batchNames,checkedGeo,requireTargets} from './profile-guards.mjs';
import {PhotoRunner} from './photo-runner.mjs';
import {PhotoPool} from './photo-pool.mjs';
import {SocksBridges} from './socks-bridge.mjs';
import {confirmStops,stopAutomations} from './stop-automations.mjs';
import {ConfigWriter} from './config-writer.mjs';
import {configPrivacy} from './config-privacy.mjs';
import {createWorkLimiter,flushTouchedSessions} from './session-work.mjs';
import {prepareInote} from './inote-prepare.mjs';
import {BMCheckRunner} from './bm-check-runner.mjs';
import {facebookLoginCheck} from './facebook-login-check.mjs';
import {FarmQueue,farmPlan} from './farm-queue.mjs';
import {MANUAL_MOBILE_LOGIN_URL,confirmManualLogin} from './manual-mobile-login.mjs';
import {FARM_CONCURRENCY_CHOICES,distributeFarmProfiles,safeFileWrite,readWorkerState,enqueueWorkerCommand,takeWorkerCommands,cookieDetails,publicWorkerStatus,farmAllowsPageAction,farmHelpState,farmWorkerNeedsReview,workerMayQuitWithoutSecondFlush,withWorkerTimeout,farmWorkerShouldAutoClose} from './farm-processes.mjs';
import {clearProfileResourceCache} from './profile-cache.mjs';
import {clearVerifiedProfileCaches} from './profile-disk-cache.mjs';
import {installFarmControls,createFarmSnapshot} from './farm-controls.mjs';
import {mergeFarmHistory,normalizeFarmHistory,collectFarmProcessing,validRecoveryEmail,createFarmInoteLink,validateFarmInoteCheckpoint,validInoteUrl} from './farm-profile-history.mjs';
import {createFarmRun,mergeFarmBmResults,mergeFarmActionResults,farmRunInoteLinks,farmBmRows,farmReportRows,farmReportColumns,farmReportTsv} from './farm-run-summary.mjs';
import {validateTwoFaCheckpoint} from './farm-2fa-recovery.mjs';
import {BMRunner} from './bm-runner.mjs';
import {bmEmail} from './bm-dom.mjs';
import {FP_NAMES} from './fp-names.mjs';
import {ProRunner} from './pro-runner.mjs';
import {FPRunner} from './fp-runner.mjs';
import {webmailProvider,parseWebmailCredentials,webmailFillScript} from './webmail-login.mjs';
import {MAX_TRANSFER_BYTES,exportEntry,parseTransfer,installTransfer} from './profile-transfer.mjs';
import {initializeProfileOrder,nextProfileOrder} from './profile-order.mjs';
import {pageZoomFactor,interfaceZoomFactor,pageViewBounds} from './page-zoom.mjs';
import {OUTLOOK_URL,isMicrosoftLogin,parseMailCredentials,mailFillScript} from './outlook-login.mjs';
import {classifyOutlookPage,outlookProbeScript,outlookSubmitScript,outlookTermsScript,outlookUnblockedScript,outlookPasskeyScript,outlookStayScript,outlookUnavailableScript} from './outlook-flow.mjs';
import {smvGenerateScript,smvReadScript,smvCopyScript,smvInboxScript,smvCodeScript,microsoftRecoveryScript,microsoftCodeScript} from './outlook-recovery.mjs';
import {loadProfiles,setProfileProtection} from './config-recovery.mjs';
import {SessionKeeper} from './session-keeper.mjs';
import {FarmCookieJournal,availableFarmCookieJournals,importFarmCookiesDetailed,verifyFarmCriticalCookies,criticalFarmCookie} from './farm-cookie-checkpoint.mjs';
import {announceFarmExport,pendingFarmExport,acknowledgeFarmExport,awaitFarmExportAcknowledgement,farmExportAcknowledgement} from './farm-close-handoff.mjs';
import {parseFacebookCookies,installCookiesInNewSession,mergeCookiesInSession,cookiesForNewProfile} from './cookie-import.mjs';
import {GeoRunner} from './geo-runner.mjs';
import {SetupRunner} from './setup-runner.mjs';
import {geoDiagnosticsScript} from './geo-diagnostics.mjs';
import {diagnosticsScript} from './name-diagnostics.mjs';
import {nameFields,nameScript} from './name-change.mjs';
import {app,BrowserWindow,WebContentsView,session,ipcMain,Menu,dialog,safeStorage,clipboard,net,shell,screen,Notification,powerMonitor} from 'electron';
import type {WebContents,IpcMainInvokeEvent} from 'electron';
import {readFileSync,writeFileSync,renameSync,mkdirSync,rmSync,statSync,existsSync,cpSync,readdirSync,copyFileSync} from 'node:fs';
import {request as httpsRequest} from 'node:https';
import {join,basename,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import type {ChildProcess} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {randomInt,randomUUID,createHmac} from 'node:crypto';
import {TWOFA_URL,twofaProbeScript,twofaAccountScript,twofaSecretScript,twofaInputScript,twofaPasswordInputScript,twofaClick,twofaClickDoneScript} from './twofa-flow.mjs';
import {decodeSecret} from './totp.mjs';
import {parseFacebookData} from './facebook-data.mjs';
import {facebookLoginProbeScript,facebookLoginClickScript,facebookLoginChooseAppScript,facebookLoginAppSelectedScript,facebookLoginAppPointScript,facebookLoginAppRowPointScript,facebookLoginContinuePointScript,facebookLoginAppDiagnosticScript,facebookLoginModalContinueClickScript,facebookLoginCodeScript} from './facebook-login-flow.mjs';
import {mobileLoginProbeScript,mobileLoginClickScript,mobileLoginFillScript,mobileLoginPointScript} from './mobile-login-flow.mjs';
import {parseLinkList,addressURL,webURL,validConfig,profileFields,MAX_PROFILES} from './policy.mjs';
import {parseProxy,parseProxyLine,proxyOptions,proxyAuthMatches} from './proxy.mjs';
import type {Profile,State,ProxySettings,ProxyCheck,Fingerprint} from './types';
import {blockFastRequest,isFacebookPost,FAST_CSS,FAST_MEDIA_SCRIPT} from './fast.mjs';
import {lookupExit} from './proxy-check';
import {buildFingerprint,getDefaultPreset,clientHintHeaders,navigatorSpoofScript,nativeChrome} from './fingerprint.mjs';
import {canvasWebglNoiseScript} from './canvas-noise.mjs';
let win:BrowserWindow|null=null;
let studioWin:BrowserWindow|null=null;
// Apply before the first persistent session is constructed.
app.commandLine.appendSwitch('disable-http-cache');
let cacheCleanupMessage='';
let creationWarnings:{name:string;reason:string}[]=[];
const {version:BUILD,releaseDate:BUILD_DATE,releaseNote}=require('../package.json') as {version:string;releaseDate:string;releaseNote:string};
let desktopUpdates:DesktopUpdates|null=null;
const CHANGELOG=[
 `${BUILD} · ${BUILD_DATE} — ${releaseNote}`,
 '0.15.300 · 2026-12-20 — Выбор групп профилей с отсчётом от первой галочки',
 '0.15.298 · 2026-12-13 — Проверка подписи и архитектуры установщиков для Mac',
 '0.15.297 · 2026-12-11 — Компактная нижняя строка, дата сборки в окне обновлений',
 '0.15.296 · 2026-12-11 — Отчёт за день в CRM и компактная панель программы',
 '0.15.295 · 2026-12-11 — Учёт работы и автоматизации в CRM, предупреждение о простое',
 '0.15.294 · 2026-12-08 — Компактный вход и единая иконка FB для программы и CRM',
 '0.15.293 · 2026-12-08 — Собственная иконка FB в Dock и Finder',
 '0.15.292 · 2026-12-08 — Запоминание логина и пароля на Mac с проверкой доступа при каждом входе',
 '0.15.291 · 2026-12-08 — Обновления открываются по нажатию на номер сборки; кнопки в стиле программы',
 '0.15.290 · 2026-12-08 — Проверка обновлений и скачивание DMG для своего Mac',
 '0.15.289 · 2026-12-07 — Исправление запуска дочерних окон в установленной программе и отображение ошибок запуска',
 '0.15.284 · 2026-11-30 — Экспорт Facebook cookies; Rentry: блок кода и проверка текста',
 '0.15.283 · 2026-11-30 — FARM: FB link, сбор ссылок основных аккаунтов и копирование отчёта',
 '0.15.282 · 2026-11-30 — Логин FB: Continue и пароль сохранённого профиля',
 '0.15.281 · 2026-11-30 — Fbox: чтение кода из элемента копирования; Get Email один раз',
 '0.15.280 · 2026-11-30 — Fbox: открытие верхнего письма и остановка Get Email после его появления',
 '0.15.279 · 2026-11-30 — Fbox: обработчик вставки и проверка логина/домена перед Get Email',
 '0.15.278 · 2026-11-30 — Вход Outlook через уже привязанную резервную почту и Fbox',
 '0.15.277 · 2026-11-29 — Разовый тест скорости загрузки в базе прокси',
 '0.15.276 · 2026-11-29 — Откат изменений 0.15.274–0.15.275 к исходной логике 0.15.273',
 '0.15.273 · 2026-11-29 — Логин FB: автоматический возврат кнопкой Facebook и повторный вход при Invalid request (до 2 попыток)',
 '0.15.272 · 2026-11-28 — FARM FP: подтверждение реального экрана Step 1/5 перед таймаутом и продолжение Next/Skip/Done после Create Page',
 '0.15.271 · 2026-11-28 — исправлена сборка: счётчики FARM вынесены из Node-модуля в независимый модуль интерфейса',
 '0.15.270 · 2026-11-28 — FARM: раздельное копирование inote/rentry, очистка буфера 60 с, общий монитор потоков и тесты Rentry',
 '0.15.269 · 2026-11-28 — FARM: действие Rentry рядом с Inote; ссылки в Processing, отчётах, TSV и многопоточном режиме',
 '0.15.268 · 2026-11-28 — кнопка rentry рядом с inote: открывает rentry.co, вставляет 6 строк, жмёт Go и копирует ссылку',
 '0.15.267 · 2026-11-28 — FARM FP: все Next/Skip/Done до конца; успех только после Done и обновления страницы, без перехода после Create Page — Не создано',
 '0.15.266 · 2026-11-28 — FARM отчёт FP: подтверждённое создание отображается только как «Создано», независимо от Next/Skip/Done',
 '0.15.265 · 2026-11-28 — FARM FP: создание фиксируется после перехода, Next/Skip/Done продолжаются; таймер начинается после клика, отчёт сохраняет факт создания',
 '0.15.263 · 2026-11-27 — BM: ожидание основных элементов Ads Manager и ещё 5 секунд для I accept / Done до открытия формы',
 '0.15.262 · 2026-11-27 — FARM FP: 5 секунд на переход после Create Page, при неудаче отметка Не создано и автоматический переход к следующему действию',
 '0.15.261 · 2026-11-27 — BM: ожидание полной загрузки Ads Manager и 3 секунд для окна I accept / Done до открытия формы',
 '0.15.260 · 2026-11-27 — единая таблица отчёта FARM по профилям и действиям, копирование TSV и ссылок inote',
 '0.15.259 · 2026-11-27 — FARM FP: после Create Page по-прежнему нажимаем Next / Skip / Done, без финальной проверки после Done',
 '0.15.258 · 2026-11-27 — FARM FP: после Create Page фиксируем смену экрана без проверки мастера Next / Done и независимо от интерфейса',
 '0.15.257 · 2026-11-27 — FARM FP: подтверждение успешного Create Page по переходу к настройке или готовой панели; после Done никаких дополнительных проверок',
 '0.15.256 · 2026-11-26 — FARM: выбор 1, 2, 3, 5 или 10 одновременных окон, обновлено ограничение процессов и распределение профилей',
 '0.15.255 · 2026-11-26 — раздельная проверка критичных и необязательных cookies по профилям, безопасное закрытие завершённых потоков с предупреждениями',
 '0.15.254 · 2026-11-26 — безопасный аварийный выход из окна с ошибкой передачи cookies; подробная диагностика',
 '0.15.253 · 2026-11-26 — автозакрытие после конца очереди даже с пропусками; общий отчёт inote и Чек БМ только последнего запуска FARM',
 '0.15.252 · 2026-11-25 — подтверждённое сохранение при ручном закрытии FARM, снимки cookies и восстановление сессий после сбоев',
 '0.15.251 · 2026-11-25 — ссылки inote всех потоков перенесены в левую панель FARM, в Processing профиля — только его ссылки',
 '0.15.250 · 2026-11-25 — повтор текущего FARM-действия в одном и нескольких окнах, с проверкой рисков дублей FP/BM/Photo/2FA/Inote',
 '0.15.249 · 2026-11-25 — inote: немедленное сохранение ссылок по профилям, зашифрованный checkpoint, общий Processing всех окон FARM и восстановление старых результатов',
 '0.15.248 · 2026-11-25 — автозакрытие завершённых окон FARM после экспорта; индикация сохранения и таймауты зависшей записи',
 '0.15.247 · 2026-11-24 — исправлено распознавание Outlook в строках с двоеточиями',
 '0.15.246 · 2026-11-24 — импорт Facebook через двоеточия, ключ Base32 и cookies в Base64',
 '0.15.245 · 2026-11-24 — аварийное сохранение секретов 2FA по профилям, Processing с копированием, безопасная синхронизация HttpOnly cookies',
 '0.15.244 · 2026-11-24 — история FARM и резервная почта Outlook сохраняются по профилям и возвращаются из дочерних окон',
 '0.15.242 · 2026-11-24 — независимые экземпляры FARM: 2–3 окна, монитор, защищённая синхронизация профилей',
 '0.15.149 · 2026-10-30 — BM: подтверждение по настройкам портфолио и закрытие подсказки Done',
 '0.15.148 · 2026-10-30 — FP: новая форма Search category / Personal blog / Create a Page',
 '0.15.147 · 2026-10-29 — ошибки входа с именами профилей в журналах СЕТАП и FARM',
 '0.15.146 · 2026-10-29 — очередь FARM: GEO, Pro, FP, BM и пропуск профиля',
 '0.15.145 · 2026-10-29 — Create BM: необязательные окна I accept и Done',
 '0.15.144 · 2026-10-29 — единая кнопка создания одного или нескольких профилей',
 '0.15.143 · 2026-10-29 — компактная форма создания профилей',
 '0.15.142 · 2026-10-29 — мобильный вид без ранней отладочной эмуляции; безопасный запуск',
 '0.15.141 · 2026-10-29 — мобильный вид при одиночном и массовом создании профилей',
 '0.15.140 · 2026-10-28 — поле гео снова принимает буквы',
 '0.15.139 · 2026-10-28 — поле гео принимает буквы: страница убирается, пока открыта форма',
 '0.15.138 · 2026-10-28 — попытка вернуть ввод гео',
 '0.15.137 · 2026-10-27 — маски: user-agent без Electron, версия Chrome как у сборки',
 '0.15.137 · 2026-10-27 — маски: user-agent без Electron, версия Chrome как у сборки',
 '0.15.135 · 2026-10-26 — Create BM: создание бизнес-портфолио',
 '0.15.135 · 2026-10-26 — Pro: расширен поиск кнопки ⋯ профиля; основа 0.15.120',
 '0.15.108 · 2026-10-22 — inote: шесть строк с подписями TOKEN, USER-AGENT, COOKIES',
 '0.15.107 · 2026-10-22 — inote без подписей, исправлено',
 '0.15.106 · 2026-10-22 — inote: ссылка берётся из редиректа',
 '0.15.105 · 2026-10-22 — кнопка inote: токен, UA и cookies на отдельных строках',
 '0.15.99: имя прокси рядом со статусом подключения; автоматическая прокрутка журнала сетапа к последнему действию.',
 '0.15.98: массовое удаление выбранных профилей с одним подтверждением; компактные кнопки карандаша и корзины.',
 '0.15.97: масштаб страницы зависит от ширины и режима; высота панели больше не меняет масштаб Facebook.',
 '0.15.96: фиксированная высота инструментов, прокрутка внутри колонок, выровненные заголовки и значки вкладок с крестиком.',
 '0.15.95: сворачиваемые инструменты; масштаб и счётчик слева; имя профиля рядом с 2FA; компактные кнопки закрытия вкладок.',
 '0.15.94: ссылки, имя Facebook и GEO всегда в трёх соседних колонках; компактные поля, без внутренней прокрутки блока.',
 '0.15.93: режим +30% увеличивает весь интерфейс и страницы профилей; переносы элементов и пересчёт границ встроенной страницы.',
 '0.15.94 · 2026-10-19 — общий масштаб страниц: обычный и крупнее на 30%',
 '0.15.91 · 2026-10-19 — списки выбора сетапа под своими группами и поиск',
 '0.15.90 · 2026-10-19 — компактная верхняя панель, больше места данным аккаунта',
 '0.15.89 · 2026-10-19 — чтение имени по присланной структуре span/role=button',
 '0.15.88 · 2026-10-18 — чтение заголовка профиля вне main и при загрузке обложки',
 '0.15.87 · 2026-10-18 — исправлено чтение Chats вместо имени главного',
 '0.15.86 · 2026-10-17 — заполнение резервной почты на экране Add an email address',
 '0.15.85 · 2026-10-17 — вход Outlook и заполнение почты из строки аккаунта',
 '0.15.84 · 2026-10-17 — убраны повторные запросы буфера обмена',
 '0.15.83 · 2026-10-15 — дружба и назначения админов между главными',
 '0.15.82 · 2026-10-15 — компактные элементы выбора и сброс выбора сетапа',
 '0.15.81 · 2026-10-15 — удалена поддержка расширений, основа 0.15.79',
 '0.15.75 · 2026-10-13 — точный выбор кнопок правил, проверка доставки клика и повтор при зависшем окне',
 '0.15.74 · 2026-10-13 — I accept → Done, повторное чтение имени, выбор перекрывающего меню Admin',
 '0.15.73 · 2026-10-13 — Person Added без ARIA, проверяемый клик поля и клавиатурный ввод имени',
 '0.15.72 · 2026-10-13 — выбор Admin в старом меню, клик поля после ввода и Close после назначения',
 '0.15.71 · 2026-10-13 — одиночные клики Ads Manager, ожидание поля и проверка результата шагов',
 '0.15.70 · 2026-10-13 — Add people жмётся по роли кнопки, следующее окно ищется после клика',
 '0.15.69 · 2026-10-13 — после клика проверяется открытое окно',
 '0.15.68 · 2026-10-13 — клик по тексту Add people'
];
// Worker processes deliberately have their own Chromium userData directory.
// Never open the same persistent partition from two Electron processes.
const workerArg=process.argv.find(arg=>arg.startsWith('--fbw-farm-worker='));
const farmWorkerBootstrapPath=workerArg?workerArg.slice('--fbw-farm-worker='.length):'';
const farmWorkerBootstrap: null | {id:number;root:string;runId:string;photoRoot?:string;plan:{ids:string[];actions:string[];country:string;cityGroups:number;countryGroups:number}}=farmWorkerBootstrapPath?JSON.parse(readFileSync(farmWorkerBootstrapPath,'utf8')):null;
if(farmWorkerBootstrap){
 if(!/^\d+$/.test(String(farmWorkerBootstrap.id))||!/^[a-f0-9-]{36}$/.test(farmWorkerBootstrap.runId)||!farmWorkerBootstrapPath.startsWith(farmWorkerBootstrap.root+''))throw Error('Недопустимые параметры потока FARM.');
 app.setPath('userData',farmWorkerBootstrap.root);
}
const mainDataDirectory=app.getPath('userData');
// Encrypted per-profile Processing archive. The coordinator and each worker
// have their own file because their userData folders are independent.
const farmHistoryPath=join(mainDataDirectory,'farm-profile-history.bin');
// Encrypted metadata of the latest launch, never a cumulative all-time list.
const farmLastRunPath=join(mainDataDirectory,'farm-last-run.bin');
let farmLastRun:any=null;
function saveFarmLastRun(){
 if(farmWorkerBootstrap||!farmLastRun)return;
 if(!safeStorage.isEncryptionAvailable())throw Error('Нельзя сохранить результаты последнего FARM без Keychain.');
 const encrypted=safeStorage.encryptString(JSON.stringify(farmLastRun));
 writeFileSync(farmLastRunPath+'.new',encrypted,{mode:0o600});renameSync(farmLastRunPath+'.new',farmLastRunPath);
}
function loadFarmLastRun(){
 if(farmWorkerBootstrap)return;
 if(!existsSync(farmLastRunPath)){restoreLastFarmRunFromArchive();return;}
 try{const saved=JSON.parse(safeStorage.decryptString(readFileSync(farmLastRunPath)));
  farmLastRun=createFarmRun(saved.runId,saved.profileIds,saved.actions,saved.mode,saved.startedAt);
  farmLastRun=mergeFarmBmResults(farmLastRun,saved.bmResults||[]);
  farmLastRun=mergeFarmActionResults(farmLastRun,saved.actionResults||[]);
 }catch(error){console.warn('Не удалось прочитать последний запуск FARM:',error instanceof Error?error.message:'ошибка');}
}
// Migration from 0.15.252: recover ONLY the most recently launched group.
// Older run history stays in profile data and must not inflate this counter.
function restoreLastFarmRunFromArchive(){
 const root=join(mainDataDirectory,'farm-runs');if(!existsSync(root))return;
 try{
  const folders=readdirSync(root).filter(id=>/^[a-f0-9-]{36}$/.test(id))
   .map(id=>({id,dir:join(root,id),at:statSync(join(root,id)).birthtimeMs||statSync(join(root,id)).mtimeMs}))
   .sort((a,b)=>b.at-a.at);
  for(const folder of folders){
   const boots=readdirSync(folder.dir).filter(n=>/^window-(?:[1-9]|10)$/.test(n)).map(n=>{
    try{return JSON.parse(readFileSync(join(folder.dir,n,'bootstrap.json'),'utf8'));}catch{return null;}
   }).filter(Boolean);
   if(!boots.length||boots.some(b=>b.runId!==folder.id||!Array.isArray(b.plan?.ids)))continue;
   const ids=[...new Set(boots.flatMap(b=>b.plan.ids))];
   const actions=boots[0].plan.actions||[];
   farmLastRun=createFarmRun(folder.id,ids,actions,'workers',folder.at);
   // Completed BM results are stored encrypted in each child result, not
   // in plaintext status files. Read them only if available.
   for(const name of readdirSync(folder.dir).filter(n=>/^window-(?:[1-9]|10)$/.test(n))){
    const file=join(folder.dir,name,'result.bin');if(!existsSync(file))continue;
    try{const result=JSON.parse(safeStorage.decryptString(readFileSync(file)));
     if(result.runId===folder.id){farmLastRun=mergeFarmBmResults(farmLastRun,result.farmResults||[]);farmLastRun=mergeFarmActionResults(farmLastRun,result.farmActionResults||[]);}
    }catch{}
   }
   saveFarmLastRun();break;
  }
 }catch(error){console.warn('Не удалось определить предыдущий запуск FARM:',error instanceof Error?error.message:'ошибка');}
}
function startFarmLastRun(runId:string,ids:string[],actions:string[],mode:'single'|'workers'){
 if(farmWorkerBootstrap)return;
 farmLastRun=mergeFarmActionResults(createFarmRun(runId,ids,actions,mode),ids.flatMap(profileId=>actions.map(kind=>({profileId,kind,status:'pending',message:'Ожидает запуска',updatedAt:Date.now()}))));saveFarmLastRun();
}
function keepFarmActionResults(runId:string,rows:any[]){
 if(!farmLastRun||farmLastRun.runId!==runId)return;
 const previous=JSON.stringify(farmLastRun.actionResults);
 farmLastRun=mergeFarmActionResults(farmLastRun,rows);
 if(JSON.stringify(farmLastRun.actionResults)!==previous)saveFarmLastRun();
}
function keepFarmBmResults(runId:string,rows:any[]){
 if(!farmLastRun||farmLastRun.runId!==runId||!farmLastRun.actions.includes('bmcheck'))return;
 const previous=JSON.stringify(farmLastRun.bmResults);
 farmLastRun=mergeFarmBmResults(farmLastRun,rows);
 if(JSON.stringify(farmLastRun.bmResults)!==previous)saveFarmLastRun();
}
// Non-secret sync timestamps prevent an old crashed worker from overwriting
// authentication imported by a more recent FARM run.
const farmCookieLedgerFile=join(mainDataDirectory,'farm-cookie-ledger.json');
const farmCookieSyncedAt=new Map<string,number>();
let farmCookieLedgerWritable=true;
function loadFarmCookieLedger(){
 if(!existsSync(farmCookieLedgerFile))return;
 try{
  const saved=JSON.parse(readFileSync(farmCookieLedgerFile,'utf8'));
  if(saved?.version!==1||!saved.profiles||typeof saved.profiles!=='object'||Array.isArray(saved.profiles))throw Error('Invalid cookie ledger');
  for(const [id,value] of Object.entries(saved.profiles))if(/^[a-f0-9-]{36}$/.test(id)&&typeof value==='number'&&Number.isFinite(value)&&value>0)farmCookieSyncedAt.set(id,value);
 }catch{farmCookieLedgerWritable=false;console.warn('Сведения о предыдущей синхронизации cookies повреждены; автоматическое восстановление старых снимков отключено.');}
}
function rememberFarmCookieSync(id:string,updatedAt:number){
 if(!farmCookieLedgerWritable)throw Error('Невозможно обновить журнал синхронизации cookies.');
 if(!Number.isFinite(updatedAt)||updatedAt<=0)return;
 if((farmCookieSyncedAt.get(id)||0)>=updatedAt)return;
 farmCookieSyncedAt.set(id,updatedAt);
 safeFileWrite(farmCookieLedgerFile,{version:1,profiles:Object.fromEntries(farmCookieSyncedAt)});
}

const farmHistories=new Map<string,ReturnType<typeof normalizeFarmHistory>>();
let farmHistoryReadOnly=false;
function loadFarmHistories(){
 if(!existsSync(farmHistoryPath))return;
 try{
  if(!safeStorage.isEncryptionAvailable())throw Error('Keychain недоступен.');
  const saved=JSON.parse(safeStorage.decryptString(readFileSync(farmHistoryPath)));
  if(saved?.version!==1||!saved.profiles||typeof saved.profiles!=='object'||Array.isArray(saved.profiles))throw Error('Некорректный формат истории FARM.');
  for(const [id,value] of Object.entries(saved.profiles))if(config.profiles.some(p=>p.id===id))farmHistories.set(id,normalizeFarmHistory(value));
 }catch(error){
  // Never overwrite an archive that cannot be decrypted/recovered.
  farmHistoryReadOnly=true;console.warn('История FARM оставлена без изменений:',error instanceof Error?error.message:'ошибка чтения');
 }
}
function saveFarmHistories(){
 if(farmHistoryReadOnly)throw Error('Архив FARM нельзя прочитать: существующий файл сохранён, данные не будут перезаписаны.');
 if(!safeStorage.isEncryptionAvailable())throw Error('Невозможно сохранить историю FARM без защищённого хранилища macOS.');
 const profiles=Object.fromEntries([...farmHistories.entries()].filter(([id])=>config.profiles.some(p=>p.id===id)));
 const encrypted=safeStorage.encryptString(JSON.stringify({version:1,profiles}));
 const temp=farmHistoryPath+'.new';writeFileSync(temp,encrypted,{mode:0o600});renameSync(temp,farmHistoryPath);
}
function addFarmHistory(profileId:string,newValue:any){
 if(!config.profiles.some(p=>p.id===profileId))return;
 const old=farmHistories.get(profileId);
 const updated=mergeFarmHistory(old,newValue);
 farmHistories.set(profileId,updated);
 saveFarmHistories();
}
// A worker checkpoints 2FA secrets immediately, before it touches Meta's
// verification form. The encrypted blob can be recovered even if cookie import,
// worker export or a later automation step fails. No plaintext secret is logged.
const farmTwoFaCheckpointFile=farmWorkerBootstrap?join(farmWorkerBootstrap.root,'twofa-checkpoint.bin'):'';
function writeFarmTwoFaCheckpoint(){
 if(!farmWorkerBootstrap)return;
 const secrets=config.profiles.filter(p=>farmWorkerBootstrap.plan.ids.includes(p.id)&&p.twoFactorSecretEncrypted)
  .map(p=>({profileId:p.id,encrypted:p.twoFactorSecretEncrypted,updatedAt:p.twoFactorSecretStoredAt||0}));
 if(!secrets.length)return;
 const data=safeStorage.encryptString(JSON.stringify({version:1,runId:farmWorkerBootstrap.runId,secrets}));
 const temp=farmTwoFaCheckpointFile+'.new';writeFileSync(temp,data,{mode:0o600});renameSync(temp,farmTwoFaCheckpointFile);
}
function processFarmTwoFaCheckpoint(root:string,runId:string,allowedIds:string[]){
 const file=join(root,'twofa-checkpoint.bin');
 if(!existsSync(file))return 0;
 if(!safeStorage.isEncryptionAvailable())throw Error('Keychain недоступен для восстановления 2FA.');
 const checkpoint=JSON.parse(safeStorage.decryptString(readFileSync(file)));
 const secrets=validateTwoFaCheckpoint(checkpoint,runId,allowedIds);
 let count=0;
 for(const entry of secrets){
  // Validate before assigning and re-encrypt for the coordinator's profile.
  const value=safeStorage.decryptString(Buffer.from(entry.encrypted,'base64'));
  const previous=twoFaStoredSecret(entry.profileId);
  const parent=config.profiles.find(p=>p.id===entry.profileId);
  // Never replay an old checkpoint over a newer locally stored key.
  if(parent?.twoFactorSecretEncrypted&&(parent.twoFactorSecretStoredAt||0)>=(entry.updatedAt||0)&&previous!==value)continue;
  twoFaStoreSecret(entry.profileId,value,runId,entry.updatedAt||undefined);
  if(previous!==value)count++;
 }
 return count;
}
// An inote URL gives access to a note containing tokens and cookies. Keep it
// ONLY in Keychain-encrypted history/checkpoints, never in plaintext IPC files.
const farmInoteCheckpointFile=farmWorkerBootstrap?join(farmWorkerBootstrap.root,'inote-checkpoint.bin'):'';
function recordFarmInote(profileId:string,url:string){
 const runId=farmWorkerBootstrap?.runId||(farmQueue.running()&&farmLastRun?.mode==='single'?farmLastRun.runId:'manual');
 const note=createFarmInoteLink(profileId,runId,url);
 if(!config.profiles.some(p=>p.id===profileId))throw Error('Профиль inote больше не существует.');
 let checkpointError:unknown=null;
 if(farmWorkerBootstrap){
  // Save a crash-safe checkpoint immediately after POST /inote completes,
  // before the queue can advance to any other action or begin cookie export.
  try{
   const notes=config.profiles.filter(p=>farmWorkerBootstrap.plan.ids.includes(p.id))
    .flatMap(p=>(farmHistories.get(p.id)?.inoteLinks||[]).filter(n=>n.runId===runId)
     .map(n=>({profileId:p.id,...n})));
   notes.push({profileId,...note});
   const normalized=validateFarmInoteCheckpoint({version:1,runId,notes},runId,farmWorkerBootstrap.plan.ids);
   const encrypted=safeStorage.encryptString(JSON.stringify({version:1,runId,notes:normalized}));
   const temp=farmInoteCheckpointFile+'.new';
   writeFileSync(temp,encrypted,{mode:0o600});renameSync(temp,farmInoteCheckpointFile);
  }catch(error){checkpointError=error;}
 }
 // Also persists for ordinary (one-window) FARM and manual inote.
 addFarmHistory(profileId,{inoteLinks:[note]});
 if(checkpointError)console.warn('Аварийная копия ссылки inote не записана; ссылка сохранена в истории профиля.');
 emit();
}
function processFarmInoteCheckpoint(root:string,runId:string,allowedIds:string[]){
 const file=join(root,'inote-checkpoint.bin');if(!existsSync(file))return 0;
 if(!safeStorage.isEncryptionAvailable())throw Error('Keychain недоступен для восстановления inote.');
 const checkpoint=JSON.parse(safeStorage.decryptString(readFileSync(file)));
 const links=validateFarmInoteCheckpoint(checkpoint,runId,allowedIds);
 const batch=new Map<string,ReturnType<typeof normalizeFarmHistory>>();
 let count=0;
 for(const item of links){
  if(!config.profiles.some(p=>p.id===item.profileId))continue;
  const current=batch.get(item.profileId)||farmHistories.get(item.profileId);
  if(!normalizeFarmHistory(current).inoteLinks.some(n=>n.id===item.id))count++;
  batch.set(item.profileId,mergeFarmHistory(current,{inoteLinks:[item]}));
 }
 for(const [id,value] of batch)farmHistories.set(id,value);
 if(count)saveFarmHistories();
 return count;
}
// 0.15.248 exported inote URLs in farmResults but did not preserve them in
// per-profile history. Rebuild these links from previous encrypted results,
// even when an older window has already been marked as merged.json.
function recoverLegacyFarmInoteResults(){
 const root=join(mainDataDirectory,'farm-runs');if(!existsSync(root))return 0;
 let recovered=0;
 for(const runId of readdirSync(root).filter(name=>/^[a-f0-9-]{36}$/.test(name))){
  for(const name of readdirSync(join(root,runId)).filter(name=>/^window-(?:[1-9]|10)$/.test(name))){
   const dir=join(root,runId,name),resultPath=join(dir,'result.bin');
   if(!existsSync(resultPath)||existsSync(join(dir,'inote-recovered.json')))continue;
   try{
    const data=JSON.parse(safeStorage.decryptString(readFileSync(resultPath)));
    if(data?.runId!==runId||!Array.isArray(data.profiles)||!Array.isArray(data.farmResults))continue;
    const ids=new Set(data.profiles.map((p:any)=>p.profileId));
    const batch=new Map<string,ReturnType<typeof normalizeFarmHistory>>();
    for(const row of data.farmResults){
     if(!ids.has(row.profileId)||!config.profiles.some(p=>p.id===row.profileId)||!validInoteUrl(row.noteUrl))continue;
     const note=createFarmInoteLink(row.profileId,runId,row.noteUrl,statSync(resultPath).mtimeMs);
     const previous=batch.get(row.profileId)||farmHistories.get(row.profileId);
     if(!normalizeFarmHistory(previous).inoteLinks.some(n=>n.id===note.id))recovered++;
     batch.set(row.profileId,mergeFarmHistory(previous,{inoteLinks:[note]}));
    }
    for(const [id,value] of batch)farmHistories.set(id,value);
    if(batch.size)saveFarmHistories();
    safeFileWrite(join(dir,'inote-recovered.json'),{version:1,runId});
   }catch(error){console.warn('Не удалось восстановить inote из предыдущего потока:',error instanceof Error?error.message:'ошибка');}
  }
 }
 return recovered;
}
function recoverFarmInoteCheckpoints(){
 const root=join(mainDataDirectory,'farm-runs');if(!existsSync(root))return 0;
 let count=0;
 for(const runId of readdirSync(root).filter(name=>/^[a-f0-9-]{36}$/.test(name))){
  for(const name of readdirSync(join(root,runId)).filter(name=>/^window-(?:[1-9]|10)$/.test(name))){
   const dir=join(root,runId,name);
   if(!existsSync(join(dir,'inote-checkpoint.bin')))continue;
   try{
    const boot=JSON.parse(readFileSync(join(dir,'bootstrap.json'),'utf8'));
    if(boot.runId===runId&&Array.isArray(boot.plan?.ids))count+=processFarmInoteCheckpoint(dir,runId,boot.plan.ids);
   }catch(error){console.warn('Не удалось восстановить inote из потока:',error instanceof Error?error.message:'ошибка');}
  }
 }
 return count;
}
function recoverFarmTwoFaCheckpoints(){
 const root=join(mainDataDirectory,'farm-runs');if(!existsSync(root))return 0;
 let count=0;
 for(const runId of readdirSync(root).filter(name=>/^[a-f0-9-]{36}$/.test(name))){
  for(const windowName of readdirSync(join(root,runId)).filter(name=>/^window-(?:[1-9]|10)$/.test(name))){
   const dir=join(root,runId,windowName);if(!existsSync(join(dir,'twofa-checkpoint.bin')))continue;
   try{const boot=JSON.parse(readFileSync(join(dir,'bootstrap.json'),'utf8'));
    if(boot.runId!==runId||!Array.isArray(boot.plan?.ids))continue;
    count+=processFarmTwoFaCheckpoint(dir,runId,boot.plan.ids);
   }catch(error){console.warn('Не удалось восстановить ключ 2FA из потока '+windowName+':',error instanceof Error?error.message:'ошибка');}
  }
 }
 return count;
}
function keepOutlookRecoveryEmail(profileId:string,email:string){
 const valid=validRecoveryEmail(email);
 if(!valid)throw Error('Некорректный адрес резервной почты.');
 addFarmHistory(profileId,{recoveryEmail:valid});
}

type WorkerInfo={id:number;root:string;pid:number|null;process:ChildProcess|null;syncPending?:Promise<void>;syncedToken?:string;profileIds:string[];names:string[];status:string;profileId?:string|null;kind?:string|null;index:number;total:number;paused:boolean;blocked:boolean;needsHelp?:boolean;message:string;log:string[];error?:string;sequence:number;finished:boolean;syncWarnings?:string[];twoFaCheckpointMtime?:number;inoteCheckpointMtime?:number};
let farmWorkerGroup:{runId:string;active:boolean;workers:WorkerInfo[];timer?:NodeJS.Timeout;originalActive:string|null}|null=null;
let farmWorkerControlTimer:NodeJS.Timeout|null=null;
let farmCookieJournal:FarmCookieJournal|null=null;
let farmWorkerLastStatus='',farmWorkerLastWrite=0;
let workerStarted=false,workerExporting=false,workerCloseReady=false,workerFatalError='';
let workerReviewFlag=false;
const farmWorkerStatusFile=farmWorkerBootstrap?join(farmWorkerBootstrap.root,'status.json'):'';
const farmWorkerCommandsFolder=farmWorkerBootstrap?join(farmWorkerBootstrap.root,'commands'):'';
let workTime:WorkTime|null=null;
function timeSnapshot(){
 const q=farmQueue.snapshot(),workers=workerDisplayState().workers.filter(w=>w.alive&&!w.paused&&!w.blocked&&!w.needsHelp),setup=setupRunner.snapshot();
 const running=!!(q.running&&!q.paused&&!q.blocked||workers.some(w=>w.status==='running')||setup.running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running());
 return {running,signature:JSON.stringify([q.index,q.active,q.actionResults,workers.map(w=>[w.id,w.index,w.kind,w.status,w.message]),setup])};
}
app.on('web-contents-created',(_event,wc)=>{
 wc.on('before-input-event',(_e,input)=>{if(input.type==='keyDown'&&!input.isAutoRepeat&&wc.isFocused())workTime?.input();});
 wc.on('before-mouse-event',(_e,input)=>{if((input.type==='mouseDown'||input.type==='mouseWheel')&&wc.isFocused())workTime?.input();});
});
function workerDisplayState(){
 return {running:!!farmWorkerGroup?.active,workers:(farmWorkerGroup?.workers||[]).map(w=>({id:w.id,alive:!w.finished,hasReport:existsSync(join(w.root,'result.bin')),status:w.status,profileId:w.profileId||null,profileName:w.names[w.profileIds.indexOf(w.profileId||'')]||'',kind:w.kind||null,index:w.index,total:w.total,paused:w.paused,blocked:w.blocked,needsHelp:!!w.needsHelp,message:w.message,error:w.error||'',syncWarningCount:w.syncWarnings?.length||0,log:w.log.slice(-3)}))};
}
function farmCurrentAssistance(){
 const task=farmQueue.active?.task;
 const job=task?.kind==='outlook'?outlookJob:(task?.kind==='loginfb'||task?.kind==='loginfbmanualmobile')?fbLoginJob:task?.kind==='twofa'?twoFaJob:null;
 return farmHelpState(farmQueue.snapshot(),job&&job.profileId===task?.profileId?job:null);
}
let workerStopSequence=0;
function workerWriteStatus(status?:string,error?:string){
 if(!farmWorkerBootstrap||!config)return;
 const snapshot=farmQueue.snapshot();
 // Preserve the warning in the completed worker's status and report. A fully
 // exhausted queue can be exported and closed despite earlier skipped steps.
 if(!snapshot.running&&snapshot.total>0&&snapshot.index>=snapshot.total)workerReviewFlag=farmWorkerNeedsReview(snapshot);
 const current=publicWorkerStatus({farmQueue:snapshot,assistance:farmCurrentAssistance()});
 if(workerReviewFlag&&current.status==='completed')current.message='Очередь завершена с пропусками. Сохраняем отчёт и закрываем окно…';
 const effectiveStatus=status||(workerExporting?'saving':workerFatalError?'error':!workerStarted?'booting':current.status);
 if(effectiveStatus==='saving'){
  current.message='Сохраняем и переносим профили, cookies и Processing в основную программу перед закрытием окна…';
  if(win&&!win.isDestroyed())win.setTitle('FB Workspace · Поток '+farmWorkerBootstrap.id+' — сохранение…');
 }else if(effectiveStatus==='error'&&workerFatalError&&win&&!win.isDestroyed()){
  win.setTitle('FB Workspace · Поток '+farmWorkerBootstrap.id+' — ошибка сохранения');
 }
 const now=Date.now();
 const stopConfirmed=workerStopSequence&&!snapshot.running&&!farmQueue.inFlight?workerStopSequence:0;
 const payload={...current,stopConfirmed,status:effectiveStatus,error:error||workerFatalError,pid:process.pid,updatedAt:now};
 const json=JSON.stringify({...payload,updatedAt:0});
 if(!status&&(now-farmWorkerLastWrite<250||(json===farmWorkerLastStatus&&now-farmWorkerLastWrite<1500)))return;
 farmWorkerLastStatus=json;farmWorkerLastWrite=now;
 try{safeFileWrite(farmWorkerStatusFile,payload);}catch{}
}
function farmWorkerSend(worker:WorkerInfo,action:string){
 if(!worker.process||worker.finished)throw Error('Окно потока уже закрыто.');
 enqueueWorkerCommand(join(worker.root,'commands'),++worker.sequence,action);
 return worker.sequence;
}
// A closing worker does not exit until the main process has accepted its
// encrypted result. Import while the child is still alive so failed cookies
// can be retried without losing its authenticated Chromium session.
function synchronizeClosingFarmWorker(worker:WorkerInfo,runId:string){
 if(worker.finished||worker.syncPending)return;
 const ready=pendingFarmExport(worker.root,runId);
 if(!ready||ready.token===worker.syncedToken)return;
 // The atomic result must exist before a handoff can begin.
 if(!existsSync(join(worker.root,'result.bin')))return;
 worker.syncPending=(async()=>{
  try{
   const sync=await mergeCompletedFarmWorker(worker,runId);
   worker.syncedToken=ready.token;
   worker.syncWarnings=sync.warnings;
   if(sync.criticalErrors.length){
    worker.status='error';worker.needsHelp=true;
    worker.error='Не перенесены авторизационные данные: '+sync.criticalErrors.slice(0,2).join('; ');
    worker.message='Не закрывай окно: исправь проблему и повтори закрытие для повторной синхронизации.';
    acknowledgeFarmExport(worker.root,runId,ready.token,false,worker.error);
   }else{
    // Only acknowledge success AFTER all cookies and history were merged.
    acknowledgeFarmExport(worker.root,runId,ready.token,true);
    worker.status='saving';worker.message=sync.warnings.length?'Авторизационные cookies переданы. Есть '+sync.warnings.length+' некритичных замечаний в отчёте; закрываем окно…':'Данные перенесены в основную программу. Закрываем окно…';
    worker.error='';worker.needsHelp=false;
   }
  }catch(error){
   worker.syncedToken=ready.token;
   worker.status='error';worker.needsHelp=true;
   worker.error=error instanceof Error?error.message:'Не удалось перенести данные потока.';
   worker.message='Импорт не подтверждён. Окно сохранено для повторной попытки закрытия.';
   try{acknowledgeFarmExport(worker.root,runId,ready.token,false,worker.error);}catch{}
  }
 })().finally(()=>{worker.syncPending=undefined;emit();});
}
function refreshFarmWorkerStatuses(){
 const group=farmWorkerGroup;if(!group)return;
 let changed=false;
 for(const worker of group.workers){
  if(worker.finished)continue;
  // Import newly created inote links while a worker is still open. A crash
  // after note creation must not discard the link when result.bin is missing.
  const inoteCheckpoint=join(worker.root,'inote-checkpoint.bin');
  try{if(existsSync(inoteCheckpoint)){
   const stamp=statSync(inoteCheckpoint).mtimeMs;
   if(stamp!==worker.inoteCheckpointMtime){
    processFarmInoteCheckpoint(worker.root,group.runId,worker.profileIds);
    worker.inoteCheckpointMtime=stamp;changed=true;
   }
  }}catch(error){console.warn('Ссылки inote потока не синхронизированы:',error instanceof Error?error.message:'ошибка');}
  // Import 2FA credentials while a window is STILL running, not only on exit.
  const checkpoint=join(worker.root,'twofa-checkpoint.bin');
  try{if(existsSync(checkpoint)){
   const stamp=statSync(checkpoint).mtimeMs;
   if(stamp!==worker.twoFaCheckpointMtime){
    processFarmTwoFaCheckpoint(worker.root,group.runId,worker.profileIds);
    worker.twoFaCheckpointMtime=stamp;changed=true;
   }
  }}catch(error){console.warn('Секрет 2FA потока не синхронизирован:',error instanceof Error?error.message:'ошибка');}
  synchronizeClosingFarmWorker(worker,group.runId);
  const st=readWorkerState(join(worker.root,'status.json'));if(!st)continue;
  const wasAttention=worker.status==='error'||(worker.status==='waiting'&&(worker.needsHelp||worker.blocked||worker.message.includes('Очередь завершена')));
  for(const key of ['status','profileId','kind','paused','blocked','needsHelp','index','total','message'] as const){
   if((worker as any)[key]!==st[key]){(worker as any)[key]=st[key];changed=true;}
  }
  const requiresAttention=worker.status==='error'||(worker.status==='waiting'&&(worker.needsHelp||worker.blocked||worker.message.includes('Очередь завершена')));
  if(!wasAttention&&requiresAttention&&Notification.isSupported()){
   const name=worker.names[worker.profileIds.indexOf(worker.profileId||'')]||'профиль';
   try{new Notification({title:'FARM · Поток '+worker.id+' — нужна помощь',body:name+' · '+(worker.message||'Проверь выполнение').slice(0,120)}).show();}catch{}
  }
  if(JSON.stringify(worker.log)!==JSON.stringify(st.log||[])){worker.log=(st.log||[]);changed=true;}
  if(st.error&&st.error!==worker.error){worker.error=st.error;changed=true;}
 }
 const wasActive=group.active;
 group.active=group.workers.some(w=>!w.finished);
 if(wasActive&&!group.active){
  if(group.timer){clearInterval(group.timer);group.timer=undefined;}
  if(!config.active&&group.originalActive)try{switchTo(group.originalActive);}catch{}
 }
 if(changed||wasActive!==group.active)emit();
}
async function exportFarmWorkerData(completed=true){
 if(!farmWorkerBootstrap||workerExporting)return;
 workerExporting=true;if(!completed)farmQueue.stop();
 // A user-initiated close may retry an earlier failed export.
 if(!completed)workerFatalError='';
 workerWriteStatus('saving');
 try{
  if(!safeStorage.isEncryptionAvailable())throw Error('Системное шифрование недоступно.');
  // Save cookies BEFORE the potentially lengthy full export. A forced quit
  // leaves each completed login in its own encrypted checkpoint.
  await farmCookieJournal?.flushAll();
  // Capture the very last manually opened tab and edited profile fields before
  // exporting: a scheduled configuration write may still be pending.
  configSnapshot();
  configWriter.flush(false);
  const output:{profileId:string;cookies:any[];profile:Profile}[]=[];
  for(const profile of config.profiles){
   const ses=session.fromPartition('persist:profile-'+profile.id,{cache:false});
   // A stalled Chromium/session flush must not leave an apparently finished
   // worker window silently open forever. Never close without a valid export.
   await withWorkerTimeout(sessionKeeper.flush(profile.id),30000,'Сессия профиля');
   await withWorkerTimeout(ses.flushStorageData(),30000,'Хранилище браузера');
   await withWorkerTimeout(ses.cookies.flushStore(),30000,'Cookies профиля');
   output.push({profileId:profile.id,cookies:await ses.cookies.get({}),profile});
  }
  const queue=farmQueue.snapshot();
  const profileHistory=output.map(entry=>{
   const id=entry.profileId;
   const steps=farmSnapshot(id,[['Photo',photoRunner],['Имя',{jobs:nameJobs,status:(id:string)=>nameStatus.get(id)}],['GEO',geoRunner],['Pro',proRunner],['FP',fpRunner],['BM',bmRunner],['Чек БМ',bmCheckRunner]])?.entries||[];
   return {profileId:id,history:mergeFarmHistory(farmHistories.get(id),collectFarmProcessing(id,farmWorkerBootstrap.runId,queue.log,steps))};
  });
  const data=safeStorage.encryptString(JSON.stringify({version:1,runId:farmWorkerBootstrap.runId,exportedAt:Date.now(),profiles:output,farmResults:queue.results,farmActionResults:queue.actionResults,farmLog:queue.log,profileHistory}));
  const resultFile=join(farmWorkerBootstrap.root,'result.bin');
  writeFileSync(resultFile+'.new',data,{mode:0o600});renameSync(resultFile+'.new',resultFile);
  // A manual window close is only complete once the coordinator confirms that
  // cookies, profile data and Processing were imported. Stay open on failure.
  const token=randomUUID();
  announceFarmExport(farmWorkerBootstrap.root,farmWorkerBootstrap.runId,token);
  workerWriteStatus('saving');
  const ack=await awaitFarmExportAcknowledgement(farmWorkerBootstrap.root,farmWorkerBootstrap.runId,token);
  if(!ack.ok)throw Error('Основная программа не подтвердила импорт: '+(ack.error||'проверь конкретную ошибку в мониторе FARM')+'. Данные потока сохранены на диске.');
  workerWriteStatus(completed?'completed':'stopped');
 }catch(error){
  workerFatalError=error instanceof Error?error.message:'Не удалось сохранить результат потока.';
  workerExporting=false;
  workerWriteStatus('error',workerFatalError);emit();return;
 }
 // Quit only after the encrypted result is durable. The worker has already
 // flushed its partitions; do not repeat those operations in before-quit.
 workerCloseReady=true;setTimeout(()=>app.quit(),400);
}
async function mergeCompletedFarmWorker(worker:WorkerInfo,runId:string){
 const path=join(worker.root,'result.bin');
 if(!existsSync(path))throw Error('Поток не сохранил файл результата; рабочая папка оставлена для восстановления.');
 if(!safeStorage.isEncryptionAvailable())throw Error('Недоступно системное шифрование.');
 const result=JSON.parse(safeStorage.decryptString(readFileSync(path)));
 if(result.version!==1||result.runId!==runId||!Array.isArray(result.profiles))throw Error('Некорректный результат потока.');
 const delivered=new Set();
 for(const entry of result.profiles){
  if(!worker.profileIds.includes(entry.profileId)||delivered.has(entry.profileId)||!Array.isArray(entry.cookies))throw Error('Неверный список профилей в результате.');
  delivered.add(entry.profileId);
 }
 if(delivered.size!==worker.profileIds.length)throw Error('В результате отсутствуют профили.');
 // The secret and Processing MUST be durable before cookie synchronization.
 // A browser can reject an HttpOnly overwrite even after 2FA was enabled.
 for(const entry of result.profiles){
  const parentProfile=config.profiles.find(p=>p.id===entry.profileId);
  if(!parentProfile||!entry.profile)continue;
  for(const key of ['name','geo','lastFanPageName','accountData','note','group','gender','color','proxy','fingerprint'] as const){
   if(Object.prototype.hasOwnProperty.call(entry.profile,key)) (parentProfile as any)[key]=(entry.profile as any)[key];
  }
  if(entry.profile.twoFactorSecretEncrypted){
   const secret=safeStorage.decryptString(Buffer.from(entry.profile.twoFactorSecretEncrypted,'base64'));
   twoFaStoreSecret(entry.profileId,secret,runId,entry.profile.twoFactorSecretStoredAt||statSync(path).mtimeMs);
  }
  if(Array.isArray(entry.profile.tabs)){
   tabs.set(entry.profileId,entry.profile.tabs);
   selectedTabs.set(entry.profileId,entry.profile.selectedTab||entry.profile.tabs[0]?.id);
  }
 }
 // Independent checkpoint also covers a worker whose result exported before
 // a final secret change. Replaying it never duplicates the Processing marker.
 processFarmTwoFaCheckpoint(worker.root,runId,worker.profileIds);
 processFarmInoteCheckpoint(worker.root,runId,worker.profileIds);
 // Exported queue results also contain the inote link. Import these even if
 // a worker couldn't write its early checkpoint (backward compatible).
 const inoteBatch=new Map<string,ReturnType<typeof normalizeFarmHistory>>();
 for(const row of Array.isArray(result.farmResults)?result.farmResults:[]){
  if(!delivered.has(row?.profileId)||!validInoteUrl(row?.noteUrl))continue;
  const note=createFarmInoteLink(row.profileId,runId,row.noteUrl,statSync(path).mtimeMs);
  const current=inoteBatch.get(row.profileId)||farmHistories.get(row.profileId);
  inoteBatch.set(row.profileId,mergeFarmHistory(current,{inoteLinks:[note]}));
 }
 for(const [id,value] of inoteBatch)farmHistories.set(id,value);
 if(inoteBatch.size)saveFarmHistories();
 try{keepFarmActionResults(runId,Array.isArray(result.farmActionResults)?result.farmActionResults:[]);}catch(error){console.warn('Не удалось обновить общий отчёт FARM:',error instanceof Error?error.message:'ошибка');}
 try{keepFarmBmResults(runId,Array.isArray(result.farmResults)?result.farmResults:[]);}catch(error){console.warn('Не удалось обновить общий Чек БМ:',error instanceof Error?error.message:'ошибка');}
 // The history is part of the same encrypted worker result, so recovery after
 // a coordinator crash can replay it safely (entry IDs are de-duplicated).
 if(Array.isArray(result.profileHistory)){
  // Validate the entire batch first, then commit one encrypted archive. This
  // avoids repeated encryption of histories for hundreds of profiles.
  const batch=new Map<string,ReturnType<typeof normalizeFarmHistory>>();
  for(const record of result.profileHistory){
   if(!record||!delivered.has(record.profileId)||!record.history||typeof record.history!=='object')throw Error('Некорректная история профиля в результате потока.');
   const previous=batch.get(record.profileId)||farmHistories.get(record.profileId);
   batch.set(record.profileId,mergeFarmHistory(previous,record.history));
  }
  for(const [id,value] of batch)farmHistories.set(id,value);
  if(batch.size)saveFarmHistories();
 }
 save();
 // Cookies come last, after the profile and history are already durable.
 // Replace changed HttpOnly entries with rollback instead of silently keeping
 // the original (pre-login) cookie. Never report a partial sync as success.
 const criticalErrors:string[]=[],warnings:string[]=[];
 const profileReports:{profileId:string;profileName:string;criticalErrors:string[];warnings:string[]}[]=[];
 for(const entry of result.profiles){
  const ses=session.fromPartition('persist:profile-'+entry.profileId,{cache:false});
  const profileCritical:string[]=[],profileWarnings:string[]=[];
  try{
   const imported=await importFarmCookiesDetailed(ses,entry.cookies,{prune:true});
   profileCritical.push(...imported.criticalErrors);
   profileWarnings.push(...imported.warnings);
   try{
    await sessionKeeper.start(entry.profileId,ses);
    await sessionKeeper.flush(entry.profileId);
   }catch(error){
    // A session-only authorization cookie needs the encrypted SessionKeeper
    // backup. Persistent cookies do not depend on that backup.
    const message='резервное хранение session cookies недоступно';
    if(entry.cookies.some((c:any)=>c.session&&c.partitionKey===undefined))profileCritical.push(message);
    else profileWarnings.push(message);
   }
   if(!profileCritical.length){
    try{profileCritical.push(...await verifyFarmCriticalCookies(ses,entry.cookies));}
    catch{if(entry.cookies.some(criticalFarmCookie))profileCritical.push('не удалось повторно проверить авторизацию Facebook');}
   }
   if(!profileCritical.length)rememberFarmCookieSync(entry.profileId,result.exportedAt||statSync(path).mtimeMs);
  }catch(error){profileCritical.push('импорт cookies не выполнен — '+(error instanceof Error?error.message:'ошибка'));}
  const profileName=config.profiles.find(p=>p.id===entry.profileId)?.name||entry.profileId;
  criticalErrors.push(...profileCritical.map(w=>profileName+': '+w));
  warnings.push(...profileWarnings.map(w=>profileName+': '+w));
  profileReports.push({profileId:entry.profileId,profileName,criticalErrors:profileCritical,warnings:profileWarnings});
 }
 save();
 // Store a sanitized per-profile report even for partial failures. Never
 // include cookie values or credentials in these unencrypted diagnostics.
 try{safeFileWrite(join(worker.root,'farm-sync-report.json'),{runId,updatedAt:Date.now(),profiles:profileReports,criticalCount:criticalErrors.length,warningCount:warnings.length});}
 catch{warnings.push('Не удалось записать диагностический отчёт; cookies и Processing уже сохранены');}
 if(!criticalErrors.length)safeFileWrite(join(worker.root,'merged.json'),{runId,mergedAt:new Date().toISOString(),warnings,profiles:profileReports});
 return {criticalErrors,warnings,profiles:profileReports};
}
// When a child is terminated before result.bin is written, its encrypted
// per-profile cookie journals still contain the last completed login changes.
// Never access a journal belonging to a still-running child process.
function workerPidAlive(state:any){
 const pid=Number(state?.pid);
 if(!Number.isSafeInteger(pid)||pid<=0)return false;
 try{process.kill(pid,0);return true;}catch(error){return (error as NodeJS.ErrnoException)?.code==='EPERM';}
}
async function restoreInterruptedFarmCookies(worker:WorkerInfo,runId:string){
 if(!safeStorage.isEncryptionAvailable())throw Error('Keychain недоступен для восстановления cookies.');
 const journal=availableFarmCookieJournals(worker.root,safeStorage,runId,worker.profileIds);
 if(!journal.length)return {count:0,warnings:['Для этого потока нет зашифрованных снимков cookies.']};
 const checkpointStateFile=join(worker.root,'cookie-merged.json');
 let prior:any={profiles:{}};
 try{prior=JSON.parse(readFileSync(checkpointStateFile,'utf8'));}catch{}
 if(prior.runId!==runId)prior={runId,profiles:{}};
 let count=0;const warnings:string[]=[];
 for(const row of journal){
  if(!config.profiles.some(p=>p.id===row.profileId))continue;
  if((prior.profiles?.[row.profileId]?.updatedAt||0)>=row.updatedAt)continue;
  if((farmCookieSyncedAt.get(row.profileId)||0)>=row.updatedAt)continue;
  if(!farmCookieLedgerWritable){warnings.push(row.profileId+': журнал синхронизации повреждён');continue;}
  const ses=session.fromPartition('persist:profile-'+row.profileId,{cache:false});
  try{
   // On a partial checkpoint never prune: the login may have been in flight.
   const outcome=await importFarmCookiesDetailed(ses,row.cookies,{prune:false});
   await sessionKeeper.start(row.profileId,ses);await sessionKeeper.flush(row.profileId);
   warnings.push(...outcome.warnings.map(w=>row.profileId+': '+w));
   if(outcome.criticalErrors.length){warnings.push(...outcome.criticalErrors.map(w=>row.profileId+': '+w));continue;}
   rememberFarmCookieSync(row.profileId,row.updatedAt);
   prior.profiles[row.profileId]={updatedAt:row.updatedAt};
   safeFileWrite(checkpointStateFile,prior);
   count++;
  }catch(error){warnings.push(row.profileId+': '+(error instanceof Error?error.message:'cookies не восстановлены'));}
 }
 return {count,warnings};
}
async function recoverInterruptedFarmCookies(){
 const root=join(mainDataDirectory,'farm-runs');if(!existsSync(root))return 0;
 let recovered=0;
 for(const runId of readdirSync(root).filter(name=>/^[a-f0-9-]{36}$/.test(name))){
  for(const name of readdirSync(join(root,runId)).filter(name=>/^window-(?:[1-9]|10)$/.test(name))){
   const dir=join(root,runId,name),status=readWorkerState(join(dir,'status.json'));
   if(workerPidAlive(status))continue;
   // Fully merged workers are already present in the main cookie store.
   if(existsSync(join(dir,'merged.json')))continue;
   try{
    const bootstrap=JSON.parse(readFileSync(join(dir,'bootstrap.json'),'utf8'));
    if(bootstrap.runId!==runId||!Array.isArray(bootstrap.plan?.ids))continue;
    const w:WorkerInfo={id:0,root:dir,pid:null,process:null,profileIds:bootstrap.plan.ids,names:[],status:'stopped',index:0,total:0,paused:false,blocked:false,message:'',log:[],sequence:0,finished:true};
    const outcome=await restoreInterruptedFarmCookies(w,runId);recovered+=outcome.count;
    if(outcome.warnings.length&&outcome.warnings[0]!=='Для этого потока нет зашифрованных снимков cookies.')console.warn('Восстановление cookies FARM требует проверки:',outcome.warnings.join('; '));
   }catch(error){console.warn('Не удалось восстановить cookies остановленного потока:',error instanceof Error?error.message:'ошибка');}
  }
 }
 return recovered;
}
// Recover exported results after a coordinator crash/restart. This runs before
// any main-window webview is opened. Unfinished workers are left untouched.
async function recoverFinishedFarmWorkers(){
 const root=join(mainDataDirectory,'farm-runs');
 if(!existsSync(root))return 0;
 const entries:{root:string;runId:string;profileIds:string[];time:number}[]=[];
 for(const folder of readdirSync(root).filter(name=>/^[a-f0-9-]{36}$/.test(name))){
  const runDir=join(root,folder);
  for(const child of readdirSync(runDir).filter(name=>/^window-(?:[1-9]|10)$/.test(name))){
   const directory=join(runDir,child),result=join(directory,'result.bin');
   if(!existsSync(result)||existsSync(join(directory,'merged.json')))continue;
   try{
    const bootstrap=JSON.parse(readFileSync(join(directory,'bootstrap.json'),'utf8'));
    const status=readWorkerState(join(directory,'status.json'));
    // A worker can be interrupted after it sealed its complete export, but
    // before it received the coordinator's close acknowledgment.
    const ready=pendingFarmExport(directory,folder);
    const complete=['completed','stopped'].includes(status?.status||'')||!!ready;
    if(!complete||workerPidAlive(status)||bootstrap.runId!==folder||!Array.isArray(bootstrap.plan.ids))continue;
    entries.push({root:directory,runId:folder,profileIds:bootstrap.plan.ids,time:statSync(result).mtimeMs});
   }catch{}
  }
 }
 let recovered=0;
 for(const entry of entries.sort((a,b)=>a.time-b.time)){
  const w:WorkerInfo={id:0,root:entry.root,pid:null,process:null,profileIds:entry.profileIds,names:[],status:'completed',index:0,total:0,paused:false,blocked:false,message:'',log:[],sequence:0,finished:true};
  try{
   const sync=await mergeCompletedFarmWorker(w,entry.runId);
   if(sync.criticalErrors.length)console.warn('Восстановление потока: критичные cookies требуют проверки:',sync.criticalErrors.join('; '));
   else recovered++;
  }catch(error){console.warn('Не удалось автоматически восстановить завершённый поток:',error instanceof Error?error.message:'ошибка');}
 }
 return recovered;
}
async function launchFarmWorkers(raw:any){
 if(farmWorkerBootstrap)throw Error('Нельзя создавать вложенные потоки.');
 if(farmWorkerGroup?.active||farmQueue.running())throw Error('Другая очередь FARM уже выполняется.');
 if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови другие автоматизации перед запуском окон.');
 if(editorOpen||deleting)throw Error('Заверши редактирование профиля.');
 if(!safeStorage.isEncryptionAvailable())throw Error('Для независимых окон требуется macOS Keychain.');
 const desired=Number(raw?.concurrency);
 const plan=farmPlan(raw,config.profiles);if(!FARM_CONCURRENCY_CHOICES.includes(desired)||desired===1)throw Error('Выбери 2, 3, 5 или 10 окон.');
 if(plan.some(task=>task.kind==='photo'))photoPool().check();
 const ids=[...new Set(plan.map(t=>t.profileId))],chunks=distributeFarmProfiles(ids,desired);
 const originalActive=config.active;
 const runId=randomUUID(),runRoot=join(mainDataDirectory,'farm-runs',runId);
 mkdirSync(runRoot,{recursive:true,mode:0o700});
 // Do not use the same active Chromium profile in coordinator and worker.
 if(config.active&&ids.includes(config.active)){
  const spare=config.profiles.find(p=>!ids.includes(p.id));
  if(spare)switchTo(spare.id);
  else{config.active=null;layout();emit();}
 }
 const created:WorkerInfo[]=[];
 try{
  const liveCookies=new Map<string,any[]>();
  for(const id of ids){closeProfile(id);const ses=session.fromPartition('persist:profile-'+id,{cache:false});
   await ses.flushStorageData();await ses.cookies.flushStore();await sessionKeeper.flush(id).catch(()=>{});
   liveCookies.set(id,await ses.cookies.get({}));
  }
  for(let i=0;i<chunks.length;i++){
   const chunk=chunks[i],id=i+1,root=join(runRoot,'window-'+id);
   mkdirSync(root,{recursive:true,mode:0o700});mkdirSync(join(root,'commands'),{mode:0o700});
   mkdirSync(join(root,'Partitions'),{mode:0o700});mkdirSync(join(root,'session-backups'),{mode:0o700});
   for(const profileId of chunk){
    const partition='profile-'+profileId;
    const source=join(mainDataDirectory,'Partitions',partition);
    if(existsSync(source))cpSync(source,join(root,'Partitions',partition),{recursive:true,filter:path=>!/(?:^|\/)(LOCK|SingletonLock|SingletonSocket|SingletonCookie|Cache|Code Cache|GPUCache|DawnCache)$/.test(path)});
    const backup=join(mainDataDirectory,'session-backups',profileId+'.bin');
    if(existsSync(backup))cpSync(backup,join(root,'session-backups',profileId+'.bin'));
   }
   const profiles=config.profiles.filter(p=>chunk.includes(p.id)).map(p=>structuredClone(p));
   const data={version:1,profiles,active:chunk[0],fast:config.fast,pageZoomMode:config.pageZoomMode,sleepEnabled:true,sleepMinutes:5,savedProxies:structuredClone(config.savedProxies||[])};
   safeFileWrite(join(root,'profiles.json'),privacy.encode(data));
   const bootstrap={id,root,runId,photoRoot:mainDataDirectory,plan:{ids:chunk,actions:raw.actions,country:raw.country,cityGroups:raw.cityGroups,countryGroups:raw.countryGroups}};
   // Seed from the in-memory cookies; copying Chromium's SQLite store alone
   // could omit unflushed authentication changes.
   const seed=safeStorage.encryptString(JSON.stringify({runId,cookies:chunk.map(profileId=>({profileId,cookies:liveCookies.get(profileId)||[]}))}));
   writeFileSync(join(root,'seed-cookies.bin'),seed,{mode:0o600});
   safeFileWrite(join(root,'bootstrap.json'),bootstrap);
   created.push({id,root,pid:null,process:null,profileIds:chunk,names:profiles.map(p=>p.name),status:'booting',index:0,total:chunk.length*raw.actions.length,paused:false,blocked:false,message:'Открываем окно…',log:[],sequence:0,finished:false});
  }
  startFarmLastRun(runId,ids,raw.actions,'workers');
  farmWorkerGroup={runId,active:true,workers:created,originalActive};emit();
  for(const worker of created){
   const launch=desktopWorkerLaunch({execPath:process.execPath,appPath:app.getAppPath(),defaultApp:process.defaultApp,dataDirectory:worker.root,bootstrapPath:join(worker.root,'bootstrap.json'),env:process.env});
   const failed=(error:Error)=>{worker.status='error';worker.message='Не удалось открыть окно потока.';worker.error=error.message;worker.finished=true;refreshFarmWorkerStatuses();emit();};
   let child:ReturnType<typeof spawn>;
   try{child=spawn(launch.command,launch.args,launch.options);}catch(error){failed(error instanceof Error?error:new Error(String(error)));continue;}
   worker.process=child;worker.pid=child.pid||null;
   child.on('error',failed);
   child.on('exit',(_code,signal)=>{void (async()=>{
    const last=readWorkerState(join(worker.root,'status.json'));
    if(last?.startupFailure){worker.status='error';worker.message=last.message;worker.error=last.error;worker.finished=true;refreshFarmWorkerStatuses();emit();return;}
    worker.status='waiting';worker.message='Сохраняем cookies после закрытия окна…';emit();
    // The coordinator normally imports before the child exits. Do not
    // re-import the same result or mask an earlier partial-sync warning.
    if(worker.syncPending)await worker.syncPending;
    if(existsSync(join(worker.root,'merged.json'))){
     worker.status=last?.status==='completed'?'completed':'stopped';
     worker.needsHelp=false;worker.error='';
     let saved:any={};try{saved=JSON.parse(readFileSync(join(worker.root,'merged.json'),'utf8'));}catch{}
     const soft=Array.isArray(saved?.warnings)?saved.warnings:[];
     worker.syncWarnings=soft;
     const detail=soft.length?' Есть '+soft.length+' некритичных замечаний по cookies (отчёт сохранён).':'';
     worker.message=(last?.status==='completed'?(last?.message?.includes('пропусками')?'Готово с пропусками.':'Готово.'):'Окно закрыто вручную.')+' Cookies и Processing перенесены.'+detail;
    }else if(existsSync(join(worker.root,'result.bin'))){
     try{
      const sync=await mergeCompletedFarmWorker(worker,runId);
      worker.syncWarnings=sync.warnings;
      worker.status=sync.criticalErrors.length?'waiting':last?.status||'stopped';
      worker.needsHelp=sync.criticalErrors.length>0;
      worker.error=sync.criticalErrors.slice(0,2).join('; ');
      worker.message=sync.criticalErrors.length?'Критичные cookies не перенесены: '+worker.error:'Данные и Processing перенесены после закрытия.'+(sync.warnings.length?' Некритичные предупреждения: '+sync.warnings.length+'.':'');
     }
     catch(error){worker.status='error';worker.error=error instanceof Error?error.message:'Ошибка синхронизации';}
    }else{
     try{
      const outcome=await restoreInterruptedFarmCookies(worker,runId);
      worker.status='waiting';worker.needsHelp=true;
      worker.message=`Аварийное завершение. Восстановлены cookies ${outcome.count} профилей из последних снимков; проверь вход. `+(outcome.warnings.length?'Есть ошибки синхронизации.':'');
      worker.error=outcome.warnings.length?outcome.warnings.slice(0,2).join('; '):'';
     }catch(error){worker.status='error';worker.error=error instanceof Error?error.message:'Снимки cookies недоступны.';}
    }
    if(signal&&!worker.error)worker.error='Процесс завершён: '+signal;
    worker.finished=true;refreshFarmWorkerStatuses();emit();
   })();});
  }
  if(farmWorkerGroup.timer)clearInterval(farmWorkerGroup.timer);
  farmWorkerGroup.timer=setInterval(refreshFarmWorkerStatuses,900);
 }catch(error){
  for(const w of created)if(w.process&&!w.finished)w.process.kill();
  farmWorkerGroup=null;
  throw error;
 }
}

// Permission checks must never display modal dialogs.
// Websites cannot read the clipboard programmatically; sanitized writes are allowed.
const ALLOWED=new Set(['fullscreen','clipboard-sanitized-write']);
function installPermissions(ses:Electron.Session){
 ses.setPermissionRequestHandler((_wc,permission,callback)=>callback(ALLOWED.has(permission)));
 ses.setPermissionCheckHandler((_wc,permission)=>ALLOWED.has(permission));
}
let clipToken=0;
function copySensitive(text:string){
 const token=++clipToken;
 clipboard.writeText(text);
 setTimeout(async()=>{
  if(token!==clipToken)return;
  try{
   const current=await clipboard.readText();
   if(token===clipToken&&current===text)clipboard.clear();
  }catch{/* No access to clipboard. Never clear unverified content. */}
 },60_000);
}
const safeStart=process.argv.includes('--safe-start');
let editorOpen=false;
type StoredProfile=Profile&{login?:string;password?:string};
let config:{protectedProfiles?:boolean;pageZoomMode?:'normal'|'large';version:1;profiles:StoredProfile[];active:string|null;fast?:boolean;sleepEnabled?:boolean;sleepMinutes?:number;savedProxies?:{id:string;name:string;proxy:ProxySettings}[]};
let configPath:string;
let sessionKeeper:SessionKeeper;
let configWriter:ConfigWriter;
const privacy=configPrivacy(safeStorage);
let configSaveError='';
const sessionWork=createWorkLimiter(3);
const sessionErrors=new Map<string,string>();
const views=new Map<string,WebContentsView>();
const mobileTabs=new Set<string>();
const photoTabs=new Set<string>();
function photoPool(){return new PhotoPool(join(app.getPath('pictures'),'FB Workspace','Photo'),join(farmWorkerBootstrap?.photoRoot||app.getPath('userData'),'photo-cycle.json'));}
const IPHONE_UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
function isMobileContents(webContentsId?:number){
 if(!webContentsId)return false;
 for(const [tabId,view] of views)if(mobileTabs.has(tabId)&&view.webContents.id===webContentsId)return true;
 return false;
}
// Mobile pages use the existing mobile UA and narrow view bounds. Do not
// attach the debugger or change native device metrics during view startup/layout.
async function applyMobile(wc:WebContents,on:boolean){
 if(wc.isDestroyed())return;
 wc.setUserAgent(on?IPHONE_UA:wc.session.getUserAgent());
}
function injectIphone(wc:WebContents){
 const script=`(()=>{try{const ua=${JSON.stringify(IPHONE_UA)};const define=(o,p,v)=>{try{Object.defineProperty(o,p,{get:()=>v,configurable:true});}catch(e){}};define(Navigator.prototype,'userAgent',ua);define(navigator,'userAgent',ua);define(Navigator.prototype,'platform','iPhone');define(navigator,'platform','iPhone');define(Navigator.prototype,'maxTouchPoints',5);define(navigator,'maxTouchPoints',5);}catch(e){}})();`;
 void wc.executeJavaScript(script).catch(()=>{});
}
const errors=new Map<string,string>();
const crashedTabs=new Set<string>();
const popups=new Map<BrowserWindow,string>();
type Tab={mobile?:boolean;id:string;url:string;title:string;pinned?:'outlook'|'backup'|'mail'|'gmx'|true};
type ClosedGroup={key:string;items:{tab:Tab;position:number}[]};
const closedTabs=new Map<string,ClosedGroup[]>();
function rememberClosed(profileId:string,tab:Tab,position:number,key:string){
 const list=closedTabs.get(profileId)||[];
 let group=list.find(item=>item.key===key);
 if(!group){group={key,items:[]};list.unshift(group);}
 group.items.push({tab:{...tab},position});
 closedTabs.set(profileId,list.slice(0,15));
}
const tabs=new Map<string,Tab[]>();
const selectedTabs=new Map<string,string>();
function profileViews(id:string){return (tabs.get(id)||[]).map(t=>views.get(t.id)).filter((v):v is WebContentsView=>!!v);}
function awakeProfiles(){return config.profiles.filter(p=>profileViews(p.id).length>0).map(p=>p.id);}
function activeTab(){return config.active?selectedTabs.get(config.active):undefined;}
const tabSleepTimers=new Map<string,ReturnType<typeof setTimeout>>();
function cancelTabSleep(id:string){const timer=tabSleepTimers.get(id);if(timer)clearTimeout(timer);tabSleepTimers.delete(id);}
function scheduleTabSleep(id:string){
 cancelTabSleep(id);if(id===activeTab()||config.sleepEnabled===false||deleting||!views.has(id))return;
 if([...geoRunner.jobs.values()].some(job=>job.tabId===id)||farmQueue.running()&&farmQueue.active?.job?.tabId===id)return;
 tabSleepTimers.set(id,setTimeout(()=>{
  tabSleepTimers.delete(id);
  if(id===activeTab()||config.sleepEnabled===false||deleting)return;
  if([...geoRunner.jobs.values()].some(job=>job.tabId===id)||farmQueue.running()&&farmQueue.active?.job?.tabId===id)return;
  const owner=config.profiles.find(p=>(tabs.get(p.id)||[]).some(t=>t.id===id));
  if(owner&&[...popups.values()].includes(owner.id)){scheduleTabSleep(id);return;}
  const view=views.get(id);if(view){view.webContents.session.flushStorageData();view.webContents.close({waitForBeforeUnload:true});}
 },5*60_000));
}
function rescheduleTabSleep(){for(const id of views.keys())scheduleTabSleep(id);}
const sleepTimers=new Map<string,ReturnType<typeof setTimeout>>();
let deleting=false;
const proxyReady=new Map<string,Promise<void>>();
const socksBridges=new SocksBridges();
const blocked=new Set<string>();
const networkErrors=new Map<string,string>();
const proxyChecks=new Map<string,ProxyCheck>();
const checkCancels=new Map<string,()=>void>();
const savedProxyChecks=new Map<string,ProxyCheck>();
const savedProxyCheckWork=createWorkLimiter(3);
const savedProxyCheckSlots=[0,1,2];
const savedProxyCheckCancels=new Map<string,()=>void>();
let stopSavedProxyChecks=false;
async function checkSavedProxy(id:string){
 if(stopSavedProxyChecks||savedProxyChecks.get(id)?.status==='checking')return;
 if(!config.savedProxies?.some(p=>p.id===id))return;
 const marker:ProxyCheck={status:'checking',message:'В очереди на проверку'};
 savedProxyChecks.set(id,marker);emit();
 await savedProxyCheckWork(async()=>{
  const saved=config.savedProxies?.find(p=>p.id===id);
  if(stopSavedProxyChecks||!saved){savedProxyChecks.delete(id);emit();return;}
  const slot=savedProxyCheckSlots.pop()!;
  const bridgeId='proxy-library-check-'+slot;
  const ses=session.fromPartition(bridgeId,{cache:false});
  marker.message='Проверяем соединение…';emit();
  try{
   await ses.closeAllConnections();await ses.clearAuthCache();
   const proxy=saved.proxy;
   const password=proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(proxy.passwordEncrypted,'base64')):'';
   await ses.setProxy(await socksBridges.options(bridgeId,proxy,password) as Electron.ProxyConfig);
   if(stopSavedProxyChecks)return;
   const check=lookupExit(ses,auth=>proxyAuthMatches(proxy,auth)&&proxy.username?[proxy.username,password]:undefined);
   savedProxyCheckCancels.set(id,check.cancel);
   const result=await check.result;
   if(config.savedProxies?.some(p=>p.id===id))savedProxyChecks.set(id,{status:'ok',checkedAt:Date.now(),...result});
  }catch(error){
   if(config.savedProxies?.some(p=>p.id===id))savedProxyChecks.set(id,{status:'error',checkedAt:Date.now(),message:error instanceof Error?error.message:'Проверка не удалась.'});
  }finally{
   savedProxyCheckCancels.delete(id);
   await ses.closeAllConnections().catch(()=>{});await ses.clearAuthCache().catch(()=>{});
   await socksBridges.close(bridgeId).catch(()=>{});
   savedProxyCheckSlots.push(slot);
   if(savedProxyChecks.get(id)===marker)savedProxyChecks.delete(id);
   emit();
  }
 });
}
type ProxySpeed={status:'checking'|'ok'|'error';mbps?:number;bytes?:number;elapsedMs?:number;limited?:boolean;message?:string;checkedAt?:number};
const proxySpeeds=new Map<string,ProxySpeed>();
let speedJob:{id:string;cancel:()=>void}|null=null;
async function checkProxySpeed(id:string){
 if(stopSavedProxyChecks||speedJob)return;
 const saved=config.savedProxies?.find(p=>p.id===id);if(!saved)return;
 let cancelled=false;
 const job={id,cancel:()=>{cancelled=true;}};speedJob=job;
 const bridgeId='proxy-library-speed';
 const ses=session.fromPartition(bridgeId,{cache:false});
 proxySpeeds.set(id,{status:'checking',message:'Подключаемся…'});emit();
 try{
  await ses.closeAllConnections();await ses.clearAuthCache();
  const proxy=saved.proxy;
  const password=proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(proxy.passwordEncrypted,'base64')):'';
  await ses.setProxy(await socksBridges.options(bridgeId,proxy,password) as Electron.ProxyConfig);
  if(cancelled||stopSavedProxyChecks)throw Error('Тест остановлен.');
  proxySpeeds.set(id,{status:'checking',message:'Измеряем загрузку…'});emit();
  const test=measureProxySpeed((options:Electron.ClientRequestConstructorOptions)=>net.request(options),ses,(auth:Electron.AuthInfo)=>proxyAuthMatches(proxy,auth)&&proxy.username?[proxy.username,password]:undefined);
  job.cancel=()=>{cancelled=true;test.cancel();};
  const result=await test.result;
  if(config.savedProxies?.some(p=>p.id===id))proxySpeeds.set(id,{status:'ok',...result,checkedAt:Date.now()});
 }catch(error){
  if(config.savedProxies?.some(p=>p.id===id))proxySpeeds.set(id,{status:'error',message:error instanceof Error?error.message:'Тест не удался.',checkedAt:Date.now()});
 }finally{
  await ses.closeAllConnections().catch(()=>{});await ses.clearAuthCache().catch(()=>{});
  await socksBridges.close(bridgeId).catch(()=>{});
  speedJob=null;emit();
 }
}
function resetProxyCheck(id:string){proxyChecks.delete(id);checkCancels.get(id)?.();checkCancels.delete(id);}
async function checkProxy(id:string){
 const profile=config.profiles.find(p=>p.id===id);
 if(deleting||!profile?.proxy||proxyChecks.get(id)?.status==='checking')return;
 const marker:ProxyCheck={status:'checking'};proxyChecks.set(id,marker);emit();
 try{
  await prepareSession(id);
  if(proxyChecks.get(id)!==marker)return;
  const proxy=profile.proxy;
  const check=lookupExit(session.fromPartition('persist:profile-'+id,{cache:false}),auth=>{
   if(!proxyAuthMatches(proxy,auth)||!proxy.username)return undefined;
   return [proxy.username,proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(proxy.passwordEncrypted,'base64')):''];
  });
  checkCancels.set(id,check.cancel);
  const result=await check.result;
  if(proxyChecks.get(id)===marker)proxyChecks.set(id,{status:'ok',checkedAt:Date.now(),...result});
 }catch(error){if(proxyChecks.get(id)===marker)proxyChecks.set(id,{status:'error',checkedAt:Date.now(),message:error instanceof Error?error.message:'Проверка не удалась.'});}
 finally{if(proxyChecks.get(id)===marker||proxyChecks.get(id)?.status!=='checking')checkCancels.delete(id);emit();}
}
function storedProxy(input:unknown,previous?:ProxySettings):ProxySettings|undefined {
 const parsed=parseProxy(input);if(!parsed)return undefined;
 let passwordEncrypted=parsed.server===previous?.server&&parsed.username===previous?.username?previous?.passwordEncrypted:undefined;
 if(!parsed.username)passwordEncrypted=undefined;
 else if(parsed.password){
  if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error('Защищённое хранилище паролей недоступно.');
  passwordEncrypted=safeStorage.encryptString(parsed.password).toString('base64');
 }
 return {server:parsed.server,username:parsed.username,passwordEncrypted};
}
type ProxyPlan={proxy?:ProxySettings;preset?:{id:string;name:string;proxy:ProxySettings};id?:string};
function proxyPlan(data:any,previous?:Profile):ProxyPlan {
 if(data.proxyChoice===undefined)return {proxy:storedProxy(data.proxy,previous?.proxy)};
 if(data.proxyChoice==='')return {};
 if(data.proxyChoice==='current')return {proxy:previous?.proxy,id:previous?.proxyPresetId};
 const existing=config.savedProxies?.find(p=>p.id===data.proxyChoice);
 if(existing)return {proxy:{...existing.proxy},id:existing.id};
 if(data.proxyChoice!=='new')throw Error('Сохранённый прокси не найден.');
 const parsed=parseProxyLine(data.proxyText);
 const name=parsed?.name||(typeof data.proxyName==='string'?data.proxyName.trim():'');
 if(!name||name.length>60)throw Error('Дай прокси имя: от 1 до 60 символов.');
 if(config.savedProxies?.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('Это имя прокси уже занято.');
 if(!parsed)throw Error('Вставь строку нового прокси или выбери «Без прокси».');
 const proxy=storedProxy(parsed)!;
 const preset={id:randomUUID(),name,proxy};return {proxy,id:preset.id,preset};
}
function rememberProxy(plan:ProxyPlan,profile:Profile){
 if(plan.preset){
  const list=config.savedProxies||[];const index=list.findIndex(p=>p.id===plan.preset!.id);
  if(index<0)list.push(plan.preset);else list[index]=plan.preset;
  config.savedProxies=list;
 }
 profile.proxyPresetId=plan.id;save();emit();
}
function migrateProxyNames(){
 const list=config.savedProxies||[];
 for(const profile of config.profiles){
  if(!profile.proxy||profile.proxyPresetId==='')continue;
  if(profile.proxyPresetId&&list.some(p=>p.id===profile.proxyPresetId))continue;
  let preset=list.find(p=>JSON.stringify(p.proxy)===JSON.stringify(profile.proxy));
  if(!preset){let n=list.length+1;while(list.some(p=>p.name===`Прокси ${n}`))n++;preset={id:randomUUID(),name:`Прокси ${n}`,proxy:{...profile.proxy}};list.push(preset);}
  profile.proxyPresetId=preset.id;
 }
 config.savedProxies=list;
}
function ensureFingerprint(profile:Profile):Fingerprint|null{
 if(!profile.useFingerprint)return null;
 if(profile.fingerprint&&profile.fingerprint.userAgent)return profile.fingerprint;
 const fp=buildFingerprint(getDefaultPreset().id);
 profile.fingerprint=fp;
 return fp;
}

function prepareSession(id:string){
 let ready=proxyReady.get(id);if(ready)return ready;
 const ses=session.fromPartition('persist:profile-'+id,{cache:false});
 blocked.add(id);
 ses.webRequest.onBeforeRequest((details,callback)=>{
  const wc=details.webContents;
  const ownTab=(tabs.get(id)||[]).find(t=>views.get(t.id)?.webContents.id===details.webContentsId);
  const post=isFacebookPost(wc?.getURL()||ownTab?.url||'');
  callback({cancel:blocked.has(id)||blockFastRequest(!!config.fast&&!post&&!photoTabs.has(ownTab?.id||''),details)});
 });
 ready=sessionWork(async()=>{
  const profile=config.profiles.find(p=>p.id===id);if(!profile)throw Error('Профиль удалён.');
  try{
   const cacheFailures=await clearProfileResourceCache(ses);
   if(cacheFailures.length)console.warn('Не удалось полностью очистить старый кэш профиля. Cookies не затронуты.');
   await sessionKeeper.start(id,ses);
   if(farmWorkerBootstrap)farmCookieJournal?.watch(id,ses);
   await ses.closeAllConnections();await ses.clearAuthCache();
   const proxy=profile.proxy;
   const socksPassword=proxy?.server.startsWith('socks5://')&&proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(proxy.passwordEncrypted,'base64')):'';
   await ses.setProxy(await socksBridges.options(id,proxy,socksPassword) as Electron.ProxyConfig);

   const fp=ensureFingerprint(profile);
   const native=nativeChrome(fp?.platform);
   const ua=fp?.userAgent||native.userAgent;
   ses.setUserAgent(ua);
   const hintHeaders=fp?clientHintHeaders(fp):{'sec-ch-ua':native.secChUa,'sec-ch-ua-mobile':native.secChUaMobile,'sec-ch-ua-platform':native.secChUaPlatform,'sec-ch-ua-full-version-list':native.secChUaFullVersionList};
   ses.webRequest.onBeforeSendHeaders((details,callback)=>{
    const headers={...details.requestHeaders};
    if(isMobileContents(details.webContentsId)){
     headers['User-Agent']=IPHONE_UA;
     headers['sec-ch-ua-mobile']='?1';
     headers['sec-ch-ua-platform']='"iOS"';
    }else{
     for(const [k,v] of Object.entries(hintHeaders))headers[k]=v;
     headers['User-Agent']=ua;
    }
    callback({requestHeaders:headers});
   });

   // Block WebRTC / media / geolocation to prevent real IP and device leaks.
   try{ses.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');}catch{}
   installPermissions(ses);

   blocked.delete(id);networkErrors.delete(id);
  }catch{networkErrors.set(id,'Не удалось применить прокси или маску браузера. Проверь настройки и сохрани профиль ещё раз.');throw Error('Не удалось применить прокси.');}
 });
 proxyReady.set(id,ready);
 void ready.catch(()=>{if(proxyReady.get(id)===ready)proxyReady.delete(id);});
 return ready;
}
async function changeProfile(profile:Profile,fields:ReturnType<typeof profileFields>|Profile,proxy:ProxySettings|undefined){
 const fingerprintChanged=JSON.stringify(fields.fingerprint||null)!==JSON.stringify(profile.fingerprint||null);
 const changed=JSON.stringify(proxy)!==JSON.stringify(profile.proxy)||blocked.has(profile.id)||fingerprintChanged;
 if(!changed){Object.assign(profile,fields);delete profile.color;save();emit();return;}
 deleting=true;emit();
 try{
 if(win&&(profileViews(profile.id).length||[...popups.values()].includes(profile.id))){
  const result=await dialog.showMessageBox(win,{type:'question',title:'Изменить подключение?',message:'Перезагрузить вкладки этого профиля?',detail:'Подключение или маска браузера будут изменены. Несохранённые формы и черновики могут потеряться. Cookies и вход сохраняются; сайт может запросить повторную проверку.',buttons:['Отмена','Применить'],defaultId:0,cancelId:0});
  if(result.response!==1)throw Error('Изменение подключения отменено.');
 }
  resetProxyCheck(profile.id);blocked.add(profile.id);closeProfile(profile.id);
  await proxyReady.get(profile.id)?.catch(()=>{});
  Object.assign(profile,fields,{proxy});delete profile.color;save();
  proxyReady.delete(profile.id);await prepareSession(profile.id);
 }finally{
  deleting=false;
  if(config.active===profile.id)switchTo(profile.id);
  emit();
 }
}
function cancelSleep(id:string){const timer=sleepTimers.get(id);if(timer)clearTimeout(timer);sleepTimers.delete(id);}
function scheduleSleep(id:string){
 cancelSleep(id);
 if(config.sleepEnabled===false||id===config.active||deleting)return;
 if(geoRunner.running(id)||setupRunner.running(id)||farmQueue.running()&&farmQueue.active?.task?.profileId===id)return;
 sleepTimers.set(id,setTimeout(()=>{
  sleepTimers.delete(id);
  if(id===config.active||config.sleepEnabled===false||deleting)return;
  if(farmQueue.running()&&farmQueue.active?.task?.profileId===id){scheduleSleep(id);return;}
  // Keep authentication and other auxiliary windows alive until the user closes them.
  if([...popups.values()].includes(id)){scheduleSleep(id);return;}
  for(const view of profileViews(id)){
   view.webContents.session.flushStorageData();
   view.webContents.close({waitForBeforeUnload:true});
  }
 },5*60_000));
}
function closeProfile(id:string){
 geoRunner.stop(id,'Остановлено при закрытии профиля.');
 cancelSleep(id);
 for(const [popup,owner] of popups)if(owner===id)popup.destroy();
 for(const tab of tabs.get(id)||[]){const view=views.get(tab.id);if(view){views.delete(tab.id);if(win&&!win.isDestroyed())win.contentView.removeChildView(view);view.webContents.close();}}

}
const shellURL=pathToFileURL(join(__dirname,'index.html')).href;
const HOME='https://www.facebook.com/';
function configSnapshot(){
 for(const p of config.profiles){
  const list=(tabs.get(p.id)||[]).flatMap(t=>{
   if(webURL(t?.url))return [t];
   // A transient or oversized navigation must not invalidate every other profile.
   const previous=p.tabs?.find(saved=>saved.id===t?.id);
   return previous&&webURL(previous.url)?[previous]:[];
  });
  if(list.length){
   p.tabs=list.map(t=>({...t,title:String(t.title||'Facebook').slice(0,200)}));
   p.selectedTab=list.some(t=>t.id===selectedTabs.get(p.id))?selectedTabs.get(p.id):list[0].id;
  }else{delete p.tabs;delete p.selectedTab;}
 }
 return config;
}
function save(){return configWriter.flush(true);}
async function changeStorageMode(){
 if(farmWorkerBootstrap||!configWriter)return;
 const enable=!config.protectedProfiles;
 const answer=await dialog.showMessageBox({
  type:'warning',title:'Данные профилей',defaultId:0,cancelId:0,
  message:enable?'Включить защиту данных профилей на этом Mac?':'Вернуть прежний формат профилей?',
  detail:enable?'Логины, пароли и исходные строки в profiles.json будут защищены через связку ключей macOS. Сначала программа проверит копию. Старая версия не откроет защищённый файл. Для отката верни прежний формат через это меню до установки старой версии. Ранее сделанные копии и экспорт останутся без изменений.':'Логины, пароли и исходные строки в profiles.json будут храниться открытым текстом. Зашифрованная копия останется рядом.',
  buttons:['Отмена',enable?'Включить защиту':'Вернуть прежний формат']
 });
 if(answer.response!==1||!!config.protectedProfiles===enable)return;
 try{
  save();
  const result=setProfileProtection(configPath,validConfig,privacy,enable);
  if(enable)config.protectedProfiles=true;
  else delete config.protectedProfiles;
  configWriter.last=null;
  await dialog.showMessageBox({type:'info',message:enable?'Защита данных профилей включена.':'Восстановлен прежний формат.',detail:'Проверенная копия сохранена рядом с настройками. '+basename(result.backup||'')});
 }catch{dialog.showErrorBox('Формат не изменён','Проверь доступ к связке ключей macOS и место на диске.');}
}
function scheduleSave(){configWriter.schedule();}

const profileHistory:string[]=[];
function snapshotProfiles(){
 const snap=JSON.stringify(config.profiles.map(p=>({id:p.id,name:p.name,note:p.note||'',group:p.group||'',geo:p.geo||''})));
 if(profileHistory[profileHistory.length-1]!==snap)profileHistory.push(snap);
 if(profileHistory.length>30)profileHistory.shift();
}

const nameStatus=new Map<string,{running:boolean;message:string}>();
type NameJob={profileId:string;tabId:string;first:string;last:string;phase:string;target?:string;full?:string;until:number;timer?:ReturnType<typeof setTimeout>};
const nameJobs=new Map<string,NameJob>();
const namePhases=new Map<string,string>();
function stopName(id:string,message:string){const job=nameJobs.get(id);if(job?.timer)clearTimeout(job.timer);nameJobs.delete(id);nameStatus.set(id,{running:false,message});emit();}
async function tickName(job:NameJob){
 if(nameJobs.get(job.profileId)!==job)return;
 const wc=views.get(job.tabId)?.webContents;
 if(config.active!==job.profileId||activeTab()!==job.tabId||!wc||wc.isDestroyed()||deleting){stopName(job.profileId,'Смена имени остановлена: профиль или вкладка закрыты либо переключены.');return;}
 if(Date.now()>job.until){stopName(job.profileId,'Автоматизация остановлена по времени. Проверь открытый экран Facebook и заверши действие вручную.');return;}
 try{
  if(wc.getURL()){
   namePhases.set(job.profileId,job.phase);
   const result=await wc.executeJavaScript(nameScript({first:job.first,last:job.last,phase:job.phase,target:job.target,full:job.full}));
   if(nameJobs.get(job.profileId)!==job)return;
   if(result?.stop){stopName(job.profileId,result.message);return;}
   if(result?.phase)job.phase=result.phase;
   if(result?.target)job.target=result.target;
   if(result?.full)job.full=result.full;
   nameStatus.set(job.profileId,{running:true,message:result?.message||'Ожидаем Facebook…'});emit();
  }
 }catch{if(nameJobs.get(job.profileId)!==job)return;stopName(job.profileId,'Не удалось прочитать форму Facebook. Продолжи в открытой вкладке.');return;}
 job.timer=setTimeout(()=>void tickName(job),700);
}

installFarmControls(PhotoRunner);installFarmControls(FPRunner);installFarmControls(ProRunner);installFarmControls(BMRunner);installFarmControls(BMCheckRunner);
const farmSnapshot=createFarmSnapshot();
const fpRunner=new FPRunner({
 created:(id:string,name:string)=>{const p=config.profiles.find(p=>p.id===id);if(p){p.lastFanPageName=name;scheduleSave();}},
 focus:()=>{win?.focus();},
 emit:()=>emit(),
 randomIndex:(length:number)=>randomInt(length),
 open:(id:string,url:string)=>{newTab(id,url,true,true);return activeTab();},
 contents:(job:{tabId:string})=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:{profileId:string;tabId:string})=>!deleting&&config.active===job.profileId&&activeTab()===job.tabId&&!!win
});
const photoRunner=new PhotoRunner({
 focus:()=>{win?.focus();},emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,true,true);const tab=activeTab();if(tab)photoTabs.add(tab);return tab;},
 release:(job:{tabId:string})=>{photoTabs.delete(job.tabId);},
 contents:(job:{tabId:string})=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:{profileId:string;tabId:string})=>!deleting&&config.active===job.profileId&&activeTab()===job.tabId&&!!win
});
const proRunner=new ProRunner({
 focus:()=>{win?.focus();},
 emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,true,true);return activeTab();},
 contents:(job:{tabId:string})=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:{profileId:string;tabId:string})=>!deleting&&config.active===job.profileId&&activeTab()===job.tabId&&!!win
});
const bmRunner=new BMRunner({
 focus:()=>{win?.focus();},
 emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,true,true);return activeTab();},
 contents:(job:{tabId:string})=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:{profileId:string;tabId:string})=>!deleting&&config.active===job.profileId&&activeTab()===job.tabId&&!!win
});
const bmCheckRunner=new BMCheckRunner({
 focus:()=>{win?.focus();},
 emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,true,true);return activeTab();},
 contents:(job:{tabId:string})=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:{profileId:string;tabId:string})=>!deleting&&config.active===job.profileId&&activeTab()===job.tabId&&!!win
});
type GeoJobRef={profileId:string;tabId:string};
const geoRunner=new GeoRunner({
 emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,false,true);const list=tabs.get(id)||[];const tabId=list[list.length-1]?.id;if(!tabId)throw Error('Не удалось открыть профиль.');selectedTabs.set(id,tabId);cancelTabSleep(tabId);if(id===config.active)selectTab(tabId);else openTab(id,{id:tabId,url,title:'Новая вкладка'});return tabId;},
 contents:(job:GeoJobRef)=>{const wc=views.get(job.tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 isCurrent:(job:GeoJobRef)=>!deleting&&!!views.get(job.tabId)&&!views.get(job.tabId)!.webContents.isDestroyed(),
 minimized:()=>!!win?.isMinimized(),
 saved:(id:string,country:string)=>{const profile=config.profiles.find(p=>p.id===id);if(profile){profile.geo=country;scheduleSave();}}
});
async function checkedFacebookId(id:string){
 try{await prepareSession(id);}catch{throw Error('Не удалось подготовить сессию. Проверь профиль и прокси.');}
 const ses=session.fromPartition('persist:profile-'+id,{cache:false});
 let cookies;try{cookies=await ses.cookies.get({});}catch{throw Error('Не удалось прочитать cookies профиля.');}
 const wc=views.get(selectedTabs.get(id)||'')?.webContents;
 const url=wc&&!wc.isDestroyed()?wc.getURL():'';
 const result=facebookLoginCheck(cookies,url);
 if(result.error)throw Error(result.error);
 return result.uid;
}
const farmRunners={photo:photoRunner,geo:geoRunner,pro:proRunner,fp:fpRunner,bm:bmRunner,bmcheck:bmCheckRunner};
const farmQueue=new FarmQueue({
 readFacebookLink:async(t:any,token:object)=>{
  if(!farmQueue.owns(token))throw Error('Операция отменена.');
  if(!config.profiles.some(p=>p.id===t.profileId))throw Error('Профиль удалён.');
  await prepareSession(t.profileId);
  if(!farmQueue.owns(token))throw Error('Операция отменена.');
  const cookies=await session.fromPartition('persist:profile-'+t.profileId,{cache:false}).cookies.get({});
  if(!farmQueue.owns(token))throw Error('Операция отменена.');
  return facebookProfileLink(cookies);
 },
 emit:()=>emit(),
 createNote:async(t:any,token:object)=>{
  if(!farmQueue.owns(token))throw Error('Операция отменена.');
  switchTo(t.profileId);await checkedFacebookId(t.profileId);
  if(config.active!==t.profileId||!farmQueue.owns(token))throw Error('Профиль переключён или операция отменена.');
  return await command('extract-inote',t.profileId,token);
 },
 createRentry:async(t:any,token:object)=>{
  if(!farmQueue.owns(token))throw Error('Операция отменена.');
  switchTo(t.profileId);await checkedFacebookId(t.profileId);
  if(config.active!==t.profileId||!farmQueue.owns(token))throw Error('Профиль переключён или операция отменена.');
  return await command('extract-rentry',t.profileId,token);
 },
 job:(t:any)=>t.kind==='loginfb'||t.kind==='loginfbmanualmobile'?(fbLoginJob?.profileId===t.profileId&&fbLoginJob.running?fbLoginJob:null):t.kind==='twofa'?(twoFaJob?.profileId===t.profileId&&twoFaJob.running?twoFaJob:null):t.kind==='outlook'?(outlookJob?.profileId===t.profileId&&outlookJob.running?outlookJob:null):farmRunners[t.kind as keyof typeof farmRunners].jobs.get(t.profileId),
 status:(t:any)=>t.kind==='loginfb'||t.kind==='loginfbmanualmobile'?{success:fbLoginJob?.profileId===t.profileId&&fbLoginJob.phase==='done',message:fbLoginJob?.profileId===t.profileId?fbLoginJob.message:'Нет результата входа FB'}:t.kind==='twofa'?{success:twoFaJob?.profileId===t.profileId&&twoFaJob.phase==='done',message:twoFaJob?.profileId===t.profileId?twoFaJob.message:'Нет результата 2FA'}:t.kind==='outlook'?{success:outlookJob?.profileId===t.profileId&&outlookJob.phase==='done',message:outlookJob?.profileId===t.profileId?outlookJob.message:'Нет результата Outlook'}:farmRunners[t.kind as keyof typeof farmRunners].status(t.profileId),
 pause:(t:any)=>t.kind==='fblink'?undefined:t.kind==='loginfb'||t.kind==='loginfbmanualmobile'?(fbLoginJob&&fbLoginJob.profileId===t.profileId?fbLoginJob.queuePaused=true:undefined):t.kind==='twofa'?(twoFaJob&&twoFaJob.profileId===t.profileId?twoFaJob.queuePaused=true:undefined):t.kind==='outlook'?(outlookJob&&outlookJob.profileId===t.profileId?outlookJob.queuePaused=true:undefined):t.kind==='inote'?(inoteController?.abort(),undefined):t.kind==='rentry'?(rentryController?.abort(),undefined):farmRunners[t.kind as keyof typeof farmRunners].pause(t.profileId),
 resume:(t:any)=>{
  if(t.kind==='fblink'||t.kind==='inote'||t.kind==='rentry')return;
  if(t.kind==='loginfb'||t.kind==='loginfbmanualmobile'){if(fbLoginJob?.profileId===t.profileId)fbLoginJob.queuePaused=false;return;}
  if(t.kind==='twofa'){if(twoFaJob?.profileId===t.profileId)twoFaJob.queuePaused=false;return;}
  if(t.kind==='outlook'){if(outlookJob?.profileId===t.profileId)outlookJob.queuePaused=false;return;}
  const runner=farmRunners[t.kind as keyof typeof farmRunners],job=runner.jobs.get(t.profileId);
  if(!job)return;
  if(job.pauseRequested)throw Error('Дождись завершения текущего шага перед продолжением.');
  if(config.active!==t.profileId)switchTo(t.profileId);
  if(activeTab()!==job.tabId)selectTab(job.tabId);
  if(t.kind==='geo')geoRunner.continue(t.profileId);else (runner as any).resume(t.profileId);
 },
 stop:(t:any)=>t.kind==='fblink'?undefined:t.kind==='loginfb'||t.kind==='loginfbmanualmobile'?fbLoginStop('Логин FB остановлен очередью FARM.'):t.kind==='twofa'?twoFaStop('2FA остановлена очередью FARM.'):t.kind==='outlook'?outlookStop('Outlook остановлен очередью FARM.'):t.kind==='inote'?undefined:farmRunners[t.kind as keyof typeof farmRunners].stop(t.profileId,'Остановлено очередью FARM. Выполненные изменения сохраняются.'),
 start:async(t:any,token:object)=>{
  if(!farmQueue.owns(token))return;
  if(!config.profiles.some(p=>p.id===t.profileId))throw Error('Профиль удалён.');
  switchTo(t.profileId);
  if(t.kind!=='loginfb'&&t.kind!=='outlook'&&t.kind!=='twofa'&&t.kind!=='loginfbmanualmobile')await checkedFacebookId(t.profileId);
  if(!farmQueue.owns(token))return;
  if(config.active!==t.profileId)throw Error('Профиль переключён во время подготовки.');
  if(t.kind==='loginfbmanualmobile'){await startFarmMobileLogin(t.profileId,token);return;}
  if(t.kind==='loginfb'){await fbLoginStart(config.profiles.find(p=>p.id===t.profileId)?.accountData,token);return;}
  if(t.kind==='bmcheck'){bmCheckRunner.start(t.profileId);return;}
  if(t.kind==='twofa'){await twoFaStart(token);return;}
  if(t.kind==='outlook'){await outlookStart(config.profiles.find(p=>p.id===t.profileId)?.accountData,token);return;}
  await command(t.kind==='geo'?'facebook-geo':t.kind+'-start',t.kind==='geo'?JSON.stringify(t.geo):t.profileId,token);
 }
});
const setupRunner=new SetupRunner({
 emit:()=>emit(),
 open:(id:string,url:string)=>{newTab(id,url,false,true);const list=tabs.get(id)||[];const tabId=list[list.length-1]?.id;if(!tabId)throw Error('Не удалось открыть профиль.');selectedTabs.set(id,tabId);cancelTabSleep(tabId);if(id===config.active)selectTab(tabId);else openTab(id,{id:tabId,url,title:'Сетап'});return tabId;},
 contents:(tabId:string)=>{const wc=views.get(tabId)?.webContents;return wc&&!wc.isDestroyed()?wc:null;},
 focus:(id:string,tabId:string)=>{if(config.profiles.some(p=>p.id===id)){config.active=id;selectedTabs.set(id,tabId);switchTo(id);}},
 navigate:(tabId:string,url:string)=>new Promise<void>(resolve=>{const wc=views.get(tabId)?.webContents;if(!wc||wc.isDestroyed())return resolve();const done=()=>{wc.removeListener('did-stop-loading',done);resolve();};wc.once('did-stop-loading',done);wc.loadURL(url).catch(()=>done());setTimeout(done,15000);}),
 facebookId:(id:string)=>checkedFacebookId(id),
 name:(id:string)=>config.profiles.find(p=>p.id===id)?.name||''
});
function inoteRequest(url:string,method='GET',body='',signal?:AbortSignal){
 return new Promise<{status:number;location:string;body:string}>((resolve,reject)=>{
  const req=httpsRequest(url,{method,signal,headers:body?{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','Content-Length':Buffer.byteLength(body)}:{}},res=>{
   const chunks:Buffer[]=[];
   res.on('data',c=>chunks.push(c));
   res.on('end',()=>resolve({status:res.statusCode||0,location:String(res.headers.location||''),body:Buffer.concat(chunks).toString('utf8')}));
  });
  req.on('error',reject);
  if(body)req.write(body);
  req.end();
 });
}
let inoteBusy=false;
let inoteController:AbortController|null=null;
let rentryBusy=false;
let rentryController:AbortController|null=null;
let automationEpoch=0;
let automationStopMessage='';
async function inoteCreate(text:string,signal?:AbortSignal){
 signal?.throwIfAborted();
 const created=await inoteRequest('https://inote.net/','GET','',signal);
 signal?.throwIfAborted();
 const location=created.location||(created.body.match(/https:\/\/inote\.net\/[A-Za-z0-9]+/)||[])[0]||'';
 const noteUrl=new URL(location,'https://inote.net/').href.replace(/\/$/,'');
 if(!/^https:\/\/inote\.net\/[A-Za-z0-9]+$/.test(noteUrl))throw Error('inote не выдал ссылку: '+(created.location||created.status));
 const saved=await inoteRequest(noteUrl,'POST','text='+encodeURIComponent(text),signal);
 if(saved.status>=400)throw Error('inote не сохранил заметку.');
 return noteUrl;
}
async function rentryCreateViaBrowser(profileId:string,text:string,signal?:AbortSignal){
 signal?.throwIfAborted();
 // Open rentry.co in a separate tab of this profile.
 newTab(profileId,'https://rentry.co/',true,true);
 const list=tabs.get(profileId)||[];
 const tabId=list[list.length-1]?.id;
 if(!tabId)throw Error('Не удалось открыть вкладку rentry.');
 const started=Date.now();
 let wc:WebContents|null=null;
 while(Date.now()-started<45000){
  signal?.throwIfAborted();
  const view=views.get(tabId);
  if(view&&!view.webContents.isDestroyed()){
   wc=view.webContents;
   if(!wc.isLoading()&&wc.getURL().startsWith('https://rentry.co/')){
    const ready=await wc.executeJavaScript('!!(document.querySelector(".CodeMirror")&&document.querySelector(".CodeMirror").CodeMirror&&document.getElementById("submitButton"))').catch(()=>false);
    if(ready)break;
   }
  }
  await new Promise(r=>setTimeout(r,400));
 }
 if(!wc||wc.isDestroyed())throw Error('Вкладка rentry не загрузилась за 45 секунд.');
 signal?.throwIfAborted();
 // Set text via CodeMirror (plain textarea.value is ignored by the editor) and click Go.
 const inserted=await wc.executeJavaScript(`
  (function(){
   const cmEl=document.querySelector('.CodeMirror');
   const cm=cmEl&&cmEl.CodeMirror;
   if(!cm)return false;
   cm.setValue(${JSON.stringify(rentryLiteral(text))});
   if(cm.getValue()!==${JSON.stringify(rentryLiteral(text))})return false;
   const btn=document.getElementById('submitButton');
   if(!btn)return false;
   btn.click();
   return true;
  })()
 `).catch(()=>false);
 if(!inserted)throw Error('Не удалось вставить текст или нажать Go на rentry.co.');
 // Wait for redirect to the generated note URL.
 const waitStart=Date.now();
 let noteUrl='';
 while(Date.now()-waitStart<30000){
  signal?.throwIfAborted();
  const url=wc.getURL().replace(/\/$/,'');
  if(/^https:\/\/rentry\.co\/[a-z0-9]+$/i.test(url)&&url!=='https://rentry.co'){
   noteUrl=url;
   break;
  }
  await new Promise(r=>setTimeout(r,400));
 }
 if(!noteUrl)throw Error('rentry не выдал ссылку после нажатия Go.');
 // Only report success when the displayed code block preserves every byte.
 const verifyStart=Date.now();
 while(Date.now()-verifyStart<15000){
  signal?.throwIfAborted();
  if(wc.isDestroyed())break;
  if(!wc.isLoading()&&wc.getURL().replace(/\/$/,'')===noteUrl){
   const exact=await wc.executeJavaScript(rentryVerifyScript(text)).catch(()=>false);
   if(exact)return noteUrl;
  }
  await new Promise(r=>setTimeout(r,400));
 }
 throw Error('Rentry: заметка создана, но точность опубликованного текста не подтверждена. Не импортируй её cookies; используй прямое копирование Cookies JSON.');
}
function current(){return views.get(activeTab()||'')?.webContents;}
function proxyDisplayDetails(p:{name:string;proxy:ProxySettings}):string {
 try{
  const password=p.proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(p.proxy.passwordEncrypted,'base64')):'';
  return p.proxy.server+(p.proxy.username?':'+p.proxy.username+':'+password:'')+'@'+p.name;
 }catch{return p.proxy.server+' · Не удалось расшифровать пароль';}
}
type TwoFaJob={profileId:string;tabId:string;running:boolean;phase:string;message:string;generation:number;queuePaused?:boolean};
let twoFaJob:TwoFaJob|null=null;
let twoFaGeneration=0;
let twoFaSecretVersion=0;
function twoFaSnapshot(){return twoFaJob?{...twoFaJob}:undefined;}
function twoFaSet(job:TwoFaJob,phase:string,message:string){if(twoFaJob!==job)return;job.phase=phase;job.message=message;emit();}
function twoFaStop(message='Остановлено пользователем.'){twoFaGeneration++;if(twoFaJob){twoFaJob.running=false;twoFaJob.phase='stopped';twoFaJob.message=message;emit();}}
function twoFaStoredSecret(profileId:string){
 const profile=config.profiles.find(p=>p.id===profileId);
 if(!profile)return '';
 if(!profile.twoFactorSecretEncrypted){try{return parseFacebookData(profile.accountData||'',{allowInvalidCookies:true}).secret||'';}catch{return '';}}
 try{return safeStorage.decryptString(Buffer.from(profile.twoFactorSecretEncrypted,'base64'));}catch{return '';}
}
function twoFaStoreSecret(profileId:string,secret:string,markerRunId?:string,storedAt?:number){
 const normalized=secret.replace(/[\s-]/g,'').toUpperCase();
 decodeSecret(normalized);
 if(!safeStorage.isEncryptionAvailable())throw Error('Защищённое хранилище 2FA недоступно.');
 const profile=config.profiles.find(p=>p.id===profileId);if(!profile)throw Error('Профиль не найден.');
 const same=!!profile.twoFactorSecretEncrypted&&twoFaStoredSecret(profileId)===normalized;
 // An older recovered worker must never replace a newer 2FA enrollment.
 if(!same&&storedAt&&(profile.twoFactorSecretStoredAt||0)>storedAt)return;
 if(!same){
  profile.twoFactorSecretEncrypted=safeStorage.encryptString(normalized).toString('base64');
  profile.twoFactorSecretStoredAt=storedAt&&storedAt>0?storedAt:Date.now();
  save(); // Do not proceed to Enter code until this write succeeds.
 }
 if(farmWorkerBootstrap)writeFarmTwoFaCheckpoint(); // Crash-safe checkpoint first.
 const runId=markerRunId||farmWorkerBootstrap?.runId||'manual';
 const id='2fa-secret:'+profileId+':'+runId;
 const existing=farmHistories.get(profileId)?.entries.some((item:any)=>item.id===id);
 if(!existing)addFarmHistory(profileId,{entries:[{id,kind:'2FA',message:'Секрет 2FA сохранён в защищённых данных профиля. Доступен ниже в Processing для копирования.',at:Date.now()}]});
 if(!same){twoFaSecretVersion++;emit();}
}
function twoFaCode(secret:string){
 const bytes=Buffer.from(decodeSecret(secret));
 const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',bytes).update(b).digest();bytes.fill(0);
 const o=digest[digest.length-1]&15;
 const n=((digest[o]&127)<<24)|(digest[o+1]<<16)|(digest[o+2]<<8)|digest[o+3];
 return String(n%1000000).padStart(6,'0');
}
// Send a physical mouse event to this exact webview. Some Facebook method
// pickers ignore HTMLElement.click() because their React handlers listen for
// trusted pointer events on the option row / radio input.
async function fbLoginPointerClick(wc:WebContents,point:{x:number;y:number}|null|undefined){
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return false;
 let attachedHere=false,pressed=false;
 try{
  if(!wc.debugger.isAttached()){wc.debugger.attach('1.3');attachedHere=true;}
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x,y:point.y});
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
  pressed=true;
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  pressed=false;
  return true;
 }catch{return false;}
 finally{
  if(pressed){try{await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseReleased',x:point!.x,y:point!.y,button:'left',clickCount:1});}catch{}}
  if(attachedHere){try{if(wc.debugger.isAttached())wc.debugger.detach();}catch{}}
 }
}
async function fbLoginPressEnter(wc:WebContents){
 let attachedHere=false;
 try{
  if(!wc.debugger.isAttached()){wc.debugger.attach('1.3');attachedHere=true;}
  const key={key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13};
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'rawKeyDown',...key});
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',...key});
  return true;
 }catch{return false;}
 finally{if(attachedHere){try{if(wc.debugger.isAttached())wc.debugger.detach();}catch{}}}
}
type FbLoginJob={profileId:string;tabId:string;running:boolean;phase:string;message:string;generation:number;queuePaused?:boolean;manualRequestId?:string;mobile?:boolean};
let fbLoginJob:FbLoginJob|null=null;
let fbLoginGeneration=0;
function fbLoginSnapshot(){return fbLoginJob?{...fbLoginJob}:undefined;}
function fbLoginSet(job:FbLoginJob,phase:string,message:string){if(fbLoginJob!==job||job.phase===phase&&job.message===message)return;job.phase=phase;job.message=message;emit();}
function fbLoginStop(message='Логин FB остановлен пользователем.'){
 fbLoginGeneration++;
 if(fbLoginJob){fbLoginJob.running=false;fbLoginJob.phase='stopped';fbLoginJob.message=message;emit();}
}
// Farm mobile login opens the phone site, fills the profile login and password,
// then presses the blue Log in button. Later screens stay in the same loop.
async function startFarmMobileLogin(profileId:string,token:object){
 if(!farmQueue.owns(token)||config.active!==profileId)return;
 if(fbLoginJob?.running)throw Error('Вход Facebook уже запущен.');
 newTab(profileId,MANUAL_MOBILE_LOGIN_URL,true,false,true);
 const tabId=activeTab();
 if(!tabId||!views.get(tabId)||!mobileTabs.has(tabId))throw Error('Не удалось открыть мобильный вход.');
 await fbLoginMobileStart(config.profiles.find(p=>p.id===profileId)?.accountData);
}
function finishManualMobileLogin(requestId:string){
 const task=farmQueue.active?.task,job=fbLoginJob;
 if(!job||!farmQueue.running()||farmQueue.snapshot().paused||task?.kind!=='loginfbmanualmobile'||task.profileId!==job.profileId)throw Error('Нет текущего ручного входа или очередь на паузе.');
 confirmManualLogin(job,requestId,config.active,activeTab());
 emit();
}
async function fbLoginMobileStart(accountData?:string){
 if(fbLoginJob?.running)throw Error('Логин FB уже запущен.');
 if(!config.active)throw Error('Выбери профиль.');
 if(setupRunner.snapshot().running||twoFaJob?.running||outlookJob?.running)throw Error('Сначала останови текущую автоматизацию.');
 const profileId=config.active;
 const profile=config.profiles.find(p=>p.id===profileId);if(!profile)throw Error('Профиль не найден.');
 let tabId=selectedTabs.get(profileId);
 let tab=tabId?tabs.get(profileId)?.find(t=>t.id===tabId):undefined;
 let view=tabId?views.get(tabId):undefined;
 if(!tabId||!view)throw Error('Не удалось создать вкладку Facebook.');
 // Ensure mobile mode
 if(!mobileTabs.has(tabId)){
  mobileTabs.add(tabId);
  if(tab)tab.mobile=true;
  await applyMobile(view.webContents,true);
  layout();emit();
  let url=view.webContents.getURL()||HOME;
  try{const u=new URL(url);if(u.hostname==='m.facebook.com'){u.hostname='www.facebook.com';url=u.toString();}}catch{}
  await view.webContents.loadURL(url).catch(()=>{});
 }
 const originalData=accountData||profile.accountData||'';
 let parsed:{login:string;password:string;secret:string};
 try{parsed=parseFacebookData(originalData,{allowInvalidCookies:true});}catch{parsed={login:(profile as any).login||'',password:(profile as any).password||'',secret:''};}
 if(parsed.secret&&!profile.twoFactorSecretEncrypted){
  if(safeStorage.isEncryptionAvailable())twoFaStoreSecret(profileId,parsed.secret);
 }
 const secret=twoFaStoredSecret(profileId)||parsed.secret;
 const login=parsed.login||(profile as any).login||'';
 const password=parsed.password||(profile as any).password||'';
 if(!login||!password)throw Error('Нет логина или пароля для входа.');
 const job:FbLoginJob={profileId,tabId,running:true,phase:'starting',message:'Мобильный вход Facebook…',generation:++fbLoginGeneration,mobile:true};
 fbLoginJob=job;emit();
 void (async()=>{
  let manualLoginPrompt='',loginAttempts=0,loginLastAttemptAt=0,loginSticky=false,codeSubmittedAt=0;
  const started=Date.now();
  try{
   while(fbLoginJob===job&&job.running&&job.generation===fbLoginGeneration){
    if(job.queuePaused){await new Promise(r=>setTimeout(r,300));continue;}
    const wc=views.get(tabId)?.webContents;
    if(!wc||wc.isDestroyed()){fbLoginSet(job,'manual','Вкладка закрыта.');break;}
    if(Date.now()-started>900000){fbLoginSet(job,'manual','Мобильный вход не завершился за 15 минут. Страница оставлена открытой.');break;}
    const currentURL=wc.getURL();
    if(!currentURL||currentURL==='about:blank'||wc.isLoading()){
     fbLoginSet(job,manualLoginPrompt?'assist':'waiting',manualLoginPrompt||'Ожидаем загрузку страницы…');
     await new Promise(r=>setTimeout(r,500));continue;
    }
    try{const host=new URL(currentURL).hostname.toLowerCase();if(host!=='facebook.com'&&!host.endsWith('.facebook.com')){fbLoginSet(job,'manual','Открыт не Facebook.');break;}}catch{await new Promise(r=>setTimeout(r,600));continue;}
    const state=await wc.executeJavaScript(mobileLoginProbeScript).catch(()=>({kind:'waiting'}));
    const kind=String(state?.kind||'waiting');
    if(kind!=='login'&&kind!=='waiting'){loginAttempts=0;loginSticky=false;}
    if(kind==='unable-to-login'){
     manualLoginPrompt='Facebook сообщает об ошибке входа. Проверь страницу. Когда снова появится форма, логин и пароль заполнятся сами.';
     fbLoginSet(job,'assist',manualLoginPrompt);
     await new Promise(r=>setTimeout(r,1500));
     continue;
    }
    if(kind==='login'){
     if(loginAttempts>=3){
      manualLoginPrompt='Форма входа остаётся после трёх попыток. Проверь данные и нажми синюю Log in — сценарий продолжится.';
      fbLoginSet(job,'assist',manualLoginPrompt);
      await new Promise(r=>setTimeout(r,1500));
      continue;
     }
     if(loginSticky&&Date.now()-loginLastAttemptAt<8000){await new Promise(r=>setTimeout(r,800));continue;}
     const filled=Boolean(await wc.executeJavaScript(mobileLoginFillScript(login,password)).catch(()=>false));
     if(fbLoginJob!==job||!job.running||job.generation!==fbLoginGeneration)break;
     if(!filled){
      loginAttempts++;loginLastAttemptAt=Date.now();loginSticky=true;
      manualLoginPrompt='Не удалось заполнить логин или пароль. Проверь данные и заполни недостающие данные.';
      fbLoginSet(job,'assist',manualLoginPrompt);
      await new Promise(r=>setTimeout(r,1500));
      continue;
     }
     await new Promise(r=>setTimeout(r,400));
     if(fbLoginJob!==job||!job.running||job.generation!==fbLoginGeneration||wc.isLoading())continue;
     const clickedDom=Boolean(await wc.executeJavaScript(mobileLoginClickScript('login')).catch(()=>false));
     const point=await wc.executeJavaScript(mobileLoginPointScript()).catch(()=>null);
     const clickedMouse=await fbLoginPointerClick(wc,point);
     if(clickedMouse)await fbLoginPressEnter(wc);
     const clicked=clickedMouse||clickedDom;
     loginAttempts++;loginLastAttemptAt=Date.now();loginSticky=true;
     manualLoginPrompt='';
     fbLoginSet(job,clicked?'waiting':'assist',clicked?'Заполнили логин и пароль, нажали синюю Log in.':'Поля заполнены, но синяя кнопка Log in не нажалась. Повторяю.');
     await new Promise(r=>setTimeout(r,1200));
     continue;
    }
    if(['captcha','code','save-login','back-to-facebook','done'].includes(kind)){
     manualLoginPrompt='';
    }
    if(kind==='captcha'){
     fbLoginSet(job,'assist','Помоги пройти капчу. После прохождения сценарий продолжится сам.');
     await new Promise(r=>setTimeout(r,1200));
     continue;
    }
    if(kind==='code'){
     if(codeSubmittedAt&&Date.now()-codeSubmittedAt<20000){await new Promise(r=>setTimeout(r,1000));continue;}
     const secondsLeft=30-Math.floor(Date.now()/1000)%30;
     if(secondsLeft<6){await new Promise(r=>setTimeout(r,(secondsLeft+1)*1000));continue;}
     const code=twoFaCode(secret);
     const inserted=Boolean(await wc.executeJavaScript(facebookLoginCodeScript(code)).catch(()=>false));
     if(inserted){
      await new Promise(r=>setTimeout(r,300));
      const ok=Boolean(await wc.executeJavaScript(mobileLoginClickScript('continue')).catch(()=>false));
      if(ok){codeSubmittedAt=Date.now();fbLoginSet(job,'waiting','Ввели код 2FA и нажали Continue…');}
      else fbLoginSet(job,'assist','Код введён. Нажми Continue вручную — сценарий продолжится.');
     }else fbLoginSet(job,'assist','Не удалось вставить код 2FA. Вставь вручную и нажми Continue.');
     await new Promise(r=>setTimeout(r,1200));
     continue;
    }
    if(kind==='save-login'){
     const ok=Boolean(await wc.executeJavaScript(mobileLoginClickScript('save')).catch(()=>false));
     fbLoginSet(job,ok?'waiting':'assist',ok?'Нажали Save.':'Нажми Save вручную — сценарий продолжится.');
     await new Promise(r=>setTimeout(r,1200));
     continue;
    }
    if(kind==='back-to-facebook'){
     const ok=Boolean(await wc.executeJavaScript(mobileLoginClickScript('back')).catch(()=>false));
     fbLoginSet(job,ok?'waiting':'assist',ok?'Нажали Back to Facebook.':'Нажми Back to Facebook вручную.');
     await new Promise(r=>setTimeout(r,1500));
     continue;
    }
    if(kind==='done'){
     if(mobileTabs.has(tabId)){
      mobileTabs.delete(tabId);
      if(tab)tab.mobile=false;
      await applyMobile(wc,false);
      layout();emit();
      let url=wc.getURL()||HOME;
      try{const u=new URL(url);if(u.hostname==='m.facebook.com'){u.hostname='www.facebook.com';url=u.toString();}}catch{}
      await wc.loadURL(url).catch(()=>{});
     }
     fbLoginSet(job,'done','Успешный вход. Мобильный режим выключен.');
     job.running=false;
     break;
    }
    fbLoginSet(job,manualLoginPrompt?'assist':'waiting',manualLoginPrompt||'Ожидаем следующий экран…');
    await new Promise(r=>setTimeout(r,1000));
   }
  }catch(e){fbLoginSet(job,'manual','Ошибка мобильного входа: '+(e instanceof Error?e.message:String(e)));}
  finally{job.running=false;emit();}
 })();
}
async function fbLoginStart(accountData?:string,farmToken?:object){
 if(fbLoginJob?.running)throw Error('Логин FB уже запущен.');
 if(!config.active)throw Error('Выбери профиль.');
 if((farmQueue.running()&&!farmToken)||setupRunner.snapshot().running||twoFaJob?.running||outlookJob?.running)throw Error('Сначала останови текущую автоматизацию.');
 if(farmToken&&!farmQueue.owns(farmToken))return;
 const profileId=config.active;
 const profile=config.profiles.find(p=>p.id===profileId);if(!profile)throw Error('Профиль не найден.');
 // Switching the FARM queue to a new profile creates its webview before
 // prepareSession() finishes. An empty getURL() at this point is normal,
 // not a reason to stop the whole queue.
 let tabId=selectedTabs.get(profileId);
 let tab=tabId?tabs.get(profileId)?.find(t=>t.id===tabId):undefined;
 let view=tabId?views.get(tabId):undefined;
 if(farmToken){
  const candidateURL=view?.webContents.getURL()||tab?.url||'';
  const candidateHost=(()=>{try{return new URL(candidateURL).hostname.toLowerCase();}catch{return '';}})();
  if(candidateHost&&candidateHost!=='facebook.com'&&!candidateHost.endsWith('.facebook.com')){
   // Never replace a pinned inbox or an unrelated site in the profile.
   newTab(profileId,HOME,true);
   tabId=selectedTabs.get(profileId);
   tab=tabId?tabs.get(profileId)?.find(t=>t.id===tabId):undefined;
   view=tabId?views.get(tabId):undefined;
  }
 }
 if(!tabId||!view)throw Error('Не удалось создать вкладку Facebook.');
 // A known non-Facebook page remains an error for an explicit single-profile run.
 const initialURL=view.webContents.getURL()||tab?.url||'';
 if(!farmToken&&initialURL){
  try{const host=new URL(initialURL).hostname.toLowerCase();if(host!=='facebook.com'&&!host.endsWith('.facebook.com'))throw Error('Открой Facebook перед запуском Логин FB.');}
  catch(error){throw Error(error instanceof Error?error.message:'Открой Facebook перед запуском Логин FB.');}
 }
 const originalData=accountData||profile.accountData||'';
 let parsed:{login:string;password:string;secret:string};
 try{parsed=parseFacebookData(originalData,{allowInvalidCookies:true});}catch{parsed={login:(profile as any).login||'',password:(profile as any).password||'',secret:''};}
 if(parsed.secret&&!profile.twoFactorSecretEncrypted){
  if(safeStorage.isEncryptionAvailable())twoFaStoreSecret(profileId,parsed.secret);
 }
 const secret=twoFaStoredSecret(profileId)||parsed.secret;
 const job:FbLoginJob={profileId,tabId,running:true,phase:'starting',message:'Ожидаем форму входа Facebook…',generation:++fbLoginGeneration};
 fbLoginJob=job;emit();
 void (async()=>{
  let previousAction='',lastAction=0,loginAttempts=0,loginLastAttemptAt=0,codeSubmittedAt=0,codeFieldWaitingSince=0,appSelectionAttempts=0,appContinueAttempts=0,appLastContinueAt=0,invalidRequestRestarts=0;
  const started=Date.now();
  try{
   while(fbLoginJob===job&&job.running&&job.generation===fbLoginGeneration){
    if(job.queuePaused){await new Promise(r=>setTimeout(r,300));continue;}
    const wc=views.get(tabId)?.webContents;
    if(!wc||wc.isDestroyed()){fbLoginSet(job,'manual','Вкладка закрыта. Повтори запуск Логин FB.');break;}
    if(Date.now()-started>600000){fbLoginSet(job,'manual','Вход не завершился за 10 минут. Проверь экран и повтори автоматизацию.');break;}
    // A newly opened profile has an empty URL while its proxy and session are
    // being prepared. Wait for the *current* webview to finish loading before
    // interacting with any login fields. This is especially important for
    // the second and subsequent profiles in a FARM queue.
    const currentURL=wc.getURL();
    if(!currentURL||currentURL==='about:blank'||wc.isLoading()){
     fbLoginSet(job,'waiting',Date.now()-started>25000?'Ожидаем загрузку Facebook. Проверь прокси или обнови вкладку вручную.':'Ожидаем загрузку страницы входа Facebook…');
     await new Promise(r=>setTimeout(r,450));continue;
    }
    try{const host=new URL(currentURL).hostname.toLowerCase();if(host!=='facebook.com'&&!host.endsWith('.facebook.com')){fbLoginSet(job,'manual','Открыт не Facebook. Сценарий остановлен без передачи данных.');break;}}catch{fbLoginSet(job,'waiting','Ожидаем адрес Facebook…');await new Promise(r=>setTimeout(r,600));continue;}
    const state=await wc.executeJavaScript(facebookLoginProbeScript).catch(()=>({kind:'waiting'}));
    const kind=String(state?.kind||'waiting');
    if(kind==='waiting'&&state?.reason==='2fa-input-loading'){
     if(!codeFieldWaitingSince)codeFieldWaitingSince=Date.now();
     if(Date.now()-codeFieldWaitingSince>12000){fbLoginSet(job,'assist','Экран 2FA открыт, но поле Code пока не найдено. Можешь помочь вручную — после перехода продолжу сам.');await new Promise(r=>setTimeout(r,900));continue;}
    }else codeFieldWaitingSince=0;
    if(kind!=='choose-app'){appSelectionAttempts=0;appContinueAttempts=0;appLastContinueAt=0;}
    if(kind==='done'){fbLoginSet(job,'done','Вход в Facebook выполнен.');break;}
    if(kind==='invalid-request'){
     if(invalidRequestRestarts>=2){
      fbLoginSet(job,'assist','Facebook дважды ответил Invalid request. Автоматический перезапуск остановлен; проверь экран вручную.');
      await new Promise(r=>setTimeout(r,1100));continue;
     }
     invalidRequestRestarts++;
     fbLoginSet(job,'recovering',`Facebook показал Invalid request. Возвращаемся кнопкой Facebook и повторяем вход (${invalidRequestRestarts}/2)…`);
     // This is exactly the toolbar's `home` action on the login job's own tab.
     // Do not click the modal's OK or reuse its expired encrypted_context URL.
     previousAction='';lastAction=0;loginAttempts=0;loginLastAttemptAt=0;
     codeSubmittedAt=0;codeFieldWaitingSince=0;
     appSelectionAttempts=0;appContinueAttempts=0;appLastContinueAt=0;
     try{await wc.loadURL(HOME);}catch{
      fbLoginSet(job,'waiting','Переход на главную Facebook не завершился. Ожидаем загрузку и проверяем экран…');
     }
     if(!job.running||job.generation!==fbLoginGeneration)break;
     await new Promise(r=>setTimeout(r,700));continue;
    }
    if(kind!=='login')loginAttempts=0;
    if(kind==='manual'){fbLoginSet(job,'assist',String(state.message||'Требуется ручная проверка Facebook.')+' Выполни шаг вручную — сценарий продолжит со следующего распознанного экрана.');await new Promise(r=>setTimeout(r,1100));continue;}
    if(kind==='login'){
     const elapsed=Date.now()-loginLastAttemptAt;
     if(loginAttempts>=3){fbLoginSet(job,'assist','Форма входа остаётся открытой после трёх попыток. Проверь данные и войди вручную; после перехода сценарий продолжит.');await new Promise(r=>setTimeout(r,1100));continue;}
     if(loginLastAttemptAt&&elapsed<10000){await new Promise(r=>setTimeout(r,850));continue;}
    }else if(kind===previousAction&&lastAction&&kind!=='choose-app'){
     if(Date.now()-lastAction<16000){await new Promise(r=>setTimeout(r,900));continue;}
     fbLoginSet(job,'assist','Facebook остался на прежнем экране. Выполни нужный шаг вручную — сценарий продолжит после перехода.');
     await new Promise(r=>setTimeout(r,1100));continue;
    }
    let ok=false;
    if(kind==='saved-profile'){
     ok=Boolean((await wc.executeJavaScript(savedFacebookScript('continue')).catch(()=>null))?.ok);
     fbLoginSet(job,ok?'continue':'waiting',ok?'Нажали Continue сохранённого профиля. Ждём поле пароля…':'Ожидаем экран сохранённого профиля…');
    }else if(kind==='saved-password'){
     if(!parsed.password){fbLoginSet(job,'manual','Нет пароля Facebook в данных профиля.');break;}
     ok=Boolean((await wc.executeJavaScript(savedFacebookScript('fill',parsed.password)).catch(()=>null))?.ok);
     if(ok){
      await new Promise(r=>setTimeout(r,350));
      if(!job.running||job.queuePaused||job.generation!==fbLoginGeneration)continue;
      ok=!wc.isLoading()&&Boolean((await wc.executeJavaScript(savedFacebookScript('submit',parsed.password)).catch(()=>null))?.ok);
     }
     fbLoginSet(job,ok?'login':'waiting',ok?'Заполнили пароль сохранённого профиля и нажали Log in.':'Ожидаем готовность окна пароля…');
    }else if(kind==='login'){
     if(!parsed.login||!parsed.password){fbLoginSet(job,'manual','Нет логина или пароля. Проверь данные аккаунта и нажми «Заполнить».');break;}
     // Populate exactly the Facebook login fields; never inject the TOTP secret into the page.
     const login=JSON.stringify(parsed.login),password=JSON.stringify(parsed.password);
     ok=Boolean(await wc.executeJavaScript(`(() => {const email=document.querySelector('input[name="email"],input[id="email"],input[autocomplete="username"]');const pass=document.querySelector('input[name="pass"],input[id="pass"],input[autocomplete="current-password"]');if(!email||!pass)return false;const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};set(email,${login});set(pass,${password});return true;})()`).catch(()=>false));
     if(ok){await new Promise(r=>setTimeout(r,350));if(!wc.isLoading())ok=Boolean(await wc.executeJavaScript(facebookLoginClickScript('login')).catch(()=>false));else ok=false;}
     loginAttempts++;loginLastAttemptAt=Date.now();
     fbLoginSet(job,ok?'login':'waiting',ok?'Заполнили логин и пароль, нажали Log in. Ожидаем следующий экран…':'Форма входа ещё не готова. Повторим проверку после загрузки.');
    }else if(kind==='choose-other'){
     ok=Boolean(await wc.executeJavaScript(facebookLoginClickScript('other')).catch(()=>false));
     fbLoginSet(job,ok?'other':'manual',ok?'Выбираем другой способ подтверждения.':'Кнопка Try another way не найдена.');
    }else if(kind==='choose-app'){
     // Clicking a radio or Continue is NOT evidence that Facebook advanced.
     // Prefer trusted CDP pointer input; confirm the selected radio and then
     // confirm that the *page state* actually changed before calling it done.
     previousAction='';lastAction=0;
     let selected=Boolean(await wc.executeJavaScript(facebookLoginAppSelectedScript).catch(()=>false));
     if(!selected&&appSelectionAttempts<3){
      appSelectionAttempts++;
      // Prefer the whole option row: Meta's custom visual radio may intercept
      // mouse events targeted at the tiny underlying input.
      const rowPoint=await wc.executeJavaScript(facebookLoginAppRowPointScript).catch(()=>null);
      let clicked=rowPoint?.selected===true||await fbLoginPointerClick(wc,rowPoint);
      if(!clicked){const radioPoint=await wc.executeJavaScript(facebookLoginAppPointScript).catch(()=>null);clicked=radioPoint?.selected===true||await fbLoginPointerClick(wc,radioPoint);}
      if(!clicked)clicked=Boolean(await wc.executeJavaScript(facebookLoginChooseAppScript).catch(()=>false));
      if(clicked){
       for(let attempt=0;attempt<5&&!selected&&job.running;attempt++){
        await new Promise(r=>setTimeout(r,260));
        selected=Boolean(await wc.executeJavaScript(facebookLoginAppSelectedScript).catch(()=>false));
       }
      }
      // CDP may accept a mouse event without Meta changing its custom radio.
      // After two verified failures, try a scoped row click inside the same webview.
      if(!selected&&appSelectionAttempts>=2){
       const domClicked=Boolean(await wc.executeJavaScript(facebookLoginChooseAppScript).catch(()=>false));
       if(domClicked){
        for(let attempt=0;attempt<4&&!selected&&job.running;attempt++){
         await new Promise(r=>setTimeout(r,250));
         selected=Boolean(await wc.executeJavaScript(facebookLoginAppSelectedScript).catch(()=>false));
        }
       }
      }
     }
     if(!selected){
      const diag=await wc.executeJavaScript(facebookLoginAppDiagnosticScript).catch(()=>null);
      const info=diag?` [окно=${diag.pickerOpen?'да':'нет'}, строка=${diag.optionFound?'да':'нет'}, radio=${diag.radioCandidates}, отмечено=${diag.nativeChecked?'DOM':diag.visualChecked?'визуально':'нет'}, Continue=${diag.continueFound?'да':'нет'}]`:'';
      fbLoginSet(job,'assist',(appSelectionAttempts<3?'Выбираем Authentication app…':'Не получилось выбрать Authentication app. Выбери её вручную — сценарий продолжит.')+info);
     }else if(appContinueAttempts<3&&Date.now()-appLastContinueAt>=2300){
      appContinueAttempts++;
      appLastContinueAt=Date.now();
      const point=await wc.executeJavaScript(facebookLoginContinuePointScript).catch(()=>null);
      let clicked=point?await fbLoginPointerClick(wc,point):false;
      if(!clicked)clicked=Boolean(await wc.executeJavaScript(facebookLoginModalContinueClickScript).catch(()=>false));
      let advanced=false;
      if(clicked){
       for(let attempt=0;attempt<5&&!advanced&&job.running;attempt++){
        await new Promise(r=>setTimeout(r,340));
        const next=await wc.executeJavaScript(facebookLoginProbeScript).catch(()=>({kind:'waiting'}));
        advanced=['code','trust','done'].includes(String(next?.kind||''));
       }
      }
      fbLoginSet(job,advanced?'app':'assist',advanced?'Переходим к вводу 2FA-кода.':clicked?'Authentication app выбрана. Нажали Continue, но экран пока не изменился; проверяем переход.':'Authentication app выбрана, но Continue не нажалась. Повторяем попытку.');
     }else if(appContinueAttempts>=3){
      fbLoginSet(job,'assist','Authentication app выбрана, но Facebook не перешёл дальше. Нажми Continue вручную — сценарий продолжит с Code.');
     }else{
      fbLoginSet(job,'app','Authentication app выбрана. Ждём перехода после Continue…');
     }
    }else if(kind==='code'){
     if(!secret){fbLoginSet(job,'assist','Не найден секрет 2FA. Введи код вручную и нажми Continue — сценарий продолжит после перехода.');previousAction=kind;lastAction=Date.now();await new Promise(r=>setTimeout(r,1000));continue;}
     if(codeSubmittedAt&&Date.now()-codeSubmittedAt<25000){await new Promise(r=>setTimeout(r,1100));continue;}
     const secondsLeft=30-Math.floor(Date.now()/1000)%30;
     if(secondsLeft<6){await new Promise(r=>setTimeout(r,(secondsLeft+1)*1000));continue;}
     const code=twoFaCode(secret);
     const inserted=Boolean(await wc.executeJavaScript(facebookLoginCodeScript(code)).catch(()=>false));
     // Facebook/React may enable Continue on the next render, not in the same JS tick.
     if(inserted){await new Promise(r=>setTimeout(r,260));}
     if(inserted&&job.running&&job.generation===fbLoginGeneration){
      ok=Boolean(await wc.executeJavaScript(facebookLoginClickScript('continue')).catch(()=>false));
      if(!ok){await new Promise(r=>setTimeout(r,350));ok=Boolean(await wc.executeJavaScript(facebookLoginClickScript('continue')).catch(()=>false));}
     }
     if(ok)codeSubmittedAt=Date.now();
     fbLoginSet(job,ok?'code':'manual',ok?'Ввели текущий код 2FA и нажали Continue.':'Не удалось заполнить Code или нажать Continue. Проверь экран 2FA вручную.');
    }else if(kind==='trust'){
     ok=Boolean(await wc.executeJavaScript(facebookLoginClickScript('trust')).catch(()=>false));
     fbLoginSet(job,ok?'trust':'manual',ok?'Нажали Trust this device.':'Кнопка Trust this device не найдена.');
    }else fbLoginSet(job,'waiting','Ожидаем следующий экран Facebook…');
    if(kind!=='waiting'&&kind!=='choose-app'&&ok){previousAction=kind;lastAction=Date.now();}
    // A failed automatic action is not the end of the login: keep observing
    // this same webview so the user can help and automation can resume.
    if(kind!=='waiting'&&!ok&&kind!=='choose-app'&&kind!=='login')fbLoginSet(job,'assist',job.message+' Выполни этот шаг вручную — после перехода сценарий продолжит.');
    await new Promise(r=>setTimeout(r,1150));
   }
  }catch(error){fbLoginSet(job,'manual','Ошибка Логин FB: '+(error instanceof Error?error.message:String(error)));}
  finally{job.running=false;emit();}
 })();
}

async function twoFaStart(farmToken?:object){
 if(twoFaJob?.running)throw Error('Включение 2FA уже выполняется.');
 if(!config.active)throw Error('Выбери профиль.');
 const profileId=config.active;
 if(!config.profiles.some(p=>p.id===profileId))throw Error('Профиль не найден.');
 // Open in a distinct ordinary tab, preserving the pinned Outlook inbox.
 newTab(profileId,TWOFA_URL,true);
 const tabId=activeTab();if(!tabId)throw Error('Не удалось открыть Accounts Centre.');
 const job:TwoFaJob={profileId,tabId,running:true,phase:'starting',message:'Открываем настройки двухфакторной аутентификации…',generation:++twoFaGeneration};
 twoFaJob=job;emit();
 void (async()=>{
  const actions=new Map<string,number>();let unknown=0;let secretSaved=false;
  try{
   for(let tick=0;tick<600&&twoFaJob===job&&job.generation===twoFaGeneration;tick++){
    await new Promise(r=>setTimeout(r,1000));
    if(job.queuePaused){tick--;continue;}
    if(config.active!==profileId){twoFaSet(job,'manual','Вернись к профилю, где включается 2FA.');continue;}
    const wc=views.get(tabId)?.webContents;
    if(!wc||wc.isDestroyed())throw Error('Вкладка 2FA закрыта.');
    if(wc.isLoading())continue;
    const probe=await wc.executeJavaScript(twofaProbeScript).catch(()=>null);
    const phase=probe?.kind||'unknown';
    if(phase==='done'){
      await wc.executeJavaScript(twofaClickDoneScript).catch(()=>false);
      twoFaSet(job,'done','Двухфакторная аутентификация включена.');job.running=false;emit();return;
    }
    if(phase==='email'){
     twoFaSet(job,'manual','Facebook запросил код из Outlook. Открой HOT → Другие, введи полученный код и нажми Next; затем сценарий продолжится.');continue;
    }
    if(phase==='passkey'){
     twoFaSet(job,'manual','Окно предложения passkey. Нажми Not now или закрой его вручную.');continue;
    }
    if(phase==='unknown'){
     unknown++;if(unknown>8)twoFaSet(job,'manual','Ожидаем следующий экран Accounts Centre. При необходимости пройди проверку вручную.');continue;
    }
    unknown=0;
    const now=Date.now();
    if((actions.get(phase)||0)>now-5500)continue;
    actions.set(phase,now);
    if(phase==='landing'){
      const done=await wc.executeJavaScript(twofaClick('Two-factor authentication')).catch(()=>false);
      twoFaSet(job,done?'waiting':'manual',done?'Открываем выбор Facebook-аккаунта…':'Открой Two-factor authentication вручную.');
    }else if(phase==='account'){
      const done=await wc.executeJavaScript(twofaAccountScript).catch(()=>false);
      twoFaSet(job,done?'waiting':'manual',done?'Выбран Facebook-аккаунт.':'Выбери нужный Facebook-аккаунт вручную.');
    }else if(phase==='method'){
      const done=await wc.executeJavaScript(twofaClick('Continue')).catch(()=>false);
      twoFaSet(job,done?'waiting':'manual',done?'Выбрали Authentication app. Ожидаем ключ…':'Нажми Continue для Authentication app.');
    }else if(phase==='secret'){
      if(!secretSaved){
       const key=await wc.executeJavaScript(twofaSecretScript).catch(()=>null);
       if(!key){twoFaSet(job,'manual','Не удалось прочитать секрет 2FA. Скопируй ключ и вставь в поле «Секрет 2FA» сверху; затем нажми Enter code.');continue;}
       try{twoFaStoreSecret(profileId,key);secretSaved=true;}catch{twoFaSet(job,'manual','Не удалось безопасно сохранить ключ 2FA. Скопируй ключ и сохрани вручную.');continue;}
       twoFaSet(job,'secret','Ключ 2FA сохранён в защищённых данных профиля.');
      }
      const done=await wc.executeJavaScript(twofaClick('Enter code')).catch(()=>false);
      if(!done)twoFaSet(job,'manual','Нажми Enter code вручную.');
    }else if(phase==='totp'){
      const secret=twoFaStoredSecret(profileId);
      if(!secret){twoFaSet(job,'manual','Нет сохранённого ключа 2FA. Введи ключ в верхнее поле и повтори.');continue;}
      // Avoid submitting a code in its last three seconds of validity.
      if(30-Math.floor(Date.now()/1000)%30<=3)continue;
      const done=await wc.executeJavaScript(twofaInputScript(twoFaCode(secret))).catch(()=>false);
      if(done){const clicked=await wc.executeJavaScript(twofaClick('Next')).catch(()=>false);twoFaSet(job,clicked?'waiting':'manual',clicked?'Отправили код приложения-аутентификатора.':'Код заполнен. Нажми Next вручную.');}
      else twoFaSet(job,'manual','Поле 6-значного кода не найдено.');
    }else if(phase==='password'){
      const profile=config.profiles.find(p=>p.id===profileId);
      const pwd=profile?.password||'';
      if(!pwd){twoFaSet(job,'manual','Facebook запросил пароль. Нажми «Заполнить» сверху и Continue.');continue;}
      // The Meta password prompt is not always a role=dialog. Use a password-only
      // selector, and look through the permitted Accounts Centre frames.
      const frames=[wc.mainFrame,...wc.mainFrame.framesInSubtree].filter((frame,index,array)=>array.indexOf(frame)===index&&/^https:\/\/accountscenter\.facebook\.com(?:\/|$)/i.test(frame.url));
      let done=false;let passwordFrame=wc.mainFrame;
      for(const frame of frames){
       try{if(await frame.executeJavaScript(twofaPasswordInputScript(pwd))){done=true;passwordFrame=frame;break;}}catch{}
      }
      if(done){
       const clicked=await passwordFrame.executeJavaScript(twofaClick('Continue')).catch(()=>false);
       twoFaSet(job,clicked?'waiting':'manual',clicked?'Пароль заполнен и отправлен. Ожидаем подтверждение…':'Пароль заполнен. Нажми Continue вручную.');
      }else twoFaSet(job,'manual','Поле пароля не найдено. Нажми «Заполнить» вручную, затем Continue.');
    }
   }
   if(twoFaJob===job&&job.running)throw Error('Время ожидания 2FA истекло. Проверь результат вручную.');
  }catch(e){if(twoFaJob===job){job.running=false;twoFaSet(job,'error',e instanceof Error?e.message:'Ошибка 2FA');}}
 })();
}
type OutlookJob={profileId:string;tabId:string;running:boolean;phase:string;message:string;generation:number;queuePaused?:boolean;recoveryEmail?:string};
let outlookJob:OutlookJob|null=null;
let outlookGeneration=0;
function outlookSnapshot(){return outlookJob?{...outlookJob}:undefined;}
function outlookSet(job:OutlookJob,phase:string,message:string){if(outlookJob!==job)return;job.phase=phase;job.message=message;emit();}
function outlookStop(message='Остановлено пользователем.'){
 outlookGeneration++;
 if(outlookJob){outlookJob.running=false;outlookJob.phase='stopped';outlookJob.message=message;emit();}
}
async function outlookStart(accountData?:string,farmToken?:object){
 if(outlookJob?.running)throw Error('Логин Outlook уже выполняется.');
 const profileId=config.active;
 if(!profileId)throw Error('Сначала выбери профиль.');
 const profile=config.profiles.find(p=>p.id===profileId);
 if(!profile)throw Error('Профиль не найден.');
 // Always put HOT on screen first. A missing or malformed mail password
 // must not leave a blocked FARM worker stranded on the Facebook tab.
 await command('mail-open','outlook',farmToken);
 const tabId=activeTab();if(!tabId||!(tabs.get(profileId)||[]).some(t=>t.id===tabId&&t.pinned==='outlook'))throw Error('Не удалось открыть вкладку HOT.');
 let credentials:ReturnType<typeof parseMailCredentials>|null=null;
 let credentialWarning='';
 try{credentials=parseMailCredentials(accountData||profile.accountData||'');if(!credentials.password)credentialWarning='В профиле нет пароля Outlook.';}
 catch(error){credentialWarning=error instanceof Error?error.message:'Не удалось разобрать почтовые данные.';}
 // If data is incomplete, do not end the worker queue on Facebook: keep HOT
 // open and watch for a manually completed sign-in. No guessed credentials.
 const job:OutlookJob={profileId,tabId,running:true,phase:'starting',message:'Открываем Outlook…',generation:++outlookGeneration};
 outlookJob=job;
 if(credentialWarning)outlookSet(job,'manual',credentialWarning+' HOT открыт: войди вручную; после появления входящих FARM продолжится.');
 emit();
 void (async()=>{
  let linked:LinkedOutlookRecovery|null=null;let linkedTabId='';let afterSignInAt=0;let blankReloaded=false;
  let lastAction='';let lastActionTime=0;let missing=0;let recoveryTabId='';let recoveryEmail='';let recoveryStage='';let receivedCode='';let recoveryCheckedAt=0;let continuedAfterUnlockAt=0;let recoveryReloads=0;let unavailableAttempts=0;
  try{
   for(let tick=0;tick<360&&outlookJob===job&&job.generation===outlookGeneration;tick++){
    if(job.queuePaused){await new Promise(r=>setTimeout(r,600));tick--;continue;}
    if(config.active!==profileId){outlookSet(job,'paused','Вернись в профиль, где запущен вход Outlook.');await new Promise(r=>setTimeout(r,900));continue;}
    const wc=views.get(tabId)?.webContents;
    if(!wc||wc.isDestroyed())throw Error('Вкладка Outlook была закрыта.');
    if(wc.isLoading()){outlookSet(job,'loading','Ожидаем загрузку Microsoft…');await new Promise(r=>setTimeout(r,950));continue;}
    const probe=await wc.executeJavaScript(outlookProbeScript).catch(()=>null);
    if(!probe){await new Promise(r=>setTimeout(r,900));continue;}
    const kind=classifyOutlookPage(probe);
    if(kind==='complete'){outlookSet(job,'done','Почтовый ящик Outlook открыт.');job.running=false;emit();return;}
    if(kind==='unavailable'){
     if(unavailableAttempts>=2){outlookSet(job,'manual','Страница Microsoft временно недоступна. Повторный переход Sign in не помог; попробуй позже или продолжи вручную.');await new Promise(r=>setTimeout(r,1800));continue;}
     if(lastAction!=='unavailable'||Date.now()-lastActionTime>14000){
      lastAction='unavailable';lastActionTime=Date.now();unavailableAttempts++;
      const clicked=await wc.executeJavaScript(outlookUnavailableScript).catch(()=>false);
      outlookSet(job,clicked?'retry':'manual',clicked?'Microsoft показала ошибку. Нажали Sign in — ждём форму входа…':'Microsoft временно недоступна. Не удалось найти Sign in, требуется ручное действие.');
     }
     await new Promise(r=>setTimeout(r,900));continue;
    }
    if(kind==='human'){
     // A previously passed check can occasionally redirect back to the locked screen.
     // Refresh once AFTER a successful unblocked Continue, never interact with the challenge itself.
     if(continuedAfterUnlockAt&&Date.now()-continuedAfterUnlockAt<90000&&recoveryReloads<1){
      recoveryReloads++;continuedAfterUnlockAt=0;lastAction='';lastActionTime=0;
      outlookSet(job,'retry','После Continue экран блокировки появился снова. Один раз обновляем страницу и повторяем обычный вход…');
      wc.reload();await new Promise(r=>setTimeout(r,1800));continue;
     }
     outlookSet(job,'manual',recoveryReloads?'Проверка Microsoft появилась повторно после обновления. Требуется ручное подтверждение.':'Требуется проверка Microsoft. Пройди её вручную; после успеха сценарий продолжится.');
    }
    else if(kind==='terms'){
     outlookSet(job,'terms','Microsoft обновила условия. Нажимаем Next…');
     if(lastAction!=='terms'||Date.now()-lastActionTime>12000){
      lastAction='terms';lastActionTime=Date.now();
      const clicked=await wc.executeJavaScript(outlookTermsScript).catch(()=>false);
      outlookSet(job,clicked?'waiting':'manual',clicked?'Next на экране новых условий нажат. Ждём следующий экран.':'Не удалось найти Next. Нажми вручную.');
     }
    }
    else if(kind==='unblocked'){
     outlookSet(job,'waiting','Аккаунт разблокирован. Продолжаем…');
     if(lastAction!=='unblocked'||Date.now()-lastActionTime>12000){
      lastAction='unblocked';lastActionTime=Date.now();
      const clicked=await wc.executeJavaScript(outlookUnblockedScript).catch(()=>false);
      if(clicked)continuedAfterUnlockAt=Date.now();
      if(!clicked)outlookSet(job,'manual','Нажми Continue вручную, затем сценарий продолжится.');
     }
    }
    else if(kind==='passkey'||kind==='stay-signed-in'){
     const key=kind;
     if(lastAction!==key||Date.now()-lastActionTime>8000){
      lastAction=key;lastActionTime=Date.now();
      const done=await wc.executeJavaScript(kind==='passkey'?outlookPasskeyScript:outlookStayScript).catch(()=>false);
      if(done&&kind==='stay-signed-in')afterSignInAt=Date.now();
      outlookSet(job,done?'waiting':'manual',done?(kind==='passkey'?'Создание passkey отменено. Ожидаем следующий экран…':'На вопрос Stay signed in нажали Yes. Ожидаем Outlook…'):(kind==='passkey'?'Отмени создание passkey вручную.':'Нажми Yes вручную.'));
     }
    }
    else if(kind==='recovery'||kind==='code'){
     const verifyingExisting=/verify your email|confirm your email|подтвердите.*почт/i.test(probe.text||'');
     if(linked||(credentials?.backupEmail&&(verifyingExisting||kind==='code'))){
      if(!linked){
       linked=new LinkedOutlookRecovery(credentials!,{active:()=>outlookJob===job&&job.running&&job.generation===outlookGeneration&&!job.queuePaused&&config.active===profileId});
       job.recoveryEmail=credentials!.backupEmail;
      }
      const message=await linked.step(kind,wc,async()=>{
       if(!linkedTabId){
        await command('mail-open','backup',farmToken);
        linkedTabId=(tabs.get(profileId)||[]).find(t=>t.pinned==='backup')?.id||'';
       }
       return views.get(linkedTabId)?.webContents;
      }).catch(()=> 'Не удалось прочитать страницу. Проверь HOT и Fbox вручную.');
      if(outlookJob!==job||!job.running||job.generation!==outlookGeneration)break;
      if(linked.submitted&&config.active===profileId&&!job.queuePaused)selectTab(tabId);
      outlookSet(job,'recovery',message);
      await new Promise(r=>setTimeout(r,900));continue;
     }
     if(verifyingExisting){
      outlookSet(job,'manual','Microsoft просит уже привязанную резервную почту, но её нет в данных профиля. Заполни адрес и код вручную. Новый адрес не создаётся.');
      await new Promise(r=>setTimeout(r,900));continue;
     }
     if((kind==='code'&&!recoveryTabId&&!recoveryEmail)||(kind==='recovery'&&credentials?.backupEmail)){
      outlookSet(job,'manual','Для этого экрана требуется ручное подтверждение сохранённой почты. Новый резервный адрес не создаётся.');
      await new Promise(r=>setTimeout(r,900));continue;
     }
     if(!recoveryTabId){
      const existing=(tabs.get(profileId)||[]).find(t=>{try{return new URL(t.url).hostname==='smvmail.com';}catch{return false;}});
      if(!existing){newTab(profileId,'https://smvmail.com/',false,true);recoveryTabId=(tabs.get(profileId)||[]).at(-1)?.id||'';}
      else{recoveryTabId=existing.id;openTab(profileId,existing);}
      recoveryStage='created';
      outlookSet(job,'recovery','Открыта вкладка SMVMail. Создаём резервный адрес…');
     }
     const auxiliary=views.get(recoveryTabId)?.webContents;
     if(!auxiliary||auxiliary.isDestroyed()){outlookSet(job,'manual','Вкладка SMVMail закрыта. Открой её вручную.');}
     else if(auxiliary.isLoading()){outlookSet(job,'recovery','Ожидаем загрузку SMVMail…');}
     else if(!recoveryEmail){
      if(recoveryStage==='created'){
       const result=await auxiliary.executeJavaScript(smvGenerateScript).catch(()=>null);
       recoveryStage=result?.clicked?'generated':'manual';
       outlookSet(job,result?.clicked?'recovery':'manual',result?.clicked?'Генерируем новый адрес SMVMail…':'Не найдена кнопка Generate a random address. Помоги вручную.');
      }else{
       const result=await auxiliary.executeJavaScript(smvReadScript).catch(()=>null);
       if(result?.address){recoveryEmail=result.address;job.recoveryEmail=recoveryEmail;try{keepOutlookRecoveryEmail(profileId,recoveryEmail);}catch(error){console.warn('Не удалось сохранить резервную почту:',error instanceof Error?error.message:'ошибка');}emit();recoveryStage='inbox';await auxiliary.executeJavaScript(smvCopyScript).catch(()=>null);outlookSet(job,'recovery','Адрес получен и скопирован. Открываем View inbox…');}
       else outlookSet(job,'recovery','Ожидаем появления адреса SMVMail…');
      }
     }else if(recoveryStage==='inbox'){
      const result=await auxiliary.executeJavaScript(smvInboxScript).catch(()=>null);
      recoveryStage=result?.clicked?'inbox-open':'manual';
      outlookSet(job,result?.clicked?'recovery':'manual',result?.clicked?'Открываем входящие SMVMail…':'Не найдена кнопка View inbox. Открой вручную.');
     }else if(kind==='recovery'&&recoveryStage!=='waiting-code'&&recoveryStage!=='code-submitted'){
      if(lastAction!=='recovery-submit'||Date.now()-lastActionTime>6000){
       const result=await wc.executeJavaScript(microsoftRecoveryScript(recoveryEmail)).catch(()=>null);
       if(result?.status==='human'){outlookSet(job,'manual','Проверка Microsoft — выполни вручную.');}
       else if(result?.status==='address-submitted'){lastAction='recovery-submit';lastActionTime=Date.now();recoveryStage='waiting-code';outlookSet(job,'recovery','Резервный адрес отправлен Microsoft. Ожидаем письмо с кодом…');}
       else if(result?.status==='opened-add-email'){lastAction='recovery-submit';lastActionTime=Date.now();outlookSet(job,'recovery','Открываем форму добавления адреса…');}
       else if(result?.status==='address-filled'){outlookSet(job,'manual','Адрес заполнен; нажми Next вручную.');}
       else outlookSet(job,'recovery','Ожидаем форму добавления резервной почты…');
      }
     }else if(kind==='code'||recoveryStage==='waiting-code'||recoveryStage==='code-submitted'){
      if(Date.now()-recoveryCheckedAt>2500){
       recoveryCheckedAt=Date.now();
       const result=await auxiliary.executeJavaScript(smvCodeScript).catch(()=>null);
       if(result?.status==='code'&&/^\d{4,8}$/.test(result.code||'')){
        receivedCode=result.code;
        const put=await wc.executeJavaScript(microsoftCodeScript(receivedCode)).catch(()=>null);
        receivedCode='';
        if(put?.status==='code-submitted'){outlookSet(job,'waiting','Код из письма отправлен. Ожидаем Outlook…');recoveryStage='code-submitted';}
        else if(put?.status==='code-filled')outlookSet(job,'manual','Код введён. Нажми Next вручную.');
        else outlookSet(job,'manual','Код найден, но поле Microsoft не обнаружено. Введи код вручную.');
       }else if(result?.status==='opening-mail')outlookSet(job,'recovery','Письмо Microsoft найдено. Открываем письмо…');
       else if(result?.status==='waiting-open')outlookSet(job,'recovery','Ожидаем открытие письма Microsoft…');
       else if(result?.status==='waiting-code')outlookSet(job,'recovery','Письмо открыто. Читаем код подтверждения…');
       else if(result?.status==='manual-mail')outlookSet(job,'manual','Письмо найдено, но не удалось безопасно открыть. Открой его вручную.');
       else outlookSet(job,'recovery','Ожидаем письмо Microsoft в SMVMail…');
      }
     }
    }
    else if(kind==='outside'){outlookSet(job,'paused','Текущая страница не принадлежит Microsoft. Проверь вкладку.');}
    else if(kind==='email'||kind==='password'){
     if(credentialWarning||!credentials){outlookSet(job,'manual',(credentialWarning||'Данные Outlook не найдены.')+' Введи данные вручную — после входа сценарий продолжится.');await new Promise(r=>setTimeout(r,1100));continue;}
     outlookSet(job,'filling',kind==='email'?'Заполняем адрес Outlook…':'Заполняем пароль Outlook…');
     if(lastAction!==kind||Date.now()-lastActionTime>12000){
      const result=await wc.executeJavaScript(mailFillScript(credentials)).catch(()=>null);
      if(result?.done){lastAction=kind;lastActionTime=Date.now();await new Promise(r=>setTimeout(r,450));
       const advanced=await wc.executeJavaScript(outlookSubmitScript).catch(()=>false);
       outlookSet(job,'waiting',advanced?'Ожидаем следующий экран Microsoft…':'Поле заполнено. Нажми Далее, если переход не произошёл.');
      }else{outlookSet(job,'manual',result?.error||'Поле не найдено. Помоги вручную.');}
     }
    }else if(kind==='landing'){outlookSet(job,'manual','Открой форму Sign in. После перехода сценарий продолжится.');}
    else {
     if(afterSignInAt&&!blankReloaded&&Date.now()-afterSignInAt>15000&&probe.host==='outlook.live.com'&&String(probe.text||'').trim().length<40){
      blankReloaded=true;wc.reload();outlookSet(job,'retry','Outlook остался пустым после входа. Обновляем один раз…');await new Promise(r=>setTimeout(r,900));continue;
     }
     missing++;outlookSet(job,'waiting',missing>8?'Ожидаем следующий экран. Если требуется, выполни действие вручную.':'Проверяем состояние страницы…');}
    await new Promise(r=>setTimeout(r,900));
   }
   if(outlookJob===job&&job.running)throw Error('Превышено время ожидания. Запусти повторно при необходимости.');
  }catch(e){if(outlookJob===job){job.running=false;outlookSet(job,'error',e instanceof Error?e.message:'Ошибка Outlook');}}
 })();
}
function profileForDisplay(p:StoredProfile):Profile{
 const {login,password,accountData,twoFactorSecretEncrypted,proxy,...summary}=p;
 return {...summary,...(p.id===config.active?{accountData}:{}),proxyCheck:proxyChecks.get(p.id),
  proxy:proxy?{server:proxy.server,username:proxy.username,hasPassword:!!proxy.passwordEncrypted}:undefined};
}
function state():State {const wc=current();const tab=activeTab();const liveQueue=farmQueue.snapshot();
 const reportRun=farmLastRun?.mode==='single'?mergeFarmBmResults(mergeFarmActionResults(farmLastRun,liveQueue.actionResults),liveQueue.results):farmLastRun;
 const reportLinks=farmRunInoteLinks(farmHistories.entries(),config.profiles,farmLastRun);
 return {workTime:workTime?.status,desktopUpdate:desktopUpdates?.snapshot(),facebookLogin:fbLoginSnapshot(),outlookAutomation:outlookSnapshot(),twoFactor:twoFaSnapshot(),twoFactorSecretVersion:twoFaSecretVersion,creationWarnings,photoDirectory:photoPool().directory,automationStopMessage,farmQueue:liveQueue,farmWorkers:workerDisplayState(),farmWorkerMode:!!farmWorkerBootstrap,farmAssistance:farmCurrentAssistance(),cacheCleanupMessage,pageZoomMode:config.pageZoomMode||'normal',zoomBusy:setupRunner.snapshot().running||geoRunner.jobs.size>0||nameJobs.size>0||fpRunner.running()||proRunner.running()||bmRunner.running(),version:BUILD,buildDate:BUILD_DATE,nameChange:nameStatus.get(config.active||''),fanPage:fpRunner.status(config.active||''),proMode:proRunner.status(config.active||''),businessManager:bmRunner.status(config.active||''),farm:farmSnapshot(config.active,[['Photo',photoRunner],['Имя',{jobs:nameJobs,status:(id:string)=>nameStatus.get(id)}],['GEO',geoRunner],['Pro',proRunner],['FP',fpRunner],['BM',bmRunner],['Чек БМ',bmCheckRunner]]),farmSaved:config.active?farmHistories.get(config.active):undefined,farmInoteLinks:reportLinks,farmRunReport:reportRun?{runId:reportRun.runId,actions:farmReportColumns(reportRun),rows:farmReportRows(reportRun,config.profiles,reportLinks)}:undefined,farmRunSummary:farmLastRun?{runId:farmLastRun.runId,selectedCount:farmLastRun.profileIds.length,inoteEnabled:farmLastRun.actions.includes('inote'),bmcheckEnabled:farmLastRun.actions.includes('bmcheck'),bmResults:farmBmRows(farmLastRun.mode==='single'?mergeFarmBmResults(farmLastRun,farmQueue.snapshot().results):farmLastRun,config.profiles)}:undefined,geoAutomation:geoRunner.status(config.active||''),setup:setupRunner.snapshot(),fast:!!config.fast,loadedTabs:views.size,savedProxies:(config.savedProxies||[]).map(p=>({id:p.id,name:p.name,server:p.proxy.server,details:proxyDisplayDetails(p),check:savedProxyChecks.get(p.id),speed:proxySpeeds.get(p.id)})),tabs:config.active?tabs.get(config.active)||[]:[],activeTab:tab||null,sleepMinutes:5,sleepEnabled:true,awake:awakeProfiles(),busy:deleting,profiles:config.profiles.map(profileForDisplay),active:config.active,url:wc?.getURL()||HOME,loading:wc?.isLoading()||false,back:wc?.navigationHistory.canGoBack()||false,forward:wc?.navigationHistory.canGoForward()||false,error:configSaveError||(farmWorkerBootstrap?workerFatalError:'')||sessionErrors.get(config.active||'')||networkErrors.get(config.active||'')||errors.get(tab||'')||'',mobile:!!tab&&mobileTabs.has(tab),closedTabs:closedTabs.get(config.active||'')?.length||0};}
function emit(){if(!farmWorkerBootstrap&&farmLastRun?.mode==='single')try{const snapshot=farmQueue.snapshot();keepFarmActionResults(farmLastRun.runId,snapshot.actionResults);if(farmLastRun.actions.includes('bmcheck'))keepFarmBmResults(farmLastRun.runId,snapshot.results);}catch(error){console.warn('Не удалось сохранить общий FARM:',error instanceof Error?error.message:'ошибка');}if(win&&!win.isDestroyed())win.webContents.send('state',state());if(farmWorkerBootstrap&&workerStarted)workerWriteStatus();}
let chromeHeight=300;
let measuredGeometry='';
let chromeMeasureRequest=0;
function geometryKey(){return win?win.getContentSize().join(':')+':'+interfaceZoomFactor(config.pageZoomMode):'';}
function measureChrome(){
 if(!win||win.isDestroyed())return;
 const target=win,key=geometryKey(),request=++chromeMeasureRequest;
 target.webContents.executeJavaScript('Math.ceil(document.querySelector("header")?.getBoundingClientRect().height||0)').then((n:number)=>{
  if(target!==win||target.isDestroyed()||request!==chromeMeasureRequest||key!==geometryKey())return;
  if(n>0&&(n!==chromeHeight||measuredGeometry!==key)){chromeHeight=n;measuredGeometry=key;layout();}
 }).catch(()=>{});
}
function layout(){
 if(!win||win.isDestroyed())return;
 const scale=interfaceZoomFactor(config.pageZoomMode);
 if(win.webContents.getZoomFactor()!==scale)win.webContents.setZoomFactor(scale);
 measureChrome();
 const [w,h]=win.getContentSize();
 const {x,y,width,height}=pageViewBounds(w,h,chromeHeight,config.pageZoomMode);
 for(const [id,v]of views){
  const mobile=mobileTabs.has(id)&&id===activeTab();
  if(mobile){
   const phoneW=Math.min(393,width),phoneH=height;
   v.setBounds({x:x+Math.max(0,Math.floor((width-phoneW)/2)),y,width:phoneW,height:phoneH});
   v.webContents.setZoomFactor(pageZoomFactor(width,height,config.pageZoomMode,true));

  }else{
   v.setBounds({x,y,width,height});
   v.webContents.setZoomFactor(pageZoomFactor(width,height,config.pageZoomMode));
  }
  // Wait for the resized header before exposing native views over the app UI.
  v.setVisible(measuredGeometry===geometryKey()&&!editorOpen&&id===activeTab()&&width>0&&height>0);
  if(editorOpen)v.setBounds({x:0,y:0,width:0,height:0});
 }
}
function noisePreloadPath(profileId:string){
 const profile=config.profiles.find(p=>p.id===profileId);
 const fp=profile?ensureFingerprint(profile):null;
 const native=nativeChrome(fp?.platform);
 const dir=join(app.getPath('userData'),'noise');
 mkdirSync(dir,{recursive:true});
 const file=join(dir,profileId+'.cjs');
 const mask=fp||{userAgent:native.userAgent,platform:native.platform,languages:['en-US','en'] as string[],timezone:'America/New_York'};
 writeFileSync(file,navigatorSpoofScript(mask)+'\n'+canvasWebglNoiseScript(mask.platform,profileId)+'\n');
 return file;
}
function secure(wc:WebContents,id:string){
 wc.on('did-navigate-in-page',()=>{if(config.fast)void wc.executeJavaScript('window.__fwFastRefresh?.()').catch(()=>{});});
 wc.on('dom-ready',()=>{
  if(config.fast&&![...photoTabs].some(tabId=>views.get(tabId)?.webContents===wc)){void wc.insertCSS(FAST_CSS).catch(()=>{});void wc.executeJavaScript(FAST_MEDIA_SCRIPT).catch(()=>{});}
  const profile=config.profiles.find(p=>p.id===id);
  const fp=profile?ensureFingerprint(profile):null;
  const native=nativeChrome(fp?.platform);
  void wc.executeJavaScript(navigatorSpoofScript(fp||{userAgent:native.userAgent,platform:native.platform,languages:['en-US','en'],timezone:'America/New_York'})).catch(()=>{});
 });
 wc.on('login',(event,details,auth,callback)=>{
  if(!auth.isProxy)return;
  event.preventDefault();
  const proxy=config.profiles.find(p=>p.id===id)?.proxy;
  if(!proxy||!proxyAuthMatches(proxy,auth)||!proxy.username||!details.firstAuthAttempt){callback();return;}
  try{callback(proxy.username,proxy.passwordEncrypted?safeStorage.decryptString(Buffer.from(proxy.passwordEncrypted,'base64')):'');}
  catch{networkErrors.set(id,'Не удалось прочитать пароль прокси. Введи его заново в редакторе.');emit();callback();}
 });
 wc.on('will-navigate',(e,url)=>{if(!webURL(url))e.preventDefault();});
 wc.on('will-redirect',(e,url)=>{if(!webURL(url))e.preventDefault();});
 wc.setWindowOpenHandler(({url,disposition})=>{
  if(deleting)return {action:'deny'};
  if(webURL(url)&&disposition!=='new-window'){
   newTab(id,url,disposition!=='background-tab');return {action:'deny'};
  }
  return webURL(url)?{action:'allow',overrideBrowserWindowOptions:{width:1000,height:760,webPreferences:{images:true,v8CacheOptions:'none',session:wc.session,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,preload:undefined}}}:{action:'deny'};});
 wc.on('context-menu',(_event,params)=>{if(webURL(params.linkURL)){Menu.buildFromTemplate([{label:'Открыть ссылку в новой вкладке',click:()=>{if(!deleting)newTab(id,params.linkURL,false);}}]).popup();}});
 wc.on('did-create-window',popup=>{popups.set(popup,id);secure(popup.webContents,id);popup.on('closed',()=>popups.delete(popup));});
 wc.on('before-input-event',(e,input)=>{if(input.type!=='keyDown'||!(input.meta||input.control))return;const n=Number(input.key);if(n>=1&&n<=9&&config.profiles[n-1]){e.preventDefault();switchTo(config.profiles[n-1].id);}});
}
function newTab(profileId:string,url=HOME,select=true,loadInBackground=false,mobile=false){
 if(deleting||!config.profiles.some(p=>p.id===profileId))return;
 if(select&&profileId===config.active)geoRunner.stop(profileId,'Остановлено при открытии другой вкладки.');
 const tab:Tab={id:randomUUID(),url,title:'Новая вкладка'};
 if(mobile)tab.mobile=true;
 const list=tabs.get(profileId)||[];list.push(tab);tabs.set(profileId,list);
 const previous=activeTab();
 if(select||!selectedTabs.has(profileId))selectedTabs.set(profileId,tab.id);
 if(previous&&previous!==activeTab())scheduleTabSleep(previous);
 if(profileId===config.active||loadInBackground)openTab(profileId,tab);
 if(tab.id!==activeTab())scheduleTabSleep(tab.id);
 layout();scheduleSave();emit();
}
function openTab(profileId:string,tab:Tab){
 if(!win||views.has(tab.id))return;
 if(tab.mobile===true)mobileTabs.add(tab.id);
 const ses=session.fromPartition('persist:profile-'+profileId,{cache:false});
 installPermissions(ses);
 const view=new WebContentsView({webPreferences:{images:true,v8CacheOptions:'none',session:ses,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false}});
 const wc=view.webContents;wc.setZoomMode('isolated');
 views.set(tab.id,view);win.contentView.addChildView(view);secure(wc,profileId);
 wc.on('destroyed',()=>{cancelTabSleep(tab.id);if(views.get(tab.id)===view){views.delete(tab.id);if(win&&!win.isDestroyed())win.contentView.removeChildView(view);}emit();});
 wc.on('will-prevent-unload',()=>{errors.set(tab.id,'Страница осталась в памяти: есть несохранённые изменения.');emit();});
 const update=()=>{const url=webURL(wc.getURL());if(url)tab.url=url;scheduleSave();emit();};
 wc.on('did-start-loading',()=>{errors.delete(tab.id);emit();});wc.on('did-finish-load',()=>{errors.delete(tab.id);emit();});wc.on('did-stop-loading',update);
 wc.on('did-navigate',()=>{if(studioRecording?.seenTabs.has(tab.id)&&studioRecording.steps.length<1000)studioRecording.steps.push({kind:'navigation',url:studioSafeUrl(wc.getURL()),at:Date.now()});layout();update();});
 wc.on('dom-ready',()=>{if(mobileTabs.has(tab.id))injectIphone(wc);if(studioRecording&&(studioRecording.seenTabs.has(tab.id)||activeTab()===tab.id)){studioRecording.seenTabs.add(tab.id);void wc.executeJavaScript(studioInject).catch(()=>{});}});wc.on('dom-ready',layout);wc.on('did-navigate-in-page',update);
 wc.on('page-title-updated',(_event,title)=>{tab.title=title.slice(0,200);scheduleSave();emit();});
 wc.on('did-fail-load',(_e,code,_desc,_url,main)=>{if(main&&code!==-3){errors.set(tab.id,'Не удалось загрузить страницу. Проверь интернет и данные прокси, затем нажми ↻.');emit();}});
 wc.on('render-process-gone',()=>{crashedTabs.add(tab.id);errors.set(tab.id,'Вкладка перестала отвечать. Нажми ↻ для восстановления.');emit();});
 void prepareSession(profileId).then(async()=>{
  if(views.get(tab.id)!==view)return;
  if(mobileTabs.has(tab.id))await applyMobile(wc,true);
  if(views.get(tab.id)===view&&!wc.isDestroyed())return wc.loadURL(tab.url);
 }).catch(()=>{emit();});
}
function recoverCrashedTab(profileId:string,tabId:string){
 const view=views.get(tabId);
 if(view){
  views.delete(tabId);
  if(win&&!win.isDestroyed())try{win.contentView.removeChildView(view);}catch{}
  if(!view.webContents.isDestroyed())try{view.webContents.close();}catch{}
 }
 crashedTabs.delete(tabId);errors.delete(tabId);
 const tab=tabs.get(profileId)?.find(item=>item.id===tabId);
 if(tab)openTab(profileId,tab);
 layout();emit();
}
function selectTab(id:string){
 if(deleting||!config.active)return;
 const tab=tabs.get(config.active)?.find(t=>t.id===id);if(!tab)return;
 const previous=activeTab();selectedTabs.set(config.active,id);cancelTabSleep(id);if(previous&&previous!==id)scheduleTabSleep(previous);scheduleSave();if(crashedTabs.has(id))recoverCrashedTab(config.active,id);else openTab(config.active,tab);layout();current()?.focus();emit();if(studioRecording)void studioEnsureActiveTab();
}
let pendingTabRefresh=false;
function refreshAfterClose(grouped:boolean){
 if(!grouped){layout();scheduleSave();emit();return;}
 if(pendingTabRefresh)return;
 pendingTabRefresh=true;
 queueMicrotask(()=>{pendingTabRefresh=false;layout();scheduleSave();emit();});
}
function closeTab(id:string,owner=config.active,group:string=randomUUID(),originalPosition?:number){
 if(deleting||!owner)return;
 const list=tabs.get(owner)||[],index=list.findIndex(t=>t.id===id);
 if(index<0||typeof list[index].pinned==='string')return;
 if(geoRunner.jobs.get(owner)?.tabId===id)geoRunner.stop(owner,'Остановлено при закрытии вкладки.');
 const finish=()=>{
  const at=list.findIndex(t=>t.id===id);
  if(at<0||tabs.get(owner)!==list)return;
  rememberClosed(owner,list[at],originalPosition??index,group);
  list.splice(at,1);errors.delete(id);crashedTabs.delete(id);mobileTabs.delete(id);
  const wasSelected=selectedTabs.get(owner)===id;
  if(wasSelected){if(list.length)selectedTabs.set(owner,list[Math.min(at,list.length-1)].id);else selectedTabs.delete(owner);}
  if(!list.length)newTab(owner);
  if(config.active===owner&&wasSelected){const selected=list.find(t=>t.id===selectedTabs.get(owner));if(selected)openTab(owner,selected);}
  refreshAfterClose(originalPosition!==undefined);
 };
 const view=views.get(id);
 if(view){view.webContents.once('destroyed',finish);view.webContents.once('will-prevent-unload',()=>view.webContents.removeListener('destroyed',finish));view.webContents.close({waitForBeforeUnload:true});}
 else finish();
}
function switchTo(id:string){
 if(farmWorkerGroup?.active&&farmWorkerGroup.workers.some(w=>!w.finished&&w.profileIds.includes(id)))return;
 if(deleting||!config.profiles.some(p=>p.id===id)||!win)return;
 const previous=config.active;
 // A worker may move on to the next profile immediately after login. Capture
 // the completed profile now, without waiting for a final FARM export.
 if(farmWorkerBootstrap&&previous&&previous!==id)void farmCookieJournal?.flush(previous).catch(()=>{sessionErrors.set(previous,'Не удалось сохранить снимок cookies при переключении профиля.');emit();});
 config.active=id;scheduleSave();cancelSleep(id);
 if(previous&&previous!==id)scheduleSleep(previous);
 if(!tabs.get(id)?.length)newTab(id);
 const selected=tabs.get(id)!.find(t=>t.id===selectedTabs.get(id))||tabs.get(id)![0];
 selectTab(selected.id);
 const last=proxyChecks.get(id);if(config.profiles.find(p=>p.id===id)?.proxy&&(!last||(last.status!=='checking'&&Date.now()-(last.checkedAt||0)>300000)))void checkProxy(id);
}
async function deleteProfileData(id:string){
  resetProxyCheck(id);closeProfile(id);emit();
  const ses=session.fromPartition('persist:profile-'+id,{cache:false});
  try{
   await sessionKeeper.forget(id);
   await ses.closeAllConnections();
   await ses.clearData();
   await ses.clearCache();
   await ses.clearAuthCache();
   await ses.clearCodeCaches({});
   await ses.cookies.flushStore();
  }catch{
   await sessionKeeper.start(id,ses).catch(()=>{});
   throw Error('Очистка не завершена. Профиль оставлен в списке для повторного удаления; часть данных уже могла быть очищена.');
  }
  const previous=config;
  config={...config,profiles:config.profiles.filter(p=>p.id!==id),active:config.active===id?config.profiles.find(p=>p.id!==id)?.id||null:config.active};
  try{save();}catch(error){config=previous;throw error;}
  for(const tab of tabs.get(id)||[]){errors.delete(tab.id);crashedTabs.delete(tab.id);}tabs.delete(id);selectedTabs.delete(id);closedTabs.delete(id);proxyReady.delete(id);await socksBridges.close(id);blocked.delete(id);networkErrors.delete(id);
}
async function deleteProfiles(ids:string[]){
 if(!win||deleting)return;
 const selected=config.profiles.filter(p=>ids.includes(p.id));
 if(!selected.length)return;
 deleting=true;emit();
 let removed=0;
 try{
  const single=selected.length===1;
  const names=selected.slice(0,20).map(p=>p.name).join(', ')+(selected.length>20?' …':'');
  const answer=await dialog.showMessageBox(win,{
   type:'warning',title:single?'Удалить профиль?':'Удалить выбранные профили?',
   message:single?`Удалить «${selected[0].name}»?`:`Удалить выбранные профили: ${selected.length}?`,
   detail:(single?'':names+'\n\n')+'Будут закрыты страницы выбранных профилей и удалены их локальные cookies, вход и данные сайтов. Несохранённый текст будет потерян. Сами аккаунты Facebook и остальные профили не удаляются. Отменить очистку нельзя.',
   buttons:['Отмена',single?'Удалить профиль':`Удалить ${selected.length}`],defaultId:0,cancelId:0,noLink:true
  });
  if(answer.response!==1)return;
  for(const profile of selected){await deleteProfileData(profile.id);removed++;emit();}
 }catch(error){
  throw Error(`Удалено профилей: ${removed} из ${selected.length}. `+String(error instanceof Error?error.message:error));
 }finally{
  deleting=false;
  if(config.active&&!current()&&win&&!win.isDestroyed())switchTo(config.active);
  for(const other of awakeProfiles())if(other!==config.active)scheduleSleep(other);
  emit();
 }
}
async function deleteProfile(id:string){await deleteProfiles([id]);}
async function transferProfiles(action:string,text:string){
 if(!win)return;
 if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Перед переносом останови автоматизацию.');
 deleting=true;emit();
 try{
  if(action==='profiles-export'){
   const ids=requireTargets(JSON.parse(text),config.profiles);
   const selected=config.profiles.filter(p=>ids.includes(p.id));
   if(!selected.length)throw Error('Выбери профили.');
   const picked=await dialog.showSaveDialog(win,{title:'Экспорт профилей — файл содержит cookies и пароли, храни его в безопасном месте',defaultPath:'FB-profiles.fbprofiles',filters:[{name:'Профили FB Workspace',extensions:['fbprofiles']}]});
   if(picked.canceled||!picked.filePath)return;
   save();
   const entries=[];
   for(const p of selected){
    const ses=session.fromPartition('persist:profile-'+p.id,{cache:false});
    await sessionKeeper.start(p.id,ses);await sessionKeeper.flush(p.id);
    entries.push(exportEntry(p,await ses.cookies.get({}),(v:string)=>safeStorage.decryptString(Buffer.from(v,'base64'))));
   }
   const output=JSON.stringify({format:'fb-workspace-profiles',version:1,profiles:entries});
   if(Buffer.byteLength(output)>MAX_TRANSFER_BYTES)throw Error('Файл слишком большой. Экспортируй меньше профилей за один раз.');
   const tmp=picked.filePath+'.'+randomUUID()+'.tmp';
   try{writeFileSync(tmp,output,{mode:0o600,flag:'wx'});renameSync(tmp,picked.filePath);}finally{rmSync(tmp,{force:true});}
   await dialog.showMessageBox(win,{type:'info',message:`Экспортировано профилей: ${entries.length}`,detail:'Файл содержит cookies и пароли без шифрования. Передавай его только доверенным людям. На другом компьютере используй «Импорт профилей». Facebook может запросить повторный вход.'});
  }else{
   const picked=await dialog.showOpenDialog(win,{title:'Импорт профилей',properties:['openFile'],filters:[{name:'Профили FB Workspace',extensions:['fbprofiles']}]});
   if(picked.canceled||!picked.filePaths[0])return;
   const file=picked.filePaths[0];
   if(statSync(file).size>MAX_TRANSFER_BYTES)throw Error('Файл слишком большой (максимум 64 МБ).');
   const entries=parseTransfer(readFileSync(file,'utf8'),(password:string)=>{
    if(!safeStorage.isEncryptionAvailable()||(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text'))throw Error('Защищённое хранилище паролей недоступно.');
    return safeStorage.encryptString(password).toString('base64');
   },config.profiles.length);
   let order=nextProfileOrder(config.profiles);
   for(const e of entries)e.profile.creationOrder=order++;
   await installTransfer(entries,{
    sessionFor:(id:string)=>session.fromPartition('persist:profile-'+id,{cache:false}),
    start:(id:string,ses:Electron.Session)=>sessionKeeper.start(id,ses),
    flush:(id:string)=>sessionKeeper.flush(id),forget:(id:string)=>sessionKeeper.forget(id),
    commit:async(profiles:Profile[])=>{
     const previous=config;
     config={...config,profiles:[...config.profiles,...profiles]};
     for(const p of profiles)if(p.tabs?.length){tabs.set(p.id,p.tabs);selectedTabs.set(p.id,p.selectedTab||p.tabs[0].id);}
     try{save();}catch(error){config=previous;for(const p of profiles){tabs.delete(p.id);selectedTabs.delete(p.id);}throw error;}
    }
   });
   emit();
   await dialog.showMessageBox(win,{type:'info',message:`Импортировано профилей: ${entries.length}`,detail:'Профили добавлены в список. Существующие профили и общие настройки сохранены. Повторный импорт создаёт отдельные копии.'});
  }
 }finally{deleting=false;emit();}
}
// ChatGPT Recorder: local, exportable diagnostic sessions. Never record input values or page HTML.
type StudioStep={kind:'click'|'field'|'navigation'|'tab-switch';selector?:string;url?:string;at:number;element?:{tag?:string;role?:string;text?:string;type?:string;testId?:string;ariaLabel?:string;alternate?:string[]};fieldKind?:string};
type StudioDraft={id:string;name:string;purpose:string;createdAt:string;steps:StudioStep[];status:'draft';formatVersion?:number};
let studioRecording:{name:string;purpose:string;tabId:string;seenTabs:Set<string>;steps:StudioStep[]}|null=null;
let studioDrainBusy=false;
let studioPoll:ReturnType<typeof setInterval>|null=null;
const studioDir=()=>join(app.getPath('userData'),'automation-studio');
function studioList():StudioDraft[]{
 mkdirSync(studioDir(),{recursive:true});
 const {readdirSync}=require('node:fs') as typeof import('node:fs');
 return readdirSync(studioDir()).filter((f:string)=>/^[a-f0-9-]+\.json$/.test(f)).flatMap((f:string)=>{
  try{const d=JSON.parse(readFileSync(join(studioDir(),f),'utf8'));return d?.status==='draft'?[d]:[];}catch{return [];}
 }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
function studioSafeUrl(raw:unknown):string{
 try{const u=new URL(String(raw));if(u.protocol!=='https:'&&u.protocol!=='http:')return '[non-web page]';
  // Do not export the path/query/hash: they can contain mailbox identifiers, tokens and account IDs.
  return u.origin;
 }catch{return '[unknown page]';}
}
const studioInject=String.raw`(()=>{
 if(window.__fbStudioCapture)return;
 const queue=[];const controller=new AbortController();
 const cleanText=(value)=>{const t=String(value||'').replace(/\s+/g,' ').trim();
  if(!t||t.length>75||/@|https?:|[0-9]{7,}|bearer|token|secret|password|passcode|otp|code/i.test(t))return '';
  return t;
 };
 const safeAttr=(value)=>{const t=String(value||'').trim();return /^[a-z][a-z0-9_.:-]{0,55}$/i.test(t)&&!/(token|secret|session|pass|auth|email|user|login)/i.test(t)?t:'';};
 const css=(el)=>{if(!(el instanceof Element))return '';
  if(el.id&&safeAttr(el.id)&&CSS.escape)return '#'+CSS.escape(el.id);
  const parts=[];let cur=el;
  for(let i=0;i<5&&cur&&cur.tagName;i++,cur=cur.parentElement){
   let part=cur.tagName.toLowerCase();
   const test=safeAttr(cur.getAttribute('data-testid'));
   if(test){part+='[data-testid="'+test+'"]';parts.unshift(part);break;}
   if(cur.parentElement){const peers=[...cur.parentElement.children].filter(x=>x.tagName===cur.tagName);if(peers.length>1)part+=':nth-of-type('+([...cur.parentElement.children].filter(x=>x.tagName===cur.tagName).indexOf(cur)+1)+')';}
   parts.unshift(part);
  }return parts.join(' > ');
 };
 const privateElement=(el)=>!!el.closest?.('[type="password"],[autocomplete="one-time-code"],[autocomplete="current-password"],[autocomplete="new-password"],[data-private]');
 const details=(el)=>{
  const tag=el.tagName.toLowerCase();const type=tag==='input'?cleanText(el.getAttribute('type')||'text'):'';
  const role=cleanText(el.getAttribute('role'));
  const ariaLabel=cleanText(el.getAttribute('aria-label'));
  const testId=safeAttr(el.getAttribute('data-testid'));
  const alternate=[];
  if(testId)alternate.push('[data-testid="'+testId+'"]');
  if(role)alternate.push('[role="'+role+'"]');
  return {tag,role,text:tag==='input'||tag==='textarea'||el.isContentEditable?'':cleanText(el.innerText||''),type,testId,ariaLabel,alternate};
 };
 const push=(kind,el)=>{
  if(!el||privateElement(el)||queue.length>400)return;
  const selector=css(el);if(!selector)return;
  queue.push({kind,selector,element:details(el),fieldKind:kind==='field'?(el.tagName.toLowerCase()==='select'?'select':el.getAttribute('type')||el.tagName.toLowerCase()):undefined,at:Date.now()});
 };
 document.addEventListener('click',e=>{const el=e.target?.closest?.('button,a,[role="button"],input,select,textarea')||e.target;if(el instanceof Element)push('click',el);},{capture:true,signal:controller.signal});
 document.addEventListener('change',e=>{const el=e.target;
  if(el instanceof Element&&el.matches('input,textarea,select')&&!el.matches('[type="password"],[type="hidden"],[autocomplete="one-time-code"]'))push('field',el);
 },{capture:true,signal:controller.signal});
 window.__fbStudioCapture={drain:()=>queue.splice(0,150),disable:()=>{controller.abort();queue.length=0;delete window.__fbStudioCapture}};
})()`;
async function studioEnsureActiveTab(){
 const r=studioRecording;if(!r)return;
 const id=activeTab();if(!id)return;
 const wc=views.get(id)?.webContents;if(!wc||wc.isDestroyed())return;
 if(id!==r.tabId){
  r.tabId=id;
  if(r.steps.length<1000)r.steps.push({kind:'tab-switch',url:studioSafeUrl(wc.getURL()),at:Date.now()});
 }
 r.seenTabs.add(id);
 try{await wc.executeJavaScript(studioInject);}catch{/* loading or inaccessible page */}
}
async function studioDrain(){
 const r=studioRecording;if(!r||studioDrainBusy)return;
 studioDrainBusy=true;
 try{
  await studioEnsureActiveTab();
  for(const tabId of r.seenTabs){
   const wc=views.get(tabId)?.webContents;if(!wc||wc.isDestroyed())continue;
   try{
    const data=await wc.executeJavaScript(`(()=>window.__fbStudioCapture?.drain?.()||[])()`);
    if(studioRecording!==r||!Array.isArray(data))return;
    for(const item of data.slice(0,150)){
     if(!['click','field'].includes(item?.kind)||typeof item.selector!=='string'||item.selector.length>500)continue;
     const el=item.element||{};
     const safe=(s:unknown,max=80)=>typeof s==='string'?s.slice(0,max):undefined;
     const element={tag:safe(el.tag,30),role:safe(el.role),text:safe(el.text),type:safe(el.type,30),testId:safe(el.testId),ariaLabel:safe(el.ariaLabel),alternate:Array.isArray(el.alternate)?el.alternate.filter((v:unknown)=>typeof v==='string').slice(0,3).map((v:string)=>v.slice(0,130)):[]};
     if(r.steps.length<1000)r.steps.push({kind:item.kind,selector:item.selector,url:studioSafeUrl(wc.getURL()),element,fieldKind:safe(item.fieldKind,30),at:Number(item.at)||Date.now()});
    }
   }catch{/* navigation or sleeping tab */}
  }
 }finally{studioDrainBusy=false;}
}
function studioStopPolling(){if(studioPoll){clearInterval(studioPoll);studioPoll=null;}}
function studioExportBundle(draft:StudioDraft){
 return {format:'fb-workspace-chatgpt-recorder',formatVersion:1,appVersion:BUILD,
  automation:{name:draft.name,purpose:draft.purpose,createdAt:draft.createdAt},
  notes:['Это запись действий для разработки автоматизации, не исполняемый сценарий.','События field не содержат введённых значений. Данные нужно получать из профиля через безопасные переменные.','URL ограничены доменом; путь, query-параметры и hash исключены.','Проверь содержимое перед передачей третьим лицам.'],
  steps:draft.steps.map((step,index)=>({number:index+1,kind:step.kind,secondsFromStart:Math.round((step.at-(draft.steps[0]?.at||step.at))/1000),selector:step.selector,origin:step.url,element:step.element,fieldKind:step.fieldKind})),
  requestForChatGPT:'Используй эту запись как техническую подсказку, а не как готовый алгоритм. Сопоставь шаги с моим описанием, учитывай уже существующие функции FB Workspace, предложи устойчивые селекторы и проверки.'};
}
async function studioCommand(action:string,payload:any){
 if(action==='list')return {drafts:studioList(),recording:studioRecording?{name:studioRecording.name,count:studioRecording.steps.length,tabCount:studioRecording.seenTabs.size}:null};
 if(action==='start'){
  if(studioRecording)throw Error('Сначала заверши текущую запись');
  const name=String(payload?.name||'').trim(),purpose=String(payload?.purpose||'').trim();
  if(!name||name.length>80||!purpose||purpose.length>2000)throw Error('Укажи название и назначение (до 80 и 500 символов)');
  const id=activeTab();if(!id||!views.has(id))throw Error('Сначала открой страницу в активном профиле');
  studioRecording={name,purpose,tabId:id,seenTabs:new Set([id]),steps:[]};
  const wc=views.get(id)!.webContents;
  try{await wc.executeJavaScript(studioInject);}catch(e){studioRecording=null;throw e;}
  studioPoll=setInterval(()=>{void studioDrain();},350);
  return {ok:true};
 }
 if(action==='cancel'){const r=studioRecording;studioStopPolling();studioRecording=null;if(r){for(const tabId of r.seenTabs){void views.get(tabId)?.webContents.executeJavaScript(`window.__fbStudioCapture?.disable?.()`).catch(()=>{});}}return {ok:true};}
 if(action==='stop'){
  if(!studioRecording)throw Error('Запись не запущена');
  await studioDrain();studioStopPolling();
  const r=studioRecording;studioRecording=null;
  if(r){for(const tabId of r.seenTabs){void views.get(tabId)?.webContents.executeJavaScript(`window.__fbStudioCapture?.disable?.()`).catch(()=>{});}}
  const draft:StudioDraft={id:randomUUID(),name:r.name,purpose:r.purpose,createdAt:new Date().toISOString(),steps:r.steps,status:'draft',formatVersion:1};
  mkdirSync(studioDir(),{recursive:true});writeFileSync(join(studioDir(),draft.id+'.json'),JSON.stringify(draft,null,2),{flag:'wx',mode:0o600});
  return {draft};
 }
 if(action==='export'||action==='copy'){
  const id=String(payload?.id||'');if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Некорректный ID записи');
  const draft=studioList().find(d=>d.id===id);if(!draft)throw Error('Запись не найдена');
  const data=JSON.stringify(studioExportBundle(draft),null,2);
  if(action==='copy'){clipboard.writeText(data);return {ok:true};}
  const suggested='FB-Recorder-'+draft.name.replace(/[^a-zа-яё0-9_-]/gi,'_').slice(0,36)+'.json';
  const output=await dialog.showSaveDialog(studioWin||win!,{title:'Экспорт записи для ChatGPT',defaultPath:join(app.getPath('downloads'),suggested),filters:[{name:'JSON',extensions:['json']}],properties:['createDirectory','showOverwriteConfirmation']});
  if(output.canceled||!output.filePath)return {canceled:true};
  writeFileSync(output.filePath,data,{mode:0o600});return {ok:true,filename:basename(output.filePath)};
 }
 throw Error('Неизвестная команда Studio');
}
function openStudioWindow(){
 if(studioWin&&!studioWin.isDestroyed()){if(studioWin.isMinimized())studioWin.restore();studioWin.show();studioWin.focus();return;}
 studioWin=new BrowserWindow({width:620,height:740,minWidth:480,minHeight:500,title:'Студия автоматизаций — FB Workspace',backgroundColor:'#101827',parent:win||undefined,webPreferences:{preload:join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
 studioWin.webContents.on('will-navigate',e=>e.preventDefault());
 studioWin.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 studioWin.on('closed',()=>{studioWin=null;});
 void studioWin.loadFile(join(__dirname,'studio.html'));
}
function authorizedStudio(e:IpcMainInvokeEvent){
 if(studioWin&&e.sender===studioWin.webContents&&e.senderFrame===studioWin.webContents.mainFrame&&e.senderFrame.url===studioWin.webContents.getURL())return;
 authorized(e);
}
function authorized(e:IpcMainInvokeEvent){if(!win||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==shellURL)throw Error('Unauthorized IPC');}
async function command(action:unknown,value:unknown,farmToken?:object){
 if(!['automations-stop-all','farm-workers-export','farm-workers-control','farm-report-export','ui-layout','ui-focus'].includes(String(action)))assertCrmAccess();
 if(typeof action!=='string'||(value!==undefined&&typeof value!=='string'))throw Error('Invalid command');
 const text=typeof value==='string'?value.trim():'';
 if(action==='update-check'){if(!desktopUpdates)throw Error('Обновления доступны в основном установленном приложении.');await desktopUpdates.check();return;}
 if(action==='update-download'){if(!desktopUpdates)throw Error('Обновления недоступны.');await desktopUpdates.download(text||undefined);return;}
 if(action==='update-show'){
  const info:State['desktopUpdate']=desktopUpdates?.snapshot();
  const arch=text||info?.downloadArch;
  if(!info||(arch!=='x64'&&arch!=='arm64'))throw Error('Выбери установщик.');
  const file=info.downloads?.[arch];
  if(file&&existsSync(file))shell.showItemInFolder(file);
  else desktopUpdates?.forgetDownload(arch);
  return;
 }
 if(action==='ui-layout'){measuredGeometry='';layout();return;}
 if(action==='2fa-secret-read'){if(!config.active)throw Error('Нет активного профиля.');return twoFaStoredSecret(config.active);}
 if(action==='2fa-secret-save'){if(!config.active)throw Error('Нет активного профиля.');twoFaStoreSecret(config.active,text);return;}
 if(action==='2fa-secret-copy'){if(!config.active)throw Error('Нет активного профиля.');const secret=twoFaStoredSecret(config.active);if(!secret)throw Error('Для этого профиля ещё нет секрета 2FA.');copySensitive(secret);return;}
 if(farmWorkerGroup?.active&&!['farm-workers-control','farm-workers-export','automations-stop-all','ui-focus','ui-layout','2fa-secret-copy','farm-inote-copy','farm-report-copy','farm-report-export'].includes(action))throw Error('Во время работы независимых окон используй монитор FARM.');
 if(action==='facebook-login-start'){await fbLoginStart(text);return;}
 if(action==='farm-manual-login-confirm'){finishManualMobileLogin(text);return;}
 if(action==='facebook-login-mobile-start'){if(farmQueue.running())throw Error('Сначала останови очередь FARM.');await fbLoginMobileStart(text);return;}
 if(action==='facebook-login-stop'){fbLoginStop();return;}
 if(action==='twofa-start'){if(farmQueue.running())throw Error('FARM уже работает.');await twoFaStart();return;}
 if(action==='twofa-stop'){twoFaStop();return;}
 if(action==='outlook-start'){if(farmQueue.running())throw Error('Дождись завершения очереди FARM.');await outlookStart(typeof value==='string'?value:undefined);return;}
 if(action==='farm-report-copy'||action==='farm-report-export'){
  if(!farmLastRun)throw Error('Нет последнего запуска FARM.');
  let request:any;try{request=JSON.parse(text);}catch{throw Error('Некорректный запрос копирования отчёта.');}
  if(request.runId!==farmLastRun.runId)throw Error('Отчёт устарел. Обнови данные FARM.');
  const allowed=new Set(farmLastRun.profileIds);
  if(!Array.isArray(request.ids)||request.ids.length!==allowed.size||new Set(request.ids).size!==allowed.size||request.ids.some((id:any)=>!allowed.has(id)))throw Error('Неверный список профилей для копирования.');
  const profiles=request.ids.map((id:string)=>config.profiles.find(p=>p.id===id)).filter(Boolean);
  if(profiles.length!==allowed.size)throw Error('Некоторые профили отчёта были удалены.');
  const snapshot=farmQueue.snapshot();
  const report=farmLastRun.mode==='single'?mergeFarmBmResults(mergeFarmActionResults(farmLastRun,snapshot.actionResults),snapshot.results):farmLastRun;
  const rows=farmReportRows(report,profiles,farmRunInoteLinks(farmHistories.entries(),config.profiles,report));
  const selection=action==='farm-report-export'?'table':request.selection;
  if(!['table','inote','rentry','fblink'].includes(selection))throw Error('Неизвестный тип копирования отчёта.');
  if(selection==='inote'&&!report.actions.includes('inote'))throw Error('Inote не выбран в этом запуске FARM.');
  if(selection==='rentry'&&!report.actions.includes('rentry'))throw Error('Rentry не выбран в этом запуске FARM.');
  if(selection==='fblink'&&!report.actions.includes('fblink'))throw Error('FB link не выбран в этом запуске FARM.');
  const content=farmReportTsv(report,rows,selection);
  if(action==='farm-report-export'){
   const picked=await dialog.showSaveDialog(win||undefined,{title:'Сохранить сводную таблицу FARM',defaultPath:'FARM-отчёт-'+report.runId.slice(0,8)+'.tsv',filters:[{name:'Таблица TSV',extensions:['tsv']}]});
   if(!picked.canceled&&picked.filePath)writeFileSync(picked.filePath,'\ufeff'+content,{mode:0o600});
  }else copySensitive(content);
  return;
 }
 if(action==='farm-inote-copy'){
  let request:any;try{request=JSON.parse(text);}catch{throw Error('Не выбрана ссылка inote.');}
  if(typeof request?.profileId!=='string'||typeof request?.id!=='string')throw Error('Некорректный запрос inote.');
  const item=farmHistories.get(request.profileId)?.inoteLinks.find(n=>n.id===request.id);
  if(!item)throw Error('Ссылка inote не найдена в сохранённых данных.');
  copySensitive(item.url);return;
 }
 if(action==='outlook-copy-recovery'){const email=(outlookJob?.profileId===config.active?outlookJob.recoveryEmail:'')||farmHistories.get(config.active||'')?.recoveryEmail;if(!email)throw Error('Нет сохранённой резервной почты для этого профиля.');clipboard.writeText(email);return;}
 if(action==='outlook-stop'){if(farmQueue.running())throw Error('Останови Outlook через очередь FARM.');outlookStop();return;}
 if(action==='automations-stop-all'){
  const confirmations=confirmStops(farmWorkerGroup?.active?farmWorkerGroup.workers:[],
   (w:WorkerInfo)=>farmWorkerSend(w,'stop'),(w:WorkerInfo)=>readWorkerState(join(w.root,'status.json')));
  outlookStop();twoFaStop();fbLoginStop();
  automationEpoch++;
  const failures=stopAutomations({queue:farmQueue,setup:setupRunner,runners:[photoRunner,geoRunner,fpRunner,proRunner,bmRunner,bmCheckRunner],nameJobs,stopName,cancelInote:()=>{inoteController?.abort();inoteController=null;inoteBusy=false;rentryController?.abort();rentryController=null;rentryBusy=false;}});
  const unconfirmed=await confirmations;
  const localFailure=failures>0||farmQueue.running()||!!farmQueue.inFlight;
  automationStopMessage=unconfirmed.length?'Нет подтверждения остановки от окон № '+unconfirmed.join(', ')+'. Проверь их перед закрытием.':
   localFailure?'Остановка не подтверждена. Проверь задачи.':'Автоматизации остановлены во всех профилях. Уже отправленные действия не отменяются.';
  emit();return !localFailure&&!unconfirmed.length;
 }
 const commandEpoch=automationEpoch;
 if(deleting)throw Error('Дождись завершения операции.');
 if(farmToken&&!farmQueue.owns(farmToken))return;
 if(action==='farm-workers-start'){
  try{await launchFarmWorkers(JSON.parse(text));}catch(error){throw Error(error instanceof Error?error.message:'Не удалось запустить независимые окна.');}
  return;
 }
 if(action==='farm-workers-export'){
  if(!farmWorkerGroup)throw Error('Нет результатов FARM.');
  const input=JSON.parse(text),worker=farmWorkerGroup.workers.find(w=>w.id===input.id);
  if(!worker)throw Error('Не найден поток.');
  const path=join(worker.root,'result.bin');if(!existsSync(path))throw Error('Поток ещё не сохранил результат.');
  const data=JSON.parse(safeStorage.decryptString(readFileSync(path)));
  if(data.runId!==farmWorkerGroup.runId)throw Error('Неожиданный формат результата.');
  const clean=(v:any)=>String(v===undefined||v===null?'':v).replace(/[\t\r\n]/g,' ');
  const items=Array.isArray(data.farmResults)?data.farmResults:[];
  const lines=['Профиль\tРезультат\tКомментарий\tВремя\tinote\tОшибка inote',...items.map((r:any)=>[r.name,r.result,r.message,r.checkedAt,r.noteUrl,r.noteError].map(clean).join('\t'))];
  if(!items.length){lines.push('Результаты проверок БМ и inote отсутствуют.');}
  const picked=await dialog.showSaveDialog(win||undefined,{title:'Сохранить результаты FARM',defaultPath:'FARM-поток-'+worker.id+'.txt',filters:[{name:'Текст',extensions:['txt']}]});
  if(!picked.canceled&&picked.filePath)writeFileSync(picked.filePath,'\ufeff'+lines.join('\n'),{mode:0o600});
  return;
 }
 if(action==='farm-workers-control'){
  if(!farmWorkerGroup)throw Error('Нет активных окон FARM.');
  const data=JSON.parse(text),worker=farmWorkerGroup.workers.find(w=>w.id===data.id);
  if(!worker)throw Error('Поток не найден.');farmWorkerSend(worker,data.action);return;
 }
 if(action==='farm-queue-start'&&farmWorkerGroup?.active)throw Error('Сначала заверши параллельные окна FARM.');
 if(action==='farm-queue-start'){
  if(farmQueue.running())throw Error('Очередь FARM уже выполняется.');
  try{
   if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови другую автоматизацию перед FARM.');
   if(editorOpen)throw Error('Закрой форму редактирования профиля перед FARM.');
   const plan=farmPlan(JSON.parse(text),config.profiles);
   if(plan.some(task=>task.kind==='photo'))photoPool().check();
   farmQueue.start(plan);
   startFarmLastRun(randomUUID(),[...new Set(plan.map(task=>task.profileId))],[...new Set(plan.map(task=>task.kind))],'single');
  }catch(error){farmQueue.reportStartError(error instanceof Error?error.message:'Не удалось запустить очередь.');}
  return;
 }
 if(action==='farm-queue-pause'){farmQueue.pause();return;}
 if(action==='farm-queue-resume'){farmQueue.resume();return;}
 if(action==='farm-queue-retry'){farmQueue.retry(text==='confirmed');return;}
 if(action==='farm-queue-stop'){farmQueue.stop();return;}
 if(action==='farm-queue-skip-action'){farmQueue.skip();return;}
 if(action==='farm-queue-skip-profile'){farmQueue.skipProfile();return;}
 // When FARM is waiting for a manual Facebook email confirmation, the user
 // must be able to open the pinned Outlook tab without stopping the queue.
 // Keep all other quick-open actions guarded during a multi-profile run.
 const queueStatus=farmQueue.snapshot();
 const assistance=farmCurrentAssistance();
 if(farmQueue.running()&&!farmToken&&!farmAllowsPageAction(action,{running:true,kind:farmQueue.active?.task?.kind||'',paused:queueStatus.paused,blocked:queueStatus.blocked,needsHelp:assistance.needed}))throw Error('Очередь FARM выполняется. Для ручной помощи доступны вкладки и навигация; остальные действия — через управление FARM.');
 if(farmWorkerGroup?.active&&['switch','delete','bulk-delete','bulk-edit','edit','create','move','proxy-check'].includes(action))throw Error('Во время работы отдельных окон изменения профилей временно заблокированы.');
 if(action==='photo-folder-open'){
  const pool=photoPool();pool.list();
  const error=await shell.openPath(pool.directory);if(error)throw Error('Не удалось открыть папку Photo.');return;
 }
 if(action==='photo-start'){
  if(!farmToken)throw Error('Запускай Photo из очереди FARM.');
  const id=text;if(config.active!==id)throw Error('Профиль переключён.');
  const uid=await checkedFacebookId(id);
  if(!farmQueue.owns(farmToken)||config.active!==id)return;
  // Restarting Photo means retrying the SAME selected photo, not drawing
  // a second random file from the shared pool.
  const task=farmQueue.active?.task?.kind==='photo'&&farmQueue.active.task.profileId===id?farmQueue.active.task:null;
  const chosen=task?.photo||photoPool().next();if(task)task.photo=chosen;
  photoRunner.start(id,'https://www.facebook.com/profile.php?id='+uid,chosen);return;
 }
 if(action==='cache-clear-all'){
  if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови автоматизацию перед очисткой кэша.');
  deleting=true;
  try{
   let nextProgress=0;
   const result=await clearVerifiedProfileCaches(config.profiles.map(p=>p.id),
    (id:string)=>session.fromPartition('persist:profile-'+id,{cache:false}),
    join(app.getPath('sessionData'),'Partitions'),
    (done:number,total:number)=>{
     const now=performance.now();
     if(done&&now<nextProgress)return;
     nextProgress=now+200;
     cacheCleanupMessage=`Очистка кэша: ${done} / ${total}`;
     if(!done)emit();
     else if(win&&!win.isDestroyed())win.webContents.send('cache-progress',cacheCleanupMessage);
    },
    (id:string)=>!profileViews(id).some(view=>!view.webContents.isDestroyed())&&!Array.from(popups.values()).includes(id));
   const mb=(n:number)=>(n/1024/1024).toFixed(1)+' МБ';
   const categories=Object.entries(result.byCategory).filter(([,data])=>(data as {before:number}).before>0).map(([name,data])=>{const row=data as {before:number;removed:number;remaining:number};return `${name}: −${mb(row.removed)}, осталось ${mb(row.remaining)}`;});
   cacheCleanupMessage=`Профилей: ${result.completed}. Освобождено в проверенных кэш-папках: ${mb(result.freed)}. Осталось в них: ${mb(result.remaining)}. `+(categories.length?categories.join(' · ')+'. ':'Кэш-файлы в проверенных папках не найдены. ')+(result.skippedLive?`Открытые профили: часть кэша оставлена для безопасности (${result.skippedLive} категорий). `:'')+(result.failed.length?`Ошибок: ${result.failed.length}; не измерено: ${result.unmeasured}. `:'')+'Cookies и данные сайтов не удалялись. Размер защищённых данных в этот отчёт не входит.';
  }catch{cacheCleanupMessage='Не удалось завершить очистку кэша. Можно повторить.';}
  finally{deleting=false;emit();}
  return;
 }
 if(action==='profiles-export'||action==='profiles-import')return transferProfiles(action,text);
 if(action==='page-zoom'){
  if(text!=='normal'&&text!=='large')throw Error('Неизвестный режим масштаба.');
  if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Дождись завершения или останови автоматизацию перед сменой масштаба.');
  config.pageZoomMode=text;save();layout();emit();return;
 }
 if(action==='editor-open'){
  editorOpen=text==='on';
  layout();
  if(editorOpen){
   for(const v of views.values()){v.setVisible(false);v.setBounds({x:0,y:0,width:0,height:0});}
   win?.focus();win?.webContents.focus();
  }
  emit();
  return;
 }
 if(action==='ui-focus'){for(const v of views.values()){v.setVisible(false);v.setBounds({x:0,y:0,width:0,height:0});}win?.focus();win?.webContents.focus();return;}
 if(action==='facebook-geo-pause'||action==='facebook-geo-continue'||action==='facebook-geo-skip'){
  if(!config.active||text!==config.active)throw Error('Выбери профиль текущей задачи.');
  if(action==='facebook-geo-pause')geoRunner.pause(text);
  if(action==='facebook-geo-continue')geoRunner.continue(text);
  if(action==='facebook-geo-skip')geoRunner.skip(text);
  return;
 }
 if(action==='setup-pause'){setupRunner.pause();return;}
 if(action==='setup-stop'){setupRunner.stop();return;}
 if(action==='setup-next-profile'){setupRunner.nextProfile();return;}
 if(action==='setup-continue'){setupRunner.continue();return;}
 if(['farm-pause','farm-resume','farm-stop'].includes(action)){
  if(!config.active||text!==config.active)throw Error('Профиль изменился.');
  for(const runner of [photoRunner,proRunner,fpRunner,bmRunner])if(runner.jobs.has(text)){
   if(action==='farm-pause')runner.pause(text);
   else if(action==='farm-resume')runner.resume(text);
   else runner.stop(text,'Остановлено. Выполненные действия сохраняются.');
  }return;
 }
 if(action==='fp-stop'){if(text===config.active)fpRunner.stop(text,'Остановлено. Уже созданная FP сохраняется.');return;}
 if(action==='pro-stop'){if(text===config.active)proRunner.stop(text,'Pro остановлен. Выполненные изменения сохраняются.');return;}
 if(action==='bm-stop'){if(text===config.active)bmRunner.stop(text,'BM остановлен. Выполненные действия сохраняются.');return;}
 if(action==='bm-start'){
  const id=config.active;
  if(!id||text!==id)throw Error('Профиль изменился.');
  const busy=()=>setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running();
  if(busy())throw Error('Останови другую автоматизацию перед созданием BM.');
  const p=config.profiles.find(p=>p.id===id)!;const email=bmEmail(p.accountData||'');
  const cookies=await session.fromPartition('persist:profile-'+id,{cache:false}).cookies.get({name:'c_user'});
  if(commandEpoch!==automationEpoch||(farmToken&&!farmQueue.owns(farmToken)))return;
  const uid=cookies.find(c=>/(^|\.)facebook\.com$/.test(c.domain||''))?.value;
  if(!uid||!/^\d+$/.test(uid))throw Error('Войди в Facebook перед созданием BM.');
  if(config.active!==id||busy())throw Error('Профиль или состояние автоматизации изменились.');
  const task=farmToken&&farmQueue.active?.task?.kind==='bm'&&farmQueue.active.task.profileId===id?farmQueue.active.task:null;
  const fp=fpRunner.status(id);const name=task?.bmName||(fp?.created?fp.name:'')||p.lastFanPageName||FP_NAMES[randomInt(FP_NAMES.length)];
  if(task)task.bmName=name;
  bmRunner.start(id,'https://www.facebook.com/profile.php?id='+uid,name,email);return;
 }
 if(action==='pro-start'){
  const id=config.active;
  if(!id||text!==id)throw Error('Профиль изменился.');
  if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови другую автоматизацию перед Pro.');
  const cookies=await session.fromPartition('persist:profile-'+id,{cache:false}).cookies.get({name:'c_user'});
  if(commandEpoch!==automationEpoch||(farmToken&&!farmQueue.owns(farmToken)))return;
  const uid=cookies.find(c=>/(^|\.)facebook\.com$/.test(c.domain||''))?.value;
  if(!uid||!/^\d+$/.test(uid))throw Error('Войди в Facebook в выбранном профиле перед запуском Pro.');
  if(config.active!==id)throw Error('Профиль изменился.');
  if(fbLoginJob?.running||outlookJob?.running||twoFaJob?.running||setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size||fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Другая автоматизация уже запущена.');
  proRunner.start(id,'https://www.facebook.com/profile.php?id='+uid);return;
 }
 if(action==='fp-start'){
  if(proRunner.running()||bmRunner.running())throw Error('Останови Pro перед созданием FP.');
  if(!config.active||text!==config.active)throw Error('Профиль изменился. Повтори действие.');
  if(setupRunner.snapshot().running||geoRunner.jobs.size||nameJobs.size)throw Error('Останови другую автоматизацию перед созданием FP.');
  const task=farmToken&&farmQueue.active?.task?.kind==='fp'&&farmQueue.active.task.profileId===config.active?farmQueue.active.task:null;
  fpRunner.start(config.active,task?.pageName);
  if(task&&!task.pageName)task.pageName=fpRunner.status(config.active)?.name;
  return;
 }
 if(action==='setup-start'){
  if(setupRunner.snapshot().running||setupRunner.activeSteps)throw Error('Сетап уже выполняется или останавливается.');
  if(fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови создание FP перед запуском сетапа.');
  const data=JSON.parse(text||'{}');
  const primary=Array.isArray(data.primary)?data.primary.filter((id:string)=>config.profiles.some(p=>p.id===id)):[];
  const secondary=Array.isArray(data.secondary)?data.secondary.filter((id:string)=>config.profiles.some(p=>p.id===id)):[];
  void setupRunner.start(primary,secondary,data.from==='roles'?'roles':'full').catch(error=>{setupRunner.status={...setupRunner.status,running:false,phase:'error',message:error instanceof Error?error.message:String(error)};setupRunner.push('ОШИБКА · '+setupRunner.status.message);emit();});
  return;
 }
 if(action==='facebook-geo-cancel'){geoRunner.stop(text,'Остановлено. Уже сохранённые города и отправленные заявки остаются.');return;}
 if(action==='facebook-geo'){
  if(fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови создание FP перед настройкой GEO.');
  const data=JSON.parse(text);
  if(!config.active||data.profileId!==config.active)throw Error('Профиль изменился. Повтори действие.');
  if(nameJobs.has(config.active))throw Error('Дождись завершения смены имени.');
  geoRunner.start(data);return;
 }
 if(action==='facebook-geo-diagnostics'){
  if(!config.active||text!==config.active)throw Error('Выбери профиль.');
  const wc=current();if(!wc)throw Error('Открой Facebook.');
  const status=geoRunner.status(config.active);
  const details=await wc.executeJavaScript(geoDiagnosticsScript());
  copySensitive(JSON.stringify({version:BUILD,phase:status?.phase||'not-started',running:!!status?.running,paused:!!status?.paused,city:status?.city,details},null,2));return;
 }
 if(action==='facebook-name-diagnostics'){
  if(!config.active||text!==config.active)throw Error('Выбери профиль.');
  const wc=current();if(!wc)throw Error('Открой вкладку Центра аккаунтов.');
  const job=nameJobs.get(config.active);
  const details=await wc.executeJavaScript(diagnosticsScript(job?.full));
  const report={version:app.getVersion(),phase:job?.phase||namePhases.get(config.active)||'not-started',running:!!job,loading:wc.isLoading(),details};
  copySensitive(JSON.stringify(report,null,2));return;
 }
 if(action==='facebook-name-cancel'){if(text===config.active)stopName(text,'Остановлено. Уже отправленные изменения не отменяются.');return;}
 if(action==='facebook-name'){
  if(fpRunner.running()||proRunner.running()||bmRunner.running())throw Error('Останови создание FP перед сменой имени.');
  const data=nameFields(JSON.parse(text));
  if(!config.active||data.profileId!==config.active)throw Error('Профиль изменился. Повтори действие.');
  const owner=config.active;
  if(geoRunner.running(owner))throw Error('Останови настройку гео перед сменой имени.');
  if(nameJobs.has(owner))throw Error('Смена имени уже выполняется.');
  newTab(owner,'https://accountscenter.facebook.com/profiles/');
  const tabId=activeTab();if(!tabId)throw Error('Не удалось открыть Центр аккаунтов.');
  const job:NameJob={...data,tabId,phase:'open',until:Date.now()+120000};
  nameJobs.set(owner,job);nameStatus.set(owner,{running:true,message:'Открываем Центр аккаунтов и выбираем первый личный профиль из Profiles.'});emit();
  job.timer=setTimeout(()=>void tickName(job),1000);return;
 }
 if(action==='fast'){
  if(!win)return;
  const enabled=text==='on';if(enabled===!!config.fast)return;
  deleting=true;emit();
  try{
   const answer=await dialog.showMessageBox(win,{type:'question',title:enabled?'Включить Fast?':'Выключить Fast?',message:'Применить режим ко всем профилям?',detail:'Открытые страницы будут выгружены, выбранная — загружена заново. Несохранённые черновики могут потеряться. Адреса вкладок и вход сохранятся.',buttons:['Отмена','Применить'],defaultId:0,cancelId:0});
   if(answer.response!==1)return;
   config.fast=enabled;save();
   for(const p of config.profiles)closeProfile(p.id);
  }finally{deleting=false;if(config.active)switchTo(config.active);emit();}
  return;
 }
 if(action==='proxy-speed'){await checkProxySpeed(text);return;}
 if(action==='proxy-speed-stop'){if(speedJob?.id===text)speedJob.cancel();return;}
 if(action==='saved-proxy-check'){await checkSavedProxy(text);return;}
 if(action==='saved-proxies-check'){await Promise.all((config.savedProxies||[]).map(p=>checkSavedProxy(p.id)));return;}
 if(action==='proxy-check'){await checkProxy(text);return;}
 if(action==='tabs-open'||action==='tabs-open-all'){
  const data=JSON.parse(text);
  if(!config.active||data.profileId!==config.active)throw Error('Профиль изменился. Повтори открытие ссылок.');
  const urls=parseLinkList(data.links);
  const owners:string[]=action==='tabs-open-all'?requireTargets(data.ids,config.profiles):[config.active];
  if(action==='tabs-open-all'&&owners.length*urls.length>=20){
   if(!win)return;
   const answer=await dialog.showMessageBox(win,{type:'question',message:'Открыть вкладок: '+(owners.length*urls.length)+'?',detail:'Профилей: '+owners.length+'. Ссылок в каждом: '+urls.length+'.',buttons:['Отмена','Открыть'],cancelId:0,defaultId:0});
   if(answer.response!==1)return;
   requireTargets(owners,config.profiles);
  }
  for(const owner of owners){
   for(const url of urls)newTab(owner,url,true,true);
   if(owner!==config.active)scheduleSleep(owner);
  }
  return;
 }
 if(action==='tabs-close-others-visible'||action==='tabs-close-others'){
  const many=action==='tabs-close-others-visible';
  if(!many&&(!config.active||text!==config.active))throw Error('Профиль изменился. Повтори действие.');
  const owners:string[]=requireTargets(many?JSON.parse(text||'[]'):[text],config.profiles);
  const plans=owners.map(owner=>{
   const all=tabs.get(owner)||[],ordinary=all.filter(t=>!t.pinned);
   return {owner,keep:ordinary[0]?.id,close:ordinary.slice(1).map(t=>({id:t.id,position:all.indexOf(t)}))};
  }).filter(plan=>plan.close.length);
  if(!plans.length)return;
  if(many){
   if(!win)return;
   const total=plans.reduce((n,p)=>n+p.close.length,0);
   const answer=await dialog.showMessageBox(win,{type:'warning',message:'Закрыть вкладок: '+total+'?',detail:'Профилей: '+plans.length+'. Первая обычная и закреплённые вкладки останутся. Вернуть группу в текущем профиле можно через ⇧⌘T.',buttons:['Отмена','Закрыть вкладки'],cancelId:0,defaultId:0});
   if(answer.response!==1)return;
  }
  for(const plan of plans){
   const all=tabs.get(plan.owner)||[];
   if(!all.some(t=>t.id===plan.keep&&!t.pinned))continue;
   if(plan.owner===config.active)selectTab(plan.keep);
   const group=randomUUID();
   for(const tab of plan.close)if(all.some(t=>t.id===tab.id&&!t.pinned))closeTab(tab.id,plan.owner,group,tab.position);
  }
  return;
 }
 if(action==='mail-open'){
  if(!config.active)return;
  if(text!=='outlook'&&text!=='backup'&&text!=='mail'&&text!=='gmx')throw Error('Неизвестная почтовая вкладка.');
  const list=tabs.get(config.active)||[];
  let tab=list.find(t=>t.pinned===text);
  if(!tab){
   tab={id:randomUUID(),pinned:text,title:({outlook:'Outlook',backup:'fviainboxes',mail:'mail',gmx:'gmx'})[text],url:({outlook:OUTLOOK_URL,backup:'https://fviainboxes.com/',mail:'https://www.mail.com/',gmx:'https://www.gmx.com/'})[text]};
   list.push(tab);tabs.set(config.active,list);
  }
  const oldOutlook=text==='outlook'&&tab.url.startsWith('https://www.microsoft.com/');
  if(oldOutlook)tab.url=OUTLOOK_URL;
  selectTab(tab.id);
  if(oldOutlook)await views.get(tab.id)?.webContents.loadURL(OUTLOOK_URL).catch(()=>{});
  return;
 }
 if(action==='tab-new'){if(config.active)newTab(config.active);return;}
 if(action==='tab-select'){selectTab(text);return;}
 if(action==='tab-close'){closeTab(text);return;}
 if(action==='tab-pin'){
  const tab=(tabs.get(config.active||'')||[]).find(t=>t.id===text);
  if(!tab||tab.pinned==='outlook'||tab.pinned==='backup'||tab.pinned==='mail'||tab.pinned==='gmx')return;
  tab.pinned=tab.pinned?undefined:true;
  const list=tabs.get(config.active!)||[];
  list.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
  save();emit();return;
 }
 if(action==='tab-reorder'){
  const data=JSON.parse(text||'{}');
  const list=tabs.get(config.active||'')||[];
  const from=list.findIndex(t=>t.id===data.from),to=list.findIndex(t=>t.id===data.to);
  if(from<0||to<0||from===to)return;
  const [tab]=list.splice(from,1);list.splice(to,0,tab);
  save();emit();return;
 }
 if(action==='tab-restore'){
  if(!config.active)return;
  const owner=config.active,closed=closedTabs.get(owner)||[];
  const group=closed.shift();
  if(!group)throw Error('Нет закрытых вкладок.');
  const list=tabs.get(owner)||[];
  let last='';
  for(const {tab,position} of group.items.sort((a,b)=>a.position-b.position)){
   const restored={...tab,id:randomUUID()};
   list.splice(Math.min(position,list.length),0,restored);last=restored.id;
  }
  tabs.set(owner,list);
  if(last)selectTab(last);
  save();emit();return;
 }
 if(action==='quick-open'){
  if(!config.active)throw Error('Нет активного профиля.');
  const urls:Record<string,string>={
   account:'https://www.facebook.com/ads/manager/account_settings/',
   ads:'https://adsmanager.facebook.com/adsmanager/manage/campaigns',
   billing:'https://www.facebook.com/ads/manager/billing/'
  };
  if(!urls[text])throw Error('Неизвестная страница.');
  newTab(config.active,urls[text]);return;
 }
 if(action==='sleepMinutes'||action==='sleep'){
  // Sleep is always enabled with a fixed five-minute delay.
  return;
 }
 if(action==='sleepMinutes'){
  const minutes=Number(text);if(![1,5,15].includes(minutes))throw Error('Выбери 1, 5 или 15 минут.');
  config.sleepMinutes=minutes;save();rescheduleTabSleep();
  for(const id of awakeProfiles())if(id!==config.active)scheduleSleep(id);
  emit();return;
 }
 if(action==='undo-profiles'){
  if(profileHistory.length<1)throw Error('Нечего отменять.');
  const snap:{id:string;name:string;note?:string;group?:string;geo?:string}[]=JSON.parse(profileHistory.pop()!);
  let restored=0;
  for(const item of snap){
   const profile=config.profiles.find(p=>p.id===item.id);
   if(!profile)continue;
   profile.name=item.name;
   profile.note=item.note||'';
   profile.group=item.group||'';
   if(item.geo!==undefined)profile.geo=item.geo;
   restored++;
  }
  if(!restored)throw Error('Отмена не восстановила профили. Удалённый профиль и его вход вернуть нельзя.');
  save();emit();
  return;
 }
 if(action==='bulk-edit'){
  const data=JSON.parse(text);
  const ordered:string[]=requireTargets(data.ids,config.profiles);
  const template=typeof data.name==='string'?data.name.trim():'';
  const names=template?batchNames(template,ordered.length):[];
  const geo=checkedGeo(data.geo);
  if(data.gender!==undefined&&!['','clear','female','male'].includes(data.gender))throw Error('Проверь значение поля «Пол».');
  const plans=bulkProxyPlans(data,config.savedProxies||[],ordered.length);
  const proxyChange=plans!==undefined;
  snapshotProfiles();
  for(const [i,id] of ordered.entries()){
   const original=config.profiles.find(p=>p.id===id);
   if(!original)continue;
   const profile={...original};
   const plan:ProxyPlan|undefined=plans?.[i];
   if(template)profile.name=names[i];
   if(data.group==='clear')profile.group='';
   else if(data.group)profile.group=String(data.group).slice(0,40);
   if(geo)profile.geo=geo==='__clear'?'':geo;
   if(data.gender==='clear')profile.gender='';
   else if(data.gender)profile.gender=data.gender;
   if(data.note!==undefined&&data.note!=='')profile.note=String(data.note).slice(0,1000);
   if(proxyChange){
    try{await changeProfile(original,profile,plan?.proxy);}
    catch(error){if(original.proxy===plan?.proxy)rememberProxy(plan||{},original);throw error;}
    rememberProxy(plan||{},original);
   }else Object.assign(original,profile);
  }
  save();emit();
  return;
 }
 if(action==='cookies-add'){
  const data=JSON.parse(text);
  const profile=config.profiles.find(p=>p.id===data.id);
  if(!profile)throw Error('Профиль не найден.');
  const cookies=parseFacebookCookies(data.cookiesText);
  if(!cookies.length)throw Error('Вставь cookies или выбери файл.');
  deleting=true;emit();
  try{
   await mergeCookiesInSession(session.fromPartition('persist:profile-'+profile.id,{cache:false}),cookies);
   return cookies.length;
  }finally{deleting=false;emit();}
 }
 if(action==='edit'){
  snapshotProfiles();
  const data=JSON.parse(text);
  const fields=profileFields(data);
  const profile=config.profiles.find(p=>p.id===data.id);if(!profile)throw Error('Профиль не найден.');
  const plan=proxyPlan(data,profile);
  try{await changeProfile(profile,fields,plan.proxy);}catch(error){if(profile.proxy===plan.proxy)rememberProxy(plan,profile);throw error;}
  rememberProxy(plan,profile);return;
 }
 if(action==='move'){
  const data=JSON.parse(text);
  if(!data||!['before','after'].includes(data.position))throw Error('Неверный порядок.');
  const from=config.profiles.findIndex(p=>p.id===data.id),target=config.profiles.findIndex(p=>p.id===data.target);
  if(from<0||target<0)throw Error('Профиль не найден.');
  if(from!==target){const [profile]=config.profiles.splice(from,1);const at=config.profiles.findIndex(p=>p.id===data.target);config.profiles.splice(at+(data.position==='after'?1:0),0,profile);save();emit();}
  return;
 }
 if(action==='bulk-delete'){
  const ids=JSON.parse(text);
  if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('Некорректный список профилей.');
  await deleteProfiles(requireTargets(ids,config.profiles));return;
 }
 if(action==='delete'){await deleteProfile(text);return;}
 if(action==='sleep'){
  config.sleepEnabled=text==='on';save();rescheduleTabSleep();
  for(const id of awakeProfiles()){cancelSleep(id);if(config.sleepEnabled&&id!==config.active)scheduleSleep(id);}
  emit();return;
 }
 if(action==='switch'){switchTo(text);return;}
 if(action==='delete-proxy'||action==='delete-proxies'){
  const ids=action==='delete-proxy'?[text]:JSON.parse(text);
  if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('Некорректный список прокси.');
  const selected=(config.savedProxies||[]).filter(p=>ids.includes(p.id));
  if(!selected.length)throw Error('Прокси не найдены.');
  if(action==='delete-proxies'){
   if(!win)return;
   deleting=true;emit();
   try{
    const answer=await dialog.showMessageBox(win,{type:'warning',title:'Удалить прокси?',message:`Удалить из базы прокси: ${selected.length}?`,detail:'Текущие подключения аккаунтов сохранятся.\n\n'+selected.map(p=>p.name).slice(0,20).join(', '),buttons:['Отмена','Удалить'],defaultId:0,cancelId:0,noLink:true});
    if(answer.response!==1)return;
   }finally{deleting=false;emit();}
  }
  const removed=new Set(selected.map(p=>p.id));
  if(speedJob&&removed.has(speedJob.id))speedJob.cancel();
  for(const id of removed)proxySpeeds.delete(id);
  for(const profile of config.profiles)if(removed.has(profile.proxyPresetId||''))profile.proxyPresetId='';
  config.savedProxies=(config.savedProxies||[]).filter(p=>!removed.has(p.id));save();emit();return;
 }
 if(action==='save-proxies'){
  const data=JSON.parse(text);
  if(typeof data.lines!=='string')throw Error('Вставь строки прокси.');
  if(data.protocol!==undefined&&!['http','socks5'].includes(data.protocol))throw Error('Выбери HTTP или SOCKS5.');
  const lines=data.lines.split(/\r?\n/).map((line:string)=>line.trim()).filter(Boolean);
  if(!lines.length||lines.length>10)throw Error('Добавляй от 1 до 10 прокси за раз.');
  const names=new Set<string>();
  const presets=lines.map((line:string,index:number)=>{
   try{
    const proxyText=data.protocol?data.protocol+'://'+line.replace(/^[a-z][a-z0-9+.-]*:\/\//i,''):line;
    const plan=proxyPlan({proxyChoice:'new',proxyText});
    if(!plan.preset)throw Error('Укажи прокси и имя после @.');
    const key=plan.preset.name.toLocaleLowerCase();
    if(names.has(key))throw Error('Имя повторяется в этих строках.');
    names.add(key);return plan.preset;
   }catch(error){throw Error(`Строка ${index+1}: ${error instanceof Error?error.message:'Проверь формат прокси.'}`);}
  });
  config.savedProxies=[...(config.savedProxies||[]),...presets];save();emit();return;
 }
 if(action==='save-proxy'){
  const data=JSON.parse(text);
  const plan=proxyPlan({proxyChoice:'new',proxyText:data.line,proxyName:data.name});
  if(plan.preset){
   const list=config.savedProxies||[];
   if(!list.some(p=>p.id===plan.preset!.id))list.push(plan.preset);
   config.savedProxies=list;
   save();emit();
   return plan.preset.id;
  }
  return plan.id||'';
 }
 if(action==='creation-report-reset'){creationWarnings=[];emit();return;}
 if(action==='create'){
  if(config.profiles.length>=MAX_PROFILES)throw Error('Максимум '+MAX_PROFILES+' профилей.');
  const data=JSON.parse(text);if(data.proxyChoice==='new'||data.proxy)throw Error('Сначала добавь прокси в базу прокси.');const fields=profileFields(data);const plan=proxyPlan(data);

  if(!fields.fingerprint)fields.fingerprint=buildFingerprint(getDefaultPreset().id);
  const p={id:randomUUID(),createdAt:Date.now(),creationOrder:nextProfileOrder(config.profiles),...fields,proxy:plan.proxy,login:data.login||'',password:data.password||'',accountData:data.accountData||data.facebookDataText||''};
  deleting=true;emit();
  let cookieIssue='';
  try{cookieIssue=await cookiesForNewProfile(session.fromPartition('persist:profile-'+p.id,{cache:false}),data.cookiesText||'');}
  finally{deleting=false;emit();}
  if(data.cookieWarning)cookieIssue='Некорректные cookies';
  // A rejected write is not a successful creation. Roll back the unsaved row
  // before returning to the form, otherwise retrying creates a duplicate.
  const stored:Profile={...p,proxyPresetId:plan.id};
  config.profiles.push(stored);
  try{save();}catch(error){config.profiles.pop();emit();throw error;}
  if(cookieIssue)creationWarnings.push({name:p.name,reason:cookieIssue});
  // Persist a recognized Base32 key from the original account row, including imported rows.
  try{const secret=String(data.secret||parseFacebookData(p.accountData||'',{allowInvalidCookies:true}).secret||'');if(secret&&safeStorage.isEncryptionAvailable())twoFaStoreSecret(p.id,secret);}catch{}
  if(data.mobileOnCreate===true){
   const tab:Tab={id:randomUUID(),url:HOME,title:'Facebook',mobile:true};
   tabs.set(p.id,[tab]);selectedTabs.set(p.id,tab.id);mobileTabs.add(tab.id);
  }
  // The profile is already durable. A window error must not cause another
  // creation when the user retries the remaining rows.
  try{switchTo(p.id);save();}
  catch{creationWarnings.push({name:p.name,reason:'Профиль сохранён. Проверь открытие окна и сохранение вкладок.'});emit();}
  return p.id;
 }
 if(action==='add'){
  if(!text||text.length>60||config.profiles.length>=MAX_PROFILES)throw Error('Имя: 1–60 символов, максимум '+MAX_PROFILES+' профилей.');
  const p={id:randomUUID(),createdAt:Date.now(),creationOrder:nextProfileOrder(config.profiles),name:text,fingerprint:buildFingerprint(getDefaultPreset().id)};config.profiles.push(p);switchTo(p.id);save();return;
 }
 if(action==='rename'){
  snapshotProfiles();
  if(!text||text.length>60)throw Error('Имя: 1–60 символов.');
  const p=config.profiles.find(p=>p.id===config.active);if(p)p.name=text;save();emit();return;
 }
 // Navigation recovery must never wait behind an in-flight automation or a
 // stalled session preparation promise. The existing profile session is reused.
 if(['reload','navigate','home','back','forward'].includes(action)){
  const id=activeTab(),profileId=config.active;
  if(!id||!profileId)return;
  if(crashedTabs.has(id)||!current()||current()?.isDestroyed())recoverCrashedTab(profileId,id);
  const target=current();if(!target||target.isDestroyed())return;
  if(action==='back'&&target.navigationHistory.canGoBack())target.navigationHistory.goBack();
  else if(action==='forward'&&target.navigationHistory.canGoForward())target.navigationHistory.goForward();
  else if(action==='reload'){
   const saved=tabs.get(profileId)?.find(item=>item.id===id)?.url;
   const failed=errors.has(id);
   errors.delete(id);emit();
   if(failed&&saved&&webURL(saved))void target.loadURL(saved).catch(()=>{});
   else target.reload();
  }else if(action==='home'){
   errors.delete(id);emit();void target.loadURL(HOME).catch(()=>{});
  }else if(action==='navigate'){
   const url=addressURL(text);if(!url)throw Error('Введи адрес http/https или поисковый запрос.');
   errors.delete(id);emit();void target.loadURL(url).catch(()=>{});
  }
  return;
 }
 const wc=current();if(!wc){if(action==='fill-login')throw Error('Рабочая вкладка ещё не готова. Открой профиль и повтори заполнение.');return;}
 if(config.active)await prepareSession(config.active);
 if(action==='fill-login'){
  if(!config.active)throw Error('Нет активного профиля.');
  await fillLoginForm(config.active,text);
  return;
 }
 if(action==='extract-cookies-json'){
  if(!config.active)throw Error('Нет активного профиля.');
  const ses=session.fromPartition('persist:profile-'+config.active,{cache:false});
  const cookies=await ses.cookies.get({});
  const clean=cookies.map(c=>({name:c.name,value:c.value,domain:c.domain,path:c.path,secure:c.secure,httpOnly:c.httpOnly,expirationDate:c.expirationDate,sameSite:c.sameSite}));
  const json=JSON.stringify(clean,null,2);
  copySensitive(json);
  dialog.showMessageBox(win!,{type:'info',title:'Cookies JSON',message:`Скопировано ${clean.length} cookies в буфер обмена.`,detail:'JSON готов для импорта в другие инструменты.'});
  return;
 }
 if(action==='extract-fbtool'){
  if(!config.active)throw Error('Нет активного профиля.');
  const ses=session.fromPartition('persist:profile-'+config.active,{cache:false});
  const cookies=await ses.cookies.get({});
  const clean=facebookCookieExport(cookies);
  const cookieJson=JSON.stringify(clean);
  const profile=config.profiles.find(p=>p.id===config.active);
  const ua=(profile?.useFingerprint&&profile.fingerprint?.userAgent)||await wc.executeJavaScript('navigator.userAgent').catch(()=>'');
  let token='';
  try{
   token=await wc.executeJavaScript(`
    (function(){
      try{
        const html=document.documentElement.innerHTML;
        const m=html.match(/"accessToken":"([^"]+)"/)
              ||html.match(/access_token["']?\\s*[:=]\\s*["']([^"']+)/)
              ||html.match(/EAAB[^"&\\s]+/)
              ||html.match(/EAA[A-Za-z0-9]+/);
        return m? (m[1]||m[0]) : '';
      }catch(e){return '';}
    })()
   `);
  }catch{}
  if(!token){
   dialog.showMessageBox(win!,{type:'warning',title:'Токен не найден',message:'Токен не найден. Открой Ads Manager и нажми ещё раз.'});
   return;
  }
  const line=[token,ua,cookieJson,''].join('|');
  copySensitive(line);
  dialog.showMessageBox(win!,{type:'info',title:'Для fbtool',message:'Строка токен|UA|cookies JSON| скопирована.',detail:'Cookies в том же JSON, что и кнопка Cookies JSON, но одной строкой.'});
  return;
 }
 if(action==='extract-inote'){
  if(!config.active)throw Error('Нет активного профиля.');
  if(inoteBusy)throw Error('inote: уже открываем Ads Manager и подготавливаем заметку. Дождись завершения.');
  const profileId=config.active;
  const controller=new AbortController();inoteController=controller;
  const sameProfile=()=>!controller.signal.aborted&&commandEpoch===automationEpoch&&config.active===profileId&&current()===wc&&(!farmToken||farmQueue.owns(farmToken));
  inoteBusy=true;
  try{
   const token=await prepareInote(wc,sameProfile,async()=>await wc.executeJavaScript(`
    (function(){
      try{
        const html=document.documentElement.innerHTML;
        const m=html.match(/"accessToken":"([^"]+)"/)
              ||html.match(/access_token["']?\\s*[:=]\\s*["']([^"']+)/)
              ||html.match(/EAAB[^"&\\s]+/)
              ||html.match(/EAA[A-Za-z0-9]+/);
        return m? (m[1]||m[0]) : '';
      }catch(e){return '';}
    })()
   `),{signal:controller.signal});
   const ses=session.fromPartition('persist:profile-'+profileId,{cache:false});
   const cookies=await ses.cookies.get({});
   const clean=facebookCookieExport(cookies);
   const cookieJson=JSON.stringify(clean);
   const profile=config.profiles.find(p=>p.id===profileId);
   const ua=(profile?.useFingerprint&&profile.fingerprint?.userAgent)||await wc.executeJavaScript('navigator.userAgent').catch(()=>'');
   if(!sameProfile()||wc.isDestroyed())throw Error('inote: профиль или вкладка переключены. Заметка не создана.');
   const text=['TOKEN',token,'USER-AGENT',ua,'COOKIES',cookieJson].join('\n');
   const noteUrl=await inoteCreate(text,controller.signal);
   recordFarmInote(profileId,noteUrl);
   if(controller.signal.aborted||commandEpoch!==automationEpoch)return;
   if(farmToken)return noteUrl;
   copySensitive(noteUrl);
   dialog.showMessageBox(win!,{type:'info',title:'inote',message:noteUrl,detail:'Ссылка скопирована. Шесть строк: TOKEN, токен, USER-AGENT, UA, COOKIES, cookies JSON.'});
  }catch(error){if(!controller.signal.aborted)throw error;}finally{if(inoteController===controller){inoteController=null;inoteBusy=false;}}
  return;
 }
 if(action==='extract-rentry'){
  if(!config.active)throw Error('Нет активного профиля.');
  if(rentryBusy)throw Error('rentry: уже создаём заметку. Дождись завершения.');
  const profileId=config.active;
  const controller=new AbortController();rentryController=controller;
  const sameProfile=()=>!controller.signal.aborted&&commandEpoch===automationEpoch&&config.active===profileId&&(!farmToken||farmQueue.owns(farmToken));
  rentryBusy=true;
  try{
   const token=await prepareInote(wc,sameProfile,async()=>await wc.executeJavaScript(`
    (function(){
      try{
        const html=document.documentElement.innerHTML;
        const m=html.match(/"accessToken":"([^"]+)"/)
              ||html.match(/access_token["']?\\s*[:=]\\s*["']([^"']+)/)
              ||html.match(/EAAB[^"&\\s]+/)
              ||html.match(/EAA[A-Za-z0-9]+/);
        return m? (m[1]||m[0]) : '';
      }catch(e){return '';}
    })()
   `),{signal:controller.signal});
   const ses=session.fromPartition('persist:profile-'+profileId,{cache:false});
   const cookies=await ses.cookies.get({});
   const clean=facebookCookieExport(cookies);
   const cookieJson=JSON.stringify(clean);
   const profile=config.profiles.find(p=>p.id===profileId);
   const ua=(profile?.useFingerprint&&profile.fingerprint?.userAgent)||await wc.executeJavaScript('navigator.userAgent').catch(()=>'');
   if(!sameProfile()||wc.isDestroyed())throw Error('rentry: профиль или вкладка переключены. Заметка не создана.');
   const text=['TOKEN',token,'USER-AGENT',ua,'COOKIES',cookieJson].join('\n');
   const noteUrl=await rentryCreateViaBrowser(profileId,text,controller.signal);
   recordFarmInote(profileId,noteUrl);
   if(controller.signal.aborted||commandEpoch!==automationEpoch)return;
   if(farmToken)return noteUrl;
   copySensitive(noteUrl);
   dialog.showMessageBox(win!,{type:'info',title:'rentry',message:noteUrl,detail:'Ссылка скопирована. Шесть строк: TOKEN, токен, USER-AGENT, UA, COOKIES, cookies JSON.'});
  }catch(error){if(!controller.signal.aborted)throw error;}finally{if(rentryController===controller){rentryController=null;rentryBusy=false;}}
  return;
 }
 if(action==='extract-ads-token'){
  if(!config.active)throw Error('Нет активного профиля.');
  let token='';
  try{
   token=await wc.executeJavaScript(`
    (function(){
      try{
        const html=document.documentElement.innerHTML;
        const m=html.match(/"accessToken":"([^"]+)"/)
              ||html.match(/access_token["']?\s*[:=]\s*["']([^"']+)/)
              ||html.match(/EAAB[^"&\s]+/)
              ||html.match(/EAA[A-Za-z0-9]+/);
        return m? (m[1]||m[0]) : '';
      }catch(e){return '';}
    })()
   `);
  }catch{}
  if(!token){
   dialog.showMessageBox(win!,{type:'warning',title:'Токен не найден',message:'Токен Ads Manager не найден на текущей странице.',detail:'Открой Ads Manager (adsmanager.facebook.com) и нажми кнопку ещё раз.'});
   return;
  }
  copySensitive(token);
  dialog.showMessageBox(win!,{type:'info',title:'Токен скопирован',message:'Токен Ads Manager скопирован.',detail:'Буфер очистится через 60 секунд.'});
  return;
 }
 if(action==='extract'){
  if(!config.active)throw Error('Нет активного профиля.');
  const ses=session.fromPartition('persist:profile-'+config.active,{cache:false});
  const cookies=await ses.cookies.get({domain:'.facebook.com'});
  const cookieStr=cookies.map(c=>`${c.name}=${c.value}`).join('; ');
  const ua=await wc.executeJavaScript('navigator.userAgent').catch(()=>'');
  let token='';
  try{
   token=await wc.executeJavaScript(`
    (function(){
      try{
        const html=document.documentElement.innerHTML;
        const m=html.match(/"accessToken":"([^"]+)"/)||html.match(/access_token=([^&"']+)/);
        if(m)return m[1];
        const c=document.cookie.match(/(?:^|; )c_user=([^;]+)/);
        const xs=document.cookie.match(/(?:^|; )xs=([^;]+)/);
        if(c&&xs)return 'c_user='+c[1]+'; xs='+xs[1];
        return '';
      }catch(e){return '';}
    })()
   `);
  }catch{}
  const profile=config.profiles.find(p=>p.id===config.active);
  const data=[
    '=== FB Workspace Extract ===',
    'Profile: '+(profile?.name||config.active),
    'User-Agent: '+ua,
    'Cookies: '+cookieStr,
    token?'Token/Session: '+token:'',
    'URL: '+wc.getURL(),
    'Extracted: '+new Date().toISOString()
  ].filter(Boolean).join('\n');
  copySensitive(data);
  dialog.showMessageBox(win!,{type:'info',title:'Данные скопированы',message:'Данные доступа скопированы в буфер.',detail:'Буфер очистится через 60 секунд. Не оставляй его открытым.'});
  return;
 }
 if(action==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();
 else if(action==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();
 else if(action==='reload')wc.reload();
 if(action==='mobile-toggle'){
  const id=activeTab();if(!id)throw Error('Нет активной вкладки.');
  const view=views.get(id);if(!view)throw Error('Вкладка не загружена.');
  const on=!mobileTabs.has(id);
  if(on)mobileTabs.add(id);else mobileTabs.delete(id);
  const tab=tabs.get(config.active||'')?.find(t=>t.id===id);if(tab)tab.mobile=on;save();
  await applyMobile(view.webContents,on);
  layout();emit();
  let url=view.webContents.getURL()||HOME;
  try{const u=new URL(url);if(u.hostname==='m.facebook.com'){u.hostname='www.facebook.com';url=u.toString();}}catch{}
  await view.webContents.loadURL(url).catch(()=>{});
  return;
 }
 if(action==='home')await wc.loadURL(HOME).catch(()=>{});
 else if(action==='navigate'){const url=addressURL(text);if(!url)throw Error('Введи адрес http/https или поисковый запрос.');await wc.loadURL(url).catch(()=>{});}
}

async function fillLoginForm(profileId:string,accountData?:string){
 const profile=config.profiles.find(p=>p.id===profileId);
 if(!profile||!win)throw Error('Нет данных для этого профиля.');
 const tabId=selectedTabs.get(profileId);
 const view=tabId&&views.get(tabId);
 if(!view)throw Error('Нет открытой вкладки.');
 const wc=view.webContents;
 const provider=webmailProvider(wc.getURL());
 if(provider){
  const credentials=parseWebmailCredentials(accountData===undefined?profile.accountData||'':accountData,provider);
  let message='Не найдены поля входа. Открой форму Log in и повтори заполнение.';
  const frames=wc.mainFrame.framesInSubtree.filter(frame=>webmailProvider(frame.url)===provider);
  for(const frame of frames){
   if(config.active!==profileId||selectedTabs.get(profileId)!==tabId)throw Error('Вкладка изменилась. Повтори заполнение.');
   try{
    const result=await frame.executeJavaScript(webmailFillScript(credentials,provider),true);
    if(!result?.done){if(result?.error)message=result.error;continue;}
    await new Promise(resolve=>setTimeout(resolve,350));
    const verified=await frame.executeJavaScript(webmailFillScript(credentials,provider,true));
    if(!verified?.done)throw Error(verified?.error||'Сайт не сохранил введённые значения.');
    return;
   }catch(e){message=e instanceof Error?e.message:'Не удалось заполнить поля почты.';}
  }
  throw Error(message);
 }
 if(isMicrosoftLogin(wc.getURL())){
  const credentials=parseMailCredentials(accountData===undefined?profile.accountData||'':accountData);
  const result=await wc.executeJavaScript(mailFillScript(credentials));
  if(!result?.done)throw Error(result?.error||'Не удалось заполнить поле Microsoft.');
  return;
 }
 const tab=tabs.get(profileId)?.find(t=>t.id===tabId);
 if(tab?.pinned==='outlook')throw Error('Дождись страницы входа Microsoft.');
 if(tab?.pinned==='mail'||tab?.pinned==='gmx')throw Error('Открой форму входа на mail.com или gmx.com и нажми «Заполнить».');
 const remembered=await wc.executeJavaScript(savedFacebookScript()).catch(()=>null);
 if(remembered?.kind==='saved-password'){
  const row=accountData===undefined?profile.accountData||'':accountData;
  const password=row?parseFacebookData(row,{allowInvalidCookies:true}).password:(profile as any).password||'';
  const result=await wc.executeJavaScript(savedFacebookScript('fill',password));
  if(!result?.ok)throw Error('Не удалось заполнить пароль сохранённого профиля Facebook.');
  return;
 }
 if(!profile.login)throw Error('Нет данных логина для этого профиля.');
 const login=JSON.stringify(profile.login);
 const password=JSON.stringify(profile.password||'');
 await wc.executeJavaScript(`
  (function(){
   function setNativeValue(el, value){
    const proto=Object.getPrototypeOf(el);
    const desc=Object.getOwnPropertyDescriptor(proto,'value');
    if(desc&&desc.set){desc.set.call(el,value);}else{el.value=value;}
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
    el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
   }
   function fill(el, value){
    if(!el)return false;
    el.focus();
    el.click();
    setNativeValue(el, value);
    el.blur();
    return true;
   }
   const email=document.querySelector('input[name="email"],input[type="email"],input[id="email"],input[autocomplete="username"],input[placeholder*="email" i],input[placeholder*="phone" i],input[placeholder*="телефон" i]');
   const pass=document.querySelector('input[name="pass"],input[type="password"],input[id="pass"],input[autocomplete="current-password"]');
   const ok1=fill(email, ${login});
   const ok2=fill(pass, ${password});
   return ok1||ok2;
  })()
 `);
}

function createWindow(){
 const area=screen.getPrimaryDisplay().workArea;
 const offset=farmWorkerBootstrap?36*(farmWorkerBootstrap.id-1):0;
 const coords=farmWorkerBootstrap?{x:Math.min(area.x+offset,area.x+Math.max(0,area.width-880)),y:Math.min(area.y+offset,area.y+Math.max(0,area.height-550))}:{};
 win=new BrowserWindow({...coords,width:1320,height:860,minWidth:640,minHeight:480,title:farmWorkerBootstrap?'FB Workspace · FARM '+farmWorkerBootstrap.id:'FB Workspace',backgroundColor:'#101827',webPreferences:{preload:join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,backgroundThrottling:false}});
 if(farmWorkerBootstrap){
  win.webContents.on('page-title-updated',e=>{e.preventDefault();win?.setTitle('FB Workspace · Поток '+farmWorkerBootstrap.id);});
 }
 win.webContents.on('will-navigate',e=>e.preventDefault());win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.on('resize',layout);
 win.on('close',e=>{
  if(farmWorkerBootstrap&&!workerCloseReady){
   if(!config){workerCloseReady=true;return;}
   e.preventDefault();
   if(workerExporting)return;
   const result=join(farmWorkerBootstrap.root,'result.bin');
   // A failed import must not permanently lock the window. The full encrypted
   // result has already been atomically stored and stays available for rescue.
   if(workerFatalError&&existsSync(result)){
    void (async()=>{
     if(!win||win.isDestroyed())return;
     const {response}=await dialog.showMessageBox(win,{
      type:'warning',title:'FARM — ошибка передачи результатов',
      message:'Результат потока сохранён, но основная программа не подтвердила перенос cookies.',
      detail:'Можно повторить передачу. Если ошибка сохраняется, закрыть только этот поток, оставив зашифрованный result.bin, снимки cookies и данные браузера в farm-runs. До восстановления не удаляй farm-runs и не очищай кэш. Некоторые профили могут остаться без обновлённой авторизации в основной программе.\n\nПричина: '+workerFatalError.slice(0,400),
      buttons:['Повторить передачу','Закрыть, сохранив резервную копию','Отмена'],
      defaultId:0,cancelId:2,noLink:true
     });
     if(response===0){void exportFarmWorkerData(false);return;}
     if(response===1){
      // This is a durable, encrypted duplicate of the completed export.
      // If this copy cannot be written, keep the worker open.
      try{
       copyFileSync(result,join(farmWorkerBootstrap.root,'result-emergency.bin'));
       safeFileWrite(join(farmWorkerBootstrap.root,'manual-emergency-close.json'),{
        runId:farmWorkerBootstrap.runId,workerId:farmWorkerBootstrap.id,
        closedAt:Date.now(),resultStored:true
       });
      }catch(error){
       if(win&&!win.isDestroyed())void dialog.showMessageBox(win,{type:'error',message:'Не удалось сделать аварийную копию',detail:String(error)});
       return;
      }
      farmQueue.stop();workerCloseReady=true;app.quit();
     }
    })();
   }else void exportFarmWorkerData(false);
   return;
  }
  if(deleting||(!farmWorkerBootstrap&&farmWorkerGroup?.active)){
   e.preventDefault();if(farmWorkerGroup?.active)void dialog.showMessageBox(win!,{type:'warning',message:'Сначала заверши окна FARM',detail:'Закрой или останови дочерние потоки через монитор. Это защищает данные профилей от потери.',buttons:['ОК']});
  }
 });
 win.on('closed',()=>{if(farmCookieJournal){farmCookieJournal.stop();farmCookieJournal=null;}if(farmWorkerControlTimer){clearInterval(farmWorkerControlTimer);farmWorkerControlTimer=null;}if(studioWin&&!studioWin.isDestroyed())studioWin.close();farmQueue.stop();photoRunner.stopAll();bmRunner.stopAll();proRunner.stopAll();fpRunner.stopAll();win=null;for(const id of tabSleepTimers.keys())cancelTabSleep(id);for(const id of sleepTimers.keys())cancelSleep(id);for(const [popup] of popups)popup.destroy();for(const v of views.values())v.webContents.close();views.clear();});
 void win.loadFile(join(__dirname,'index.html')).then(()=>{
  layout();if(config.active&&!safeStart)switchTo(config.active);else emit();
  if(farmWorkerBootstrap&&!workerStarted){
   workerStarted=true;workerWriteStatus('booting');
   // Give the webview and renderer a chance to initialize before FARM starts.
   setTimeout(()=>{
    if(workerStopSequence)return;
    try{farmQueue.start(farmPlan(farmWorkerBootstrap.plan,config.profiles));workerWriteStatus('running');}
    catch(error){workerFatalError=error instanceof Error?error.message:'Не удалось запустить FARM.';workerWriteStatus('error',workerFatalError);}
   },1250);
   farmWorkerControlTimer=setInterval(()=>{
    for(const {action,sequence} of takeWorkerCommands(farmWorkerCommandsFolder,true)){
     try{
      if(action==='open'){win?.show();win?.focus();}
      else if(action==='close'){farmQueue.stop();win?.close();}
      else if(action==='pause')farmQueue.pause();
      else if(action==='resume')farmQueue.resume();
      else if(action==='retry'||action==='retry-confirmed')farmQueue.retry(action==='retry-confirmed');
      else if(action==='stop'){farmQueue.stop();workerStopSequence=sequence;workerWriteStatus();}
      else if(action==='skip-action')farmQueue.skip();
      else if(action==='skip-profile')farmQueue.skipProfile();
     }catch(error){workerWriteStatus('error',error instanceof Error?error.message:'Ошибка команды.');}
    }
    const snap=farmQueue.snapshot();
    workerWriteStatus();
    // A finished queue may contain skipped/failed actions. Persist that in
    // the report, but do not hold an otherwise completed worker open.
    if(farmWorkerShouldAutoClose(snap,{exporting:workerExporting,fatalError:!!workerFatalError})){void exportFarmWorkerData();}
   },850);
  }
 }).catch(error=>{if(farmWorkerBootstrap)workerWriteStatus('error',String(error));});
}
let workerStartupFailed=false;
if(!app.requestSingleInstanceLock()){app.quit();}else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.whenReady().then(async()=>{
  if(process.platform==='darwin')app.dock?.setIcon(join(__dirname,'icon.png'));
  await initializeCrmAccess(!!farmWorkerBootstrap,async()=>{await command('automations-stop-all',undefined);});
  app.userAgentFallback=nativeChrome().userAgent;
  configPath=join(app.getPath('userData'),'profiles.json');mkdirSync(app.getPath('userData'),{recursive:true});
  sessionKeeper=new SessionKeeper(join(app.getPath('userData'),'session-backups'),safeStorage,(id:string,message:string)=>{if(message)sessionErrors.set(id,message);else sessionErrors.delete(id);if(config)emit();});
  if(farmWorkerBootstrap)farmCookieJournal=new FarmCookieJournal(farmWorkerBootstrap.root,farmWorkerBootstrap.runId,safeStorage,{onError:(id:string)=>{sessionErrors.set(id,'Снимок cookies не сохранился. Проверь свободное место и Keychain.');}});
  const loaded=await loadProfiles({
   path:configPath,validate:validConfig,privacy,
   create:()=>{const profiles=[{id:randomUUID(),name:'FB 01'},{id:randomUUID(),name:'FB 02'}];return {version:1,protectedProfiles:true,profiles,active:profiles[0].id};},
   chooseAction:async(reason:string,geoNames:string[]=[])=>{
    const missing=reason==='missing';
    const answer=await dialog.showMessageBox({
     type:'warning',title:missing?'Файл профилей отсутствует':'Нужна проверенная копия настроек',
     message:missing?'profiles.json не найден.':'profiles.json не прошёл проверку.',
     detail:missing?'Если ты уже пользовался программой, выбери сохранённую копию. Новый список не восстановит прежние настройки.':geoNames.length?
      'Ошибки в поле «Гео» у профилей: '+geoNames.slice(0,4).join(', ')+(geoNames.length>4?' и ещё '+(geoNames.length-4):'')+'. Исправим регистр или очистим неверный код. Исходная копия сохранится рядом.':
      'Можно восстановить вкладки и исправить неверные коды гео. Перед заменой сохраним исходную копию. Либо выбери другую копию.',
     buttons:missing?['Закрыть','Выбрать копию…','Создать новый список']:['Закрыть','Открыть и починить','Выбрать копию…'],defaultId:missing?0:1,cancelId:0
    });
    if(!missing&&answer.response===1)return 'repair';
    return answer.response===(missing?1:2)?'choose':missing&&answer.response===2?'create':'cancel';
   },
   chooseFile:async()=>{
    const picked=await dialog.showOpenDialog({title:'Выбрать копию profiles.json',defaultPath:app.getPath('userData'),properties:['openFile']});
    return picked.canceled?null:picked.filePaths[0]||null;
   },
   confirm:async(info:{file:string;count:number;replacing:boolean})=>{
    const answer=await dialog.showMessageBox({type:'warning',title:'Подтвердить восстановление',
     message:'Восстановить настройки из «'+basename(info.file)+'»?',
     detail:'Проверка формата пройдена. Профилей в копии: '+info.count+'.\n'+(info.replacing?'Текущий profiles.json будет сохранён рядом в отдельный файл .before-restore-… перед заменой.':'Будет создан profiles.json из выбранной копии.')+'\nДанные сайтов не очищаются. Восстановление настроек не гарантирует восстановление входа.',
     buttons:['Отмена','Восстановить'],defaultId:0,cancelId:0});
    return answer.response===1;
   },
   reportError:async(message:string)=>{dialog.showErrorBox('Копия не подходит',message);}
  });
  if(!loaded){app.quit();return;}
  config={...loaded.config,sleepEnabled:true,sleepMinutes:5}; // Fixed 5-minute sleep for every inactive profile.
  loadFarmHistories();
  loadFarmLastRun();
  if(!farmWorkerBootstrap)loadFarmCookieLedger();
  configWriter=new ConfigWriter(configPath,()=>{
   const snapshot=configSnapshot();
   if(!validConfig(snapshot))throw Object.assign(Error('Invalid settings'),{code:'PROFILE_INVALID'});
   return (snapshot.protectedProfiles||farmWorkerBootstrap)?privacy.encode(snapshot):snapshot;
  },(message:string='')=>{if(configSaveError!==message){configSaveError=message;emit();}});
  if(farmWorkerBootstrap){
   // Restore the most recent cookies independently of disk copy before
   // creating webviews; never save plaintext session tokens to the filesystem.
   const seedPath=join(farmWorkerBootstrap.root,'seed-cookies.bin');
   if(existsSync(seedPath)){
    const seed=JSON.parse(safeStorage.decryptString(readFileSync(seedPath)));
    if(seed.runId!==farmWorkerBootstrap.runId||!Array.isArray(seed.cookies))throw Error('Некорректная сессия дочернего процесса.');
    for(const item of seed.cookies){
     if(!config.profiles.some(p=>p.id===item.profileId)||!Array.isArray(item.cookies))throw Error('Некорректные cookies потока.');
     const ses=session.fromPartition('persist:profile-'+item.profileId,{cache:false});
     for(const cookie of item.cookies){const details=cookieDetails(cookie);if(details)await ses.cookies.set(details);}
     await ses.cookies.flushStore();
    }
    rmSync(seedPath,{force:true});
   }
  }

  if(loaded.backup)await dialog.showMessageBox({type:'info',title:'Настройки восстановлены',message:'Выбранная копия проверена и восстановлена.',detail:'Предыдущий файл сохранён: '+basename(loaded.backup)});
  for(const p of config.profiles){if(p.tabs?.length){tabs.set(p.id,p.tabs);selectedTabs.set(p.id,p.selectedTab||p.tabs[0].id);}}
  if(!farmWorkerBootstrap){recoverFarmTwoFaCheckpoints();recoverFarmInoteCheckpoints();await recoverFinishedFarmWorkers();await recoverInterruptedFarmCookies();recoverLegacyFarmInoteResults();}
  // Prepare sessions only when opened/imported/exported; sleeping profiles stay untouched.
  // Only the application's own downloaded copies; never use legacy external paths.
  try{rmSync(join(app.getPath('userData'),'extension-library'),{recursive:true,force:true});}
  catch{console.warn('Не удалось удалить старую папку расширений. Расширения отключены.');}
  initializeProfileOrder(config.profiles);migrateProxyNames();save();
  ipcMain.handle('studio',async(e,action,payload)=>{authorizedStudio(e);if(action==='open'){openStudioWindow();return {ok:true};}return studioCommand(action,payload);});
  ipcMain.handle('state',e=>{authorized(e);return state();});
  ipcMain.handle('command',(e,action,value)=>{authorized(e);return command(action,value);});
  app.setAboutPanelOptions({applicationName:'FB Workspace',applicationVersion:BUILD,version:BUILD_DATE,copyright:CHANGELOG.join('\n')});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
   {label:'FB Workspace',submenu:[{label:'О программе FB Workspace',click:()=>dialog.showMessageBox({type:'info',title:'О программе',message:'FB Workspace '+BUILD,detail:'Дата сборки: '+BUILD_DATE+'\n\n'+CHANGELOG.join('\n')})},{label:'Защита данных профилей…',visible:!farmWorkerBootstrap,click:()=>void changeStorageMode()},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]},
   {role:'editMenu'}, {label:'Вкладки',submenu:[
    {label:'Новая вкладка',accelerator:'CmdOrCtrl+T',click:()=>{if(config.active)newTab(config.active);}},
    {label:'Вернуть закрытую',accelerator:'CmdOrCtrl+Shift+T',click:()=>{if(config.active&&closedTabs.get(config.active)?.length)void command('tab-restore','');}},
    {label:'Закрыть вкладку',accelerator:'CmdOrCtrl+W',click:()=>{const id=activeTab();if(id)closeTab(id);}},
    {label:'Следующая вкладка',accelerator:'Ctrl+Tab',click:()=>{const list=tabs.get(config.active||'')||[];if(list.length)selectTab(list[(list.findIndex(t=>t.id===activeTab())+1)%list.length].id);}}
   ]}, {label:'Профили',submenu:Array.from({length:9},(_,i)=>({label:`Профиль ${i+1}`,accelerator:`CmdOrCtrl+${i+1}`,click:()=>{const p=config.profiles[i];if(p)switchTo(p.id);}}))}, {role:'windowMenu'}
  ]));createWindow();
  workTime=new WorkTime({report:reportWorkTime,version:BUILD,runId:randomUUID(),snapshot:timeSnapshot,changed:()=>emit(),notify:()=>{if(!farmWorkerBootstrap&&Notification.isSupported())new Notification({title:'FB Workspace · простой',body:'15 минут без действий и прогресса автоматизации. Время простоя не засчитывается.'}).show();}});
  workTime.start();powerMonitor.on('suspend',()=>workTime?.stop());powerMonitor.on('resume',()=>{if(workTime){workTime.reset();workTime.stopped=false;workTime.start();}});app.once('before-quit',()=>workTime?.stop());
  if(!farmWorkerBootstrap&&app.isPackaged){
   desktopUpdates=new DesktopUpdates({version:BUILD,arch:process.arch,request:fetchDesktopUpdate,directory:join(app.getPath('downloads'),'FB Workspace Updates'),onChange:()=>emit()});
   void desktopUpdates.check();
   const updateTimer=setInterval(()=>{void desktopUpdates?.check();},6*60*60*1000);updateTimer.unref();app.once('before-quit',()=>clearInterval(updateTimer));
  }
  app.on('activate',()=>{if(!win&&!farmWorkerBootstrap)createWindow();});
 }).catch(error=>{
  if(farmWorkerBootstrap){
   workerStartupFailed=true;
   try{safeFileWrite(join(farmWorkerBootstrap.root,'status.json'),{status:'error',startupFailure:true,message:'Не удалось запустить окно потока.',error:String(error),pid:process.pid,updatedAt:Date.now()});}catch{}
  }else dialog.showErrorBox('Ошибка запуска',String(error));
  app.quit();
 });
 app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
 let flushing=false;
 app.on('before-quit',e=>{
  if(workerStartupFailed)return;
  // The worker already flushed every active partition and encrypted its
  // complete results. A second flush can deadlock the normal auto-close.
  if(workerMayQuitWithoutSecondFlush(!!farmWorkerBootstrap,workerCloseReady,!!(farmWorkerBootstrap&&existsSync(join(farmWorkerBootstrap.root,'result.bin')))))return;
  // Cmd+Q / application Quit must use the SAME verified handoff as a click on
  // the red window close button. A generic Electron flush does not import the
  // child result into the coordinator and can otherwise lose a manual login.
  if(farmWorkerBootstrap){
   e.preventDefault();
   if(config&&!workerExporting)void exportFarmWorkerData(false);
   return;
  }
  if(!config||!sessionKeeper||!configWriter)return;
  if(!farmWorkerBootstrap&&farmWorkerGroup?.active){e.preventDefault();if(win)void dialog.showMessageBox(win,{type:'warning',message:'Работают дополнительные окна FARM',detail:'Перед закрытием главного окна заверши задачи дочерних процессов.',buttons:['ОК']});return;}
  if(deleting){e.preventDefault();return;}if(flushing)return;e.preventDefault();farmQueue.stop();
  deleting=true;emit();
  void (async()=>{
   try{
    configWriter.flush(false);
    await flushTouchedSessions(sessionKeeper,proxyReady.values(),3);
    save();
    flushing=true;
   }catch{
    const result=await dialog.showMessageBox({type:'warning',title:'Данные не сохранены',message:configSaveError||'Не удалось сохранить вход перед закрытием.',detail:'Можно вернуться в приложение или выйти без гарантии сохранения последнего состояния входа.',buttons:['Вернуться','Выйти без сохранения'],defaultId:0,cancelId:0});
    flushing=result.response===1;
   }finally{deleting=false;if(flushing){stopSavedProxyChecks=true;speedJob?.cancel();for(const cancel of savedProxyCheckCancels.values())cancel();await socksBridges.closeAll().catch(()=>{});app.quit();}else emit();}
  })();
 });
}