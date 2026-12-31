-- Lets friend snapshots include 'month' and 'fresh' (the monthly challenge). Safe to run again.
begin;
alter table public.snapshots drop constraint if exists snapshots_payload_check;
alter table public.snapshots add constraint snapshots_payload_check check (
  jsonb_typeof(payload) = 'object'
  and octet_length(payload::text) < 65536
  and payload - array['v','friendId','nickname','lastUpdated','currency','all','recent',
                      'brands','flavourCount','flavours','month','fresh'] = '{}'::jsonb
);
commit;
