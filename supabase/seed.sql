-- Optional sample data. Run AFTER the migrations. Prices/costs are examples — edit them in Admin > Costing.
insert into public.menu_items (name, description, category, price, sort_order) values
 ('Chicken Adobo','Classic Filipino dish with tender chicken.','Meals',120,1),
 ('Pork Sinigang','Sour tamarind soup with fresh vegetables.','Meals',140,2),
 ('Pancit Canton','Savory Filipino stir-fried noodles.','Pancit',110,3),
 ('Lumpiang Shanghai','Crispy golden rolls, perfect for sharing.','Snacks',95,4),
 ('Pancit Bilao','Party-size pancit for 8–10 people.','Pancit',520,5);
insert into public.ingredients (name, unit, unit_cost) values
 ('Chicken','kg',190),('Pork','kg',320),('Rice','kg',55),('Noodles','kg',140),('Cooking oil','L',110),('Soy sauce','L',60),('Vegetables','kg',90),('Lumpia wrapper','pack',45);
insert into public.recipe_lines (menu_item_id, ingredient_id, qty)
select m.id, i.id, v.q from (values
 ('Chicken Adobo','Chicken',0.25),('Chicken Adobo','Rice',0.15),('Chicken Adobo','Soy sauce',0.03),
 ('Pork Sinigang','Pork',0.25),('Pork Sinigang','Vegetables',0.15),('Pork Sinigang','Rice',0.15),
 ('Pancit Canton','Noodles',0.20),('Pancit Canton','Vegetables',0.10),('Pancit Canton','Cooking oil',0.03),
 ('Lumpiang Shanghai','Pork',0.15),('Lumpiang Shanghai','Lumpia wrapper',0.25),('Lumpiang Shanghai','Cooking oil',0.10)
) as v(item, ing, q) join public.menu_items m on m.name = v.item join public.ingredients i on i.name = v.ing;

-- Make yourself admin AFTER signing up once in the Admin app:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
