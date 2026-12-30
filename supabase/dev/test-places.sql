-- DEV ONLY. Extra places for testing search and filters. Run dev/mark-as-dev.sql once first.
-- Research checked: 28 December 2026. This is a TEST seed, not a guarantee of live operations.
-- Source links are stored in website where available. Reconfirm prices, hours and availability before production use.

BEGIN;

do $$ begin
  if to_regnamespace('this_is_dev') is null then
    raise exception 'Stopped: this project is not marked as dev. Nothing was changed.';
  end if;
end $$;

INSERT INTO public.categories(name) VALUES
  ('Outdoors'), ('Culture'), ('Entertainment'), ('Sports & activities'),
  ('Shopping & leisure'), ('Hidden gems')
ON CONFLICT DO NOTHING;

INSERT INTO public.neighborhoods(name) VALUES
  ('Aïn Diab'), ('Anfa'), ('City center'), ('Habous'), ('Bouskoura'),
  ('Sidi Belyout'), ('Palmier'), ('Maârif'), ('Almaz'), ('Californie'),
  ('Dar Bouazza'), ('Mers Sultan'), ('Aïn Chock'), ('Bourgogne'), ('Oasis'), ('Racine')
ON CONFLICT DO NOTHING;

INSERT INTO public.places
(slug,name,category,neighborhood,description,price,image,address,hours,transport,parking,tips,activities,outdoor,kid_friendly,audience,website,verified_at,published)
VALUES
-- OUTDOORS / FREE PUBLIC SPACES
('arab-league-park-walk','Walk through Arab League Park','Outdoors','City center',
 'Explore one of central Casablanca’s major green spaces, with palm-lined paths, lawns, gardens and places to relax. Suitable for a walk, light jogging or a family break.',
 0,'','Boulevard Moulay Youssef, Casablanca',
 'Published hours vary; check local notices before visiting.',
 'Central Casablanca; check the nearest tram/bus stop for your starting point.',
 'Street parking availability is not confirmed.',
 'Public park. Free entry is reported by city tourism sources. Check current access and maintenance conditions.',
 'Walking, jogging, photography, relaxing, family outing',true,true,ARRAY['Solo','Couple','Friends','Family'],
 'https://visitcasablanca.ma/en/pois/',NULL,true),

('bouskoura-forest-outing','Explore Bouskoura Forest','Outdoors','Bouskoura',
 'A large peri-urban forest south of Casablanca, suitable for a nature break, walking and outdoor time away from dense city streets.',
 NULL,'','Forêt de Bouskoura, Bouskoura, Casablanca-Settat, Morocco',
 'Check access conditions and local notices before travelling.',
 'Car or taxi is generally the practical way to reach forest access points; confirm your chosen entrance.',
 'Parking conditions depend on the entrance.',
 'Choose a recognised entrance, bring water and avoid leaving valuables in the car. Activities and facilities vary by access point.',
 'Walking, nature, picnic, outdoor photography',true,true,ARRAY['Solo','Couple','Friends','Family'],
 'https://wecasablanca.com/en/discover/visit-casablanca',NULL,true),

('ain-diab-beach-day','Spend time at Aïn Diab Beach','Outdoors','Aïn Diab',
 'Casablanca’s well-known Atlantic beach area for seaside walks, beach time and relaxing by the ocean.',
 0,'','Plage Aïn Diab, Boulevard de la Corniche, Casablanca',
 'Public beach access; swimming conditions and facilities vary by season.',
 'Corniche area; tram, bus, taxi and walking options depend on the access point.',
 'Busy periods can make parking difficult; confirm local restrictions.',
 'Check sea conditions and lifeguard flags. Do not assume every beach service is included or free.',
 'Beach, swimming where permitted, walking, sunset, jogging',true,true,ARRAY['Solo','Couple','Friends','Family'],
 'https://wecasablanca.com/en/discover/visit-casablanca',NULL,true),

('corniche-seafront-walk','Walk the Casablanca Corniche','Outdoors','Aïn Diab',
 'Follow Casablanca’s Atlantic waterfront promenade, with ocean views and access to cafés, beaches, sports centres and leisure destinations.',
 0,'','Boulevard de la Corniche, Casablanca, Morocco',
 'Public promenade; individual businesses have their own schedules.',
 'Tram and bus access varies along the route; taxis are widely used.',
 'Parking can be busy near popular venues, especially evenings and weekends.',
 'Good for a morning walk or sunset. The promenade is public; nearby attractions may charge separately.',
 'Walking, jogging, cycling, photography, seaside outing',true,true,ARRAY['Solo','Couple','Friends','Family'],
 'https://wecasablanca.com/en/discover/visit-casablanca',NULL,true),

