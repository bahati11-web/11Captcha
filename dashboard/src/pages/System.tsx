import { useState } from 'react';
import { api, errorCode } from '../api';
import { useAsync } from '../hooks';
import { useI18n } from '../i18n';
import { Confirm, Notice, errorText, fmtDate, fmtDuration, fmtSize } from '../ui';
import { Backup, SystemInfo } from '../types';

export default function System() {
  const { t } = useI18n();
  const info = useAsync(() => api<SystemInfo>('GET', '/api/system/info'), []);
  const backups = useAsync(() => api<{ backups: Backup[] }>('GET', '/api/system/backups'), []);
  const [events, setEvents] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Backup | null>(null);

  const create = async () => {
    setBusy(true);
    try {
      await api('POST', '/api/system/backups', { events });
      setError('');
      backups.reload();
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await api('DELETE', '/api/system/backups/' + removing.name);
      backups.reload();
    } catch (e) {
      setError(errorCode(e));
    }
    setRemoving(null);
  };

  const s = info.data;
  return (
    <>
      {info.error && <Notice kind="error">{errorText(t, info.error)}</Notice>}
      {s && (
        <section className="panel">
          <dl className="facts">
            <dt>{t('sy_version')}</dt><dd>{s.version}</dd>
            <dt>{t('sy_node')}</dt><dd>{s.node}</dd>
            <dt>{t('sy_uptime')}</dt><dd>{fmtDuration(s.uptime)}</dd>
            <dt>{t('sy_registration')}</dt><dd>{s.registration ? t('sy_on') : t('sy_off')}</dd>
          </dl>
        </section>
      )}
      {s && (
        <section className="panel">
          <h3>{t('sy_migrations')}</h3>
          {s.pending_migrations.length > 0 && <Notice kind="error">{t('sy_pending', { n: s.pending_migrations.length })}</Notice>}
          <div className="scroll">
            <table>
              <tbody>
                {s.migrations.map(m => <tr key={m.version}><td><code>{m.version}</code></td><td>{fmtDate(m.applied_at)}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="panel">
        <h3>{t('sy_backups')}</h3>
        <p className="muted">
          {s && s.backup.interval_hours > 0 ? t('sy_backup_auto', { hours: s.backup.interval_hours, keep: s.backup.keep }) : t('sy_backup_off')}
        </p>
        <div className="row">
          <label className="check"><input type="checkbox" checked={events} onChange={e => setEvents(e.target.checked)} /> {t('sy_backup_events')}</label>
          <button disabled={busy} onClick={create}>{t('sy_backup_create')}</button>
        </div>
        {error && <Notice kind="error">{errorText(t, error)}</Notice>}
        {backups.data && backups.data.backups.length === 0 && <p className="muted">{t('sy_backup_empty')}</p>}
        <div className="scroll">
          <table>
            <tbody>
              {(backups.data ? backups.data.backups : []).map(b => (
                <tr key={b.name}>
                  <td><code>{b.name}</code></td>
                  <td>{fmtSize(b.size)}</td>
                  <td>{fmtDate(b.created)}</td>
                  <td className="right">
                    <a className="btn ghost small" href={'/api/system/backups/' + b.name}>{t('sy_backup_download')}</a>{' '}
                    <button className="ghost small" onClick={() => setRemoving(b)}>{t('c_delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">{t('sy_restore_hint')}</p>
      </section>
      {removing && <Confirm message={t('c_confirm_q')} onYes={remove} onNo={() => setRemoving(null)} />}
    </>
  );
}
