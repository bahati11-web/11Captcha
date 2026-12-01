import { FormEvent, useState } from 'react';
import { api, errorCode } from '../api';
import { useI18n } from '../i18n';
import { useAsync } from '../hooks';
import { Confirm, Notice, errorText, fmtDate } from '../ui';
import { BlockRule, Site } from '../types';

function Blocklist({ sites }: { sites: Site[] }) {
  const { t } = useI18n();
  const [siteId, setSiteId] = useState<number>(sites[0] ? sites[0].id : 0);
  const [error, setError] = useState('');
  const list = useAsync(() => (siteId ? api<{ rules: BlockRule[] }>('GET', `/api/sites/${siteId}/blocklist`) : Promise.resolve({ rules: [] })), [siteId]);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const d = new FormData(f);
    try {
      await api('POST', `/api/sites/${siteId}/blocklist`, { rule: d.get('rule'), note: d.get('note') });
      f.reset();
      setError('');
      list.reload();
    } catch (err) {
      setError(errorCode(err));
    }
  };

  const remove = async (id: number) => {
    await api('DELETE', `/api/sites/${siteId}/blocklist/${id}`).catch(() => undefined);
    list.reload();
  };

  if (sites.length === 0) return null;
  return (
    <section className="panel">
      <h3>{t('bl_title')}</h3>
      <p className="muted">{t('bl_hint')}</p>
      <select value={siteId} onChange={e => setSiteId(Number(e.target.value))} aria-label={t('c_site')}>
        {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <form className="row" onSubmit={add}>
        <input name="rule" placeholder={t('bl_rule')} required maxLength={64} aria-label={t('bl_rule')} />
        <input name="note" placeholder={t('bl_note')} maxLength={120} aria-label={t('bl_note')} />
        <button>{t('c_add')}</button>
      </form>
      {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      {list.data && list.data.rules.length === 0 && <p className="muted">{t('bl_empty')}</p>}
      <div className="scroll">
        <table>
          <tbody>
            {(list.data ? list.data.rules : []).map(r => (
              <tr key={r.id}>
                <td><code>{r.rule}</code></td>
                <td>{r.note}</td>
                <td>{fmtDate(r.created)}</td>
                <td className="right"><button className="ghost small" onClick={() => remove(r.id)}>{t('c_delete')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Security({ sites, onSignedOut }: { sites: Site[]; onSignedOut: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [asking, setAsking] = useState(false);

  const change = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const d = new FormData(f);
    try {
      await api('POST', '/api/auth/password', { current: d.get('current'), next: d.get('next') });
      f.reset();
      setError('');
      setDone(true);
    } catch (err) {
      setDone(false);
      setError(errorCode(err));
    }
  };

  const everywhere = async () => {
    await api('POST', '/api/auth/logout-all').catch(() => undefined);
    onSignedOut();
  };

  return (
    <>
      <form className="panel" onSubmit={change}>
        <h3>{t('sc_change')}</h3>
        <label>{t('sc_current')}</label>
        <input name="current" type="password" required autoComplete="current-password" maxLength={200} />
        <label>{t('sc_new')}</label>
        <input name="next" type="password" required minLength={8} maxLength={200} autoComplete="new-password" />
        {error && <Notice kind="error">{errorText(t, error)}</Notice>}
        {done && <Notice kind="success">{t('sc_changed')}</Notice>}
        <div className="actions"><button>{t('c_save')}</button></div>
      </form>
      <section className="panel">
        <h3>{t('sc_sessions')}</h3>
        <p className="muted">{t('sc_logout_all_hint')}</p>
        <button className="ghost" onClick={() => setAsking(true)}>{t('sc_logout_all')}</button>
      </section>
      <Blocklist sites={sites} />
      {asking && <Confirm message={t('sc_logout_all_hint')} onYes={everywhere} onNo={() => setAsking(false)} />}
    </>
  );
}