-- ENTERTAINMENT / FAMILY / GAMES
('parc-sindibad-family-day','Spend a day at Parc Sindibad','Entertainment','Aïn Diab',
 'Family amusement park combining rides, a zoo, restaurants and seasonal entertainment. Check the official site for current attractions and ticket options.',
 NULL,'','Boulevard de l’Océan Atlantique, Casablanca, Morocco',
 'Schedules vary by day and season; check the official website.',
 'Aïn Diab / Corniche; taxi and local public transport options.',
 'Check current parking arrangements with the park.',
 'Ticket and attraction packages may differ. Confirm current prices, opening days and ride availability before travelling.',
 'Amusement rides, zoo visit, family entertainment, restaurants',true,true,ARRAY['Couple','Friends','Family'],
 'https://www.parcsindibad.ma/',NULL,true),

('sindibad-karting-race','Try karting at Sindibad','Sports & activities','Aïn Diab',
 'Outdoor go-karting venue located within the Parc Sindibad leisure area. A fun option for friends and group outings.',
 NULL,'','Parc Sindibad, Boulevard de l’Océan Atlantique, Casablanca, Morocco',
 'Hours and session availability can change; check before visiting.',
 'Aïn Diab / Corniche; taxi and local public transport options.',
 'Use the park’s current parking information.',
 'Price not confirmed in this seed. Check age, height and passenger-kart rules with the operator.',
 'Go-karting, racing, group activity',true,false,ARRAY['Couple','Friends'],
 'https://visitcasablanca.ma/en/ou-aller/casablanca/',NULL,true),

('adventureland-morocco-mall','Play at Adventureland Morocco Mall','Entertainment','Aïn Diab',
 'Indoor family entertainment centre at Morocco Mall with arcade and simulation games, rides, play areas and an ice rink.',
 NULL,'','Morocco Mall, Boulevard de la Corniche, Aïn Diab, Casablanca, Morocco',
 'Check the mall and attraction schedules; individual activities may have separate hours.',
 'Morocco Mall / Corniche; taxi and public transport options.',
 'Mall parking is available; fees and conditions should be checked with the mall.',
 'Attractions may be priced separately or sold in packages. Confirm current prices and age/height restrictions.',
 'Arcade games, indoor rides, ice skating, family entertainment',false,true,ARRAY['Couple','Friends','Family'],
 'https://www.adventurelandmaroc.com/en/rides-attractions',NULL,true),

('kojump-aeria-trampoline','Jump at KOJUMP Aeria Mall','Sports & activities','Aïn Diab',
 'Indoor recreation park at Aeria Mall featuring trampolines, a children’s play area, interactive climbing and other active games.',
 NULL,'','Aeria Mall, H87P+2R6, Casablanca 20250, Morocco',
 'Official site publishes daily schedules; check the current schedule before visiting.',
 'Aeria Mall, Casablanca; check local public transport and taxi routes.',
 'Mall parking; confirm fees and availability.',
 'Official site lists different activities and age suitability. Check socks, age, height and safety requirements before booking.',
 'Trampoline park, indoor playground, interactive climbing, laser game',false,true,ARRAY['Friends','Family'],
 'https://kojump.ma/fr/parcs/kojump-casablanca/',NULL,true),

('dream-world-maarif-games','Play games at Dream World','Entertainment','Maârif',
 'Indoor family entertainment centre on Boulevard Brahim Roudani with arcade-style games, virtual-reality experiences and activities for children.',
 NULL,'','285 Boulevard Brahim Roudani, Casablanca 20250, Morocco',
 'Published listings show afternoon/evening hours; confirm directly before visiting.',
 'Maârif; taxi and city bus options.',
 'Street parking availability is not confirmed.',
 'Price not confirmed in this seed. Ask the venue about game credits, packages and birthday offers.',
 'Arcade games, virtual reality, family games, birthdays',false,true,ARRAY['Couple','Friends','Family'],
 '',NULL,true),

('waw-sela-park-games','Discover WAW at Sela Park','Entertainment','Almaz',
 'Indoor family entertainment centre at Sela Park, reported to include arcade games, bowling, virtual reality, karaoke and children’s play zones.',
 NULL,'','Sela Park, Almaz district, Casablanca, Morocco',
 'Check the venue’s current schedule before visiting.',
 'Almaz district; car or taxi may be more convenient depending on your starting point.',
 'Check Sela Park parking conditions.',
 'Activity mix and prices can change. Confirm which activities are operating and current packages.',
 'Bowling, arcade, virtual reality, karaoke, kids play areas',false,true,ARRAY['Couple','Friends','Family'],
 '',NULL,true),

