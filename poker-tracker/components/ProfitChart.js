import { useState, useMemo } from 'react'

const formatEuro = (v) => v >= 0 ? `+${v.toFixed(2)} €` : `${v.toFixed(2)} €`
const colorVal = (v) => v > 0 ? '#4ade80' : v < 0 ? '#f87171' : '#94a3b8'

export default function ProfitChart({ sessions, filter }) {
  const [tooltip, setTooltip] = useState(null)

  const chartData = useMemo(() => {
    let src = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date))
    if (filter !== 'Tous') src = src.filter(x => x.site === filter)
    if (src.length < 2) return null
    let cumulative = 0
    const points = [{ date: '', value: 0, session: null }]
    src.forEach(s => {
      cumulative += s.result
      points.push({ date: s.date, value: cumulative, session: s })
    })
    return points
  }, [sessions, filter])

  if (!chartData) return (
    <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 24, marginBottom: 20, textAlign: 'center', color: '#334155', fontSize: 13 }}>
      Ajoute au moins 2 sessions pour voir la courbe de progression
    </div>
  )

  const W = 680, H = 160, PAD = { t: 16, r: 16, b: 32, l: 52 }
  const iW = W - PAD.l - PAD.r
  const iH = H - PAD.t - PAD.b
  const values = chartData.map(p => p.value)
  const minV = Math.min(...values)
  const maxV = Math.max(...values)
  const range = maxV - minV || 1
  const toX = (i) => PAD.l + (i / (chartData.length - 1)) * iW
  const toY = (v) => PAD.t + iH - ((v - minV) / range) * iH
  const pathD = chartData.map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(' ')
  const areaD = pathD + ` L${toX(chartData.length - 1).toFixed(1)},${(PAD.t + iH).toFixed(1)} L${toX(0).toFixed(1)},${(PAD.t + iH).toFixed(1)} Z`
  const zeroY = toY(0)
  const finalVal = chartData[chartData.length - 1].value
  const lineColor = finalVal >= 0 ? '#4ade80' : '#f87171'
  const yTicks = [minV, (minV + maxV) / 2, maxV]

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = (e.clientX - rect.left) * (W / rect.width)
    const idx = Math.round(((mx - PAD.l) / iW) * (chartData.length - 1))
    const clamped = Math.max(0, Math.min(chartData.length - 1, idx))
    const p = chartData[clamped]
    setTooltip({ x: toX(clamped), y: toY(p.value), value: p.value, date: p.date, session: p.session })
  }

  return (
    <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: '16px 16px 8px', marginBottom: 20, position: 'relative' }}>
      <div style={{ fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 10 }}>
        Courbe de profit cumulé
      </div>
      <div style={{ position: 'relative', width: '100%', overflow: 'hidden' }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}
          onMouseMove={handleMouseMove} onMouseLeave={() => setTooltip(null)}>
          <defs>
            <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          {yTicks.map((v, i) => {
            const y = toY(v)
            return (
              <g key={i}>
                <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="#1e2130" strokeWidth="1" />
                <text x={PAD.l - 6} y={y + 4} textAnchor="end" fill="#475569" fontSize="10" fontFamily="monospace">
                  {v >= 0 ? `+${v.toFixed(0)}` : v.toFixed(0)}€
                </text>
              </g>
            )
          })}
          {minV < 0 && maxV > 0 && (
            <line x1={PAD.l} y1={zeroY} x2={W - PAD.r} y2={zeroY} stroke="#334155" strokeWidth="1" strokeDasharray="4 3" />
          )}
          <path d={areaD} fill="url(#areaGrad)" />
          <path d={pathD} fill="none" stroke={lineColor} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {chartData.map((p, i) => (
            <circle key={i} cx={toX(i)} cy={toY(p.value)} r="3"
              fill={p.value >= 0 ? '#4ade80' : '#f87171'}
              stroke="#161824" strokeWidth="1.5"
              opacity={tooltip && tooltip.x === toX(i) ? 1 : 0.5} />
          ))}
          {tooltip && (
            <>
              <line x1={tooltip.x} y1={PAD.t} x2={tooltip.x} y2={PAD.t + iH} stroke="#475569" strokeWidth="1" strokeDasharray="3 2" />
              <circle cx={tooltip.x} cy={tooltip.y} r="5" fill={tooltip.value >= 0 ? '#4ade80' : '#f87171'} stroke="#161824" strokeWidth="2" />
            </>
          )}
          {chartData.length > 1 && (
            <>
              <text x={toX(1)} y={H - 6} textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">{chartData[1].date}</text>
              <text x={toX(chartData.length - 1)} y={H - 6} textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">{chartData[chartData.length - 1].date}</text>
            </>
          )}
        </svg>
        {tooltip && tooltip.session && (
          <div style={{ position: 'absolute', top: 8, right: 12, background: '#0f1117', border: '1px solid #2d3148', borderRadius: 8, padding: '8px 12px', fontSize: 12, pointerEvents: 'none', minWidth: 140 }}>
            <div style={{ color: '#64748b', fontSize: 11, marginBottom: 4 }}>{tooltip.date}</div>
            <div style={{ color: colorVal(tooltip.session.result), fontWeight: 500 }}>{formatEuro(tooltip.session.result)}</div>
            <div style={{ color: '#475569', marginTop: 2 }}>Total : <span style={{ color: colorVal(tooltip.value) }}>{formatEuro(tooltip.value)}</span></div>
            <div style={{ color: '#334155', fontSize: 11, marginTop: 2 }}>{tooltip.session.site} · {tooltip.session.type}</div>
          </div>
        )}
      </div>
    </div>
  )
}
