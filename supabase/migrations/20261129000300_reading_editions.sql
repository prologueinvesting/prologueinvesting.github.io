-- Keep persistent shelf keys while crediting each reading edition in the catalog.
update public.prologue_sample_titles as book
set title = edition.title
from (values
  ('night-post', 'The Moonstone'),
  ('salt-orchard', 'The Country of the Pointed Firs'),
  ('glasshouse-ledger', 'The Secret Garden')
) as edition(slug,title)
where book.slug = edition.slug;
