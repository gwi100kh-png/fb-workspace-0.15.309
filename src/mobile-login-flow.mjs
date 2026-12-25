// Mobile Facebook login helpers.
// Used by the "Логин FB 📱" automation.
// Detects screens that appear specifically in the mobile login flow
// and provides click/reload helpers.

export const mobileLoginProbeScript = `(() => {
  const visible = e => !!e && e.getClientRects().length > 0;
  if (document.readyState === 'loading' || !document.body) return { kind: 'waiting' };
  const text = (document.body?.innerText || '').slice(0, 16000);
  const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')].filter(visible);
  const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
  const find = re => buttons.find(e => re.test(label(e)));

  // Unable to log in (restartable)
  if (/unable to log in/i.test(text) && /unexpected error occurred|try logging in again/i.test(text)) {
    return { kind: 'unable-to-login' };
  }
  // Captcha / human challenge
  if (/complete a challenge to verify you.?re a human|solve a puzzle|running security checks/i.test(text) && find(/^start$/i)) {
    return { kind: 'captcha' };
  }
  // Save login info
  if (/save your login info/i.test(text) && find(/^save$/i)) {
    return { kind: 'save-login' };
  }
  // Meta took steps to protect your account
  if (/meta took steps to protect your account|suspicious activity on your facebook account/i.test(text) && find(/back to facebook/i)) {
    return { kind: 'back-to-facebook' };
  }
  // Standard login form
  const email = document.querySelector('input[name="email"],input[id="email"],input[autocomplete="username"],input[placeholder*="mobile" i],input[placeholder*="email" i],input[placeholder*="phone" i]');
  const password = document.querySelector('input[name="pass"],input[id="pass"],input[type="password"],input[autocomplete="current-password"]');
  if (email && password && visible(email) && visible(password) && find(/^(log in|login|войти)$/i)) {
    return { kind: 'login' };
  }
  // 2FA code page
  if (/go to your authentication app/i.test(text) || /enter the 6-digit code/i.test(text)) {
    const codeInput = [...document.querySelectorAll('input')].find(e => visible(e) && !e.disabled && (e.type === 'text' || e.inputMode === 'numeric' || /code/i.test(e.placeholder || e.getAttribute('aria-label') || '')));
    if (codeInput && find(/^continue$/i)) return { kind: 'code' };
    return { kind: 'waiting', reason: '2fa-loading' };
  }
  // Done (feed or main page)
  if (location.hostname.endsWith('facebook.com') && !/(login|checkpoint|two_step|two_factor)/i.test(location.pathname) && document.querySelector('[role="navigation"],a[aria-label="Facebook"]') && !visible(password)) {
    return { kind: 'done' };
  }
  return { kind: 'waiting' };
})()`;

export function mobileLoginClickScript(target) {
  const patterns = {
    login: '^(?:log in|login|войти)$',
    continue: '^continue$',
    save: '^save$',
    back: 'back to facebook'
  };
  if (!Object.hasOwn(patterns, target)) throw Error('Unknown mobile login action');
  return `(() => {
    const re = new RegExp(${JSON.stringify(patterns[target])}, 'i');
    const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
    const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')];
    let el = buttons.find(e => e.getClientRects().length && re.test(label(e)));
    if (!el && ${JSON.stringify(target)} === 'login') {
      el = document.querySelector('button[name="login"],#loginbutton button,button#loginbutton,[data-sigil*="login"]');
    }
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
    el.click();
    return true;
  })()`;
}

export function mobileLoginPointScript() {
  return `(() => {
    const re = /^(?:log in|login|войти)$/i;
    const label = e => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ');
    const buttons = [...document.querySelectorAll('button,[role="button"],input[type="submit"]')];
    let el = buttons.find(e => e.getClientRects().length && re.test(label(e)));
    if (!el) el = document.querySelector('button[name="login"],#loginbutton button,button#loginbutton');
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return {x: r.left + r.width / 2, y: r.top + r.height / 2};
  })()`;
}

export function mobileLoginFillScript(login, password) {
  return `(() => {
    function setNative(el, value) {
      const proto = Object.getPrototypeOf(el);
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, value); else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function fill(el, value) {
      if (!el) return false;
      el.focus(); el.click();
      setNative(el, value);
      el.blur();
      return true;
    }
    const email = document.querySelector('input[name="email"],input[id="email"],input[autocomplete="username"],input[placeholder*="mobile" i],input[placeholder*="email" i],input[placeholder*="phone" i]');
    const pass = document.querySelector('input[name="pass"],input[id="pass"],input[type="password"],input[autocomplete="current-password"]');
    const ok1 = fill(email, ${JSON.stringify(login)});
    const ok2 = fill(pass, ${JSON.stringify(password)});
    return ok1 && ok2;
  })()`;
}
