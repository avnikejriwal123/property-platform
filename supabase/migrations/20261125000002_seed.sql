-- =====================================================================
-- BLOCK 2: SEED DATA (all FAKE — emails use example.com, phones are made up)
-- Safe to run more than once. Every row has a fixed id.
--  * Demo LISTINGS are reset to their original values each time you run
--    this (handy before a demo). Their owner and photos are kept.
--  * Owners, visitors, visits, enquiries and favourites are only added
--    if missing, so anything you changed or linked is kept.
-- =====================================================================
begin;

-- ---------- 5 owners / landlords ----------
insert into public.owners (id, user_id, name, email, phone, about, verification_status) values
 ('a0000000-0000-4000-8000-000000000001', null, 'Priya Sharma', 'priya.sharma@example.com', '+91 90000 00001', 'Family-run rentals in Mumbai and Pune for 10 years.',  'not_started'),
 ('a0000000-0000-4000-8000-000000000002', null, 'Arjun Reddy',  'arjun.reddy@example.com',  '+91 90000 00002', 'Selling my family homes in Hyderabad and Bengaluru.', 'not_started'),
 ('a0000000-0000-4000-8000-000000000003', null, 'Meera Iyer',   'meera.iyer@example.com',   '+91 90000 00003', 'Owner of homes in Chennai and Kochi.',                'not_started'),
 ('a0000000-0000-4000-8000-000000000004', null, 'Rohan Mehta',  'rohan.mehta@example.com',  '+91 90000 00004', 'Landlord with rental flats in Bengaluru and Noida.',  'not_started'),
 ('a0000000-0000-4000-8000-000000000005', null, 'Ananya Das',   'ananya.das@example.com',   '+91 90000 00005', 'Plots and homes in Kolkata, Jaipur and Goa.',         'not_started')
on conflict (id) do update set about = excluded.about;

-- ---------- 3 buyers / renters ----------
insert into public.visitors (id, user_id, name, email, phone, city) values
 ('c0000000-0000-4000-8000-000000000001', null, 'Kabir Singh', 'kabir.singh@example.com', '+91 90000 10001', 'Delhi'),
 ('c0000000-0000-4000-8000-000000000002', null, 'Sneha Patil', 'sneha.patil@example.com', '+91 90000 10002', 'Pune'),
 ('c0000000-0000-4000-8000-000000000003', null, 'Farhan Khan', 'farhan.khan@example.com', '+91 90000 10003', 'Bengaluru')
on conflict (id) do nothing;

-- ---------- 17 published residential listings ----------
-- price is INR. For listing_type = 'rent' it is the MONTHLY rent.
-- Listings 09, 16 and 17 are for the PRD demo search:
-- "2 BHK, max ₹50,000, furnished, Indiranagar" -> 09 matches, 17 is just over budget.
insert into public.properties
 (id, owner_id, title, description, property_type, listing_type, price, bedrooms, bathrooms, area_sqft,
  city, locality, address, amenities, status, cover_image_url,
  furnishing, floor_number, total_floors, parking_spots, property_age_years, available_from,
  security_deposit, maintenance_monthly, floor_plan_url, video_url, virtual_tour_url)
