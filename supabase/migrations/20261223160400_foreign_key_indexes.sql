-- Cover the composite tenant foreign keys so parent deletes/updates and joins use an index.
-- Foreign keys to auth.users (created_by, issued_by, ...) are left unindexed on purpose:
-- users are rarely deleted and those columns are never filtered on.

drop index if exists public.order_items_order_idx;
drop index if exists public.order_items_menu_item_idx;
drop index if exists public.orders_table_idx;
drop index if exists public.orders_customer_idx;
drop index if exists public.payments_invoice_idx;
drop index if exists public.stock_movements_item_idx;

create index menu_items_category_fk_idx on public.menu_items (category_id, restaurant_id);
create index order_items_order_fk_idx on public.order_items (order_id, restaurant_id);
create index order_items_menu_item_fk_idx on public.order_items (menu_item_id, restaurant_id);
create index orders_table_fk_idx on public.orders (table_id, restaurant_id);
create index orders_customer_fk_idx on public.orders (customer_id, restaurant_id);
create index invoices_order_fk_idx on public.invoices (order_id, restaurant_id);
create index payments_invoice_fk_idx on public.payments (invoice_id, restaurant_id);
create index stock_movements_item_fk_idx on public.stock_movements (inventory_item_id, restaurant_id, created_at desc);
create index stock_movements_restaurant_created_idx on public.stock_movements (restaurant_id, created_at desc);
