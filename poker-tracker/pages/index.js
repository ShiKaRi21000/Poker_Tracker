import { useState, useMemo, useEffect } from 'react'
import Head from 'next/head'
import { supabase } from '../lib/supabase'
import ProfitChart from '../components/ProfitChart'

const SITES = ['Winamax', 'Betclic']
const ABI_OPTIONS = ['1€', '2€', '5€', '10€', '20€', '30€', '50€', '100€', 'Autre']

const formatEuro = (v) => v >= 0 ? `+${v.toFixed(2)} €` : `${v.toFixed(2)} €`
const colorVal = (v) => v > 0 ? '#4ade80' : v < 0 ? '#f87171' : '#94a3b8'

const initialForm = {
  site: 'Winamax',
  type: 'MTT',
  stakes: '10€',
  buyin: '',
  result: '',
  date: new Date().toISOString().split('T')[0],
  note: '',
}

export default function Home() {
  const [sessions, setSessions] = useState([])
  const [form, setForm] = useState(initialForm)
  const [filter, setFilter] = useState('Tous')
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => { fetchSessions() }, [])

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
    let s = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date))
    if (filter !== 'Tous') s = s.filter(x => x.site === filter)
    return s
  }, [sessions, filter])

  const stats = useMemo(() => {
    const src = filter === 'Tous' ? sessions : sessions.filter(x => x.site === filter)
    const profit = src.reduce((acc, s) => acc + s.result, 0)
    const wins = src.filter(s => s.result > 0).length
    const losses = src.filter(s => s.result < 0).length
    const invested = src.reduce((acc, s) => acc + s.buyin, 0)
    const roi = invested > 0 ? ((profit / invested) * 100).toFixed(1) : '—'
    return { profit, wins, losses, total: src.length, roi }
  }, [sessions, filter])

  const handleSubmit = async () => {
    const buyin = parseFloat(form.buyin)
    const result = parseFloat(form.result)
    if (isNaN(buyin) || isNaN(result)) return
    // cashout = buyin + result (pour compatibilité avec la DB et le graphique)
    const cashout = buyin + result
    setSaving(true)

    if (editId !== null) {
      const { error } = await supabase
        .from('sessions')
        .update({ site: form.site, type: 'MTT', stakes: form.stakes, buyin, cashout, result, date: form.date, note: form.note })
        .eq('id', editId)
      if (!error) {
        setSessions(prev => prev.map(s => s.id === editId ? { ...s, site: form.site, type: 'MTT', stakes: form.stakes, buyin, cashout, result, date: form.date, note: form.note } : s))
      }
      setEditId(null)
    } else {
      const { data, error } = await supabase
        .from('sessions')
        .insert([{ site: form.site, type: 'MTT', stakes: form.stakes, buyin, cashout, result, date: form.date, note: form.note }])
        .select()
      if (!error && data) {
        setSessions(prev => [data[0], ...prev])
      }
    }

    setSaving(false)
    setForm(initialForm)
    setShowForm(false)
  }

  const handleEdit = (s) => {
    setForm({
      site: s.site,
      type: 'MTT',
      stakes: s.stakes,
      buyin: String(s.buyin),
      result: String(s.result),
      date: s.date,
      note: s.note || '',
    })
    setEditId(s.id)
    setShowForm(true)
  }

  const handleDelete = async (id) => {
    await supabase.from('sessions').delete().eq('id', id)
    setSessions(prev => prev.filter(s => s.id !== id))
  }

  const resultVal = parseFloat(form.result)
  const buyinVal = parseFloat(form.buyin)

  return (
    <>
      <Head>
        <title>Poker Tracker MTT</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0f1117" />
      </Head>

      <div style={{ minHeight: '100vh', background: '#0f1117', color: '#e2e8f0', padding: '24px 16px' }}>
        <div style={{ maxWidth: 720, margin: '0 auto' }}>

          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 }}>
            <div>
              <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: 28, fontWeight: 800, margin: 0, letterSpacing: '-1px', color: '#fff' }}>
                ♠ Poker Tracker
              </h1>
              <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 13 }}>MTT · Winamax · Betclic</p>
            </div>
            <button
              onClick={() => { setShowForm(!showForm); setEditId(null); setForm(initialForm) }}
              style={{ background: showForm ? '#1e2130' : '#6366f1', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 500, fontSize: 14 }}
            >
              {showForm ? '✕ Annuler' : '+ Session'}
            </button>
          </div>

          {/* Stats cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
            {[
              { label: 'Profit total', value: sessions.length ? formatEuro(stats.profit) : '—', color: sessions.length ? colorVal(stats.profit) : '#94a3b8' },
              { label: 'Sessions', value: stats.total || '—', color: '#94a3b8' },
              { label: 'Win / Loss', value: stats.total ? `${stats.wins}W / ${stats.losses}L` : '—', color: '#94a3b8' },
              { label: 'ROI', value: stats.total ? `${stats.roi}%` : '—', color: parseFloat(stats.roi) > 0 ? '#4ade80' : parseFloat(stats.roi) < 0 ? '#f87171' : '#94a3b8' },
            ].map(c => (
              <div key={c.label} style={{ background: '#161824', borderRadius: 12, padding: '14px 16px', border: '1px solid #1e2130' }}>
                <div style={{ fontSize: 11, color: '#475569', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '.8px' }}>{c.label}</div>
                <div style={{ fontSize: 18, fontWeight: 500, color: c.color }}>{c.value}</div>
              </div>
            ))}
          </div>

          {/* Form */}
          {showForm && (
            <div style={{ background: '#161824', border: '1px solid #1e2130', borderRadius: 14, padding: 20, marginBottom: 24 }}>
              <h3 style={{ margin: '0 0 16px', fontFamily: "'Syne', sans-serif", fontSize: 16, color: '#c7d2fe' }}>
                {editId ? '✏️ Modifier la session' : '📝 Nouvelle session MTT'}
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>Site</label>
                  <select value={form.site} onChange={e => setForm(f => ({ ...f, site: e.target.value }))}>
                    {SITES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>ABI (Average Buy-In)</label>
                  <select value={form.stakes} onChange={e => setForm(f => ({ ...f, stakes: e.target.value }))}>
                    {ABI_OPTIONS.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>Total Buy-ins (€)</label>
                  <input
                    type="number"
                    placeholder="ex: 120"
                    min="0"
                    value={form.buyin}
                    onChange={e => setForm(f => ({ ...f, buyin: e.target.value }))}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>
                    Résultat net (€) <span style={{ color: '#475569' }}>— négatif si perte</span>
                  </label>
                  <input
                    type="number"
                    placeholder="ex: +250 ou -120"
                    value={form.result}
                    onChange={e => setForm(f => ({ ...f, result: e.target.value }))}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>Date</label>
                  <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
                </div>

                <div>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 6 }}>Note (optionnel)</label>
                  <input type="text" placeholder="Final table, bad beat..." value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
                </div>

              </div>

              {/* Preview */}
              {form.buyin && form.result && !isNaN(buyinVal) && !isNaN(resultVal) && (
                <div style={{ marginTop: 14, padding: '12px 16px', background: '#0f1117', borderRadius: 10, fontSize: 13, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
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
                    <div style={{ color: colorVal(resultVal) }}>{buyinVal > 0 ? ((resultVal / buyinVal) * 100).toFixed(1) + '%' : '—'}</div>
                  </div>
                </div>
              )}

              <button onClick={handleSubmit} disabled={saving}
                style={{ marginTop: 14, width: '100%', background: saving ? '#3730a3' : '#6366f1', color: '#fff', border: 'none', borderRadius: 10, padding: 12, fontWeight: 500, fontSize: 15 }}>
                {saving ? 'Enregistrement...' : editId ? 'Mettre à jour' : 'Enregistrer la session'}
              </button>
            </div>
          )}

          {/* Filter tabs */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {['Tous', ...SITES].map(f => (
              <button key={f} onClick={() => setFilter(f)} style={{
                background: filter === f ? '#6366f1' : '#161824',
                color: filter === f ? '#fff' : '#64748b',
                border: `1px solid ${filter === f ? '#6366f1' : '#1e2130'}`,
                borderRadius: 8, padding: '6px 14px', fontSize: 13, fontWeight: 500,
              }}>{f}</button>
            ))}
          </div>

          {/* Chart */}
          <ProfitChart sessions={sessions} filter={filter} />

          {/* Sessions list */}
          {loading ? (
            <div style={{ textAlign: 'center', color: '#334155', padding: '40px 0', fontSize: 14 }}>Chargement...</div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#334155', padding: '40px 0', fontSize: 14 }}>
              Aucune session enregistrée.<br />Clique sur "+ Session" pour commencer.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filtered.map(s => (
                <div key={s.id} style={{
                  background: '#161824', border: '1px solid #1e2130',
                  borderLeft: `3px solid ${s.site === 'Winamax' ? '#f97316' : '#3b82f6'}`,
                  borderRadius: 12, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12,
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: s.site === 'Winamax' ? '#f97316' : '#3b82f6' }}>{s.site}</span>
                      <span style={{ fontSize: 12, color: '#475569' }}>·</span>
                      <span style={{ fontSize: 12, color: '#94a3b8' }}>MTT</span>
                      <span style={{ fontSize: 11, background: '#1e2130', padding: '2px 8px', borderRadius: 20, color: '#64748b' }}>ABI {s.stakes}</span>
                      <span style={{ fontSize: 11, color: '#475569', marginLeft: 'auto' }}>{s.date}</span>
                    </div>
                    <div style={{ marginTop: 6, fontSize: 12, color: '#475569' }}>
                      Buy-ins : {s.buyin}€
                      {s.note && <span style={{ marginLeft: 8, color: '#334155', fontStyle: 'italic' }}>· "{s.note}"</span>}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 80 }}>
                    <div style={{ fontSize: 17, fontWeight: 500, color: colorVal(s.result) }}>{formatEuro(s.result)}</div>
                    <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                      ROI {s.buyin > 0 ? ((s.result / s.buyin) * 100).toFixed(0) + '%' : '—'}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6, justifyContent: 'flex-end' }}>
                      <button onClick={() => handleEdit(s)} style={{ background: '#1e2130', border: 'none', color: '#94a3b8', borderRadius: 6, padding: '3px 8px', fontSize: 11 }}>✏️</button>
                      <button onClick={() => handleDelete(s.id)} style={{ background: '#1e2130', border: 'none', color: '#f87171', borderRadius: 6, padding: '3px 8px', fontSize: 11 }}>✕</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p style={{ textAlign: 'center', color: '#1e2130', fontSize: 11, marginTop: 32 }}>Synchronisé avec Supabase · Accessible partout</p>
        </div>
      </div>
    </>
  )
}
