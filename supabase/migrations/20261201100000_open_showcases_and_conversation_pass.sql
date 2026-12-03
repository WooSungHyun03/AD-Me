-- Demonstration catalogue as open recruitment, and the brand conversation pass.
-- Additive: original campaigns, accounts, orders and applied migrations stay untouched.
begin;
alter table adme_ops.campaign_showcases add column recruit_until timestamptz;

create function adme_ops.refresh_campaign_showcases() returns integer
language plpgsql security definer set search_path='' as $fn$
declare changed integer;
begin
 update adme_ops.campaign_showcases s set
  advertiser_name=v.name,
  recruit_until=v.deadline,
  story=s.story||jsonb_build_object('introduction',v.intro,'timeline',v.timeline,
   'application','지원서를 제출하면 워크스페이스의 지원 내역에서 확인할 수 있습니다. 모집 마감 전까지 취소하거나 다시 제출할 수 있습니다.')
 from (values
  ('beauty','모브 스킨 스튜디오','향과 패키지보다 일상에서의 사용성을 먼저 생각하는 스킨케어 브랜드입니다. 펌프형 세럼과 튜브형 크림이 하루의 마무리 장면에 자연스럽게 놓이는 콘텐츠를 만들고 싶습니다.',timestamptz '2026-12-14 23:59:59+09','["지원 접수 12월 14일까지", "12월 16일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('fashion','위브 린넨','자연스러운 소재와 오래 반복해서 들 수 있는 일상을 제안하는 패션 브랜드입니다. 내부 포켓과 짧은 손잡이를 갖춘 린넨 토트백이 이번 캠페인의 주인공입니다.',timestamptz '2026-12-15 23:59:59+09','["지원 접수 12월 15일까지", "12월 17일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('food','오트모닝','구운 곡물의 식감과 간단한 한 끼 구성을 연구하는 식품 브랜드입니다. 원재료와 알레르기 정보를 정확히 안내하는 레시피 콘텐츠를 함께 만들 크리에이터를 찾습니다.',timestamptz '2026-12-16 23:59:59+09','["지원 접수 12월 16일까지", "12월 18일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('tech','키랩 데스크','집중하기 좋은 작업 공간을 제안하는 데스크 기기 브랜드입니다. 컴팩트 배열 키보드를 업무와 취미 두 장면에서 직접 써 보는 리뷰를 기대합니다.',timestamptz '2026-12-18 23:59:59+09','["지원 접수 12월 18일까지", "12월 21일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('fitness','플로우 웰니스','짧게라도 꾸준히 움직이는 일상을 제안하는 운동 소품 브랜드입니다. 무리한 전후 비교 대신 바른 자세와 안전한 사용법을 중심에 둡니다.',timestamptz '2026-12-19 23:59:59+09','["지원 접수 12월 19일까지", "12월 22일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('travel','캐리데이','여행 준비를 단순하게 만드는 여행 소품 브랜드입니다. 과장된 내구성 실험보다 크기, 분리 수납, 손잡이의 실제 사용 장면을 담고 싶습니다.',timestamptz '2026-12-20 23:59:59+09','["지원 접수 12월 20일까지", "12월 23일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('home','포즈 라이트','하루를 쉬어 가는 작은 공간을 제안하는 리빙 브랜드입니다. 휴대형 램프의 크기와 배치 방법을 생활 장면에 담습니다.',timestamptz '2026-12-21 23:59:59+09','["지원 접수 12월 21일까지", "12월 24일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb),
  ('education','노트플랜','기록과 작은 실천을 돕는 문구 브랜드입니다. 성과를 약속하기보다 계획을 세우고 조정해 가는 개인의 과정을 함께 담고 싶습니다.',timestamptz '2026-12-22 23:59:59+09','["지원 접수 12월 22일까지", "12월 28일 선정 결과 안내", "선정 후 2주 동안 콘텐츠 제작과 초안 확인", "초안 확인 후 1주 안에 게시"]'::jsonb)
 ) as v(image_key,name,intro,deadline,timeline)
 where s.image_key=v.image_key;
 get diagnostics changed=row_count;
 return changed;
end;$fn$;
revoke all on function adme_ops.refresh_campaign_showcases() from public,anon,authenticated,service_role;

do $do$
declare body text:=pg_get_functiondef('adme_ops.seed_campaign_showcases()'::regprocedure);
begin
 if strpos(body,'return changed;')=0 then raise exception 'Unexpected showcase seed; review before applying';end if;
 execute replace(body,'return changed;','perform adme_ops.refresh_campaign_showcases(); return changed;');
end;$do$;
select adme_ops.refresh_campaign_showcases();

do $do$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
 status_needle text:=$q$case when c.status='published' and j.expires_at<=now() then 'closed' else c.status end as status$q$;
 until_needle text:='c.recruit_until,c.capacity,public.campaign_selected(c.id) as selected_count';
 accepting_needle text:='adme_ops.campaign_accepting_at(c,statement_timestamp()) as accepting';
begin
 if strpos(body,status_needle)=0 or strpos(body,until_needle)=0 or strpos(body,accepting_needle)=0
 then raise exception 'Unexpected board projection; review before applying';end if;
 body:=replace(body,status_needle,
  $q$case when showcase.recruit_until is not null then case when showcase.recruit_until>now() then 'published' else 'closed' end when c.status='published' and j.expires_at<=now() then 'closed' else c.status end as status$q$);
 body:=replace(body,until_needle,
  'coalesce(showcase.recruit_until,c.recruit_until) as recruit_until,c.capacity,public.campaign_selected(c.id) as selected_count');
 body:=replace(body,accepting_needle,
  'case when showcase.recruit_until is not null then showcase.recruit_until>statement_timestamp() else adme_ops.campaign_accepting_at(c,statement_timestamp()) end as accepting');
 execute body;
end;$do$;

create or replace function adme_release.internal_campaign_eligible(p_campaign uuid) returns boolean
language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and public.account_access() and exists(
  select 1 from public.campaigns c join adme_ops.job_posts j on j.campaign_id=c.id
  left join adme_ops.campaign_showcases s on s.campaign_id=c.id
  where c.id=p_campaign and c.is_demo and c.seed_id like 'public-example-%' and c.moderation_status='allowed'
   and (s.recruit_until is null or s.recruit_until>now())
 );
$fn$;

-- Conversation pass: only a brand opening a new conversation beyond the free allowance consumes one.
-- Replies, creator applications and rejected duplicate proposals never consume (same transaction).
insert into public.products(sku,name,amount,role,days,credits)
values('chat_pass','대화 이용권',29000,'brand',30,100) on conflict(sku) do nothing;

do $do$
declare body text:=pg_get_functiondef('adme_release.marketplace_order75(text)'::regprocedure);
 needle text:=$q$'search_run','job_post','job_application','creator_hot'$q$;
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected order function; review purchase gate';end if;
 execute replace(body,needle,needle||$q$,'chat_pass'$q$);
end;$do$;

create function adme_ops.charge_new_conversation() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare free_per_period constant integer:=20;
begin
 if new.kind is distinct from 'proposal' or new.brand_id is distinct from auth.uid()
   or not (adme_release.billing_enabled() or adme_release.private_test_buyer(new.brand_id)) then
  return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.brand_id::text||':conversation',0));
 if (select count(*) from public.proposals p where p.brand_id=new.brand_id and p.kind='proposal'
      and p.created_at>now()-interval '30 days') >= free_per_period then
  perform adme_ops.marketplace_credit(new.brand_id,'chat_pass',new.id::text,jsonb_build_object('id',new.id));
 end if;
 return new;
end;$fn$;
revoke all on function adme_ops.charge_new_conversation() from public,anon,authenticated,service_role;
create trigger z_charge_new_conversation before insert on public.proposals
 for each row execute function adme_ops.charge_new_conversation();

notify pgrst,'reload schema';
commit;
