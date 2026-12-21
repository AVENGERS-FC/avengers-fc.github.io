'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import { Badge, Button, Card, Empty, ErrorBox, Loading, Modal, PageHeader, q, useData } from '@/components/ui';
import { TournamentForm, T_STATUS } from '@/components/TournamentForm';

export default function TournamentsPage() {
  const { isAdmin } = useAuth();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const { data, loading, error, reload } = useData(() => q<any[]>(supabase.from('tournaments').select('*, seasons(name), tournament_matches(match_id)').order('starts_on', { ascending: false, nullsFirst: true })), []);
  return (
    <div>
      <PageHeader title="البطولات" subtitle="سجل المشاركات والإنجازات" actions={isAdmin && <Button onClick={() => setAdding(true)}>+ بطولة جديدة</Button>} />
      <ErrorBox error={error} retry={reload} />
      {loading ? <Loading /> : data?.length ? (
        <div className="grid g2 stack-sm">
          {data.map(t => (
            <Link key={t.id} href={`/tournament?id=${t.id}`} className="card" style={{ padding: 16 }}>
              <div className="row between gap-2"><h2>🏆 {t.name}</h2><Badge tone={T_STATUS[t.status][1]}>{T_STATUS[t.status][0]}</Badge></div>
              <p className="muted small mt-2">{t.format || '—'} · {t.starts_on ? fmtDate(t.starts_on) : 'بدون تاريخ'}{t.seasons ? ` · ${t.seasons.name}` : ''}</p>
              <div className="row gap-2 mt-2"><Badge>{t.tournament_matches?.length || 0} مباراة</Badge>{t.result && <Badge tone="gold">{t.result}</Badge>}</div>
            </Link>
          ))}
        </div>
      ) : <Card><Empty title="لا توجد بطولات" /></Card>}
      <Modal open={adding} onClose={() => setAdding(false)} title="بطولة جديدة">
        <TournamentForm onSaved={id => { setAdding(false); router.push(`/tournament?id=${id}`); }} />
      </Modal>
    </div>
  );
}
