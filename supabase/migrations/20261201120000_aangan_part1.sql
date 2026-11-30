-- Aangan Part 1:
--  1. featured_rank column on properties (+ in the properties_feed view). Showcase listings get ranks 1-8.
--  2. Deletes the 66 old unpublished (draft) sample listings (their photos, saved/enquiry/visit rows go with them).
--  3. Adds 12 filler listings (published, one photo each, from property-images/demo/fillers/).
begin;

alter table public.properties add column if not exists featured_rank smallint;

drop view if exists public.properties_feed;
create view public.properties_feed
with (security_invoker = false)
as
select
  p.id, p.title, p.description, p.property_type, p.category, p.listing_type, p.price, p.sale_price,
  p.bedrooms, p.bathrooms, p.area_sqft, p.carpet_area_sqft, p.city, p.locality, p.address, p.lat, p.lng,
  p.amenities, p.highlights, p.nearby, p.cover_image_url, p.floor_plan_url, p.floor_plan,
  p.floor_plan_description, p.video_url,
  p.furnishing, p.floor_number, p.total_floors, p.parking_spots,
  p.property_age_years, p.available_from, p.security_deposit, p.maintenance_monthly,
  p.verification_status, p.view_count,
  p.created_at, p.updated_at,
  p.owner_id,
  o.name as owner_name,
  exists (select 1 from public.tour_scenes s where s.property_id = p.id) as has_tour,
  p.is_demo,
  p.featured_rank
from public.properties p
join public.owners o on o.id = p.owner_id
where p.status = 'published';

revoke all on public.properties_feed from anon, authenticated;
grant select on public.properties_feed to anon, authenticated;

-- Showcase order: Indiranagar 2BHK first, then Whitefield, Jayanagar, HSR, Worli, Bandra, Chhatarpur, Hauz Khas.
update public.properties set featured_rank = v.r from (values
  ('b0000000-0000-4000-8000-000000000009'::uuid, 1), ('b0000000-0000-4000-8000-000000000201'::uuid, 2),
  ('b0000000-0000-4000-8000-000000000202'::uuid, 3), ('b0000000-0000-4000-8000-000000000203'::uuid, 4),
  ('b0000000-0000-4000-8000-000000000204'::uuid, 5), ('b0000000-0000-4000-8000-000000000205'::uuid, 6),
  ('b0000000-0000-4000-8000-000000000206'::uuid, 7), ('b0000000-0000-4000-8000-000000000207'::uuid, 8)
) as v(id, r) where properties.id = v.id;

-- Remove the old unpublished sample listings (child rows are removed automatically).
delete from public.properties where status = 'draft' and is_demo = true;

