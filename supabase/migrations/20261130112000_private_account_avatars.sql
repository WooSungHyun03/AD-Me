-- R007: private account avatars reuse the verified-image and deletion quarantine lifecycle.
begin;
alter table adme_upload.files drop constraint files_purpose_check;
alter table adme_upload.files add constraint files_purpose_check check(purpose in('brand_logo','message_image','profile_avatar'));
alter table adme_upload.files drop constraint files_check;
alter table adme_upload.files add constraint files_check check((purpose in('brand_logo','profile_avatar') and proposal_id is null)or(purpose='message_image' and proposal_id is not null));
create table adme_upload.account_avatars(
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 file_id uuid not null references adme_upload.files(id) on delete cascade
);
alter table adme_upload.account_avatars enable row level security;
revoke all on adme_upload.account_avatars from public,anon,authenticated,service_role;

do $$
declare body text;
begin
 body:=pg_get_functiondef('adme_upload.reserve(uuid,text,uuid,text,text,integer)'::regprocedure);
 if strpos(body, '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')')=0 then raise exception 'Unexpected reserve contract';end if;
 execute replace(body,'(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')',
 '(p_purpose=''brand_logo'' and p_proposal is null and public.my_role()=''brand'')or(p_purpose=''profile_avatar'' and p_proposal is null and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_write(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage write contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and public.account_access())');
 body:=pg_get_functiondef('adme_upload.storage_read(text)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected storage read contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
 body:=pg_get_functiondef('adme_upload.access_file(uuid)'::regprocedure);
 if strpos(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')')=0 then raise exception 'Unexpected image access contract';end if;
 execute replace(body,'(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')',
 '(f.purpose=''brand_logo'' and f.owner_id=auth.uid() and public.my_role()=''brand'')or(f.purpose=''profile_avatar'' and f.owner_id=auth.uid() and public.account_access())');
end;
$$;
create function public.my_account_avatar() returns uuid
language sql stable security definer set search_path='' as $$
 select a.file_id from adme_upload.account_avatars a join adme_upload.files f on f.id=a.file_id
 where a.owner_id=auth.uid() and public.account_access() and f.state='verified' and f.purpose='profile_avatar';
$$;
create function public.set_account_avatar(p_file uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.account_access() then raise insufficient_privilege;end if;
 perform 1 from public.profiles where id=auth.uid() for update;
 if p_file is null then delete from adme_upload.account_avatars where owner_id=auth.uid();return;end if;
 if not exists(select 1 from adme_upload.files where id=p_file and owner_id=auth.uid() and purpose='profile_avatar' and state='verified') then raise insufficient_privilege;end if;
 insert into adme_upload.account_avatars(owner_id,file_id) values(auth.uid(),p_file)
 on conflict(owner_id) do update set file_id=excluded.file_id;
end;
$$;
revoke all on function public.my_account_avatar(),public.set_account_avatar(uuid) from public,anon,authenticated,service_role;
grant execute on function public.my_account_avatar(),public.set_account_avatar(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