('yasmine-fun-park-kids','Take children to Yasmine Fun Park','Entertainment','City center',
 'Indoor children’s play venue at Tachfine Center with games, play structures and activities for younger visitors.',
 NULL,'','Tachfine Center, Boulevard Ibn Tachfine, Casablanca 20250, Morocco',
 'Check the venue’s current schedule before visiting.',
 'Tachfine Center; confirm local bus and taxi routes.',
 'Mall parking conditions and fees should be checked.',
 'Designed mainly for children. Confirm age limits, supervision rules and activity prices.',
 'Indoor playground, children’s games, family outing',false,true,ARRAY['Family'],
 'https://wecasablanca.ma/en/city-guide/for-kids',NULL,true),

('hello-park-marina','Play at Hello Park Marina','Entertainment','Sidi Belyout',
 'Indoor family play venue at Marina Shopping with soft-play activities and arcade-style entertainment for children.',
 NULL,'','Marina Shopping, Casablanca, Morocco',
 'Check current mall and venue hours before visiting.',
 'Marina / city centre; tram, bus and taxi access varies by route.',
 'Use Marina Shopping parking information.',
 'Price not confirmed in this seed. Confirm available play zones, age limits and birthday packages.',
 'Indoor playground, soft play, slides, arcade games',false,true,ARRAY['Family'],
 'https://wecasablanca.com/en/node/12',NULL,true),

('crazy-time-park-indoor','Explore Crazy Time Parc','Entertainment','Californie',
 'Indoor amusement park for children and teens, with arcades, bumper cars, playground, trampoline, cinema and console gaming.',
 NULL,'','Casablanca, Morocco; consult the official website for the exact current access point.',
 'Official website lists 14:00–22:30 and weekends from 10:00; confirm seasonal changes.',
 'Check the official website for the exact route and public transport options.',
 'Parking details are not confirmed.',
 'Official website describes the park for ages 2–15. Confirm activity prices, supervision and availability before visiting.',
 'Arcades, bumper cars, trampoline, cinema, PlayStation, Xbox, playground',false,true,ARRAY['Friends','Family'],
 'https://www.crazytimepark.com/',NULL,true),

('true-gamers-2-mars','Play at TRUE GAMERS Casablanca','Entertainment','City center',
 'Gaming café and esports arena with PC gaming, console gaming and sim-racing experiences.',
 NULL,'','95 Avenue 2 Mars, Casablanca 20250, Morocco',
 'Published listings show extended daily hours; confirm directly.',
 'Avenue 2 Mars; check bus and taxi routes.',
 'Street parking availability is not confirmed.',
 'Price not confirmed in this seed. Ask about hourly rates, PC/console options and group bookings.',
 'PC gaming, console gaming, esports, sim racing',false,false,ARRAY['Solo','Couple','Friends'],
 'https://www.instagram.com/truegamers.ma/',NULL,true),

-- ESCAPE ROOMS / CINEMA
('the-doorz-escape-room','Solve an escape room at The DoorZ','Entertainment','Aïn Diab',
 'Team escape-room experience at AnfaPlace Shopping Center. Players solve puzzles and clues together against a time limit.',
 120,'','AnfaPlace Shopping Center, Boulevard de la Corniche, Casablanca, Morocco',
 'Published city guide lists daily opening; confirm current sessions.',
 'AnfaPlace / Corniche; check current tram, bus and taxi routes.',
 'Shopping-centre parking; confirm fees.',
 'A city guide previously listed prices varying by group size (approximately 120–230 MAD per person). Confirm current rates and minimum group size.',
 'Escape room, puzzles, team challenge, group outing',false,false,ARRAY['Couple','Friends'],
 'https://www.thedoorz.ma/',NULL,true),

('escape-hunt-palmier','Play Escape Hunt Casablanca','Entertainment','Palmier',
 'Escape-game experience in Palmier where teams solve clues and puzzles to complete a themed mission.',
 200,'','10 Rue Mohamed Abdou, Quartier Palmier, Casablanca, Morocco',
 'Published city guide lists 10:00–23:00 daily; confirm current sessions.',
 'Palmier district; taxi and city bus options.',
 'Street parking availability is not confirmed.',
 'A city guide previously listed prices from 200 MAD per person for a five-player team, with higher per-person prices for smaller groups. Confirm current rates.',
 'Escape room, puzzle solving, team building',false,false,ARRAY['Couple','Friends'],
 'https://www.casablanca.escapehunt.com/',NULL,true),

