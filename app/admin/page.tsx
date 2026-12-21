'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { POSITIONS, ROLE_LABEL, posLabel } from '@/lib/constants';
import { fmtDate, fmtDateTime, fmtMoney, pct, resultOf } from '@/lib/format';
import { ENGINES } from '@/lib/ai/engine';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, Notice, PageHeader, Select, Stat, Tabs, Textarea, q, useAction, useData } from '@/components/ui';
import { Ring } from '@/components/charts';

type Tab = 'overview' | 'requests' | 'members' | 'seasons' | 'settings' | 'audit';

export default function AdminPage() {
  const { isAdmin, isSuper } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  if (!isAdmin) return <Notice tone="red">هذه الصفحة للإدارة فقط.</Notice>;
  return (
    <div>
      <PageHeader title="لوحة الإدارة" subtitle={isSuper ? 'Super Admin — صلاحيات كاملة' : 'إداري'} />
      <Tabs<Tab> tabs={[['overview', 'نظرة عامة'], ['requests', 'طلبات الانضمام'], ['members', 'الأعضاء والصلاحيات'], ['seasons', 'المواسم'], ['settings', 'الإعدادات'], ['audit', 'سجل العمليات']]} value={tab} onChange={setTab} />
      {tab === 'overview' && <Overview go={setTab} />}
      {tab === 'requests' && <Requests />}
      {tab === 'members' && <Members />}
      {tab === 'seasons' && <Seasons />}
      {tab === 'settings' && <Settings />}
      {tab === 'audit' && <Audit />}
    </div>
  );
}

function Requests() {
  const [filter, setFilter] = useState('pending');
  const [reject, setReject] = useState<any>(null);
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(() => q<any[]>(supabase.from('membership_requests').select('*').eq('status', filter).order('created_at', { ascending: false })), [filter]);
  const review = async (id: string, approve: boolean, n?: string) => {
    if (await run(id + approve, async () => supabase.rpc('review_membership', { p_request: id, p_approve: approve, p_note: n || null }), approve ? 'تم قبول اللاعب وإشعاره' : 'تم رفض الطلب')) { setReject(null); setNote(''); reload(); }
  };
  return (
    <Card title="طلبات الانضمام" actions={<Select value={filter} onChange={e => setFilter(e.target.value)} style={{ width: 'auto', minHeight: 36 }}><option value="pending">قيد المراجعة</option><option value="approved">المقبولة</option><option value="rejected">المرفوضة</option></Select>}>
      <ErrorBox error={error} retry={reload} />
      {loading ? <Loading /> : data?.length ? <div className="list">{data.map(r => (
        <div key={r.id} className="list-item" style={{ flexWrap: 'wrap' }}>
          <Avatar name={r.name} size={44} />
          <div className="grow">
            <b>{r.name}</b> <span className="muted ltr">{r.fc_id}</span>
            <div className="small row gap-2 wrap mt-2"><Badge tone="gold">{posLabel(r.primary_position)}</Badge>{r.secondary_position && <Badge>{posLabel(r.secondary_position)}</Badge>}<span className="muted">{fmtDateTime(r.created_at)}</span></div>
            {r.extra_info && <p className="small muted mt-2">{r.extra_info}</p>}
            {r.review_note && <p className="small mt-2">ملاحظة: {r.review_note}</p>}
          </div>
          {r.status === 'pending' && <div className="row gap-2">
            <Button small loading={busy === r.id + 'true'} onClick={() => review(r.id, true)}>قبول</Button>
            <Button small variant="danger" onClick={() => setReject(r)}>رفض</Button>
          </div>}
        </div>))}</div> : <Empty title="لا توجد طلبات" />}
      <Modal open={!!reject} onClose={() => setReject(null)} title={`رفض طلب ${reject?.name || ''}`}>
        <div className="form"><Field label="سبب الرفض (يظهر للاعب، اختياري)"><Textarea value={note} onChange={e => setNote(e.target.value)} /></Field>
          <Button variant="danger" loading={busy === reject?.id + 'false'} onClick={() => review(reject.id, false, note)}>تأكيد الرفض</Button></div>
      </Modal>
    </Card>
  );
}

