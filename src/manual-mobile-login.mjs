// Manual-only navigation: no credential access, DOM inspection, or clicks.
export const MANUAL_MOBILE_LOGIN_URL='https://m.facebook.com/login/';
export function confirmManualLogin(job,requestId,activeProfile,activeTab){
 if(!job?.running||job.phase!=='assist'||!job.manualRequestId||job.manualRequestId!==requestId||job.profileId!==activeProfile||job.tabId!==activeTab||job.queuePaused)throw Error('Открой текущую вкладку ручного входа и продолжи очередь, прежде чем подтвердить.');
 job.running=false;
 job.phase='done';
 job.message='Вход завершён по подтверждению пользователя.';
}