values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',
  'Sea-facing 2BHK in Bandra West','Bright apartment with a balcony facing the sea, 5 min walk to Carter Road.',
  'apartment','rent',85000,2,2,950,'Mumbai','Bandra West','14 Carter Road, Bandra West, Mumbai 400050',
  array['lift','power backup','security','balcony'],'published','https://picsum.photos/seed/prop01-1/1200/800',
  'semi_furnished',7,12,1,8,'2026-12-15',255000,4500,'https://placehold.co/1000x700/png?text=Floor+plan+-+2BHK',null,null),
 ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001',
  '3BHK near Hinjewadi IT Park','Gated society with pool and gym, ideal for IT professionals.',
  'apartment','sale',9500000,3,3,1450,'Pune','Hinjewadi','Phase 2, Hinjewadi, Pune 411057',
  array['swimming pool','gym','parking','clubhouse','lift'],'published','https://picsum.photos/seed/prop02-1/1200/800',
  'unfurnished',11,18,1,2,'2026-12-01',null,3200,'https://placehold.co/1000x700/png?text=Floor+plan+-+3BHK',null,null),
 ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001',
  'Compact 1BHK in Andheri East','Close to metro station, fully furnished, ready to move in.',
  'apartment','rent',32000,1,1,520,'Mumbai','Andheri East','Marol, Andheri East, Mumbai 400059',
  array['lift','security'],'published','https://picsum.photos/seed/prop03-1/1200/800',
  'fully_furnished',3,7,0,12,'2026-12-01',96000,2000,null,null,null),
 ('b0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000002',
  '4BHK villa in Jubilee Hills','Private garden, home theatre and a rooftop terrace.',
  'villa','sale',65000000,4,5,5200,'Hyderabad','Jubilee Hills','Road No. 36, Jubilee Hills, Hyderabad 500033',
  array['private garden','parking','power backup','security'],'published','https://picsum.photos/seed/prop04-1/1200/800',
  'semi_furnished',null,3,3,5,'2026-12-01',null,null,'https://placehold.co/1000x700/png?text=Floor+plan+-+Villa',null,null),
 ('b0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000002',
  '3BHK villa in Whitefield gated community','Modern villa with a clubhouse and a kids play area.',
  'villa','rent',120000,3,4,3100,'Bengaluru','Whitefield','Varthur Road, Whitefield, Bengaluru 560066',
  array['clubhouse','play area','security','parking','power backup'],'published','https://picsum.photos/seed/prop05-1/1200/800',
  'semi_furnished',null,2,2,4,'2027-01-01',600000,6000,null,null,null),
 ('b0000000-0000-4000-8000-000000000006','a0000000-0000-4000-8000-000000000002',
  '2BHK near Koramangala 5th Block','Walk to cafes and startups, semi-furnished.',
  'apartment','sale',14500000,2,2,1100,'Bengaluru','Koramangala','5th Block, Koramangala, Bengaluru 560095',
  array['lift','parking','power backup'],'published','https://picsum.photos/seed/prop06-1/1200/800',
  'semi_furnished',4,6,1,9,'2026-12-01',null,3000,'https://placehold.co/1000x700/png?text=Floor+plan+-+2BHK',null,null),
 ('b0000000-0000-4000-8000-000000000007','a0000000-0000-4000-8000-000000000003',
  '3BHK apartment in Adyar','Quiet street, close to the beach and good schools.',
  'apartment','sale',18500000,3,3,1600,'Chennai','Adyar','Gandhi Nagar, Adyar, Chennai 600020',
  array['lift','security','parking'],'published','https://picsum.photos/seed/prop07-1/1200/800',
  'unfurnished',2,5,1,15,'2026-12-01',null,2500,null,null,null),
 ('b0000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000003',
  'Backwater-view villa in Kakkanad','Kerala-style villa with a courtyard and a backwater view.',
  'villa','sale',23000000,4,4,3400,'Kochi','Kakkanad','Infopark Road, Kakkanad, Kochi 682030',
  array['courtyard','garden','parking'],'published','https://picsum.photos/seed/prop08-1/1200/800',
  'unfurnished',null,2,2,6,'2026-12-01',null,null,null,null,null),
 ('b0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000004',
  'Furnished 2BHK in Indiranagar','Fully furnished flat off 100 Feet Road, 5 min walk to the metro.',
  'apartment','rent',45000,2,2,1050,'Bengaluru','Indiranagar','HAL 2nd Stage, Indiranagar, Bengaluru 560038',
  array['lift','power backup','security','parking','balcony'],'published','https://picsum.photos/seed/prop09-1/1200/800',
  'fully_furnished',3,4,1,7,'2026-12-10',135000,3000,'https://placehold.co/1000x700/png?text=Floor+plan+-+2BHK',null,null),
 ('b0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000004',
  '3BHK independent house in Indiranagar','Independent house with a terrace and a small garden.',
  'independent_house','sale',42000000,3,3,2400,'Bengaluru','Indiranagar','12th Main, Indiranagar, Bengaluru 560008',
  array['terrace','garden','parking'],'published','https://picsum.photos/seed/prop10-1/1200/800',
  'semi_furnished',null,2,2,18,'2026-12-01',null,null,'https://placehold.co/1000x700/png?text=Floor+plan+-+House',null,null),
 ('b0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000004',
  'Furnished 1BHK in Koramangala','Cosy 1BHK for working professionals, close to Forum Mall.',
  'apartment','rent',28000,1,1,600,'Bengaluru','Koramangala','6th Block, Koramangala, Bengaluru 560095',
  array['lift','security','power backup'],'published','https://picsum.photos/seed/prop11-1/1200/800',
  'fully_furnished',2,4,0,10,'2026-12-05',84000,1500,null,null,null),
 ('b0000000-0000-4000-8000-000000000012','a0000000-0000-4000-8000-000000000004',
  '2BHK in Noida Sector 62','Family-friendly society near schools and the metro.',
  'apartment','rent',22000,2,2,1050,'Noida','Sector 62','Sector 62, Noida 201309',
  array['lift','parking','security'],'published','https://picsum.photos/seed/prop12-1/1200/800',
  'unfurnished',9,14,1,6,'2026-12-01',44000,2200,null,null,null),
 ('b0000000-0000-4000-8000-000000000013','a0000000-0000-4000-8000-000000000005',
  'Residential plot in New Town','East-facing plot, approved layout, near the eco park.',
  'plot','sale',6500000,null,null,2400,'Kolkata','New Town','Action Area II, New Town, Kolkata 700161',
  array['gated layout','water connection'],'published','https://picsum.photos/seed/prop13-1/1200/800',
  null,null,null,null,null,'2026-12-01',null,null,null,null,null),
 ('b0000000-0000-4000-8000-000000000014','a0000000-0000-4000-8000-000000000005',
  'Corner plot on Ajmer Road','Corner plot with wide road access, good for a home.',
  'plot','sale',4200000,null,null,3000,'Jaipur','Ajmer Road','Near Bhankrota, Ajmer Road, Jaipur 302026',
  array['corner plot','road access'],'published','https://picsum.photos/seed/prop14-1/1200/800',
  null,null,null,null,null,'2026-12-01',null,null,null,null,null),
 ('b0000000-0000-4000-8000-000000000015','a0000000-0000-4000-8000-000000000005',
  'Portuguese-style villa in Assagao','Heritage-style villa with a pool, 10 min from Anjuna beach.',
  'villa','rent',180000,3,3,2800,'Goa','Assagao','Assagao, Bardez, North Goa 403507',
  array['swimming pool','garden','parking'],'published','https://picsum.photos/seed/prop15-1/1200/800',
  'fully_furnished',null,2,2,30,'2027-01-01',540000,null,null,null,null),
 ('b0000000-0000-4000-8000-000000000016','a0000000-0000-4000-8000-000000000004',
  '2BHK in HSR Layout Sector 2','Semi-furnished flat near the BDA complex and parks.',
  'apartment','rent',38000,2,2,1100,'Bengaluru','HSR Layout','Sector 2, HSR Layout, Bengaluru 560102',
  array['lift','parking','security'],'published','https://picsum.photos/seed/prop16-1/1200/800',
  'semi_furnished',1,4,1,5,'2026-12-01',114000,2500,null,null,null),
 ('b0000000-0000-4000-8000-000000000017','a0000000-0000-4000-8000-000000000004',
  'Spacious 2BHK in Indiranagar','Large furnished 2BHK on a quiet street near CMH Road.',
  'apartment','rent',52000,2,2,1250,'Bengaluru','Indiranagar','Defence Colony, Indiranagar, Bengaluru 560038',
  array['lift','power backup','security','parking','gym'],'published','https://picsum.photos/seed/prop17-1/1200/800',
  'fully_furnished',5,8,1,3,'2027-01-01',156000,3500,null,null,null)