function Members() {
  const { isSuper, profile } = useAuth();
  const [manual, setManual] = useState<any>(null);
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(async () => {
    const [users, players] = await Promise.all([
      q<any[]>(supabase.from('users').select('*').order('created_at')),
      q<any[]>(supabase.from('players').select('*').order('name')),
    ]);
    return { users, players };
  }, []);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { users, players } = data!;
  const setRole = async (u: any, role: string, contracts: boolean) => {
    if (await run('r' + u.id, async () => supabase.rpc('set_user_role', { p_user: u.id, p_role: role, p_contracts: contracts }), 'تم تحديث الصلاحيات')) reload();
  };
  return (
    <div className="stack">
      <Card title="الحسابات والصلاحيات">
        {!isSuper && <Notice tone="blue">تغيير الصلاحيات متاح للـ Super Admin فقط.</Notice>}
        <div className="table-wrap mt-2"><table className="table">
          <thead><tr><th>الحساب</th><th>ملف اللاعب</th><th>الصلاحية</th><th>العقود</th>{isSuper && <th>طرد</th>}</tr></thead>
          <tbody>{users.map(u => { const p = players.find(x => x.user_id === u.id); return (
            <tr key={u.id}>
              <td><b>{u.display_name}</b><div className="muted small">منذ {fmtDate(u.created_at)}</div></td>
              <td>{p ? <span>{p.name} {p.kicked_at ? <Badge tone="red">مطرود</Badge> : p.status === 'suspended' && <Badge tone="red">معلّق</Badge>}</span> : <span className="muted small">لا يوجد</span>}</td>
              <td>{isSuper && u.id !== profile?.id ? (
                <Select value={u.role} disabled={busy === 'r' + u.id} onChange={e => setRole(u, e.target.value, u.can_manage_contracts)} style={{ minHeight: 36, width: 140 }}>
                  {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </Select>) : <Badge tone={u.role === 'player' ? 'muted' : 'gold'}>{ROLE_LABEL[u.role]}</Badge>}</td>
              <td>{u.role === 'super_admin' ? <Badge tone="green">كامل</Badge> : u.role === 'admin' ? (
                isSuper ? <label className="check"><input type="checkbox" checked={u.can_manage_contracts} onChange={e => setRole(u, u.role, e.target.checked)} /> مخوّل</label>
                  : u.can_manage_contracts ? <Badge tone="green">مخوّل</Badge> : <span className="muted">—</span>) : <span className="muted">—</span>}</td>
              {isSuper && <td>{p && !p.kicked_at && u.id !== profile?.id && u.role !== 'super_admin' ? (
                <Button small variant="danger" loading={busy === 'k' + p.id} onClick={async () => {
                  const reason = prompt(`طرد ${p.name} من النادي؟\nيفقد الدخول للنادي، وما يرجع إلا لو قدّم طلب انضمام وأنت قبلته.\n\nسبب الطرد (اختياري):`);
                  if (reason === null) return;
                  if (await run('k' + p.id, async () => supabase.rpc('kick_player', { p_player: p.id, p_reason: reason || null }), `تم طرد ${p.name}`)) reload();
                }}>🚫 طرد</Button>) : <span className="muted">—</span>}</td>}
            </tr>); })}</tbody></table></div>
      </Card>
      <Card title="لاعبون بدون حساب" actions={<Button small onClick={() => setManual({ name: '', fc_id: '', primary_position: 'ST' })}>+ إضافة لاعب يدوياً</Button>}>
        {players.filter(p => !p.user_id).length ? <div className="list">{players.filter(p => !p.user_id).map(p => (
          <div key={p.id} className="list-item"><Avatar name={p.name} size={34} /><span className="grow">{p.name} <span className="muted ltr small">{p.fc_id}</span></span><Badge>{posLabel(p.primary_position)}</Badge></div>
        ))}</div> : <p className="muted small">يمكنك إضافة لاعبين لا يملكون حساباً بعد لتسجيل إحصائياتهم. عند تسجيلهم وتقديم طلب بنفس معرف FC، ارفض الطلب المكرر واربط الحساب يدوياً أو احذف السجل اليدوي.</p>}
      </Card>
      <Modal open={!!manual} onClose={() => setManual(null)} title="إضافة لاعب يدوياً">
        {manual && <form className="form" onSubmit={async e => {
          e.preventDefault();
          if (await run('m', async () => supabase.from('players').insert(manual), 'تمت الإضافة')) { setManual(null); reload(); }
        }}>
          <Field label="الاسم"><Input value={manual.name} onChange={e => setManual({ ...manual, name: e.target.value })} required /></Field>
          <Field label="معرف FC 27"><Input dir="ltr" value={manual.fc_id} onChange={e => setManual({ ...manual, fc_id: e.target.value })} required /></Field>
          <Field label="المركز"><Select value={manual.primary_position} onChange={e => setManual({ ...manual, primary_position: e.target.value })}>{POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Button loading={busy === 'm'} type="submit">إضافة</Button>
        </form>}
      </Modal>
    </div>
  );
}

function Seasons() {
  const [f, setF] = useState({ name: '', starts_on: '', ends_on: '' });
  const { busy, run } = useAction();
  const { data, loading, error, reload } = useData(() => q<any[]>(supabase.from('seasons').select('*').order('starts_on', { ascending: false })), []);
  const makeCurrent = async (id: string) => {
    if (await run('c' + id, async () => {
      const a = await supabase.from('seasons').update({ is_current: false }).eq('is_current', true); if (a.error) throw a.error;
      return supabase.from('seasons').update({ is_current: true }).eq('id', id);
    }, 'تم تعيين الموسم الحالي')) { reload(); }
  };
  return (
    <div className="grid g2 stack-sm" style={{ alignItems: 'start' }}>
      <Card title="المواسم">
        <ErrorBox error={error} retry={reload} />
        {loading ? <Loading /> : data?.length ? <div className="list">{data.map(s => (
          <div key={s.id} className="list-item"><div className="grow"><b>{s.name}</b><div className="muted small">{fmtDate(s.starts_on)}{s.ends_on ? ` ← ${fmtDate(s.ends_on)}` : ''}</div></div>
            {s.is_current ? <Badge tone="gold">الحالي</Badge> : <Button small variant="ghost" loading={busy === 'c' + s.id} onClick={() => makeCurrent(s.id)}>تعيين كحالي</Button>}</div>
        ))}</div> : <Empty title="لا توجد مواسم" text="أنشئ أول موسم لبدء احتساب الإحصائيات" />}
      </Card>
      <Card title="موسم جديد">
        <form className="form" onSubmit={async e => {
          e.preventDefault();
          if (await run('add', async () => supabase.from('seasons').insert({ name: f.name.trim(), starts_on: f.starts_on, ends_on: f.ends_on || null, is_current: !data?.length }), 'تم إنشاء الموسم')) { setF({ name: '', starts_on: '', ends_on: '' }); reload(); }
        }}>
          <Field label="اسم الموسم"><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="مثال: موسم FC27 — الأول" required /></Field>
          <div className="grid g2">
            <Field label="البداية"><Input type="date" value={f.starts_on} onChange={e => setF({ ...f, starts_on: e.target.value })} required /></Field>
            <Field label="النهاية (اختياري)"><Input type="date" value={f.ends_on} onChange={e => setF({ ...f, ends_on: e.target.value })} /></Field>
          </div>
          <Button loading={busy === 'add'} type="submit">إنشاء</Button>
          <p className="muted small">بيانات المواسم السابقة تبقى محفوظة دائماً وتظهر في الأرشيف وقاعة الإنجازات.</p>
        </form>
      </Card>
    </div>
  );
}

function Settings() {
  const { isSuper } = useAuth();
  const { busy, run } = useAction();
  const { data, loading, error, reload, setData } = useData(() => q<any>(supabase.from('club_settings').select('*').single()), []);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const s = data!;
  return (
    <Card title="إعدادات النادي">
      {!isSuper && <Notice tone="blue">تعديل الإعدادات متاح للـ Super Admin فقط.</Notice>}
      <form className="form mt-2" onSubmit={async e => {
        e.preventDefault();
        if (await run('s', async () => supabase.from('club_settings').update({ club_name: s.club_name, youtube_channel: s.youtube_channel || null, ai_analysis_enabled: s.ai_analysis_enabled, ai_engine: s.ai_engine || null, updated_at: new Date().toISOString() }).eq('id', 1), 'تم حفظ الإعدادات')) reload();
      }}>
        <Field label="اسم النادي"><Input value={s.club_name} disabled={!isSuper} onChange={e => setData({ ...s, club_name: e.target.value })} /></Field>
        <Field label="قناة YouTube"><Input dir="ltr" value={s.youtube_channel || ''} disabled={!isSuper} onChange={e => setData({ ...s, youtube_channel: e.target.value })} /></Field>
        <hr className="sep" />
        <h3>التحليل الآلي للفيديو (اختياري)</h3>
        <label className="check"><input type="checkbox" checked={s.ai_analysis_enabled} disabled={!isSuper || !ENGINES.length} onChange={e => setData({ ...s, ai_analysis_enabled: e.target.checked })} /> تفعيل التحليل الآلي</label>
        {ENGINES.length ? (
          <Field label="المحرك"><Select value={s.ai_engine || ''} disabled={!isSuper} onChange={e => setData({ ...s, ai_engine: e.target.value })}>{ENGINES.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</Select></Field>
        ) : <Notice tone="blue">لا يوجد محرك تحليل مجاني مثبّت. الإدخال اليدوي يعمل بالكامل. لإضافة محرك راجع docs/AI_ANALYSIS.md.</Notice>}
        {isSuper && <Button loading={busy === 's'} type="submit">حفظ</Button>}
      </form>
    </Card>
  );
}

const ACT: Record<string, string> = { INSERT: 'إضافة', UPDATE: 'تعديل', DELETE: 'حذف', REOPEN: 'إعادة فتح' };
function Audit() {
  const [table, setTable] = useState('');
  const { data, loading, error, reload } = useData(async () => {
    let qq = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
    if (table) qq = qq.eq('table_name', table);
    const [logs, users] = await Promise.all([q<any[]>(qq), q<any[]>(supabase.from('users').select('id,display_name'))]);
    return { logs, users };
  }, [table]);
  return (
    <Card title="سجل العمليات الحساسة" actions={
      <Select value={table} onChange={e => setTable(e.target.value)} style={{ width: 'auto', minHeight: 36 }}>
        <option value="">الكل</option>{['matches', 'player_statistics', 'points_transactions', 'players', 'users', 'contracts', 'payments', 'awards', 'membership_requests'].map(t => <option key={t} value={t}>{t}</option>)}
      </Select>}>
      <ErrorBox error={error} retry={reload} />
      {loading ? <Loading /> : data?.logs.length ? <div className="list">{data.logs.map(l => (
        <details key={l.id} className="list-item" style={{ display: 'block' }}>
          <summary style={{ cursor: 'pointer' }}>
            <Badge tone={l.action === 'DELETE' ? 'red' : l.action === 'INSERT' ? 'green' : 'gold'}>{ACT[l.action] || l.action}</Badge>{' '}
            <b>{l.table_name}</b> · <span className="muted small">{data.users.find(u => u.id === l.actor)?.display_name || 'النظام'} · {fmtDateTime(l.created_at)}</span>
          </summary>
          <pre className="small ltr" style={{ whiteSpace: 'pre-wrap', background: '#000', padding: 10, borderRadius: 10, marginTop: 8, maxHeight: 260, overflow: 'auto', textAlign: 'left' }}>
            {JSON.stringify(l.action === 'UPDATE' ? diff(l.old_data, l.new_data) : l.new_data || l.old_data, null, 2)}
          </pre>
        </details>))}</div> : <Empty title="السجل فارغ" />}
    </Card>
  );
}
function diff(a: any, b: any) {
  const out: any = {};
  for (const k of Object.keys(b || {})) if (JSON.stringify(a?.[k]) !== JSON.stringify(b[k]) && k !== 'updated_at') out[k] = { من: a?.[k], إلى: b[k] };
  return out;
}

function Overview({ go }: { go: (t: Tab) => void }) {
  const { canContracts } = useAuth();
  const { data, loading, error, reload } = useData(async () => {
    const [o, matches] = await Promise.all([
      q<any>(supabase.rpc('admin_overview')),
      q<any[]>(supabase.from('matches').select('our_score,their_score').eq('is_approved', true)),
    ]);
    return { o, matches };
  }, []);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox error={error} retry={reload} />;
  const { o, matches } = data!;
  const w = matches.filter(m => resultOf(m) === 'W').length;
  const gf = matches.reduce((a, m) => a + m.our_score, 0), ga = matches.reduce((a, m) => a + m.their_score, 0);
  const todo: [number, string, () => void, string][] = [
    [o.pending_requests, 'طلب انضمام بانتظار المراجعة', () => go('requests'), ''],
    [o.matches_awaiting_approval, 'مباراة بانتظار اعتماد النتيجة', () => {}, '/matches'],
    ...(canContracts ? [[o.contracts_expiring ?? 0, 'عقد ينتهي خلال 30 يوماً', () => {}, '/contracts'] as [number, string, () => void, string]] : []),
  ];
  return (
    <div className="stack">
      <div className="grid g3">
        {todo.map(([n, label, fn, href]) => {
          const inner = <><b className={n ? 'gold' : 'muted'}>{n}</b><span className="grow">{label}</span><span className="muted">←</span></>;
          return href ? <Link key={label} href={href} className="quick">{inner}</Link>
            : <button key={label} onClick={fn} className="quick" style={{ font: 'inherit', color: 'inherit', textAlign: 'start', cursor: 'pointer' }}>{inner}</button>;
        })}
      </div>
      <Card title="إحصائيات النادي الشاملة (كل المواسم)">
        <div className="row gap-4 wrap">
          <Ring value={pct(w, matches.length)} label="نسبة الفوز" />
          <div className="grid g4 grow">
            <Stat label="مباريات معتمدة" value={matches.length} />
            <Stat label="أهداف لنا / علينا" value={<span className="num">{gf} / {ga}</span>} tone="gold" />
            <Stat label="مباريات قادمة" value={o.matches_upcoming} />
            <Stat label="بطولات جارية" value={o.tournaments_active} />
          </div>
        </div>
      </Card>
      <div className="grid g4">
        <Stat label="لاعبون مفعّلون" value={o.active_players} tone="green" />
        <Stat label="عضويات معلّقة" value={o.suspended_players} tone={o.suspended_players ? 'red' : undefined} />
        <Stat label="الإداريون" value={o.admins} />
        <Stat label="أجهزة مفعّل عليها Push" value={o.push_devices} />
        {canContracts && <Stat label="المستحقات المتبقية" value={fmtMoney(Number(o.contracts_outstanding || 0))} tone="gold" />}
      </div>
    </div>
  );
}
