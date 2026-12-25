\set ON_ERROR_STOP 1
-- users
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','boss@x.com','{"display_name":"Boss"}'),
 ('00000000-0000-0000-0000-000000000002','adm@x.com','{}'),
 ('00000000-0000-0000-0000-000000000003','malk@x.com','{"display_name":"SirMalk"}'),
 ('00000000-0000-0000-0000-000000000004','p2@x.com','{}'),
 ('00000000-0000-0000-0000-000000000005','p3@x.com','{}');
update public.users set role='super_admin' where id='00000000-0000-0000-0000-000000000001'; -- bootstrap via SQL editor
insert into seasons(name,starts_on,is_current) values ('الموسم 1','2026-12-01',true);

create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub',u,false) $$;
create function pg_temp.expect_fail(q text, label text) returns void language plpgsql as $$
begin begin execute q; exception when others then raise notice 'PASS (blocked) %: %', label, sqlerrm; return; end;
raise exception 'FAIL: % was allowed', label; end $$;

-- 1) player can't escalate role
select pg_temp.as_user('00000000-0000-0000-0000-000000000003'); set role authenticated;
select pg_temp.expect_fail($$update public.users set role='super_admin' where id=auth.uid()$$,'self-escalation');
select pg_temp.expect_fail($$insert into public.points_transactions(player_id,kind,points,reason) values (gen_random_uuid(),'adjustment',100,'hack')$$,'direct points insert');
-- applicant sees no players/matches
select 'applicant sees matches=' || count(*) from matches;
insert into membership_requests(user_id,name,fc_id,primary_position,secondary_position) values (auth.uid(),'SirMalk','SirMalk','GK',null);
select pg_temp.expect_fail($$select review_membership((select id from membership_requests limit 1), true)$$,'self approve');
reset role;
-- other players request
select pg_temp.as_user('00000000-0000-0000-0000-000000000004'); set role authenticated;
insert into membership_requests(user_id,name,fc_id,primary_position) values (auth.uid(),'Striker','ST9','ST');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000005'); set role authenticated;
insert into membership_requests(user_id,name,fc_id,primary_position) values (auth.uid(),'Mid','CM8','CM');
reset role;

-- 2) super admin makes user 2 admin (no contracts)
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
select set_user_role('00000000-0000-0000-0000-000000000002','admin',false);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
select review_membership(id,true) from membership_requests where status='pending';
select 'players=' || count(*) from players;
select pg_temp.expect_fail($$select set_user_role('00000000-0000-0000-0000-000000000003','admin')$$,'admin promoting');
-- contracts blocked for admin without permission
select 'admin sees contracts=' || count(*) from contracts;
select pg_temp.expect_fail($$insert into contracts(player_id,starts_on,ends_on,total_value) select id,'2026-12-01','2027-06-01',1000 from players limit 1$$,'admin w/o contract perm');

-- 3) match flow
insert into matches(opponent,scheduled_at,match_type,season_id) values ('Titans', now()+interval '30 minutes','league',(select id from seasons));
update matches set status='completed', our_score=3, their_score=1;
insert into player_statistics(match_id,player_id,goals,passes_completed,tackles_won,match_rank)
select m.id,p.id, case p.fc_id when 'ST9' then 2 else 1 end, case p.fc_id when 'CM8' then 10 else 2 end, case p.fc_id when 'SirMalk' then null else 1 end,
       case p.fc_id when 'CM8' then 1 when 'ST9' then 2 else 3 end
