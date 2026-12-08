import { useState } from 'react';
import { LogOut, ShieldCheck, Info } from 'lucide-react';
import { Card, Badge } from '@/components/ui';
import { currentAuthUser, signOutGoogle } from '@/lib/firebase';

/**
 * Account reflects the mandatory Firebase Google session that gates the app.
 * There is deliberately no second sign-in implementation here: signing out
 * returns the whole app to the sign-in screen.
 */
export default function Account() {
  const user = currentAuthUser();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const signOut = async () => {
    setBusy(true);
    try {
      await signOutGoogle();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="module-header">
        <div><h1 className="module-title">Account</h1><p className="module-subtitle">The Google session that unlocks SysPilot</p></div>
      </div>
      <div className="notice">
        <Info size={16} style={{ flex: 'none', marginTop: 2 }} />
        SysPilot requires a Google sign-in before any module opens. Your identity token is verified by Google; nothing is sent to a SysPilot server, and the profile below stays on this device.
      </div>
      {message && <div className="notice warning">{message}</div>}

      <Card title="Sign-in status">
        {user ? (
          <div>
            <div className="kpi-label">Signed in as</div>
            <div style={{ fontSize: 16, fontWeight: 650, margin: '6px 0' }}>{user.displayName ?? user.email ?? user.uid}</div>
            {user.email && <div className="kpi-sub">{user.email}</div>}
            <div className="kpi-sub">Account ID: {user.uid}</div>
            <div style={{ marginTop: 'var(--space-5)' }}><Badge tone="success"><ShieldCheck size={11} /> Verified with Google</Badge></div>
            <button className="btn" style={{ marginTop: 'var(--space-5)' }} disabled={busy} onClick={signOut}>
              <LogOut size={14} /> {busy ? 'Signing out…' : 'Sign out'}
            </button>
            <p className="kpi-sub" style={{ marginTop: 'var(--space-4)' }}>
              Signing out locks the workspace and shows the sign-in screen again. Your local settings and database are not deleted.
            </p>
          </div>
        ) : (
          <div className="notice warning">No active session was found. Return to the sign-in screen to continue.</div>
        )}
      </Card>
    </div>
  );
}
