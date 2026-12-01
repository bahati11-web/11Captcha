import { useState } from 'react';
import { api } from '../api';
import { useAsync } from '../hooks';
import { useI18n } from '../i18n';
import { BarChart, Notice, errorText } from '../ui';
import { KINDS, Site, StatRow } from '../types';

export default function Analytics({ sites }: { sites: Site[] }) {
  const { t } = useI18n();
  const [site, setSite] = useState('all');
  const [days, setDays] = useState(30);
  const { data, error } = useAsync(() => api<{ rows: StatRow[] }>('GET', `/api/stats?days=${days}&site=${site}`), [site, days]);
  const rows = data ? data.rows : [];
  const dayList = Array.from(new Set(rows.map(r => r.day))).sort().reverse();
  const get = (d: string, k: string) => rows.filter(r => r.day === d && r.kind === k).reduce((a, r) => a + r.n, 0);
  return (
    <>
      <div className="toolbar">
        <select value={site} onChange={e => setSite(e.target.value)} aria-label={t('c_site')}>
          <option value="all">{t('c_all')}</option>
          {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={days} onChange={e => setDays(Number(e.target.value))} aria-label={t('an_period')}>
          {[7, 30, 90].map(d => <option key={d} value={d}>{t('c_days', { n: d })}</option>)}
        </select>
      </div>
      {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      <section className="panel"><BarChart rows={rows} days={Math.min(days, 30)} /></section>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>{t('an_day')}</th>{KINDS.map(k => <th key={k}>{t('kind_' + k)}</th>)}</tr>
          </thead>
          <tbody>
            {dayList.map(d => <tr key={d}><td>{d}</td>{KINDS.map(k => <td key={k}>{get(d, k)}</td>)}</tr>)}
            <tr className="total"><td>{t('an_total')}</td>{KINDS.map(k => <td key={k}>{rows.filter(r => r.kind === k).reduce((a, r) => a + r.n, 0)}</td>)}</tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