from matches m, players p;
select pg_temp.expect_fail($$update matches set is_approved=true$$,'direct approve');
select approve_match(id) from matches;
\pset tuples_only on
\echo '--- points after approve (3-1 win)'
select p.fc_id, string_agg(t.kind||'='||t.points, ', ' order by t.kind), sum(t.points) from points_transactions t join players p on p.id=t.player_id group by 1 order by 1;
select pg_temp.expect_fail($$update player_statistics set goals=9$$,'edit stats after approval');
select pg_temp.expect_fail($$update matches set our_score=9$$,'edit score after approval');
select reopen_match(id,'تصحيح خطأ في الإدخال') from matches;
update matches set our_score=1, their_score=1;
select approve_match(id) from matches;
\echo '--- after reopen as draw 1-1 (no MVP bonus, no duplicates)'
select p.fc_id, sum(t.points), count(*) from points_transactions t join players p on p.id=t.player_id group by 1 order by 1;
select adjust_points((select id from players where fc_id='ST9'), -5, 'تأخر عن المباراة');
select pg_temp.expect_fail($$select adjust_points((select id from players where fc_id='ST9'), 5, '')$$,'adjust w/o reason');
\echo '--- view points'
select name, points from v_player_points order by points desc;
select played, wins, draws, losses, goals_for, goals_against from v_club_summary;
reset role;
-- super admin contracts
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
insert into contracts(player_id,starts_on,ends_on,total_value) select id,'2026-12-01','2027-01-10',1000 from players where fc_id='SirMalk';
insert into payments(contract_id,amount) select id,400 from contracts;
-- عقد ثاني للاعب آخر: لازم ما يشوفه SirMalk
insert into contracts(player_id,starts_on,ends_on,total_value,notes) select id,'2026-12-01','2027-03-01',5000,'ملاحظة سرية' from players where fc_id='ST9';
-- إيقاف واستكمال: 5 أيام إيقاف تنضاف لنهاية العقد، والأيام تتجمد وقت الإيقاف
do $$ declare cid uuid; e0 date; d0 int; begin
  select id, ends_on into cid, e0 from contracts where player_id=(select id from players where fc_id='SirMalk');
  perform pause_contract(cid);
  update contracts set paused_at = current_date - 5 where id = cid;
  select days_left into d0 from v_contract_balances where id = cid;
  if d0 <> (e0 - (current_date - 5)) then raise exception 'paused days_left not frozen'; end if;
  perform resume_contract(cid);
  if (select ends_on from contracts where id=cid) <> e0 + 5 or (select paused_days from contracts where id=cid) <> 5 or (select paused_at from contracts where id=cid) is not null
    then raise exception 'resume did not extend contract'; end if;
end $$;
\echo '--- super admin contract balance'
select player_name,total_value,paid,remaining,days_left from v_contract_balances;
reset role;
-- player cannot see contracts / others notifications
select pg_temp.as_user('00000000-0000-0000-0000-000000000003'); set role authenticated;
\echo '--- player view'
select 'player contracts=' || count(*) from contracts;
select 'player balances view=' || count(*) from v_contract_balances;
select 'player payments=' || count(*) from payments;
-- اللاعب يشوف عقده هو فقط عبر my_contracts (بدون عقود غيره وبدون الملاحظات)
do $$ begin
  if (select count(*) from my_contracts()) <> 1 then raise exception 'my_contracts: expected only own contract'; end if;
  if (select total_value from my_contracts()) <> 1000 or (select remaining from my_contracts()) <> 600 then raise exception 'my_contracts: wrong values'; end if;
  if (select count(*) from my_payments()) <> 1 then raise exception 'my_payments: expected 1'; end if;
  begin perform pause_contract((select id from my_contracts())); raise exception 'player paused a contract'; exception when others then if sqlerrm = 'player paused a contract' then raise; end if; end;
end $$;
select 'my contracts ok=' || count(*) from my_contracts();
select 'notif not mine=' || count(*) from notifications where user_id<>auth.uid();
select 'my notifs=' || count(*) from notifications;
select 'audit visible=' || count(*) from audit_logs;
select pg_temp.expect_fail($$update players set name='x' where fc_id='ST9'$$||'; select 1/(select count(*) from players where name=''x'')','edit other player');
select update_my_player(null,'حارس النادي','CB');
-- اللاعب يغيّر اسمه وآيديه بنفسه، وما يقدر ياخذ آيدي لاعب ثاني ولا يعدّل غيره
select update_my_identity('Sir Malk','SirMalk_PS');
do $$ begin
  if (select fc_id from players where id = my_player_id()) <> 'SirMalk_PS' or (select name from players where id = my_player_id()) <> 'Sir Malk' then raise exception 'identity not updated'; end if;
  if (select count(*) from players where fc_id = 'ST9') <> 1 then raise exception 'other player changed'; end if;
