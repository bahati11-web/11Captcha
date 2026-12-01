import { useState } from 'react';
import { api, errorCode } from '../api';
import { useI18n } from '../i18n';
import { Confirm, CopyButton, Notice, errorText } from '../ui';
import { SecretModal } from './Websites';
import { Site } from '../types';

type Tab = 'html' | 'react' | 'node';

const snippet = (tab: Tab, s: Site, origin: string): string => {
  if (tab === 'html') {
    return `<script src="${origin}/widget.js" async></script>\n<form method="post" action="/submit">\n  <div class="c11-captcha" data-sitekey="${s.site_key}"></div>\n  <button>Send</button>\n</form>`;
  }
  if (tab === 'react') {
    return `import { useEffect, useRef } from 'react';\nimport { render } from '@11captcha/browser';\n\nexport function Captcha({ onToken }) {\n  const ref = useRef(null);\n  useEffect(() => {\n    let widget;\n    render(ref.current, {\n      server: '${origin}',\n      siteKey: '${s.site_key}',\n      onSuccess: onToken\n    }).then(w => (widget = w));\n    return () => widget && widget.destroy();\n  }, []);\n  return <div ref={ref} />;\n}`;
  }
  return `import { verify } from '@11captcha/server';\n\nconst ok = await verify({\n  server: '${origin}',\n  secret: process.env.CAPTCHA_SECRET,\n  token: req.body['c11-token']\n});`;
};

export default function ApiKeys({ sites, reload }: { sites: Site[]; reload: () => void }) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('html');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const [target, setTarget] = useState<Site | null>(null);

  const rotate = async () => {
    if (!target) return;
    try {
      const r = await api<{ secret_key: string }>('POST', `/api/sites/${target.id}/rotate`);
      setSecret(r.secret_key);
      reload();
    } catch (e) {
      setError(errorCode(e));
    }
    setTarget(null);
  };

  if (sites.length === 0) return <p className="muted">{t('ws_empty')}</p>;
  return (
    <>
      {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      {sites.map(s => (
        <section className="panel" key={s.id}>
          <h3>{s.name} <span className="muted">{s.domain}</span></h3>
          <label>{t('ky_site')}</label>
          <div className="row"><code className="grow">{s.site_key}</code><CopyButton value={s.site_key} /></div>
          <label>{t('ky_secret')}</label>
          <div className="row"><code className="grow">11c_sk_{'*'.repeat(8)}{s.secret_hint}</code></div>
          <p className="muted">{t('ky_secret_note')}</p>
          <button className="ghost" onClick={() => setTarget(s)}>{t('ky_rotate')}</button>
          <label>{t('ky_integration')}</label>
          <div className="tabs" role="tablist">
            {(['html', 'react', 'node'] as Tab[]).map(k => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {k === 'html' ? 'HTML' : k === 'react' ? 'React' : 'Node.js'}
              </button>
            ))}
          </div>
          <pre>{snippet(tab, s, location.origin)}</pre>
          <CopyButton value={snippet(tab, s, location.origin)} />
        </section>
      ))}
      {secret && <SecretModal secret={secret} onClose={() => setSecret('')} />}
      {target && <Confirm message={t('ky_rotate_q', { name: target.name })} onYes={rotate} onNo={() => setTarget(null)} />}
    </>
  );
}
