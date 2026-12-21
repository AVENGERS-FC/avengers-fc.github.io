'use client';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';
import { Button, Card, Empty, ErrorBox, Loading, PageHeader, q, useAction, useData } from '@/components/ui';
import { PushToggle } from '@/components/PushToggle';

export default function NotificationsPage() {
  const { session } = useAuth();
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(() => q<any[]>(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)), []);
  const unread = (data || []).filter(n => !n.read_at).length;

  return (
    <div className="stack">
      <PageHeader title="الإشعارات" subtitle={unread ? `${unread} غير مقروء` : 'لا جديد'} actions={unread > 0 && (
        <Button variant="ghost" loading={busy === 'all'} onClick={async () => {
          if (await run('all', async () => supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', session!.user.id).is('read_at', null))) reload();
        }}>تعليم الكل كمقروء</Button>)} />
      <PushToggle />
      <ErrorBox error={error} retry={reload} />
      <Card>
        {loading ? <Loading /> : data?.length ? <div className="list">{data.map(n => (
          <Link key={n.id} href={n.link || '#'} className="list-item" onClick={() => !n.read_at && supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id).then(() => {})}>
            <span style={{ width: 9, height: 9, borderRadius: 5, background: n.read_at ? 'transparent' : 'var(--gold)', flexShrink: 0 }} />
            <div className="grow"><b style={{ opacity: n.read_at ? 0.7 : 1 }}>{n.title}</b>{n.body && <div className="muted small">{n.body}</div>}</div>
            <small className="muted">{fmtDateTime(n.created_at)}</small>
          </Link>))}</div> : <Empty title="لا توجد إشعارات" text="ستصلك هنا تنبيهات المباريات والنتائج والنقاط" />}
      </Card>
    </div>
  );
}
