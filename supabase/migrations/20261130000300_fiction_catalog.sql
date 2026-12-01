-- Only the two stories written for the site belong in its built-in catalog.
-- Author-published campaigns and readers' private bookmarks live in separate tables.
update public.prologue_sample_titles
set listed = false
where listed and slug not in ('the-half-past-ferry', 'a-lemon-tree-for-ruth');
