import { useMemo, useState } from 'react';
import { Sparkles, CheckCircle2, RotateCcw } from 'lucide-react';
import { api } from '@/lib/ipc';
import { Card, Dialog, Badge } from '@/components/ui';

interface Question { id: string; label: string; help: string; }
const QUESTIONS: Question[] = [
  { id: 'voice', label: 'Do you use voice assistants or voice typing?', help: 'If no, cloud speech features can be turned off.' },
  { id: 'maps', label: 'Do you use maps, weather widgets or location reminders?', help: 'If no, location services can be turned off.' },
  { id: 'ads', label: 'Do you like personalised ads?', help: 'If no, the advertising ID can be turned off.' },
  { id: 'search', label: 'Do you use web results in the Windows search box?', help: 'If no, search can stay on this PC.' },
  { id: 'camera', label: 'Do you use video calls on this computer?', help: 'If no, camera access can be blocked.' },
];

const TARGETS: Record<string, string> = {
  voice: 'cortana-consent', maps: 'location-device', ads: 'advertising-id',
  search: 'bing-search', camera: 'camera-access',
};

export default function Advisor() {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const recommendations = useMemo(() => QUESTIONS.filter((q) => answers[q.id] === false), [answers]);
  const answered = Object.keys(answers).length;

  const apply = async () => {
    setBusy(true);
    const results: string[] = [];
    for (const q of recommendations) {
      try {
        const r = await api.setPrivacyControl(TARGETS[q.id], true);
        results.push(r.success ? `${q.id}: applied` : `${q.id}: ${r.message}`);
      } catch (e) { results.push(`${q.id}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    setMessage(results.length ? results.join(' · ') : 'Nothing to apply.');
    setConfirm(false); setBusy(false);
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Setup Advisor</h1><p className="module-subtitle">Answer five questions and get privacy settings suggested for you</p></div>
      </div>
      <div className="notice"><Sparkles size={16} style={{ flex: 'none', marginTop: 2 }} />No setting is changed until you confirm. The Advisor only suggests; you stay in control. Settings that need administrator rights are never applied silently.</div>
      {message && <div className="notice">{message}<button className="btn sm ghost" onClick={() => setMessage(null)}><RotateCcw size={12} /></button></div>}

      <div className="grid grid-2">
        <Card title="About how you use this PC">
          {QUESTIONS.map((q) => (
            <div className="advisor-q" key={q.id}>
              <div className="advisor-label">{q.label}<div className="kpi-sub">{q.help}</div></div>
              <div className="advisor-answers">
                <button className={`btn sm ${answers[q.id] === true ? 'primary' : ''}`} onClick={() => setAnswers({ ...answers, [q.id]: true })}>Yes</button>
                <button className={`btn sm ${answers[q.id] === false ? 'primary' : ''}`} onClick={() => setAnswers({ ...answers, [q.id]: false })}>No</button>
              </div>
            </div>
          ))}
          <p className="kpi-sub" style={{ marginTop: 'var(--space-4)' }}>{answered} of {QUESTIONS.length} answered.</p>
        </Card>

        <Card title="Suggested for you">
          {recommendations.length === 0 ? <div className="empty">Answer "No" to a question to see a suggestion here.</div> : (
            <div className="factor-list">
              {recommendations.map((q) => (
                <div className="factor" key={q.id}>
                  <CheckCircle2 size={16} style={{ color: 'var(--accent)', flex: 'none' }} />
                  <div style={{ flex: 1 }}>
                    <div className="factor-label">Turn off privacy feature for: {q.id}</div>
                    <div className="kpi-sub">{q.help}</div>
                  </div>
                  <Badge tone="info">suggested</Badge>
                </div>
              ))}
            </div>
          )}
          <button className="btn primary" style={{ marginTop: 'var(--space-5)' }} disabled={recommendations.length === 0 || busy} onClick={() => setConfirm(true)}>Apply suggestions</button>
        </Card>
      </div>

      {confirm && (
        <Dialog title="Apply these suggestions?" confirmLabel="Apply" busy={busy} onClose={() => setConfirm(false)} onConfirm={apply}>
          <p>{recommendations.length} privacy setting(s) will be changed. Each change is saved first so it can be undone, and each one is written to the audit log.</p>
          <p className="kpi-sub">Admin-only settings are skipped automatically.</p>
        </Dialog>
      )}
    </div>
  );
}
