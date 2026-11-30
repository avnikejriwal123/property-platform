-- Demo photos (Pixabay) + virtual tour for 'Furnished 2BHK in Indiranagar'.
-- Replaces THIS listing's random picsum photos only. Photos are in the property-images bucket under demo/009/.
begin;
delete from public.property_images where property_id = 'b0000000-0000-4000-8000-000000000009';
insert into public.property_images (property_id, image_url, caption, sort_order) values
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/exterior.jpg', 'Photo: 652234 / Pixabay', 1),
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/living.jpg', 'Photo: ErikaWittlieb / Pixabay', 2),
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/kitchen.jpg', 'Photo: ErikaWittlieb / Pixabay', 3),
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/bedroom.jpg', 'Photo: 23555986 / Pixabay', 4),
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/bathroom.jpg', 'Photo: 23555986 / Pixabay', 5),
  ('b0000000-0000-4000-8000-000000000009', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/balcony.jpg', 'Photo: cocoparisienne / Pixabay', 6);
update public.properties set cover_image_url = 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/exterior.jpg' where id = 'b0000000-0000-4000-8000-000000000009';
delete from public.tour_scenes where property_id = 'b0000000-0000-4000-8000-000000000009';
insert into public.tour_scenes (id, property_id, room_name, image_url, is_full_360, sort_order, initial_yaw, hotspots) values
  ('689be806-213c-4e5e-ad01-9acc52e113c1', 'b0000000-0000-4000-8000-000000000009', 'Living room', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/living.jpg', false, 1, 0, '[{"target_scene_id": "9ebfcf67-7de0-40e0-a9f8-048c15ba2cce", "yaw": 28, "pitch": -2, "label": "Kitchen"}, {"target_scene_id": "0f781049-0076-4a52-8e2a-5f35db89517e", "yaw": -28, "pitch": -2, "label": "Balcony"}]'::jsonb),
  ('9ebfcf67-7de0-40e0-a9f8-048c15ba2cce', 'b0000000-0000-4000-8000-000000000009', 'Kitchen', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/kitchen.jpg', false, 2, 0, '[{"target_scene_id": "689be806-213c-4e5e-ad01-9acc52e113c1", "yaw": -28, "pitch": -2, "label": "Living room"}, {"target_scene_id": "8b271f19-6a37-4acd-acc8-823db87ff310", "yaw": 28, "pitch": -2, "label": "Bedroom"}]'::jsonb),
  ('8b271f19-6a37-4acd-acc8-823db87ff310', 'b0000000-0000-4000-8000-000000000009', 'Bedroom', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/bedroom.jpg', false, 3, 0, '[{"target_scene_id": "9ebfcf67-7de0-40e0-a9f8-048c15ba2cce", "yaw": -28, "pitch": -2, "label": "Kitchen"}, {"target_scene_id": "27463ece-6597-4590-aaff-f60cae026d18", "yaw": 28, "pitch": -2, "label": "Bathroom"}]'::jsonb),
  ('27463ece-6597-4590-aaff-f60cae026d18', 'b0000000-0000-4000-8000-000000000009', 'Bathroom', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/bathroom.jpg', false, 4, 0, '[{"target_scene_id": "8b271f19-6a37-4acd-acc8-823db87ff310", "yaw": -28, "pitch": -2, "label": "Bedroom"}]'::jsonb),
  ('0f781049-0076-4a52-8e2a-5f35db89517e', 'b0000000-0000-4000-8000-000000000009', 'Balcony', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/009/balcony.jpg', false, 5, 0, '[{"target_scene_id": "689be806-213c-4e5e-ad01-9acc52e113c1", "yaw": 28, "pitch": -2, "label": "Living room"}]'::jsonb);
commit;
