-- R006 forward fix: the shared contact guard returns a nullable reason, not boolean.
begin;
do $$
declare body text:=pg_get_functiondef('public.creator_collaboration_capabilities(text[])'::regprocedure);
 needle text:='not public.contact_denied(auth.uid(),c.owner_id)';
begin
 if strpos(body,needle)=0 then raise exception 'Unexpected capability contact contract';end if;
 execute replace(body,needle,'public.contact_denied(auth.uid(),c.owner_id) is null');
end;$$;
notify pgrst,'reload schema';
commit;