on conflict (id) do update set
  title = excluded.title, description = excluded.description,
  property_type = excluded.property_type, listing_type = excluded.listing_type,
  price = excluded.price, bedrooms = excluded.bedrooms, bathrooms = excluded.bathrooms,
  area_sqft = excluded.area_sqft, city = excluded.city, locality = excluded.locality,
  address = excluded.address, amenities = excluded.amenities, status = excluded.status,
  cover_image_url = excluded.cover_image_url, furnishing = excluded.furnishing,
  floor_number = excluded.floor_number, total_floors = excluded.total_floors,
  parking_spots = excluded.parking_spots, property_age_years = excluded.property_age_years,
  available_from = excluded.available_from, security_deposit = excluded.security_deposit,
  maintenance_monthly = excluded.maintenance_monthly, floor_plan_url = excluded.floor_plan_url,
  video_url = excluded.video_url, virtual_tour_url = excluded.virtual_tour_url;

-- ---------- 3 photos per listing (made in one go) ----------
insert into public.property_images (property_id, image_url, caption, sort_order)
select p.id,
       'https://picsum.photos/seed/prop' || right(p.id::text, 2) || '-' || n || '/1200/800',
       (array['Front view', 'Inside view', 'Neighbourhood'])[n],
       n
from public.properties p
cross join generate_series(1, 3) as n
where p.id::text like 'b0000000-0000-4000-8000-0000000000%'   -- only our seed listings
on conflict (property_id, sort_order) do nothing;

-- ---------- visits (one of each status) ----------
-- Times are on the hour or half hour, between 9:00 and 19:30 India time.
insert into public.tour_bookings (id, property_id, visitor_id, requested_time, status, seller_note) values
 ('d0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002','2026-12-05 11:00+05:30','requested',  null),
 ('d0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000003','2026-12-07 16:30+05:30','confirmed',  null),
 ('d0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000010','c0000000-0000-4000-8000-000000000001','2026-11-20 12:00+05:30','completed',  null),
 ('d0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000015','c0000000-0000-4000-8000-000000000001','2026-12-12 10:00+05:30','cancelled',  null),
 ('d0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000003','2026-12-09 18:00+05:30','requested',  null),
 ('d0000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-000000000003','2026-12-11 17:30+05:30','rescheduled','I am travelling that morning, can we do the evening instead?'),
 ('d0000000-0000-4000-8000-000000000007','b0000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000001','2026-12-06 09:30+05:30','declined',   'Sorry, this flat has just been let out.')
on conflict (id) do nothing;

-- ---------- enquiries ----------
insert into public.inquiries (id, property_id, visitor_id, message) values
 ('e0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000002','Is the price negotiable? Also, is a home loan available?'),
 ('e0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000003','Is covered parking included with the flat?'),
 ('e0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000001','Are pets allowed in the society?'),
 ('e0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000013','c0000000-0000-4000-8000-000000000001','Can you share the layout approval papers?'),
 ('e0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-000000000003','Is the deposit negotiable, and are bachelors allowed?')
on conflict (id) do nothing;

-- ---------- favourites ----------
insert into public.saved_properties (visitor_id, property_id) values
 ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000010'),
 ('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000015'),
 ('c0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002'),
 ('c0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000009'),
 ('c0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000017')
on conflict (visitor_id, property_id) do nothing;

commit;
