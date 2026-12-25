// Export only Facebook cookies. Never delete or rewrite the session store.
export function facebookCookieExport(cookies){
 return cookies.filter(c=>typeof c.domain==='string'&&/(^|\.)facebook\.com$/i.test(c.domain)).map(c=>({name:c.name,value:c.value,domain:c.domain,path:c.path,secure:c.secure,httpOnly:c.httpOnly,expirationDate:c.expirationDate,sameSite:c.sameSite}));
}
