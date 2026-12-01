import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, errorCode } from './api';
import { useAsync, useHashPage } from './hooks';
import { useI18n } from './i18n';
import { Notice, errorText } from './ui';
import { Me, PAGES, Page, Site } from './types';
import Overview from './pages/Overview';
import Websites from './pages/Websites';
import ApiKeys from './pages/ApiKeys';
import Settings from './pages/Settings';
import Analytics from './pages/Analytics';
import Security from './pages/Security';
import Languages from './pages/Languages';
import System from './pages/System';

function Login({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    try {
      await api('POST', '/api/auth/' + mode, { email: d.get('email'), password: d.get('password') });
      onDone();
    } catch (err) {
      setError(errorCode(err));
    }
  };
  return (
    <form className="login panel" onSubmit={submit}>
      <h1>11Captcha</h1>
      <label>{t('auth_email')}</label>
      <input name="email" type="email" required autoComplete="username" maxLength={254} />
      <label>{t('auth_password')}</label>
      <input name="password" type="password" required minLength={8} maxLength={200} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      <div className="actions"><button>{mode === 'login' ? t('auth_login') : t('auth_register')}</button></div>
      <p><button type="button" className="link" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login'); }}>
        {mode === 'login' ? t('auth_switch_register') : t('auth_switch_login')}
      </button></p>
    </form>
  );
}

function Shell({ me, onSignedOut }: { me: Me; onSignedOut: () => void }) {
  const { t } = useI18n();
  const [page, go] = useHashPage<Page>(PAGES, 'overview');
  const sites = useAsync(() => api<{ sites: Site[] }>('GET', '/api/sites'), []);
  const list = sites.data ? sites.data.sites : [];

  const signOut = async () => {
    await api('POST', '/api/auth/logout').catch(() => undefined);
    onSignedOut();
  };

  return (
    <div className="shell">
      <aside>
        <h1>11Captcha</h1>
        <nav aria-label="Main">
          {PAGES.map(p => (
            <a key={p} href={'#/' + p} className={p === page ? 'on' : ''} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
              {t('nav_' + p)}
            </a>
          ))}
        </nav>
        <div className="who">
          <span>{me.email}</span>
          <button className="ghost small" onClick={signOut}>{t('c_signout')}</button>
        </div>
      </aside>
      <main>
        <h2>{t('nav_' + page)}</h2>
        {page === 'overview' && <Overview />}
        {page === 'websites' && <Websites sites={list} reload={sites.reload} />}
        {page === 'keys' && <ApiKeys sites={list} reload={sites.reload} />}
        {page === 'settings' && <Settings sites={list} reload={sites.reload} />}
        {page === 'analytics' && <Analytics sites={list} />}
        {page === 'security' && <Security sites={list} onSignedOut={onSignedOut} />}
        {page === 'languages' && <Languages />}
        {page === 'system' && <System />}
      </main>
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);

  const load = useCallback(() => {
    api<Me>('GET', '/api/me').then(setMe, () => setMe(null)).finally(() => setChecked(true));
  }, []);

  useEffect(() => {
    load();
    const out = () => setMe(null);
    window.addEventListener('c11:unauthorized', out);
    return () => window.removeEventListener('c11:unauthorized', out);
  }, [load]);

  if (!checked) return null;
  return me ? <Shell me={me} onSignedOut={() => setMe(null)} /> : <Login onDone={load} />;
}
