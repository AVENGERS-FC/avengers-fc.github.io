'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { Button, Card, Empty, ErrorBox, Input, Loading, Modal, PageHeader, Tabs, q, useData } from '@/components/ui';
import { MatchCard, type Match } from '@/components/MatchCard';
import { MatchForm } from '@/components/MatchForm';

export default function MatchesPage() {
  const { isAdmin } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<'upcoming' | 'review' | 'done' | 'all'>('upcoming');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const { data, loading, error, reload } = useData(() => q<Match[]>(supabase.from('matches').select('*').order('scheduled_at', { ascending: false })), []);

  const list = (data || []).filter(m => {
    if (search && !m.opponent.toLowerCase().includes(search.toLowerCase())) return false;
    if (tab === 'upcoming') return m.status === 'upcoming' || m.status === 'live';
    if (tab === 'review') return m.status === 'completed' && !m.is_approved;
    if (tab === 'done') return m.status === 'completed' && m.is_approved;
    return true;
  });
  if (tab === 'upcoming') list.reverse();
  const reviewCount = (data || []).filter(m => m.status === 'completed' && !m.is_approved).length;

  return (
    <div>
      <PageHeader title="المباريات" subtitle="السجل الدائم لمباريات النادي"
        actions={isAdmin && <Button onClick={() => setAdding(true)}>+ مباراة جديدة</Button>} />
      <Tabs tabs={[['upcoming', 'القادمة'], ['review', `بانتظار الاعتماد${reviewCount ? ` (${reviewCount})` : ''}`], ['done', 'المعتمدة'], ['all', 'الكل']]} value={tab} onChange={setTab} />
      <Input placeholder="ابحث باسم الخصم…" value={search} onChange={e => setSearch(e.target.value)} style={{ marginBottom: 14 }} />
      <ErrorBox error={error} retry={reload} />
      {loading ? <Loading /> : list.length ? (
        <div className="grid g2 stack-sm">{list.map(m => <MatchCard key={m.id} m={m} />)}</div>
      ) : <Card><Empty title="لا توجد مباريات هنا" text={isAdmin ? 'ابدأ بإضافة مباراة جديدة' : undefined} /></Card>}

      <Modal open={adding} onClose={() => setAdding(false)} title="مباراة جديدة">
        <MatchForm onSaved={id => { setAdding(false); router.push(`/match?id=${id}`); }} />
      </Modal>
    </div>
  );
}
