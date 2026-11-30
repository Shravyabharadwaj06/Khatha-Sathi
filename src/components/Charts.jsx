import React from 'react';

const W = 320, H = 130, PAD = 8;

function smooth(pts) {
  return pts.map((p, i) => {
    if (!i) return `M${p[0]},${p[1]}`;
    const q = pts[i - 1], mx = (q[0] + p[0]) / 2;
    return `C${mx},${q[1]} ${mx},${p[1]} ${p[0]},${p[1]}`;
  }).join(' ');
}

export function CashflowChart({ data }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.given, d.received]));
  const x = (i) => PAD + (i * (W - PAD * 2)) / Math.max(1, data.length - 1);
  const y = (v) => H - 18 - (v / max) * (H - 38);
  const line = (k) => data.map((d, i) => [x(i), y(d[k])]);
  const area = (k) => `${smooth(line(k))} L${x(data.length - 1)},${H - 18} L${x(0)},${H - 18} Z`;
  const label = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const step = Math.ceil(data.length / 5);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Cash flow chart">
      <defs>
        <linearGradient id="gGiven" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f5b454" stopOpacity=".45" /><stop offset="1" stopColor="#f5b454" stopOpacity="0" /></linearGradient>
        <linearGradient id="gRecv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#34d399" stopOpacity=".45" /><stop offset="1" stopColor="#34d399" stopOpacity="0" /></linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={PAD} x2={W - PAD} y1={y(max * f)} y2={y(max * f)} className="grid" />)}
      <path d={area('given')} fill="url(#gGiven)" /><path d={smooth(line('given'))} className="ln given" pathLength="1" />
      <path d={area('received')} fill="url(#gRecv)" /><path d={smooth(line('received'))} className="ln recv" pathLength="1" />
      {data.map((d, i) => i % step === 0 && <text key={i} x={x(i)} y={H - 3} textAnchor="middle" className="ax">{label(d.t)}</text>)}
    </svg>
  );
}

export function Gauge({ pct }) {
  const r = 44, c = 2 * Math.PI * r, arc = c * 0.75;
  return (
    <svg viewBox="0 0 120 120" className="gauge" role="img" aria-label={`${pct}% recovered`}>
      <circle cx="60" cy="60" r={r} className="g-track" strokeDasharray={`${arc} ${c}`} transform="rotate(135 60 60)" />
      <circle cx="60" cy="60" r={r} className="g-fill" strokeDasharray={`${(arc * pct) / 100} ${c}`} transform="rotate(135 60 60)" />
      <text x="60" y="62" textAnchor="middle" className="g-num">{pct}%</text>
      <text x="60" y="78" textAnchor="middle" className="g-lbl">VASOOL</text>
    </svg>
  );
}
