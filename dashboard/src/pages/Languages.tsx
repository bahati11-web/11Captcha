import { api } from '../api';
import { useAsync } from '../hooks';
import { useI18n } from '../i18n';
import { LangInfo } from '../types';

export default function Languages() {
  const { t, lang, setLang } = useI18n();
  const { data } = useAsync(() => api<{ locales: LangInfo[] }>('GET', '/api/locales'), []);
  return (
    <section className="panel">
      <h3>{t('lg_title')}</h3>
      <div className="choices" role="radiogroup" aria-label={t('lg_title')}>
        {(data ? data.locales : []).map(l => (
          <label key={l.code} className="check">
            <input type="radio" name="lang" checked={l.code === lang} onChange={() => setLang(l.code)} /> {l.name}
          </label>
        ))}
      </div>
      <p className="muted">{t('lg_hint')}</p>
    </section>
  );
}
