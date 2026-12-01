-- Sizes (Small / Medium / Large bilao...), packages (bundles / promos) and build-number updates.
-- A size is just a menu_items row that shares group_name with its siblings, so ordering, pricing and costing work unchanged.
-- A package is a menu_items row whose `bundle` lists its parts; its recipe lines are generated from the parts so cost works too.
alter table public.menu_items
  add column if not exists group_name text,      -- "Pancit Bilao"   (same for Small / Medium / Large)
  add column if not exists size_label text,      -- "Small"
  add column if not exists portion    text,      -- "Good for 8-10 pax" (free text the owner sets)
  add column if not exists bundle     jsonb;     -- [{ "id": "<menu item uuid>", "qty": 2 }]

-- updates can be released by BUILD number too, so the version does not have to change every time
alter table public.app_releases add column if not exists latest_build int;

notify pgrst, 'reload schema';
