import { useState } from 'react';
import { api } from '../api';
import { useAsync } from '../hooks';
import { useI18n } from '../i18n';
import { BarChart, Notice, Stat, errorText } from '../ui';
import { KINDS, StatRow } from '../types';

export default function Overview() {
  const { t } = useI18n();
  const [days, setDays] = useState(14);
  const { data, error } = useAsync(() => api<{ rows: StatRow[] }>('GET', '/api/stats?days=' + days), [days]);
  const rows = data ? data.rows : [];
  const total = (k: string) => rows.filter(r => r.kind === k).reduce((a, r) => a + r.n, 0);
  const rate = total('challenge') ? Math.round((total('solve') / total('challenge')) * 100) : 0;
  return (
    <>
      <div className="toolbar">
        <select value={days} onChange={e => setDays(Number(e.target.value))} aria-label={t('an_period')}>
          {[7, 14, 30, 90].map(d => <option key={d} value={d}>{t('c_days', { n: d })}</option>)}
        </select>
      </div>
      {error && <Notice kind="error">{errorText(t, error)}</Notice>}
      <div className="stats">
        {KINDS.map(k => <Stat key={k} value={total(k)} label={t('kind_' + k)} />)}
        <Stat value={rate + '%'} label={t('ov_rate')} />
      </div>
      <section className="panel">
        <h3>{t('ov_chart')}</h3>
        <BarChart rows={rows} days={days} />
      </section>
    </>
  );
}