('megarama-corniche-cinema','Watch a film at Megarama','Entertainment','Aïn Diab',
 'Multiplex cinema on Casablanca’s Corniche showing mainstream releases and family films. Screening schedules change frequently.',
 NULL,'','Boulevard de la Corniche, Casablanca 20100, Morocco',
 'Showtimes vary by film and date; consult the cinema schedule.',
 'Corniche / Aïn Diab; taxi and local public transport options.',
 'Check the venue or nearby mall parking information.',
 'Ticket prices depend on format and screening. Confirm current rates and showtimes online.',
 'Cinema, movie night, family film, group outing',false,true,ARRAY['Couple','Friends','Family'],
 '',NULL,true),

('pathe-californie-cinema','Watch IMAX or 4DX at Pathé Californie','Entertainment','Californie',
 'Multiplex cinema at Centre Commercial Californie, with premium screening formats including IMAX and 4DX reported in listings.',
 NULL,'','Centre Commercial Californie, CT 1029, Casablanca 20000, Morocco',
 'Showtimes vary by film and date; consult the cinema schedule.',
 'Californie / Aïn Chock; check public transport and taxi routes.',
 'Shopping-centre parking; confirm fees.',
 'Premium formats may cost extra. Confirm current showtimes, formats and ticket prices.',
 'Cinema, IMAX, 4DX, movie night',false,true,ARRAY['Couple','Friends','Family'],
 'https://www.pathe.ma/',NULL,true),

('cinema-rif-city-center','Visit Cinéma Rif','Culture','Sidi Belyout',
 'Traditional Casablanca cinema on Avenue des FAR, associated with the city’s historic cinema culture. Check current programming before visiting.',
 NULL,'','Avenue des FAR, Casablanca 20250, Morocco',
 'Screening and event schedules are not confirmed; check current listings.',
 'City centre; check nearby tram, bus and taxi routes.',
 'Street parking availability is not confirmed.',
 'Confirm whether the current programme is a film screening or a special cultural event.',
 'Cinema, cultural screenings, film events',false,false,ARRAY['Solo','Couple','Friends'],
 '',NULL,true),

-- SPORTS / WATER / OUT-OF-CENTRE DAY TRIPS
('tamaris-aquaparc-water-day','Spend a day at Tamaris Aquaparc','Entertainment','Dar Bouazza',
 'Water park near Dar Bouazza with wave pool, water attractions, indoor games and food outlets. Bowling is also listed in the destination guide.',
 90,'','Kilometre 15, Route côtière d’Azemmour, Dar Bouazza, Morocco',
 'A city tourism guide previously listed 10:00–18:30; seasonal operation may change.',
 'Dar Bouazza / Route côtière d’Azemmour; car or taxi is usually practical.',
 'Confirm parking availability with the park.',
 'A published regional tourism guide listed entry from 90 MAD, with prices varying by offer. Confirm current seasonal opening and ticket price.',
 'Water slides, wave pool, swimming, indoor games, bowling',true,true,ARRAY['Couple','Friends','Family'],
 'https://wecasablanca.com/en/node/12',NULL,true),

('tamaris-bowling-games','Play bowling at Tamaris','Entertainment','Dar Bouazza',
 'Bowling and indoor games venue in the Tamaris leisure area, with additional family games reported on site.',
 NULL,'','Route d’Azemmour, Km 15, Dar Bouazza, Morocco',
 'Check current opening times directly with the venue.',
 'Dar Bouazza; car or taxi is practical for many visitors.',
 'Confirm parking availability with the complex.',
 'Price not confirmed in this seed. Check lane rates, shoe rental and group packages.',
 'Bowling, billiards, arcade games, family games',false,true,ARRAY['Couple','Friends','Family'],
 'https://wecasablanca.com/en/node/12',NULL,true),

('vgk-karting-outdoor','Try karting and outdoor activities at VGK','Sports & activities','Bouskoura',
 'Outdoor leisure complex near the Casablanca region offering karting and other activities such as mini-quad, tennis, football, tree climbing and children’s play areas.',
 200,'','Kilometre 2, Route de Benslimane, exit Mohammedia Est, Morocco',
 'A regional tourism guide previously listed Tuesday–Sunday opening, with seasonal hours. Confirm before travel.',
 'Outside central Casablanca; car or organised transport is recommended.',
 'Confirm parking with the venue.',
 'A published regional tourism guide listed a 10-minute adult karting session at 200 MAD and mini-karting at 120 MAD. Confirm current prices and activity availability.',
 'Karting, mini-karting, mini-quad, tennis, football, tree climbing',true,true,ARRAY['Friends','Family'],
 'https://www.vgk.ma/',NULL,true),


