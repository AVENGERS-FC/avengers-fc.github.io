\set ON_ERROR_STOP 1
-- يُشغّل بعد security_and_points.test.sql: نظام نقاط تيتانيوم
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into matches(opponent,scheduled_at,status,our_score,their_score,qualified) values ('TitTest', now(), 'completed', 2, 0, true);
\set m '(select id from matches where opponent=''TitTest'')'
insert into players(name,fc_id,primary_position,status) values ('TGK','TGK','GK','active'),('TST','TST','ST','active'),('TCM','TCM','CM','active');
insert into player_statistics(match_id,player_id,goals,assists,saves,penalty_saves) values
 (:m,(select id from players where fc_id='TST'),2,1,null,0),
 (:m,(select id from players where fc_id='TCM'),0,2,null,0),
 (:m,(select id from players where fc_id='TGK'),0,0,7,1);
insert into match_players(match_id,player_id,position,is_starter) values (:m,(select id from players where fc_id='TCM'),'CM',false);
insert into player_ratings(match_id,player_id,rating) values (:m,(select id from players where fc_id='TST'),8.5),(:m,(select id from players where fc_id='TCM'),9.0),(:m,(select id from players where fc_id='TGK'),7.0);
select approve_match(:m);
do $$ declare got text; begin
  select string_agg(p.fc_id||'='||t.s, ',' order by p.fc_id) into got from (select player_id, sum(points) s from points_transactions
    where match_id=(select id from matches where opponent='TitTest') group by 1) t join players p on p.id=t.player_id where p.fc_id like 'T%' and p.fc_id in ('TGK','TST','TCM');
  -- TST: 2×3 + صناعة 2 + أساسي 1 + تأهل 1 = 10 | TCM: 2×4 + لاعب المباراة 3 + تأهل 1 (احتياط) = 12
  -- TGK: أساسي 1 + كلين شيت 5 + تصديات 7÷3=2 + جزاء 5 + تأهل 1 = 14
  if got <> 'TCM=12,TGK=14,TST=10' then raise exception 'FAIL titanium points: %', got; end if;
  raise notice 'PASS titanium points %', got;
end $$;
select reopen_match(:m,'retest'); select approve_match(:m);
do $$ begin
  if (select count(*) from points_transactions where match_id=(select id from matches where opponent='TitTest') and kind='goal') <> 1 then raise exception 'FAIL duplicate after reapprove'; end if;
  raise notice 'PASS no duplicates after re-approve';
end $$;
