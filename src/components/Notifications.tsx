import { useEffect } from 'react';
import { X, Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { api } from '@/lib/ipc';
import { useAsync } from '@/lib/hooks';
import { Badge, EmptyState, ErrorState, Loading } from '@/components/ui';

export default function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const notes = useAsync(() => api.getNotifications(50), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const mark = async (id: number) => { await api.markNotificationRead(id); await notes.reload(); };
  const clear = async () => { await api.clearNotifications(); await notes.reload(); };
  const refresh = async () => { await api.refreshNotifications(); await notes.reload(); };

  const unread = (notes.data ?? []).filter((n) => !n.read).length;

  return (
    <div className="notifications-panel" role="dialog" aria-label="Notifications">
      <div className="notifications-head">
        <div><strong>Notifications</strong><span className="kpi-sub">{unread} unread</span></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close notifications"><X size={14} /></button>
      </div>
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <button className="btn sm" onClick={refresh}><RefreshCw size={12} /> Check now</button>
        <button className="btn sm ghost" onClick={clear} disabled={(notes.data ?? []).length === 0}><CheckCheck size={12} /> Clear all</button>
      </div>
      <div className="notifications-list">
        {notes.loading ? <Loading /> : notes.error ? <ErrorState message={notes.error} onRetry={notes.reload} />
          : (notes.data ?? []).length === 0 ? <EmptyState message="No notifications. We'll tell you when something needs attention." />
            : (notes.data ?? []).map((n) => (
              <div className={`notification ${n.read ? '' : 'unread'}`} key={n.id}>
                <div className="notification-top">
                  <Badge tone={n.kind === 'warning' ? 'warning' : n.kind === 'danger' ? 'danger' : n.kind === 'success' ? 'success' : 'info'}>{n.kind}</Badge>
                  <span className="kpi-sub">{new Date(n.createdAt).toLocaleString()}</span>
                </div>
                <strong>{n.title}</strong>
                <div className="kpi-sub" style={{ whiteSpace: 'normal' }}>{n.body}</div>
                {!n.read && <button className="btn sm ghost" onClick={() => mark(n.id)}>Mark as read</button>}
              </div>
            ))}
      </div>
      <div className="kpi-sub" style={{ padding: '8px 12px' }}><Bell size={11} /> Generated locally from this device. Nothing is sent anywhere.</div>
    </div>
  );
}
