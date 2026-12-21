'use client';
import { useState } from 'react';

type Pt = { label: string; value: number | null };

/** رسم خطي تفاعلي خفيف بدون مكتبات */
export function LineChart({ data, height = 180, max, color = '#D7BF5F', suffix = '' }: { data: Pt[]; height?: number; max?: number; color?: string; suffix?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = data.filter(d => d.value != null) as { label: string; value: number }[];
  if (pts.length < 2) return <p className="muted small" style={{ padding: '24px 0', textAlign: 'center' }}>يحتاج الرسم إلى مباراتين معتمدتين على الأقل</p>;
  const W = 600, H = height, P = 28;
  const hi = max ?? Math.max(...pts.map(p => p.value), 1);
  const lo = Math.min(0, ...pts.map(p => p.value));
  const x = (i: number) => P + (i * (W - 2 * P)) / (pts.length - 1);
  const y = (v: number) => H - P - ((v - lo) / (hi - lo || 1)) * (H - 2 * P);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const area = `${path} L${x(pts.length - 1)},${H - P} L${x(0)},${H - P} Z`;
  return (
    <div className="chart" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height }} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="lg" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" /><stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map(f => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="#ffffff14" />)}
        <path d={area} fill="url(#lg)" />
        <path d={path} fill="none" stroke={color} strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)}>
            <rect x={x(i) - (W / pts.length) / 2} y={0} width={W / pts.length} height={H} fill="transparent" />
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 3.5} fill={hover === i ? '#fff' : color} />
          </g>
        ))}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{pts[hover].value}{suffix}</b><span>{pts[hover].label}</span>
        </div>
      )}
    </div>
  );
}

/** أشرطة أفقية للترتيب */
export function Bars({ rows, suffix = '' }: { rows: { label: string; value: number; sub?: string }[]; suffix?: string }) {
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div key={i} className="bar-row">
          <div className="bar-label"><span>{r.label}</span>{r.sub && <small className="muted">{r.sub}</small>}</div>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <b className="bar-val">{r.value}{suffix}</b>
        </div>
      ))}
    </div>
  );
}

export function FormGuide({ results }: { results: ('W' | 'D' | 'L' | null)[] }) {
  const map = { W: ['ف', 'res-w'], D: ['ت', 'res-d'], L: ['خ', 'res-l'] } as const;
  return (
    <div className="row gap-1">
      {results.filter(Boolean).map((r, i) => <span key={i} className={`res ${map[r!][1]}`} title={r!}>{map[r!][0]}</span>)}
    </div>
  );
}

/** دائرة نسبة */
export function Ring({ value, label }: { value: number; label: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div className="ring">
      <svg viewBox="0 0 80 80" width={88} height={88}>
        <circle cx={40} cy={40} r={r} stroke="#ffffff14" strokeWidth={7} fill="none" />
        <circle cx={40} cy={40} r={r} stroke="#D7BF5F" strokeWidth={7} fill="none" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 40 40)" />
      </svg>
      <div className="ring-text"><b>{value}%</b><small>{label}</small></div>
    </div>
  );
}
