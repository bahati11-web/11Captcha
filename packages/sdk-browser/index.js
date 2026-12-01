const clean = s => String(s).replace(/\/+$/, '');

export const load = server =>
  new Promise((ok, ko) => {
    if (typeof document === 'undefined') return ko(new Error('@11captcha/browser requires a browser environment'));
    if (globalThis.Captcha11) return ok(globalThis.Captcha11);
    const existing = document.querySelector('script[data-c11-loader]');
    const script = existing || document.createElement('script');
    script.addEventListener('load', () => ok(globalThis.Captcha11));
    script.addEventListener('error', () => ko(new Error('11captcha: unable to load the widget')));
    if (!existing) {
      script.src = clean(server) + '/widget.js';
      script.async = true;
      script.dataset.c11Loader = '1';
      document.head.append(script);
    }
  });

export const render = async (element, options) => {
  if (!options || !options.siteKey || !options.server) throw new TypeError('siteKey and server are required');
  const widget = await load(options.server);
  return widget.render(element, options);
};

export default { load, render };
