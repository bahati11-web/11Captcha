import { FormEvent, useState } from 'react';
import { api, errorCode } from '../api';
import { useI18n } from '../i18n';
import { Confirm, Modal, Notice, CopyButton, errorText, fmtDate } from '../ui';
import { Site } from '../types';

export function SecretModal({ secret, onClose }: { secret: string; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal title={t('ky_new_title')} onClose={onClose}>
      <pre>{secret}</pre>
      <CopyButton value={secret} />
      <p className="muted">{t('ky_secret_note')}</p>
    </Modal>
  );
}

export default function Websites({ sites, reload }: { sites: Site[]; reload: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [secret, setSecret] = useState('');
  const [removing, setRemoving] = useState<Site | null>(null);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const data = new FormData(f);
    try {
      const r = await api<{ secret_key: string }>('POST', '/api/sites', { name: data.get('name'), domain: data.get('domain') });
      f.reset();
      setError('');
      setSecret(r.secret_key);
      reload();
    } catch (err) {
      setError(errorCode(err));
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await api('DELETE', '/api/sites/' + removing.id);
      setRemoving(null);
      reload();
    } catch (err) {
      setError(errorCode(err));
      setRemoving(null);
    }
  };

  return (
    <>
      <form className="panel" onSubmit={add}>
        <h3>{t('ws_add_title')}</h3>
        <div className="row">
          <input name="name" placeholder={t('c_name')} required maxLength={80} aria-label={t('c_name')} />
          <input name="domain" placeholder="example.com" required aria-label={t('c_domain')} />
          <button>{t('c_add')}</button>
        </div>
        <p className="muted">{t('ws_domain_hint')}</p>
        {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      </form>
      {sites.length === 0 ? (
        <p className="muted">{t('ws_empty')}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr><th>{t('c_name')}</th><th>{t('c_domain')}</th><th>{t('ws_created')}</th><th /></tr>
            </thead>
            <tbody>
              {sites.map(s => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td><code>{s.domain}</code></td>
                  <td>{fmtDate(s.created)}</td>
                  <td className="right"><button className="ghost small" onClick={() => setRemoving(s)}>{t('c_delete')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {secret && <SecretModal secret={secret} onClose={() => setSecret('')} />}
      {removing && <Confirm message={t('ws_delete_q', { name: removing.name })} onYes={remove} onNo={() => setRemoving(null)} />}
    </>
  );
}