-- 12 filler listings
insert into public.properties (id, owner_id, title, description, property_type, listing_type, price, bedrooms, bathrooms, area_sqft, city, locality, furnishing, status, cover_image_url, is_demo) values
  ('b0000000-0000-4000-8000-000000000301', 'a0000000-0000-4000-8000-000000000001', '2BHK Apartment in Electronic City', 'A bright two-bedroom apartment in Electronic City, close to the tech parks. Semi-furnished, with two bathrooms and about 1,000 sq ft of easy-to-live-in space.', 'apartment', 'rent', 22000, 2, 2, 1000, 'Bengaluru', 'Electronic City', 'semi_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f01.jpg', true),
  ('b0000000-0000-4000-8000-000000000302', 'a0000000-0000-4000-8000-000000000002', '3BHK Apartment in Hebbal', 'A spacious three-bedroom apartment in Hebbal with three bathrooms and about 1,550 sq ft. It is unfurnished, so you can set it up the way you like.', 'apartment', 'sale', 16000000, 3, 3, 1550, 'Bengaluru', 'Hebbal', 'unfurnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f02.jpg', true),
  ('b0000000-0000-4000-8000-000000000303', 'a0000000-0000-4000-8000-000000000003', '4BHK Villa on Sarjapur Road', 'A four-bedroom villa on Sarjapur Road with four bathrooms and about 3,000 sq ft of living space. It is semi-furnished and has room for a large family.', 'villa', 'sale', 31000000, 4, 4, 3000, 'Bengaluru', 'Sarjapur Road', 'semi_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f03.jpg', true),
  ('b0000000-0000-4000-8000-000000000304', 'a0000000-0000-4000-8000-000000000004', '2BHK Lake-View Apartment in Powai', 'A two-bedroom apartment in Powai with a view of the lake. Fully furnished, with two bathrooms and about 900 sq ft, ready to move into.', 'apartment', 'rent', 70000, 2, 2, 900, 'Mumbai', 'Powai', 'fully_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f04.jpg', true),
  ('b0000000-0000-4000-8000-000000000305', 'a0000000-0000-4000-8000-000000000005', '3BHK Apartment in Thane West', 'A three-bedroom apartment in Thane West with three bathrooms and about 1,250 sq ft. It is unfurnished and suits a family that wants to make it their own.', 'apartment', 'sale', 19000000, 3, 3, 1250, 'Mumbai', 'Thane West', 'unfurnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f05.jpg', true),
  ('b0000000-0000-4000-8000-000000000306', 'a0000000-0000-4000-8000-000000000001', '1BHK Apartment in Juhu', 'A compact one-bedroom apartment in Juhu, fully furnished and ready to move into. It has one bathroom and about 550 sq ft, ideal for one or two people.', 'apartment', 'rent', 55000, 1, 1, 550, 'Mumbai', 'Juhu', 'fully_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f06.jpg', true),
  ('b0000000-0000-4000-8000-000000000307', 'a0000000-0000-4000-8000-000000000002', '3BHK Apartment in Vasant Kunj', 'A three-bedroom apartment in Vasant Kunj with three bathrooms and about 1,800 sq ft of space. It is semi-furnished, with a calm, family-friendly layout.', 'apartment', 'sale', 34000000, 3, 3, 1800, 'Delhi', 'Vasant Kunj', 'semi_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f07.jpg', true),
  ('b0000000-0000-4000-8000-000000000308', 'a0000000-0000-4000-8000-000000000003', '2BHK Apartment in Dwarka', 'A two-bedroom apartment in Dwarka with two bathrooms and about 1,050 sq ft. It is semi-furnished, so you only need to bring the essentials.', 'apartment', 'rent', 28000, 2, 2, 1050, 'Delhi', 'Dwarka', 'semi_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f08.jpg', true),
  ('b0000000-0000-4000-8000-000000000309', 'a0000000-0000-4000-8000-000000000004', '4BHK Apartment on Golf Course Road', 'A four-bedroom apartment on Golf Course Road with five bathrooms and about 3,600 sq ft. It comes fully furnished and is ready for you to move in.', 'apartment', 'sale', 75000000, 4, 5, 3600, 'Gurugram', 'Golf Course Road', 'fully_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f09.jpg', true),
  ('b0000000-0000-4000-8000-000000000310', 'a0000000-0000-4000-8000-000000000005', '2BHK Apartment in Baner', 'A two-bedroom apartment in Baner with two bathrooms and about 1,000 sq ft. It is semi-furnished and well placed for the area''s offices and cafes.', 'apartment', 'rent', 32000, 2, 2, 1000, 'Pune', 'Baner', 'semi_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f10.jpg', true),
  ('b0000000-0000-4000-8000-000000000311', 'a0000000-0000-4000-8000-000000000001', '3BHK Independent House in Anna Nagar', 'A three-bedroom independent house in Anna Nagar with three bathrooms and about 2,200 sq ft. It is unfurnished and set in a quiet, established neighbourhood.', 'independent_house', 'sale', 28000000, 3, 3, 2200, 'Chennai', 'Anna Nagar', 'unfurnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f11.jpg', true),
  ('b0000000-0000-4000-8000-000000000312', 'a0000000-0000-4000-8000-000000000002', '2BHK Villa with Pool in Candolim', 'A two-bedroom villa with a pool in Candolim, fully furnished and ready for a relaxed stay. It has two bathrooms and about 1,600 sq ft.', 'villa', 'rent', 85000, 2, 2, 1600, 'Goa', 'Candolim', 'fully_furnished', 'published', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f12.jpg', true);
insert into public.property_images (property_id, image_url, caption, sort_order) values
  ('b0000000-0000-4000-8000-000000000301', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f01.jpg', '2BHK Apartment in Electronic City', 1),
  ('b0000000-0000-4000-8000-000000000302', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f02.jpg', '3BHK Apartment in Hebbal', 1),
  ('b0000000-0000-4000-8000-000000000303', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f03.jpg', '4BHK Villa on Sarjapur Road', 1),
  ('b0000000-0000-4000-8000-000000000304', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f04.jpg', '2BHK Lake-View Apartment in Powai', 1),
  ('b0000000-0000-4000-8000-000000000305', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f05.jpg', '3BHK Apartment in Thane West', 1),
  ('b0000000-0000-4000-8000-000000000306', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f06.jpg', '1BHK Apartment in Juhu', 1),
  ('b0000000-0000-4000-8000-000000000307', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f07.jpg', '3BHK Apartment in Vasant Kunj', 1),
  ('b0000000-0000-4000-8000-000000000308', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f08.jpg', '2BHK Apartment in Dwarka', 1),
  ('b0000000-0000-4000-8000-000000000309', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f09.jpg', '4BHK Apartment on Golf Course Road', 1),
  ('b0000000-0000-4000-8000-000000000310', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f10.jpg', '2BHK Apartment in Baner', 1),
  ('b0000000-0000-4000-8000-000000000311', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f11.jpg', '3BHK Independent House in Anna Nagar', 1),
  ('b0000000-0000-4000-8000-000000000312', 'https://aewewkznoxymighrhbrb.supabase.co/storage/v1/object/public/property-images/demo/fillers/f12.jpg', '2BHK Villa with Pool in Candolim', 1);

commit;
