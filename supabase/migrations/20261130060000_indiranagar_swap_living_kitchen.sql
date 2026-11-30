-- Indiranagar demo: swap the living room and kitchen photos (brighter, in colour). Changes 2 photos; deletes nothing.
begin;
update public.property_images
set image_url = 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/living2.jpg',
    caption = 'Photo: ClickerHappy / Pixabay'
where property_id = 'b0000000-0000-4000-8000-000000000009' and image_url like '%/demo/009/living.jpg';
update public.property_images
set image_url = 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/kitchen2.jpg',
    caption = 'Photo: 23555986 / Pixabay'
where property_id = 'b0000000-0000-4000-8000-000000000009' and image_url like '%/demo/009/kitchen.jpg';
update public.tour_scenes
set image_url = 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/living2.jpg'
where property_id = 'b0000000-0000-4000-8000-000000000009' and image_url like '%/demo/009/living.jpg';
update public.tour_scenes
set image_url = 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/kitchen2.jpg'
where property_id = 'b0000000-0000-4000-8000-000000000009' and image_url like '%/demo/009/kitchen.jpg';
commit;
