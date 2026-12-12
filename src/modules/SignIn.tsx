import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Lock, ArrowRight, Clock } from 'lucide-react';
import { signInGoogle } from '@/lib/firebase';
import type { AuthUser } from '@/lib/firebase';

const ATTEMPT_KEY = 'syspilot.auth.attempts';
const LOCK_KEY = 'syspilot.auth.lockedUntil';
const MAX_FREE_ATTEMPTS = 3;

export default function SignIn({ onSignedIn }: { onSignedIn: (user: AuthUser) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<number>(() => Number(sessionStorage.getItem(ATTEMPT_KEY) ?? '0'));
  const [lockedUntil, setLockedUntil] = useState<number>(() => Number(sessionStorage.getItem(LOCK_KEY) ?? '0'));
  const [now, setNow] = useState(Date.now());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { mounted.current = false; window.clearInterval(id); };
  }, []);

  const remaining = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const locked = remaining > 0;

  const signIn = async () => {
    if (busy || locked) return;
    setBusy(true); setError(null);
    try {
      const user = await signInGoogle();
      sessionStorage.removeItem(ATTEMPT_KEY);
      sessionStorage.removeItem(LOCK_KEY);
      setAttempts(0); setLockedUntil(0);
      onSignedIn(user);
    } catch (e) {
      const next = attempts + 1;
      setAttempts(next);
      sessionStorage.setItem(ATTEMPT_KEY, String(next));
      if (next >= MAX_FREE_ATTEMPTS) {
        const seconds = Math.min(30 * Math.pow(2, next - MAX_FREE_ATTEMPTS), 300);
        const until = Date.now() + seconds * 1000;
        setLockedUntil(until);
        sessionStorage.setItem(LOCK_KEY, String(until));
        setError(`Too many failed attempts. Sign-in is paused for ${seconds} seconds.`);
      } else {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <div className="signin-screen">
      <div className="signin-card">
        <div className="signin-mark">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="72" height="72" role="img" aria-label="SysPilot mark">
            <defs><path id="gate-band" d="M32 8 L43 15 L35 29 L24 22 Z" fill="#22C55E" /></defs>
            <path d="M32 2 L59 17 V47 L32 62 L5 47 V17 Z" fill="#000000" stroke="#22C55E" strokeWidth="2" />
            <use href="#gate-band" /><use href="#gate-band" transform="rotate(60 32 32)" />
            <use href="#gate-band" transform="rotate(120 32 32)" /><use href="#gate-band" transform="rotate(180 32 32)" />
            <use href="#gate-band" transform="rotate(240 32 32)" /><use href="#gate-band" transform="rotate(300 32 32)" />
            <circle cx="32" cy="32" r="4.5" fill="#000000" />
          </svg>
        </div>
        <div className="kpi-label" style={{ marginTop: 'var(--space-5)' }}>SysPilot · System Control Center</div>
        <h1 className="signin-title">Sign in to continue</h1>
        <p className="signin-text">
          This workspace is protected. Sign in with your Google account to unlock the control center,
          your settings and the local database on this device.
        </p>

        <div className="signin-points">
          <div><ShieldCheck size={15} /> Your session is verified by Google.</div>
          <div><Lock size={15} /> Local-first — no data is sent to a SysPilot server.</div>
          <div><ArrowRight size={15} /> Nothing else can be opened until sign-in succeeds.</div>
          <div><Clock size={15} /> Repeated failed attempts are paused automatically.</div>
        </div>

        <button className="btn primary signin-button" onClick={signIn} disabled={busy || locked}>
          {locked ? `Paused — try again in ${remaining}s` : busy ? 'Opening Google sign-in…' : 'Continue with Google'}
        </button>
        {error && <div className="notice warning" style={{ marginTop: 'var(--space-4)' }}>{error}</div>}
        {attempts > 0 && !locked && (
          <div className="kpi-sub" style={{ marginTop: 8 }}>{attempts} failed attempt(s) this session</div>
        )}
        <div className="kpi-sub" style={{ marginTop: 'var(--space-5)', textAlign: 'center' }}>
          By continuing you agree that SysPilot can store a local profile containing your name and email.
        </div>
      </div>
      <div className="signin-foot">SysPilot · Local-first operating system management</div>
    </div>
  );
}
