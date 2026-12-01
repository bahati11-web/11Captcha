import { FormEvent, useEffect, useState } from 'react';
import { api, errorCode } from '../api';
import { useAsync } from '../hooks';
import { useI18n } from '../i18n';
import { Notice, WidgetPreview, errorText } from '../ui';
import { LangInfo, Site, SITE_TYPES, SiteType, Theme } from '../types';

export default function Settings({ sites, reload }: { sites: Site[]; reload: () => void }) {
  const { t } = useI18n();
  const langs = useAsync(() => api<{ locales: LangInfo[] }>('GET', '/api/locales'), []);
  const [id, setId] = useState<number>(sites[0] ? sites[0].id : 0);
  const site = sites.find(s => s.id === id) || sites[0];
  const [form, setForm] = useState<Site | null>(site || null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(0);

  useEffect(() => {
    setForm(site || null);
  }, [site]);

  if (!site || !form) return <p className="muted">{t('ws_empty')}</p>;

  const set = <K extends keyof Site>(k: K, v: Site[K]) => setForm({ ...form, [k]: v });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api('PUT', '/api/sites/' + form.id, {
        domain: form.domain,
        type: form.type,
        difficulty: form.difficulty,
        lang: form.lang,
        theme: form.theme,
        allow_localhost: form.allow_localhost,
        adaptive: form.adaptive,
        block_automation: form.block_automation,
        token_ttl: form.token_ttl,
        protection: form.protection,
        rate_limit: form.rate_limit
      });
      setError('');
      setSaved(Date.now());
      reload();
    } catch (err) {
      setError(errorCode(err));
    }
  };

  return (
    <div className="split">
      <form className="panel" onSubmit={save}>
        <label>{t('c_site')}</label>
        <select value={site.id} onChange={e => setId(Number(e.target.value))}>
          {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <label>{t('c_domain')}</label>
        <input value={form.domain} onChange={e => set('domain', e.target.value)} required />
        <label>{t('st_type')}</label>
        <select value={form.type} onChange={e => set('type', e.target.value as SiteType)}>
          {SITE_TYPES.map(x => <option key={x} value={x}>{t('type_' + x)}</option>)}
        </select>
        <label>{t('st_difficulty')}: {form.difficulty}</label>
        <input type="range" min={1} max={6} value={form.difficulty} onChange={e => set('difficulty', Number(e.target.value))} />
        <p className="muted">{t('st_difficulty_hint')}</p>
        <label>{t('st_theme')}</label>
        <select value={form.theme} onChange={e => set('theme', e.target.value as Theme)}>
          <option value="light">{t('theme_light')}</option>
          <option value="dark">{t('theme_dark')}</option>
        </select>
        <label>{t('st_lang')}</label>
        <select value={form.lang} onChange={e => set('lang', e.target.value)}>
          {(langs.data ? langs.data.locales : []).map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
        <label>{t('st_protection')}</label>
        <select value={form.protection} onChange={e => set('protection', e.target.value as Site['protection'])}>
          <option value="standard">{t('protection_standard')}</option>
          <option value="strict">{t('protection_strict')}</option>
        </select>
        <label>{t('st_rate_limit')}</label>
        <input type="number" min={30} max={100000} value={form.rate_limit} onChange={e => set('rate_limit', Number(e.target.value))} />
        <label>{t('st_token_ttl')}</label>
        <input type="number" min={30} max={3600} value={form.token_ttl} onChange={e => set('token_ttl', Number(e.target.value))} />
        <label className="check"><input type="checkbox" checked={form.adaptive} onChange={e => set('adaptive', e.target.checked)} /> {t('st_adaptive')}</label>
        <label className="check"><input type="checkbox" checked={form.block_automation} onChange={e => set('block_automation', e.target.checked)} /> {t('st_block_automation')}</label>
        <label className="check"><input type="checkbox" checked={form.allow_localhost} onChange={e => set('allow_localhost', e.target.checked)} /> {t('st_allow_localhost')}</label>
        {error && <Notice kind="error">{errorText(t, error)}</Notice>}
        {saved > 0 && !error && <Notice kind="success">{t('c_saved')}</Notice>}
        <div className="actions"><button>{t('c_save')}</button></div>
      </form>
      <section className="panel">
        <h3>{t('st_preview')}</h3>
        <WidgetPreview key={site.id + ':' + saved} siteKey={site.site_key} />
      </section>
    </div>
  );
}