end $$;
select pg_temp.expect_fail($$select update_my_identity('x2','st9')$$,'taking another player fc id');
select pg_temp.expect_fail($$select update_my_identity('Sir Malk','bad id with spaces')$$,'invalid fc id');
select update_my_identity('Sir Malk','SirMalk');
insert into attendance(match_id,player_id,status) select id, my_player_id(),'confirmed' from matches;
select pg_temp.expect_fail($$insert into attendance(match_id,player_id,status) select m.id,p.id,'confirmed' from matches m, players p where p.fc_id='ST9'$$,'attendance for other');
select pg_temp.expect_fail($$delete from points_transactions$$,'delete points');
reset role;
\echo '--- reminders'
insert into matches(opponent,scheduled_at) values ('Kings', now()+interval '40 minutes'),('Later', now()+interval '5 hours');
select send_due_reminders(); select send_due_reminders();
\echo '--- 0004 checks'
-- admin without contract permission must not see contract rows in audit log
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
select 'admin audit contract rows=' || count(*) from audit_logs where table_name in ('contracts','payments');
select 'admin audit other rows>0: ' || (count(*) > 0) from audit_logs;
select (admin_overview()->>'contracts_outstanding') is null as admin_cant_see_money;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
select 'super audit contract rows=' || count(*) from audit_logs where table_name in ('contracts','payments');
select admin_overview()->>'contracts_outstanding' as super_outstanding, admin_overview()->>'active_players' as players;
select pg_temp.expect_fail($$select set_user_role(auth.uid(),'player')$$,'super self-demote');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000003'); set role authenticated;
select pg_temp.expect_fail($$update notifications set title='hack' where user_id=auth.uid()$$,'edit notification title');
update notifications set read_at=now() where user_id=auth.uid();
select 'marked read=' || count(*) from notifications where read_at is not null;
select pg_temp.expect_fail($$update users set role='admin' where id=auth.uid()$$,'role update via column');
update users set display_name='Malk' where id=auth.uid();
select pg_temp.expect_fail($$select admin_overview()$$,'player admin_overview');
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values (auth.uid(),'https://push.example/1','k','a');
select pg_temp.expect_fail($$insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-000000000004','https://push.example/2','k','a')$$,'push sub for other');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000004'); set role authenticated;
select 'other sees my push subs=' || count(*) from push_subscriptions;
reset role;
-- team stats lock after approval (match is approved from earlier test)
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
select pg_temp.expect_fail($$update matches set possession=60 where opponent='Titans'$$,'team stats after approval');
update matches set possession=55, shots=9 where opponent='Kings';
select 'team stats on open match ok: ' || possession from matches where opponent='Kings';
-- notifications still created with push trigger but no pg_net
select 'notif count >0: ' || (count(*)>0) from notifications;
reset role;

-- ===== طرد لاعب (Super Admin فقط) ثم رجوعه بطلب جديد =====
select pg_temp.as_user('00000000-0000-0000-0000-000000000005'); set role authenticated;
select pg_temp.expect_fail($$select kick_player((select id from players where fc_id='ST9'))$$,'player kicking');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
select pg_temp.expect_fail($$select kick_player((select id from players where fc_id='CM8'))$$,'admin (not super) kicking');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
select kick_player((select id from players where fc_id='CM8'), 'غياب متكرر');
reset role;
do $$ begin
  if (select status from players where fc_id='CM8') <> 'suspended' or (select kicked_at from players where fc_id='CM8') is null then raise exception 'kick not applied'; end if;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000005'); set role authenticated;
do $$ begin if public.is_member() then raise exception 'kicked player still member'; end if; end $$;
select 'kicked sees players=' || count(*) from players;
insert into membership_requests(user_id,name,fc_id,primary_position) values (auth.uid(),'Mid','CM8','CM');
select pg_temp.expect_fail($$insert into membership_requests(user_id,name,fc_id,primary_position) values (auth.uid(),'Mid','CM8','CM')$$,'second pending request');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000001'); set role authenticated;
select review_membership((select id from membership_requests where user_id='00000000-0000-0000-0000-000000000005' and status='pending'), true);
reset role;
do $$ begin
  if (select status from players where fc_id='CM8') <> 'active' or (select kicked_at from players where fc_id='CM8') is not null then raise exception 'rejoin failed'; end if;
  if (select count(*) from players where fc_id='CM8') <> 1 then raise exception 'duplicate player on rejoin'; end if;
end $$;
\echo '--- kick + rejoin ok'

-- ===== الحضور الفعلي: الإدارة تسجل، اللاعب يقرأ فقط =====
select pg_temp.as_user('00000000-0000-0000-0000-000000000002'); set role authenticated;
insert into match_presence(match_id, player_id, present) select (select id from matches limit 1), id, fc_id <> 'ST9' from players where fc_id in ('ST9','SirMalk');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000003'); set role authenticated;
do $$ begin if (select count(*) from match_presence where present = false) <> 1 then raise exception 'presence read'; end if; end $$;
select pg_temp.expect_fail($$insert into match_presence(match_id, player_id, present) select (select id from matches order by scheduled_at desc limit 1), my_player_id(), true$$,'player marking own presence');
update match_presence set present = true where present = false; -- RLS: ما يتغير شي
do $$ begin if (select count(*) from match_presence where present = false) <> 1 then raise exception 'player changed presence'; end if; end $$;
reset role;
\echo '--- presence ok'