-- CULTURE / MUSEUMS
('villa-des-arts-contemporary-art','Discover contemporary art at Villa des Arts','Culture','Maârif',
 'Contemporary art centre in an Art Deco villa, hosting exhibitions and cultural programming focused on Moroccan and international artists.',
 0,'','30 Boulevard Brahim Roudani, Casablanca 20000, Morocco',
 'Published schedules commonly show Tuesday–Sunday daytime opening; check the current exhibition calendar.',
 'Near Arab League Park; check local tram/bus connections.',
 'Street parking can be limited; confirm nearby options.',
 'Admission is often reported as free, but exhibitions and events may have different access rules. Confirm before visiting.',
 'Contemporary art, exhibitions, photography, cultural events, workshops',false,true,ARRAY['Solo','Couple','Friends','Family'],
 '',NULL,true),

('abderrahman-slaoui-museum','Visit Abderrahman Slaoui Foundation Museum','Culture','City center',
 'Private house-museum presenting Moroccan decorative arts, traditional jewellery, vintage posters, paintings and ceramics from Abderrahman Slaoui’s collection.',
 NULL,'','12 Rue du Parc, Casablanca 20070, Morocco',
 'Published hours commonly show Tuesday–Saturday, 10:00–18:00; confirm before visiting.',
 'Central Casablanca, close to Arab League Park; check public transport routes.',
 'Street parking availability is not confirmed.',
 'Ticket prices, temporary exhibitions and opening hours can change. Contact the museum before a group visit.',
 'Museum visit, Moroccan art, jewellery, vintage posters, cultural workshops',false,false,ARRAY['Solo','Couple','Friends','Family'],
 'https://culturama.ma/en/institutions/musee-fondation-slaoui',NULL,true),

('moroccan-jewish-museum','Discover the Museum of Moroccan Judaism','Culture','Oasis',
 'Heritage museum presenting the history and material culture of Moroccan Jewish communities through ritual objects, clothing, jewellery, photographs and manuscripts.',
 50,'','81 Rue du Chasseur Jules Gros, Casablanca, Morocco',
 'Published hours vary by season and may be shorter on Friday. Call ahead to confirm.',
 'Oasis district; taxi is a practical option from central Casablanca.',
 'Parking availability is not confirmed.',
 'A published guide lists admission around 50 MAD. Confirm current prices and hours with the museum before travelling.',
 'Museum visit, heritage, history, educational visit',false,true,ARRAY['Solo','Couple','Friends','Family'],
 'https://visitcasablanca.ma/en/pois/',NULL,true),

-- SPORTS / FITNESS
('royal-golf-anfa','Play golf at Royal Golf Anfa','Sports & activities','Anfa',
 'Historic city golf club in Anfa Supérieur with a compact golf course and practice facilities. Access may be subject to club rules or membership conditions.',
 NULL,'','Route d’Anfa Supérieur, Casablanca 20250, Morocco',
 'Published listings show daytime hours; confirm tee times and same-day access.',
 'Anfa Supérieur; taxi or car is practical.',
 'Confirm visitor parking with the club.',
 'Do not assume walk-in access. Call ahead to confirm guest eligibility, green fees, tee times and any club restrictions.',
 'Golf, golf lessons, practice, clubhouse leisure',true,false,ARRAY['Solo','Couple','Friends'],
 '',NULL,true),

('numu-family-center','Try sports and creative activities at Numu Center','Sports & activities','City center',
 'Multi-activity family centre offering structured programmes such as swimming, dance, gymnastics, martial arts, music and children’s enrichment activities.',
 NULL,'','76 Boulevard Driss Slaoui, Casablanca 20160, Morocco',
 'Schedules depend on the class and programme; contact the centre for the current timetable.',
 'Check local bus and taxi routes to Boulevard Driss Slaoui.',
 'Parking availability is not confirmed.',
 'Activities are programme-based and may require registration. Confirm age groups, class availability and fees.',
 'Swimming lessons, dance, gymnastics, martial arts, music, children’s workshops',false,true,ARRAY['Family'],
 '',NULL,true)

ON CONFLICT (slug) DO NOTHING;

COMMIT;
