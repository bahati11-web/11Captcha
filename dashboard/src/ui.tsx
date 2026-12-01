import { ReactNode, useEffect, useRef, useState } from 'react';
import { useI18n } from './i18n';
import { StatRow } from './types';

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
        <div className="actions">
          <button className="ghost" onClick={onClose}>{t('c_close')}</button>
        </div>
      </div>
    </div>
  );
}

export function Confirm({ message, onYes, onNo }: { message: string; onYes: () => void; onNo: () => void }) {
  const { t } = useI18n();
  return (
    <div className="overlay" role="alertdialog" aria-modal="true" onClick={onNo}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <p>{message}</p>
        <div className="actions">
          <button className="ghost" onClick={onNo}>{t('c_cancel')}</button>
          <button className="danger" onClick={onYes}>{t('c_confirm')}</button>
        </div>
      </div>
    </div>
  );
}

export function CopyButton({ value }: { value: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  return (
    <button
      className="ghost small"
      onClick={() => {
        navigator.clipboard.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? t('c_copied') : t('c_copy')}
    </button>
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  return <div className={'notice ' + kind} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div className="stat">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function BarChart({ rows, days }: { rows: StatRow[]; days: number }) {
  const { t } = useI18n();
  const labels: string[] = [];
  for (let i = days - 1; i >= 0; i--) labels.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
  const get = (day: string, kind: string) => rows.filter(r => r.day === day && r.kind === kind).reduce((a, r) => a + r.n, 0);
  const max = Math.max(1, ...labels.map(d => get(d, 'challenge')));
  const W = 640;
  const H = 180;
  const step = W / labels.length;
  const bar = Math.max(2, Math.min(18, step * 0.38));
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={t('ov_chart')}>
        {labels.map((d, i) => {
          const c = (get(d, 'challenge') / max) * H;
          const v = (get(d, 'verify') / max) * H;
          const x = i * step + step / 2;
          return (
            <g key={d}>
              <title>{`${d}: ${get(d, 'challenge')} / ${get(d, 'verify')}`}</title>
              <rect className="bar-a" x={x - bar - 1} y={H - c} width={bar} height={c} rx="2" />
              <rect className="bar-b" x={x + 1} y={H - v} width={bar} height={v} rx="2" />
            </g>
          );
        })}
        <line className="axis" x1="0" y1={H} x2={W} y2={H} />
        <text className="tick" x="0" y={H + 15}>{labels[0]}</text>
        <text className="tick" x={W} y={H + 15} textAnchor="end">{labels[labels.length - 1]}</text>
      </svg>
      <figcaption>
        <span className="dot a" /> {t('kind_challenge')} <span className="dot b" /> {t('kind_verify')}
      </figcaption>
    </figure>
  );
}

export function WidgetPreview({ siteKey }: { siteKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    let inst: { destroy(): void } | undefined;
    const mount = () => {
      if (!dead && ref.current && window.Captcha11) inst = window.Captcha11.render(ref.current, { siteKey });
    };
    if (window.Captcha11) mount();
    else {
      let s = document.querySelector<HTMLScriptElement>('script[data-c11]');
      if (!s) {
        s = document.createElement('script');
        s.src = '/widget.js';
        s.dataset.c11 = '1';
        document.head.append(s);
      }
      s.addEventListener('load', mount);
    }
    return () => {
      dead = true;
      if (inst) inst.destroy();
    };
  }, [siteKey]);
  return <div ref={ref} />;
}

export const fmtDuration = (s: number): string => (s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d');
export const fmtSize = (b: number): string => (b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
export const fmtDate = (s: string): string => new Date(s).toLocaleString();

export const errorText = (t: (k: string) => string, code: string): string => {
  const v = t('e_' + code);
  return v === 'e_' + code ? t('e_error') : v;
};
