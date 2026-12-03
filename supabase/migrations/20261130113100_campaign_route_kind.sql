-- R005/R012: keep legacy and marketplace detail/application contracts distinct.
begin;
do $$
declare body text:=pg_get_functiondef('adme_ops.marketplace_board(uuid)'::regprocedure);
begin
 if strpos(body,'j.expires_at,c.recruit_until')=0 then raise exception 'Unexpected marketplace projection';end if;
 execute replace(body,'j.expires_at,c.recruit_until','j.campaign_id is not null as is_marketplace,j.expires_at,c.recruit_until');
end;
$$;
notify pgrst,'reload schema';
commit;
