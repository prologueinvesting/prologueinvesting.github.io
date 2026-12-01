-- Keep the first reading list’s shelf keys as anonymous archive entries on fresh installs.
update public.prologue_sample_titles set title = 'Archived work'
where slug in ('night-post','salt-orchard','glasshouse-ledger');
