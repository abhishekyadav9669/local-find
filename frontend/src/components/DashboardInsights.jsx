import {useId} from 'react';
import {lastSevenDays} from './insightDates';
import './dashboard-insights.css';

export default function DashboardInsights({trend, segments, breakdownTitle, breakdownNote}) {
  const gradientId = useId().replace(/:/g, '');
  const days = lastSevenDays();
  const counts = days.map(day => Math.max(0, Number(trend.find(item => item.key === day.key)?.count || 0)));
  const maximum = Math.max(1, ...counts);
  const points = counts.map((count, index) => ({x: 30 + index * 90, y: 150 - count / maximum * 116}));
  const line = points.map(point => `${point.x},${point.y}`).join(' ');
  const area = `30,160 ${line} 570,160`;
  const weeklyTotal = counts.reduce((sum, count) => sum + count, 0);
  const total = segments.reduce((sum, segment) => sum + Math.max(0, Number(segment.value) || 0), 0);
  let portion = 0;
  const stops = segments.map(segment => {
    const start = portion;
    portion += total ? Math.max(0, Number(segment.value) || 0) / total * 100 : 0;
    return `${segment.color} ${start}% ${portion}%`;
  });
  const ring = total ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(#d6e0e4 0 100%)';

  return <div className="di-grid">
    <section className="di-card di-trend" aria-label="Orders placed over the last seven days">
      <div className="di-heading"><div><span className="di-kicker">ACTIVITY · LAST 7 DAYS</span><h2>Order activity</h2></div><span className="di-period">IST</span></div>
      <div className="di-main-number"><strong>{weeklyTotal}</strong><span>orders placed this week</span></div>
      <div className="di-chart">
        <svg viewBox="0 0 600 174" preserveAspectRatio="none" role="img" aria-label={days.map((day, index) => `${day.label}: ${counts[index]} orders`).join(', ')}>
          <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#86b7bd" stopOpacity=".34"/><stop offset="100%" stopColor="#86b7bd" stopOpacity="0"/></linearGradient></defs>
          <path d="M30 34H570M30 92H570M30 150H570" fill="none" stroke="currentColor" strokeOpacity=".12" strokeDasharray="3 7"/>
          <polygon points={area} fill={`url(#${gradientId})`}/>
          <polyline points={line} fill="none" stroke="#9dd2d1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          {points.map((point, index) => <circle key={days[index].key} cx={point.x} cy={point.y} r="4.5" fill="#d8f5ed" stroke="#163541" strokeWidth="2"><title>{days[index].label}: {counts[index]} orders</title></circle>)}
        </svg>
        <div className="di-day-labels">{days.map(day => <span key={day.key}>{day.label}</span>)}</div>
      </div>
      {!weeklyTotal && <p className="di-empty">First order aate hi activity yahan dikhne lagegi.</p>}
    </section>
    <section className="di-card di-breakdown" aria-label={breakdownTitle}>
      <div className="di-heading"><div><span className="di-kicker">CURRENT SNAPSHOT</span><h2>{breakdownTitle}</h2></div></div>
      <div className="di-breakdown-body"><div className="di-ring" style={{background: ring}} role="img" aria-label={segments.map(segment => `${segment.label}: ${segment.value}`).join(', ')}><div><strong>{total}</strong><span>total</span></div></div>
        <div className="di-legend">{segments.map(segment => <div key={segment.label}><i style={{background: segment.color}} aria-hidden="true"/><span>{segment.label}</span><strong>{segment.value}</strong></div>)}</div>
      </div>
      <p className="di-breakdown-note">{breakdownNote}</p>
    </section>
  </div>;
}
