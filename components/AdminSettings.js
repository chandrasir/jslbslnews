'use client';

import { useEffect, useRef, useState } from 'react';
import './admin-settings.css';
import { DEFAULT_STATS, MAX_STATS } from '../lib/stats';

const LS_KEY = 'juc_last_backup';

// Reads a stored photo (served by /api/image/..) and turns it into a data URL for the backup file.
async function fetchDataUrl(url) {
  const r = await fetch(url, { cache: 'force-cache' });
  if (!r.ok) throw new Error('image ' + r.status);
  const blob = await r.blob();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('read failed'));
    fr.readAsDataURL(blob);
  });
}

export default function AdminSettings({ onUnauthorized, onRestored }) {
  const [stats, setStats] = useState(null);
  const [statMsg, setStatMsg] = useState(null);
  const [savingStats, setSavingStats] = useState(false);

  const [bk, setBk] = useState({ busy: false, text: '', pct: 0, msg: null });
  const [rs, setRs] = useState({ busy: false, text: '', pct: 0, msg: null });
  const [lastBackup, setLastBackup] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    fetch('/api/stats', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setStats(j.items?.length ? j.items : DEFAULT_STATS))
      .catch(() => setStats(DEFAULT_STATS));
    try { setLastBackup(localStorage.getItem(LS_KEY) || ''); } catch {}
  }, []);

  /* ---------------- banner numbers ---------------- */
  const setRow = (i, key, val) => setStats(stats.map((s, n) => (n === i ? { ...s, [key]: val } : s)));
  const removeRow = (i) => setStats(stats.filter((_, n) => n !== i));
  const addRow = () => stats.length < MAX_STATS && setStats([...stats, { value: '', label: '' }]);
  const moveRow = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= stats.length) return;
    const next = [...stats];
    [next[i], next[j]] = [next[j], next[i]];
    setStats(next);
  };

  async function saveStats(e) {
    e.preventDefault();
    setSavingStats(true);
    setStatMsg(null);
    const r = await fetch('/api/stats', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: stats }),
    });
    const j = await r.json().catch(() => ({}));
    setSavingStats(false);
    if (r.status === 401) return onUnauthorized();
    if (!r.ok) return setStatMsg({ type: 'err', text: j.error || 'सेभ गर्न सकिएन' });
    setStats(j.items);
    setStatMsg({ type: 'ok', text: '✅ सेभ भयो — गृहपृष्ठमा अब नयाँ संख्या देखिन्छ।' });
  }

  /* ---------------- backup (download) ---------------- */
  async function exportBackup() {
    setBk({ busy: true, text: 'डाटा लोड गर्दै…', pct: 0, msg: null });
    try {
      const get = async (u) => {
        const r = await fetch(u, { cache: 'no-store' });
        if (r.status === 401) { onUnauthorized(); throw new Error('login चाहिन्छ'); }
        if (!r.ok) throw new Error(u + ' ' + r.status);
        return r.json();
      };
      const [n, s, st] = await Promise.all([get('/api/news'), get('/api/submissions'), get('/api/stats')]);
      const news = n.items || [];
      const subs = s.items || [];
      const total = news.length + subs.length;
      let done = 0;
      let imgFail = 0;

      const withImage = async (it) => {
        const out = { ...it };
        if (it.image && it.image.startsWith('/api/image/')) {
          try {
            out.imageData = await fetchDataUrl(it.image);
          } catch {
            imgFail++;
          }
        }
        done++;
        setBk((b) => ({ ...b, text: `फोटोसहित डाटा जम्मा गर्दै… ${done}/${total}`, pct: total ? Math.round((done / total) * 100) : 100 }));
        return out;
      };

      const newsOut = [];
      for (const it of news) newsOut.push(await withImage(it));
      const subsOut = [];
      for (const it of subs) subsOut.push(await withImage(it));

      const backup = {
        app: 'juc-news-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        counts: { news: newsOut.length, submissions: subsOut.length },
        news: newsOut,
        submissions: subsOut,
        stats: st.items || [],
      };
      const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `juc-news-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      const stamp = `${new Date().toLocaleString('en-GB')} — ${newsOut.length} समाचार`;
      try { localStorage.setItem(LS_KEY, stamp); } catch {}
      setLastBackup(stamp);
      setBk({
        busy: false, text: '', pct: 0,
        msg: {
          type: imgFail ? 'warn' : 'ok',
          text: `✅ ब्याकअप डाउनलोड भयो (${newsOut.length} समाचार, ${subsOut.length} प्रतीक्षामा, ${(blob.size / 1048576).toFixed(1)} MB)।` +
            (imgFail ? ` ⚠️ ${imgFail} वटा फोटो पढ्न सकिएन।` : '') +
            ' फाइललाई सुरक्षित ठाउँमा राख्नुहोस्।',
        },
      });
    } catch (err) {
      setBk({ busy: false, text: '', pct: 0, msg: { type: 'err', text: 'ब्याकअप बनाउन सकिएन: ' + err.message } });
    }
  }

  /* ---------------- restore (upload) ---------------- */
  async function onRestoreFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const resetInput = () => { if (fileRef.current) fileRef.current.value = ''; };

    let data;
    try {
      data = JSON.parse(await f.text());
    } catch {
      resetInput();
      return setRs({ busy: false, text: '', pct: 0, msg: { type: 'err', text: 'यो फाइल पढ्न सकिएन (JSON होइन)।' } });
    }
    if (data?.app !== 'juc-news-backup' || !Array.isArray(data.news)) {
      resetInput();
      return setRs({ busy: false, text: '', pct: 0, msg: { type: 'err', text: 'यो हाम्रो वेबसाइटको ब्याकअप फाइल होइन।' } });
    }
    const subs = Array.isArray(data.submissions) ? data.submissions : [];
    const hasStats = Array.isArray(data.stats) && data.stats.length > 0;
    const when = data.exportedAt ? new Date(data.exportedAt).toLocaleString('en-GB') : '—';

    const ok = confirm(
      `ब्याकअप मिति: ${when}\n\n• ${data.news.length} समाचार\n• ${subs.length} स्वीकृति प्रतीक्षामा\n• ${hasStats ? 'गृहपृष्ठका संख्या' : 'संख्या छैन'}\n\n` +
      'पुनर्स्थापना गर्दा उही ID भएका समाचार बदलिन्छन् र नयाँ थपिन्छन्। अहिले भएका अरू समाचार मेटिँदैनन्।\n\nजारी राख्ने?'
    );
    if (!ok) return resetInput();

    const total = data.news.length + subs.length + (hasStats ? 1 : 0);
    let done = 0, okCount = 0, fail = 0;
    const tick = (what) => {
      done++;
      setRs((r) => ({ ...r, text: `${what} पुनर्स्थापना गर्दै… ${done}/${total}`, pct: Math.round((done / total) * 100) }));
    };
    setRs({ busy: true, text: 'सुरु गर्दै…', pct: 0, msg: null });

    const send = async (kind, it) => {
      const { imageData, ...item } = it;
      const r = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, item, imageData }),
      });
      if (r.status === 401) { onUnauthorized(); throw new Error('login चाहिन्छ'); }
      return r.ok;
    };

    try {
      for (const it of data.news) {
        (await send('news', it).catch((e) => { if (e.message.includes('login')) throw e; return false; })) ? okCount++ : fail++;
        tick('समाचार');
      }
      let subOk = 0;
      for (const it of subs) {
        (await send('sub', it).catch((e) => { if (e.message.includes('login')) throw e; return false; })) ? subOk++ : fail++;
        tick('प्रतीक्षामा रहेका');
      }
      let statsOk = false;
      if (hasStats) {
        const r = await fetch('/api/stats', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: data.stats }),
        });
        statsOk = r.ok;
        if (!r.ok) fail++;
        tick('संख्या');
      }
      resetInput();
      if (statsOk) fetch('/api/stats', { cache: 'no-store' }).then((r) => r.json()).then((j) => j.items && setStats(j.items)).catch(() => {});
      await onRestored?.();
      setRs({
        busy: false, text: '', pct: 0,
        msg: {
          type: fail ? 'warn' : 'ok',
          text: `✅ पुनर्स्थापना सकियो: ${okCount} समाचार, ${subOk} प्रतीक्षामा${statsOk ? ', संख्या' : ''}।` + (fail ? ` ⚠️ ${fail} वटा असफल भए।` : ''),
        },
      });
    } catch (err) {
      resetInput();
      setRs({ busy: false, text: '', pct: 0, msg: { type: 'err', text: 'पुनर्स्थापना रोकियो: ' + err.message } });
    }
  }

  /* ---------------- UI ---------------- */
  return (
    <div className="settings-grid">
      {/* BANNER NUMBERS */}
      <form className="panel" onSubmit={saveStats}>
        <h2>📊 गृहपृष्ठका तथ्याङ्क बक्स</h2>
        <p className="hint">गृहपृष्ठको हरियो बैनरमा देखिने संख्याहरू यहाँबाट बदल्नुहोस्। नेपाली अंक (जस्तै ३४,०००+) पनि लेख्न मिल्छ।</p>
        {statMsg && <div className={`alert ${statMsg.type}`}>{statMsg.text}</div>}

        {!stats ? (
          <p>Loading…</p>
        ) : (
          <>
            <div className="stat-rows">
              {stats.map((s, i) => (
                <div className="stat-row" key={i}>
                  <input className="sv" value={s.value} onChange={(e) => setRow(i, 'value', e.target.value)} placeholder="संख्या" maxLength={20} aria-label="संख्या" />
                  <input className="sl" value={s.label} onChange={(e) => setRow(i, 'label', e.target.value)} placeholder="नाम (जस्तै सदस्य संख्या)" maxLength={60} aria-label="नाम" />
                  <div className="mini">
                    <button type="button" onClick={() => moveRow(i, -1)} disabled={i === 0} aria-label="माथि">↑</button>
                    <button type="button" onClick={() => moveRow(i, 1)} disabled={i === stats.length - 1} aria-label="तल">↓</button>
                    <button type="button" className="del" onClick={() => removeRow(i)} disabled={stats.length <= 1} aria-label="हटाउनुहोस्">✕</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="row-actions" style={{ marginBottom: 18 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={addRow} disabled={stats.length >= MAX_STATS}>＋ बक्स थप्नुहोस्</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setStats(DEFAULT_STATS)}>↺ सुरुको मान</button>
            </div>

            <div className="stat-preview">
              <div className="hero-cards">
                {stats.map((s, i) => (
                  <div className="stat" key={i}>
                    <b>{s.value || '—'}</b>
                    <span>{s.label || '—'}</span>
                  </div>
                ))}
              </div>
            </div>

            <button className="btn btn-green" disabled={savingStats} style={{ marginTop: 18 }}>
              {savingStats ? 'सेभ हुँदै…' : '💾 सेभ गर्नुहोस्'}
            </button>
          </>
        )}
      </form>

      {/* BACKUP + RESTORE */}
      <div className="panel">
        <h2>🗂️ ब्याकअप र पुनर्स्थापना</h2>

        <div className="bk-block">
          <h3>⬇️ सबै समाचारको ब्याकअप लिनुहोस्</h3>
          <p className="hint">
            सबै प्रकाशित समाचार, फोटो, स्वीकृति प्रतीक्षामा रहेका समाचार र माथिका संख्याहरू एउटै फाइलमा डाउनलोड हुन्छ।
            महिनामा एकपटक लिनु राम्रो।
          </p>
          {lastBackup && <p className="last">पछिल्लो ब्याकअप (यो ब्राउजरमा): <b>{lastBackup}</b></p>}
          {bk.msg && <div className={`alert ${bk.msg.type}`}>{bk.msg.text}</div>}
          {bk.busy && (
            <div className="progress"><div style={{ width: `${bk.pct}%` }} /><span>{bk.text}</span></div>
          )}
          <button className="btn btn-orange" onClick={exportBackup} disabled={bk.busy || rs.busy}>
            {bk.busy ? 'तयार गर्दै…' : '⬇️ ब्याकअप डाउनलोड गर्नुहोस्'}
          </button>
        </div>

        <div className="bk-block">
          <h3>⬆️ ब्याकअपबाट पुनर्स्थापना</h3>
          <p className="hint">
            पहिले डाउनलोड गरेको <code>juc-news-backup-….json</code> फाइल छान्नुहोस्। उही ID भएका समाचार बदलिन्छन्,
            नयाँ थपिन्छन्; अहिले भएका अरू समाचार <b>मेटिँदैनन्</b>।
          </p>
          {rs.msg && <div className={`alert ${rs.msg.type}`}>{rs.msg.text}</div>}
          {rs.busy && (
            <div className="progress"><div style={{ width: `${rs.pct}%` }} /><span>{rs.text}</span></div>
          )}
          <input type="file" accept=".json,application/json" ref={fileRef} onChange={onRestoreFile} disabled={rs.busy || bk.busy} />
        </div>
      </div>
    </div>
  );
}
