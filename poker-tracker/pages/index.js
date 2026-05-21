import { useState, useMemo, useEffect } from 'react'
import Head from 'next/head'
import { supabase } from '../lib/supabase'
import ProfitChart from '../components/ProfitChart'

const SITES = ['Winamax', 'Betclic']
const formatEuro = (v) => v >= 0 ? `+${v.toFixed(2)} €` : `${v.toFixed(2)} €`
const colorVal = (v) => v > 0 ? '#4ade80' : v < 0 ? '#f87171' : '#94a3b8'

// Date du jour calculée au moment du clic, pas au chargement de la page
const todayStr = () => new Date().toISOString().split('T')[0]

const makeInitialForm = () => ({
  site: 'Winamax', stakes: '', buyin: '', result: '',
  nb_tournois: '', itm: false, heure_debut: '', heure_fin: '',
  meilleur_gain: '', bankroll: '', date: todayStr(), note: '',
})

// Tous les sous-composants définis EN DEHORS de Home() pour éviter le bug de focus

const Card = ({ label, value, color, sub }) => (
  <div style={{ background: '#161824', borderRadius: 12, padding: '14px 16px', border: '1px solid #1e2130' }}>
    <div style={{ fontSize: 11, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.8px' }}>{label}</div>
    <div style={{ fontSize: 17, fontWeight: 500, color: color || '#e2e8f0' }}>{value}</div>
    {sub && <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>{sub}</div>}
  </div>
)

const FieldWrap = ({ label, col, children }) => (
  <div style={{ gridColumn: col }}>
    <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>{label}</label>
    {children}
  </div>
)

const MonthlyChart = ({ sessions, filter }) => {
  const data = useMemo(() => {
    const src = filter === 'Tous' ? sessions : sessions.filter(x => x.site === filter)
    const map = {}
    src.forEach(s => {
      const key = s.date.slice(0, 7)
      map[key] = (map[key] || 0) + s.result
    })
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ month: k, value: v }))
  }, [sessions, filter])

  if (data.length === 0) return null
  const max = Math.max(...data.map(d => Math.abs(d.value)), 1)
  const H = 120

  return (
    <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 16, marginBottom: 16 }}>
      <div style={{ fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14 }}>Profit par mois</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: H + 40, overflowX: 'auto', paddingBottom: 4 }}>
        {data.map((d, i) => {
          const barH = Math.max(4, (Math.abs(d.value) / max) * H)
          const isPos = d.value >= 0
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 52 }}>
              <div style={{ fontSize: 10, color: colorVal(d.value), fontWeight: 500, whiteSpace: 'nowrap' }}>{formatEuro(d.value)}</div>
              <div style={{ width: 36, height: barH, borderRadius: '4px 4px 0 0', background: isPos ? 'rgba(74,222,128,0.25)' : 'rgba(248,113,113,0.25)', border: `1px solid ${isPos ? '#4ade80' : '#f87171'}` }} />
              <div style={{ fontSize: 10, color: '#475569', whiteSpace: 'nowrap' }}>{d.month.slice(5)}/{d.month.slice(2, 4)}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const SiteChart = ({ sessions }) => {
  const data = useMemo(() => SITES.map(site => {
    const src = sessions.filter(s => s.site === site)
    return {
      site,
      profit: src.reduce((a, s) => a + s.result, 0),
      volume: src.reduce((a, s) => a + s.buyin, 0),
      count: src.length,
    }
  }), [sessions])

  if (sessions.length === 0) return null
  const totalVol = data.reduce((a, d) => a + d.volume, 0)

  return (
    <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 16, marginBottom: 16 }}>
      <div style={{ fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: '.8px', marginBottom: 14 }}>Winamax vs Betclic</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {data.map(d => {
          const pct = totalVol > 0 ? (d.volume / totalVol) * 100 : 50
          const color = d.site === 'Winamax' ? '#f97316' : '#3b82f6'
          return (
            <div key={d.site}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
                <span style={{ color, fontWeight: 500 }}>{d.site}</span>
                <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
                  <span style={{ color: '#475569' }}>{d.count} session{d.count > 1 ? 's' : ''}</span>
                  <span style={{ color: d.count ? colorVal(d.profit) : '#475569', fontWeight: 500 }}>{d.count ? formatEuro(d.profit) : '—'}</span>
                </div>
              </div>
              <div style={{ background: '#1e2130', borderRadius: 4, height: 6 }}>
                <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: color, transition: 'width .4s' }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Composant principal ──

export default function Home() {
  const [sessions, setSessions] = useState([])
  const [form, setForm] = useState(makeInitialForm)
  const [filter, setFilter] = useState('Tous')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)
  const [tab, setTab] = useState('dashboard')
  const [objectif, setObjectif] = useState(null)
  const [objectifInput, setObjectifInput] = useState('')
  const [showObjectif, setShowObjectif] = useState(false)

  useEffect(() => {
    fetchSessions()
    const saved = localStorage.getItem('poker_objectif')
    if (saved) setObjectif(parseFloat(saved))
  }, [])

  const fetchSessions = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .order('date', { ascending: false })
    if (!error && data) setSessions(data)
    setLoading(false)
  }

  const filtered = useMemo(() => {
    const s = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date))
    return filter === 'Tous' ? s : s.filter(x => x.site === filter)
  }, [sessions, filter])

  const stats = useMemo(() => {
    const src = filter === 'Tous' ? sessions : sessions.filter(x => x.site === filter)
    const profit = src.reduce((acc, s) => acc + s.result, 0)
    const wins = src.filter(s => s.result > 0).length
    const losses = src.filter(s => s.result < 0).length
    const itms = src.filter(s => s.itm).length
    const invested = src.reduce((acc, s) => acc + s.buyin, 0)
    const roi = invested > 0 ? ((profit / invested) * 100).toFixed(1) : '—'
    const itmPct = src.length > 0 ? ((itms / src.length) * 100).toFixed(1) : '—'
    // Math.max avec seed 0 pour éviter -Infinity si toutes les sessions sont négatives
    const bestGain = src.length > 0 ? Math.max(0, ...src.map(s => s.result)) : 0
    const sortedByDate = [...src].sort((a, b) => new Date(b.date) - new Date(a.date))
    const lastBankroll = sortedByDate.length > 0 ? (sortedByDate[0].bankroll || 0) : 0

    // Streak : compte les sessions consécutives dans le même sens
    let streak = 0
    if (sortedByDate.length > 0) {
      const dir = sortedByDate[0].result >= 0 ? 1 : -1
      for (const s of sortedByDate) {
        if ((s.result >= 0 ? 1 : -1) === dir) streak++
        else break
      }
      streak = dir * streak
    }

    const now = new Date()
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const monthProfit = src
      .filter(s => s.date && s.date.slice(0, 7) === monthKey)
      .reduce((a, s) => a + s.result, 0)

    return { profit, wins, losses, total: src.length, roi, itmPct, bestGain, streak, monthProfit, lastBankroll }
  }, [sessions, filter])

  const handleSubmit = async () => {
    const buyin = parseFloat(form.buyin)
    const result = parseFloat(form.result)
    if (isNaN(buyin) || buyin < 0) return
    if (isNaN(result)) return
    const cashout = buyin + result
    setSaving(true)
    setSaveError(null)

    // Nettoyer le champ ABI si l'utilisateur a tapé un symbole €
    const cleanStakes = String(form.stakes).replace(/[€\s]/g, '')

    const payload = {
      site: form.site,
      type: 'MTT',
      stakes: cleanStakes,
      buyin,
      cashout,
      result,
      date: form.date,
      note: form.note || null,
      nb_tournois: parseInt(form.nb_tournois) || 1,
      itm: form.itm,
      heure_debut: form.heure_debut || null,
      heure_fin: form.heure_fin || null,
      meilleur_gain: parseFloat(form.meilleur_gain) || 0,
      bankroll: parseFloat(form.bankroll) || 0,
    }

    if (editId !== null) {
      const { error } = await supabase.from('sessions').update(payload).eq('id', editId)
      if (error) {
        setSaveError('Erreur lors de la mise à jour. Vérifie ta connexion.')
      } else {
        setSessions(prev => prev.map(s => s.id === editId ? { ...s, ...payload, id: editId } : s))
        setEditId(null)
        setShowForm(false)
        setForm(makeInitialForm())
      }
    } else {
      const { data, error } = await supabase.from('sessions').insert([payload]).select()
      if (error) {
        setSaveError('Erreur lors de l\'enregistrement. Vérifie ta connexion Supabase.')
      } else if (data) {
        setSessions(prev => [data[0], ...prev])
        setShowForm(false)
        setForm(makeInitialForm())
      }
    }
    setSaving(false)
  }

  const handleEdit = (s) => {
    setForm({
      site: s.site,
      stakes: s.stakes || '',
      buyin: String(s.buyin),
      result: String(s.result),
      nb_tournois: String(s.nb_tournois || 1),
      itm: s.itm || false,
      heure_debut: s.heure_debut || '',
      heure_fin: s.heure_fin || '',
      meilleur_gain: s.meilleur_gain > 0 ? String(s.meilleur_gain) : '',
      bankroll: s.bankroll > 0 ? String(s.bankroll) : '',
      date: s.date,
      note: s.note || '',
    })
    setEditId(s.id)
    setSaveError(null)
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Supprimer cette session ?')) return
    const { error } = await supabase.from('sessions').delete().eq('id', id)
    if (!error) setSessions(prev => prev.filter(s => s.id !== id))
  }

  const resultVal = parseFloat(form.result)
  const buyinVal = parseFloat(form.buyin)
  const monthPct = objectif ? (stats.monthProfit / objectif) * 100 : 0
  const monthPctDisplay = Math.max(0, Math.min(100, monthPct))

  return (
    <>
      <Head>
        <title>Poker Tracker MTT</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0f1117" />
      </Head>

      <div style={{ minHeight: '100vh', background: '#0f1117', color: '#e2e8f0', padding: '24px 16px' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
            <div>
              <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: 28, fontWeight: 800, margin: 0, letterSpacing: '-1px', color: '#fff' }}>♠ Poker Tracker</h1>
              <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13 }}>MTT · Winamax · Betclic</p>
            </div>
            <button
              onClick={() => { setShowForm(!showForm); setEditId(null); setForm(makeInitialForm()); setSaveError(null) }}
              style={{ background: showForm ? '#1e2130' : '#6366f1', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 500, fontSize: 14, cursor: 'pointer' }}
            >
              {showForm ? '✕ Annuler' : '+ Session'}
            </button>
          </div>

          {/* Form */}
          {showForm && (
            <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 20, marginBottom: 24 }}>
              <h3 style={{ margin: '0 0 16px', fontFamily: "'Syne', sans-serif", fontSize: 16, color: '#c7d2fe' }}>
                {editId ? '✏️ Modifier la session' : '📝 Nouvelle session MTT'}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

                <FieldWrap label="Site">
                  <select value={form.site} onChange={e => setForm(f => ({ ...f, site: e.target.value }))}>
                    {SITES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </FieldWrap>

                <FieldWrap label="ABI — Average Buy-In (€)">
                  <input type="number" placeholder="ex: 15" min="0" step="0.01"
                    value={form.stakes} onChange={e => setForm(f => ({ ...f, stakes: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Nombre de tournois">
                  <input type="number" placeholder="ex: 8" min="1"
                    value={form.nb_tournois} onChange={e => setForm(f => ({ ...f, nb_tournois: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Total Buy-ins (€)">
                  <input type="number" placeholder="ex: 120" min="0"
                    value={form.buyin} onChange={e => setForm(f => ({ ...f, buyin: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Résultat net (€) — négatif si perte">
                  <input type="number" placeholder="+250 ou -120"
                    value={form.result} onChange={e => setForm(f => ({ ...f, result: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Meilleur gain de la session (€)">
                  <input type="number" placeholder="ex: 320" min="0"
                    value={form.meilleur_gain} onChange={e => setForm(f => ({ ...f, meilleur_gain: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Heure début">
                  <input type="time" value={form.heure_debut} onChange={e => setForm(f => ({ ...f, heure_debut: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Heure fin">
                  <input type="time" value={form.heure_fin} onChange={e => setForm(f => ({ ...f, heure_fin: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Bankroll après session (€)">
                  <input type="number" placeholder="ex: 1250" min="0"
                    value={form.bankroll} onChange={e => setForm(f => ({ ...f, bankroll: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="Date">
                  <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
                </FieldWrap>

                <FieldWrap label="ITM — au moins un cash ?" col="1 / -1">
                  <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
                    {[true, false].map(v => (
                      <button
                        key={String(v)}
                        onClick={() => setForm(f => ({ ...f, itm: v }))}
                        style={{
                          flex: 1, padding: 10, borderRadius: 8, cursor: 'pointer',
                          border: `1px solid ${form.itm === v ? (v ? '#4ade80' : '#f87171') : '#2d3148'}`,
                          background: form.itm === v ? (v ? 'rgba(74,222,128,0.1)' : 'rgba(248,113,113,0.1)') : '#1e2130',
                          color: form.itm === v ? (v ? '#4ade80' : '#f87171') : '#64748b',
                          fontFamily: 'inherit', fontSize: 13, fontWeight: 500,
                        }}
                      >
                        {v ? '✅ Oui, ITM' : '❌ Non, rien'}
                      </button>
                    ))}
                  </div>
                </FieldWrap>

                <FieldWrap label="Note (optionnel)" col="1 / -1">
                  <input type="text" placeholder="Final table, bad beat, bonne run..."
                    value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
                </FieldWrap>

              </div>

              {/* Preview résultat */}
              {!isNaN(buyinVal) && !isNaN(resultVal) && form.buyin !== '' && form.result !== '' && (
                <div style={{ marginTop: 14, padding: '12px 16px', background: '#0f1117', borderRadius: 10, fontSize: 13, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  <div>
                    <div style={{ color: '#475569', fontSize: 11, marginBottom: 3 }}>INVESTIS</div>
                    <div style={{ color: '#94a3b8' }}>{buyinVal.toFixed(2)} €</div>
                  </div>
                  <div>
                    <div style={{ color: '#475569', fontSize: 11, marginBottom: 3 }}>RÉSULTAT NET</div>
                    <div style={{ color: colorVal(resultVal), fontWeight: 600 }}>{formatEuro(resultVal)}</div>
                  </div>
                  <div>
                    <div style={{ color: '#475569', fontSize: 11, marginBottom: 3 }}>ROI SESSION</div>
                    <div style={{ color: colorVal(resultVal) }}>
                      {buyinVal > 0 ? ((resultVal / buyinVal) * 100).toFixed(1) + '%' : '—'}
                    </div>
                  </div>
                </div>
              )}

              {/* Erreur Supabase visible */}
              {saveError && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: 'rgba(248,113,113,0.1)', border: '1px solid #f87171', borderRadius: 8, fontSize: 13, color: '#f87171' }}>
                  ⚠️ {saveError}
                </div>
              )}

              <button
                onClick={handleSubmit}
                disabled={saving || form.buyin === '' || form.result === ''}
                style={{
                  marginTop: 14, width: '100%', border: 'none', borderRadius: 10, padding: 12, fontWeight: 500, fontSize: 15, cursor: 'pointer',
                  background: saving || form.buyin === '' || form.result === '' ? '#2d3148' : '#6366f1',
                  color: saving || form.buyin === '' || form.result === '' ? '#475569' : '#fff',
                }}
              >
                {saving ? 'Enregistrement...' : editId ? 'Mettre à jour' : 'Enregistrer la session'}
              </button>
            </div>
          )}

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            {[['dashboard', '📊 Dashboard'], ['sessions', '📋 Sessions'], ['stats', '📈 Graphiques']].map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} style={{
                background: tab === k ? '#6366f1' : '#161824',
                color: tab === k ? '#fff' : '#64748b',
                border: `1px solid ${tab === k ? '#6366f1' : '#1e2130'}`,
                borderRadius: 8, padding: '7px 16px', fontSize: 13, fontWeight: 500, cursor: 'pointer',
              }}>{l}</button>
            ))}
          </div>

          {/* Filtre site */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {['Tous', ...SITES].map(f => (
              <button key={f} onClick={() => setFilter(f)} style={{
                background: filter === f ? '#0f1117' : 'transparent',
                color: filter === f ? '#e2e8f0' : '#475569',
                border: `1px solid ${filter === f ? '#2d3148' : 'transparent'}`,
                borderRadius: 6, padding: '4px 12px', fontSize: 12, cursor: 'pointer',
              }}>{f}</button>
            ))}
          </div>

          {/* ── DASHBOARD ── */}
          {tab === 'dashboard' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 12 }}>
                <Card label="Profit total" value={sessions.length ? formatEuro(stats.profit) : '—'} color={sessions.length ? colorVal(stats.profit) : '#94a3b8'} />
                <Card label="Sessions" value={stats.total || '—'} color="#94a3b8" sub={stats.total ? `${stats.wins}W / ${stats.losses}L` : ''} />
                <Card label="ROI global" value={stats.total ? `${stats.roi}%` : '—'} color={parseFloat(stats.roi) > 0 ? '#4ade80' : parseFloat(stats.roi) < 0 ? '#f87171' : '#94a3b8'} />
                <Card label="ITM %" value={stats.total ? `${stats.itmPct}%` : '—'} color="#a78bfa" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
                <Card label="Meilleur cash" value={stats.total && stats.bestGain > 0 ? formatEuro(stats.bestGain) : '—'} color="#fbbf24" />
                <Card label="Ce mois" value={sessions.length ? formatEuro(stats.monthProfit) : '—'} color={colorVal(stats.monthProfit)} />
                <Card
                  label="Streak"
                  value={stats.streak === 0 ? '—' : `${Math.abs(stats.streak)} ${stats.streak > 0 ? '🔥' : '❄️'}`}
                  color={stats.streak > 0 ? '#4ade80' : stats.streak < 0 ? '#f87171' : '#94a3b8'}
                  sub={stats.streak > 0 ? 'gagnantes de suite' : stats.streak < 0 ? 'perdantes de suite' : ''}
                />
                <Card label="Bankroll" value={stats.lastBankroll ? `${stats.lastBankroll.toFixed(0)} €` : '—'} color="#38bdf8" />
              </div>

              {/* Objectif mensuel */}
              <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 16, marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: '#475569', textTransform: 'uppercase', letterSpacing: '.8px' }}>🎯 Objectif mensuel</div>
                  <button
                    onClick={() => setShowObjectif(!showObjectif)}
                    style={{ background: 'transparent', border: 'none', color: '#6366f1', fontSize: 12, cursor: 'pointer' }}
                  >
                    {objectif ? `${objectif} € ✏️` : '+ Définir'}
                  </button>
                </div>
                {showObjectif && (
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    <input
                      type="number" placeholder="Objectif en €" value={objectifInput}
                      onChange={e => setObjectifInput(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button
                      onClick={() => {
                        const v = parseFloat(objectifInput)
                        if (!isNaN(v) && v > 0) {
                          setObjectif(v)
                          localStorage.setItem('poker_objectif', String(v))
                          setShowObjectif(false)
                          setObjectifInput('')
                        }
                      }}
                      style={{ background: '#6366f1', color: '#fff', border: 'none', borderRadius: 8, padding: '0 16px', fontFamily: 'inherit', fontSize: 13, cursor: 'pointer' }}
                    >OK</button>
                  </div>
                )}
                {objectif ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b', marginBottom: 8 }}>
                      <span style={{ color: colorVal(stats.monthProfit) }}>{formatEuro(stats.monthProfit)}</span>
                      <span>Objectif : +{objectif} €</span>
                    </div>
                    <div style={{ background: '#1e2130', borderRadius: 6, height: 10, overflow: 'hidden' }}>
                      <div style={{
                        width: `${monthPctDisplay}%`, height: '100%', borderRadius: 6, transition: 'width .5s',
                        background: monthPct >= 100 ? '#4ade80' : monthPct >= 50 ? '#fbbf24' : '#6366f1',
                      }} />
                    </div>
                    <div style={{ fontSize: 11, color: monthPct < 0 ? '#f87171' : '#475569', marginTop: 6, textAlign: 'right' }}>
                      {monthPct < 0 ? '❄️ En négatif ce mois-ci' : monthPct >= 100 ? '🎉 Objectif atteint !' : `${monthPct.toFixed(0)}% atteint`}
                    </div>
                  </>
                ) : (
                  <div style={{ color: '#334155', fontSize: 13 }}>Définis un objectif pour suivre ta progression mensuelle.</div>
                )}
              </div>

              <ProfitChart sessions={sessions} filter={filter} />
            </>
          )}

          {/* ── GRAPHIQUES ── */}
          {tab === 'stats' && (
            <>
              <ProfitChart sessions={sessions} filter={filter} />
              <MonthlyChart sessions={sessions} filter={filter} />
              <SiteChart sessions={sessions} />
            </>
          )}

          {/* ── SESSIONS ── */}
          {tab === 'sessions' && (
            loading ? (
              <div style={{ textAlign: 'center', color: '#334155', padding: '40px 0', fontSize: 14 }}>Chargement...</div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#334155', padding: '40px 0', fontSize: 14 }}>
                Aucune session enregistrée.<br />Clique sur "+ Session" pour commencer.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filtered.map(s => {
                  // Calcul durée session
                  const dur = s.heure_debut && s.heure_fin ? (() => {
                    const [dh, dm] = s.heure_debut.split(':').map(Number)
                    const [fh, fm] = s.heure_fin.split(':').map(Number)
                    let mins = (fh * 60 + fm) - (dh * 60 + dm)
                    if (mins < 0) mins += 1440
                    return `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`
                  })() : null

                  return (
                    <div key={s.id} style={{
                      background: '#161824', border: '1px solid #1e2130',
                      borderLeft: `3px solid ${s.site === 'Winamax' ? '#f97316' : '#3b82f6'}`,
                      borderRadius: 12, padding: '14px 16px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 13, fontWeight: 500, color: s.site === 'Winamax' ? '#f97316' : '#3b82f6' }}>{s.site}</span>
                            <span style={{ fontSize: 12, color: '#475569' }}>·</span>
                            <span style={{ fontSize: 12, color: '#94a3b8' }}>MTT</span>
                            {s.stakes && (
                              <span style={{ fontSize: 11, background: '#1e2130', padding: '2px 8px', borderRadius: 20, color: '#64748b' }}>
                                ABI {parseFloat(s.stakes) || s.stakes}€
                              </span>
                            )}
                            {s.itm && (
                              <span style={{ fontSize: 11, background: 'rgba(74,222,128,0.1)', padding: '2px 8px', borderRadius: 20, color: '#4ade80', border: '1px solid rgba(74,222,128,0.2)' }}>
                                ✅ ITM
                              </span>
                            )}
                            <span style={{ fontSize: 11, color: '#475569', marginLeft: 'auto' }}>{s.date}</span>
                          </div>
                          <div style={{ marginTop: 6, fontSize: 12, color: '#475569', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <span>Buy-ins : {s.buyin}€</span>
                            {s.nb_tournois > 1 && <span>{s.nb_tournois} tournois</span>}
                            {dur && <span>⏱ {dur}</span>}
                            {s.meilleur_gain > 0 && <span>🏆 {formatEuro(s.meilleur_gain)}</span>}
                            {s.bankroll > 0 && <span>💰 BR : {s.bankroll}€</span>}
                          </div>
                          {s.note && <div style={{ marginTop: 4, fontSize: 12, color: '#475569', fontStyle: 'italic' }}>"{s.note}"</div>}
                        </div>
                        <div style={{ textAlign: 'right', minWidth: 80, flexShrink: 0 }}>
                          <div style={{ fontSize: 17, fontWeight: 500, color: colorVal(s.result) }}>{formatEuro(s.result)}</div>
                          <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                            ROI {s.buyin > 0 ? ((s.result / s.buyin) * 100).toFixed(0) + '%' : '—'}
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 8, justifyContent: 'flex-end' }}>
                            <button onClick={() => handleEdit(s)} style={{ background: '#1e2130', border: 'none', color: '#94a3b8', borderRadius: 6, padding: '3px 8px', fontSize: 11, cursor: 'pointer' }}>✏️</button>
                            <button onClick={() => handleDelete(s.id)} style={{ background: '#1e2130', border: 'none', color: '#f87171', borderRadius: 6, padding: '3px 8px', fontSize: 11, cursor: 'pointer' }}>✕</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          )}

          <p style={{ textAlign: 'center', color: '#1e2130', fontSize: 11, marginTop: 32 }}>Synchronisé avec Supabase · Accessible partout</p>
        </div>
      </div>
    </>
  )
}
