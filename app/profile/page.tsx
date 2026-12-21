'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { POSITIONS, ROLE_LABEL, posLabel } from '@/lib/constants';
import { Avatar, Badge, Button, Card, Field, Input, PageHeader, Select, Textarea, useAction } from '@/components/ui';
import { PushToggle } from '@/components/PushToggle';

export default function ProfilePage() {
  const { session, profile, player, refresh, signOut } = useAuth();
  const { busy, run } = useAction();
  const [name, setName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(player?.bio || '');
  const [sec, setSec] = useState(player?.secondary_position || '');
  const [pw, setPw] = useState('');

  async function upload(file: File) {
    if (file.size > 2 * 1024 * 1024) throw new Error('الحد الأقصى لحجم الصورة 2MB');
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${session!.user.id}/avatar-${Date.now()}.${ext}`;
    const up = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) throw up.error;
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const r = await supabase.rpc('update_my_player', { p_avatar_url: url, p_bio: player?.bio ?? null, p_secondary_position: player?.secondary_position ?? null });
    if (r.error) throw r.error;
    await refresh();
  }

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <PageHeader title="حسابي" />
      <Card>
        <div className="row gap-4 wrap">
          <Avatar src={player?.avatar_url} name={player?.name || profile?.display_name} size={84} />
          <div className="grow">
            <h2>{player?.name || profile?.display_name}</h2>
            <p className="muted small ltr" style={{ textAlign: 'right' }}>{session?.user.email}</p>
            <div className="row gap-2 mt-2 wrap"><Badge tone="gold">{ROLE_LABEL[profile?.role || 'player']}</Badge>
              {player && <Badge>{posLabel(player.primary_position)}</Badge>}{player && <Badge>FC: <span className="ltr">{player.fc_id}</span></Badge>}</div>
          </div>
          {player && (
            <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              {busy === 'av' ? 'جارِ الرفع…' : 'تغيير الصورة'}
              <input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) run('av', () => upload(f), 'تم تحديث الصورة'); }} />
            </label>
          )}
        </div>
      </Card>

      <Card title="بياناتي">
        <form className="form" onSubmit={async e => {
          e.preventDefault();
          await run('save', async () => {
            const a = await supabase.from('users').update({ display_name: name.trim() }).eq('id', session!.user.id); if (a.error) throw a.error;
            if (player) { const b = await supabase.rpc('update_my_player', { p_avatar_url: player.avatar_url, p_bio: bio || null, p_secondary_position: sec || null }); if (b.error) throw b.error; }
            await refresh();
          }, 'تم الحفظ');
        }}>
          <Field label="الاسم المعروض"><Input value={name} onChange={e => setName(e.target.value)} required /></Field>
          {player && <>
            <Field label="المركز الثانوي"><Select value={sec} onChange={e => setSec(e.target.value)}><option value="">—</option>{POSITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="نبذة عني"><Textarea value={bio} onChange={e => setBio(e.target.value)} /></Field>
            <p className="muted small">الاسم في النادي ومعرف FC والمركز الأساسي تعدّلها الإدارة فقط.</p>
          </>}
          <Button loading={busy === 'save'} type="submit">حفظ</Button>
        </form>
      </Card>

      <Card title="الإشعارات على هذا الجهاز"><PushToggle /></Card>

      <Card title="تغيير كلمة المرور">
        <form className="form" onSubmit={async e => {
          e.preventDefault();
          if (await run('pw', async () => supabase.auth.updateUser({ password: pw }), 'تم تغيير كلمة المرور')) setPw('');
        }}>
          <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل"><Input type="password" dir="ltr" minLength={8} value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" required /></Field>
          <Button variant="ghost" loading={busy === 'pw'} type="submit">تحديث</Button>
        </form>
      </Card>

      <Button variant="danger" onClick={signOut}>تسجيل الخروج</Button>
    </div>
  );
}
