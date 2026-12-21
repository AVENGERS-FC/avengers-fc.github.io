'use client';
import { supabase } from '@/lib/supabase';
import { fmtDate, fmtMoney } from '@/lib/format';
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat, q, useData } from '@/components/ui';

/** عقد اللاعب نفسه فقط (قراءة) — من دوال قاعدة البيانات my_contracts / my_payments */
export default function MyContractPage() {
  const { data, loading, error, reload } = useData(async () => {
    const [contracts, payments] = await Promise.all([
      q<any[]>(supabase.rpc('my_contracts')),
      q<any[]>(supabase.rpc('my_payments')),
    ]);
    return { contracts, payments };
  }, []);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { contracts, payments } = data!;
  return (
    <div className="stack">
      <PageHeader title="عقدي" subtitle="🔒 عقدك يظهر لك أنت فقط" />
      {!contracts.length && <Card><Empty title="ما عندك عقد مسجل" /></Card>}
      {contracts.map(c => (
        <Card key={c.id} title={`${fmtDate(c.starts_on)} ← ${fmtDate(c.ends_on)}`}
          actions={c.paused_at ? <Badge tone="blue">⏸️ موقوف مؤقتاً</Badge> : c.days_left < 0 ? <Badge tone="red">منتهٍ</Badge> : c.days_left <= 30 ? <Badge tone="gold">ينتهي خلال {c.days_left} يوم</Badge> : <Badge tone="green">ساري</Badge>}>
          <div className="grid g3">
            <Stat label="قيمة العقد" value={fmtMoney(c.total_value, c.currency)} />
            <Stat label="المدفوع" value={fmtMoney(c.paid, c.currency)} tone="green" />
            <Stat label="المتبقي" value={fmtMoney(c.remaining, c.currency)} tone="gold" />
          </div>
          <p className="small muted mt-2">{c.paused_at ? `العقد موقوف من ${fmtDate(c.paused_at)} (فترة إجازة) — الأيام ما تنحسب، وباقي ${c.days_left} يوم.` : `باقي على نهاية العقد ${Math.max(0, c.days_left)} يوم.`}{c.paused_days > 0 ? ` انضاف ${c.paused_days} يوم للعقد بسبب الإيقاف.` : ''}</p>
          <h3 className="mt-4" style={{ fontSize: 15 }}>الدفعات</h3>
          {payments.filter(p => p.contract_id === c.id).map((p, i) => (
            <div key={i} className="row between small list-item"><span>{fmtDate(p.paid_on)}</span><b className="num">{fmtMoney(p.amount, c.currency)}</b></div>
          ))}
          {!payments.some(p => p.contract_id === c.id) && <p className="muted small">لا توجد دفعات بعد.</p>}
        </Card>
      ))}
    </div>
  );
}
