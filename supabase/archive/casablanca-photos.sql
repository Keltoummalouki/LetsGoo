-- ARCHIVE: do not run. Its photos are already in catalog/1-places.sql.
-- LetsGoo: photos for the 38 Casablanca places that had none, 30 December 2026.
--
-- Run this in the Supabase SQL Editor after casablanca-places.sql. It deletes nothing, and
-- only touches places whose main photo is empty, so photos you uploaded yourself stay.
-- Running it twice is safe.
--
-- Photos are openly licensed, from Wikimedia Commons. The credit is added to the end of each
-- description and must stay there. It also says when a photo does not show the venue.
begin;

update public.places p set
  image = v.image,
  description = rtrim(p.description) || v.credit,
  visit = case when v.more = '[]'::jsonb then p.visit
    else coalesce(p.visit, '{}'::jsonb) || jsonb_build_object('photos', coalesce(p.visit->'photos', '[]'::jsonb) || v.more) end
from (values
-- Illustrative: https://commons.wikimedia.org/wiki/File:Casablanca_Art_Deco_(5529236731).jpg
('musee-memoire-villa-carl-ficke', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Casablanca_Art_Deco_%285529236731%29.jpg/1280px-Casablanca_Art_Deco_%285529236731%29.jpg', ' Illustrative photo, Casablanca’s historic architecture, not the villa itself: Sandra Cohen-Rose and Colin Rose from Montreal, Canada (CC BY-SA 2.0), via Wikimedia Commons.', '[]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:Pergola_Casablanca_4.JPG https://commons.wikimedia.org/wiki/File:Pergola_Casablanca_1.JPG
('eglise-sacre-coeur', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Pergola_Casablanca_4.JPG/1280px-Pergola_Casablanca_4.JPG', ' Photos show the church garden: Rais67 (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Pergola_Casablanca_1.JPG/1280px-Pergola_Casablanca_1.JPG"]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:%D0%90%D0%B2%D0%B5%D0%BD%D1%8E_%D0%94%D0%B5%D1%81_%D0%A4%D0%B0%D1%80.jpg
('cinema-rif', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/09/%D0%90%D0%B2%D0%B5%D0%BD%D1%8E_%D0%94%D0%B5%D1%81_%D0%A4%D0%B0%D1%80.jpg/1280px-%D0%90%D0%B2%D0%B5%D0%BD%D1%8E_%D0%94%D0%B5%D1%81_%D0%A4%D0%B0%D1%80.jpg', ' Photo: Rigelus (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Full_House_(176182191).jpeg
('studio-des-arts-vivants', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Full_House_%28176182191%29.jpeg/1280px-Full_House_%28176182191%29.jpeg', ' Illustrative photo, not this venue: Ramsey Nasser (CC BY 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Innenansicht_der_Fotohof_Galerie.jpg
('loft-art-gallery', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Innenansicht_der_Fotohof_Galerie.jpg/1280px-Innenansicht_der_Fotohof_Galerie.jpg', ' Illustrative photo, not this venue: Herman Seidl (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:The_Nine_British_Art_-_internal_gallery_view.jpg
('atelier-21', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/The_Nine_British_Art_-_internal_gallery_view.jpg/1280px-The_Nine_British_Art_-_internal_gallery_view.jpg', ' Illustrative photo, not this venue: Jpbowen (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Salzburg_-_Lehen_-_Stadtgalerie_Lehen_-_2014_09_12_-_Lehen_feiert-9.jpg
('artorium-fondation-tgcc', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Salzburg_-_Lehen_-_Stadtgalerie_Lehen_-_2014_09_12_-_Lehen_feiert-9.jpg/1280px-Salzburg_-_Lehen_-_Stadtgalerie_Lehen_-_2014_09_12_-_Lehen_feiert-9.jpg', ' Illustrative photo, not this venue: Ewald Ehtreiber (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:CFC_Casa_Tower.jpg https://commons.wikimedia.org/wiki/File:Casablanca_Finance_City_22.jpg
('anfa-park', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/CFC_Casa_Tower.jpg/1280px-CFC_Casa_Tower.jpg', ' Photos show the Casa Anfa district around the park: Turdyfirst (CC BY-SA 4.0); AyourAchtouk (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Casablanca_Finance_City_22.jpg/1280px-Casablanca_Finance_City_22.jpg"]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Casablanca_(5281127436).jpg
('parc-de-l-hermitage', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/Casablanca_%285281127436%29.jpg/1280px-Casablanca_%285281127436%29.jpg', ' Illustrative photo, greenery in central Casablanca, not this park: Antony Stanley from Gloucester, UK (CC BY-SA 2.0), via Wikimedia Commons.', '[]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:Velodrome_de_Casablanca.jpg
('parc-du-velodrome', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Velodrome_de_Casablanca.jpg/1280px-Velodrome_de_Casablanca.jpg', ' Photo: Tomassulc (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:Casablanca_By_Night_-_panoramio_(5).jpg https://commons.wikimedia.org/wiki/File:Casablanca_by_Night_-_panoramio_(5).jpg
('plage-lalla-meryem', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Casablanca_By_Night_-_panoramio_%285%29.jpg/1280px-Casablanca_By_Night_-_panoramio_%285%29.jpg', ' Photos show the seafront beside the beach: Patrick Nouhailler (CC BY-SA 3.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Casablanca_by_Night_-_panoramio_%285%29.jpg/1280px-Casablanca_by_Night_-_panoramio_%285%29.jpg"]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:DSC_0457_(7191856972).jpg https://commons.wikimedia.org/wiki/File:DSC_0498_(7190914936).jpg https://commons.wikimedia.org/wiki/File:DSC_0443_(7191686894).jpg
('zoo-ain-sebaa', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/DSC_0457_%287191856972%29.jpg/1280px-DSC_0457_%287191856972%29.jpg', ' Photos taken before the zoo was rebuilt: mustapha ennaimi from casablanca, maroc (CC BY 2.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/DSC_0498_%287190914936%29.jpg/1280px-DSC_0498_%287190914936%29.jpg","https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/DSC_0443_%287191686894%29.jpg/1280px-DSC_0443_%287191686894%29.jpg"]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Beethoven-Kino_Baden_03.jpg
('megarama-casablanca', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Beethoven-Kino_Baden_03.jpg/1280px-Beethoven-Kino_Baden_03.jpg', ' Illustrative photo, not this venue: Anton-kurt (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:PVR_ICON_Palladium_theatre_at_High_Street_Phoenix_Mall_in_Mumbai.jpg
('pathe-californie', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/PVR_ICON_Palladium_theatre_at_High_Street_Phoenix_Mall_in_Mumbai.jpg/1280px-PVR_ICON_Palladium_theatre_at_High_Street_Phoenix_Mall_in_Mumbai.jpg', ' Illustrative photo, not this venue: Rudolphfurtado (CC BY 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Arcade,_Adventure_Zone,_Duluth_4_3_18_(40347185355).jpg https://commons.wikimedia.org/wiki/File:InclusiveGameLab_Person-Playing-Virtual-Reality_4_CC-BY-SA.jpg
('waw-sela-park', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Arcade%2C_Adventure_Zone%2C_Duluth_4_3_18_%2840347185355%29.jpg/1280px-Arcade%2C_Adventure_Zone%2C_Duluth_4_3_18_%2840347185355%29.jpg', ' Illustrative photos, not this venue: Sharon Mollerus (CC BY 2.0); InclusiveGameLab (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/InclusiveGameLab_Person-Playing-Virtual-Reality_4_CC-BY-SA.jpg/1280px-InclusiveGameLab_Person-Playing-Virtual-Reality_4_CC-BY-SA.jpg"]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Bowling_(CherryX).jpg
('tamaris-bowling', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Bowling_%28CherryX%29.jpg/1280px-Bowling_%28CherryX%29.jpg', ' Illustrative photo, not this venue: CherryX (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Water_slide_and_pool.jpg
('tamaris-aquaparc', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Water_slide_and_pool.jpg/1280px-Water_slide_and_pool.jpg', ' Illustrative photo, not this venue: Brandt Luke Zorn (CC BY-SA 2.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Carousel_(49940785726).jpg
('crazy-park-tamaris', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/Carousel_%2849940785726%29.jpg/1280px-Carousel_%2849940785726%29.jpg', ' Illustrative photo, not this venue: Mike McBey (CC BY 2.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Arcades_Gameorama.jpg
('dream-world-maarif', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Arcades_Gameorama.jpg/1280px-Arcades_Gameorama.jpg', ' Illustrative photo, not this venue: Pixel queen (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Funfair-fair-fun-fair-bumper-car_(23698566274).jpg
('yasmine-fun-park-californie', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Funfair-fair-fun-fair-bumper-car_%2823698566274%29.jpg/1280px-Funfair-fair-fun-fair-bumper-car_%2823698566274%29.jpg', ' Illustrative photo, not this venue: www.Pixel.la Free Stock Photos (CC0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Ball_pit_with_playground_slide.jpg
('yasmine-fun-park-maarif', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Ball_pit_with_playground_slide.jpg/1280px-Ball_pit_with_playground_slide.jpg', ' Illustrative photo, not this venue: Rachmaninoff (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Color_balls_2.jpg
('yasmine-fun-park-tachfine', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Color_balls_2.jpg/1280px-Color_balls_2.jpg', ' Illustrative photo, not this venue: ProjectManhattan (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:Marina_Mall_inside.jpg
('hello-park-marina', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Marina_Mall_inside.jpg/1280px-Marina_Mall_inside.jpg', ' Photo shows Marina Shopping, where the play park is: Turdyfirst (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Escape_Quest_-_The_Black_Widow_1.jpg
('the-doorz-escape-room', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Escape_Quest_-_The_Black_Widow_1.jpg/1280px-Escape_Quest_-_The_Black_Widow_1.jpg', ' Illustrative photo, not this venue: Hudson Bloom (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:House_of_Air_The_Matrix.jpg https://commons.wikimedia.org/wiki/File:Climbing_Wall_(50724752333).jpg
('kojump-casablanca', 'https://upload.wikimedia.org/wikipedia/commons/f/fa/House_of_Air_The_Matrix.jpg', ' Illustrative photos, not this venue: HouseofAir (CC BY-SA 2.0); Dejan Krsmanovic (CC BY 2.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Climbing_Wall_%2850724752333%29.jpg/1280px-Climbing_Wall_%2850724752333%29.jpg"]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Bungee-Trampolin.jpg
('kojump-bouskoura', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Bungee-Trampolin.jpg/1280px-Bungee-Trampolin.jpg', ' Illustrative photo, not this venue: JanHagelskamp (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Surfing_lesson,_Essaouira,_Morocco.jpg
('casa-surfhouse', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Surfing_lesson%2C_Essaouira%2C_Morocco.jpg/1280px-Surfing_lesson%2C_Essaouira%2C_Morocco.jpg', ' Illustrative photo, a surf lesson in Essaouira: Goldfinchshuffle (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Salon_international_du_cheval_d%27El_Jadida_2014_-_Saut_d%27obstacles_1.jpg
('etrier-de-casablanca', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/Salon_international_du_cheval_d%27El_Jadida_2014_-_Saut_d%27obstacles_1.jpg/1280px-Salon_international_du_cheval_d%27El_Jadida_2014_-_Saut_d%27obstacles_1.jpg', ' Illustrative photo, show jumping at the El Jadida horse fair: mustapha ennaimi (CC BY 2.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Golf-mekn%C3%A8s.jpg
('royal-golf-anfa', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Golf-mekn%C3%A8s.jpg/1280px-Golf-mekn%C3%A8s.jpg', ' Illustrative photo, a golf course in Meknès: Benoit de Gentile (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Diabat_golf_course.jpg
('casa-green-golf', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Diabat_golf_course.jpg/1280px-Diabat_golf_course.jpg', ' Illustrative photo, a golf course near Essaouira: World Imaging (CC BY-SA 3.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Mejorset_Full_Panoramic_Padel_Court_Delivered_by_SG_Padel.jpg
('padel-house-maarif', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Mejorset_Full_Panoramic_Padel_Court_Delivered_by_SG_Padel.jpg/1280px-Mejorset_Full_Panoramic_Padel_Court_Delivered_by_SG_Padel.jpg', ' Illustrative photo, not this venue: OCHAPPS (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:AnfaPlace_Mall_fa%C3%A7ade_arri%C3%A8re.jpg https://commons.wikimedia.org/wiki/File:AnfaPlaceMall_interieur.jpg
('anfaplace-mall', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/AnfaPlace_Mall_fa%C3%A7ade_arri%C3%A8re.jpg/1280px-AnfaPlace_Mall_fa%C3%A7ade_arri%C3%A8re.jpg', ' Photos: Contribix (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/AnfaPlaceMall_interieur.jpg/1280px-AnfaPlaceMall_interieur.jpg"]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:Marina_Mall_Casablanca.jpg https://commons.wikimedia.org/wiki/File:Marina_Mall_inside.jpg https://commons.wikimedia.org/wiki/File:Marina_Casablanca.jpg
('marina-shopping', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Marina_Mall_Casablanca.jpg/1280px-Marina_Mall_Casablanca.jpg', ' Photos: Turdyfirst (CC BY-SA 4.0); Farid mernissi (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Marina_Mall_inside.jpg/1280px-Marina_Mall_inside.jpg","https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Marina_Casablanca.jpg/1280px-Marina_Casablanca.jpg"]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:Casablanca_Finance_City_19.jpg
('aeria-mall', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Casablanca_Finance_City_19.jpg/1280px-Casablanca_Finance_City_19.jpg', ' Photo shows the Casa Anfa district around the mall: AyourAchtouk (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Illustrative: https://commons.wikimedia.org/wiki/File:Food_court_in_the_Mall_of_Tripla.jpg
('tachfine-center', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Food_court_in_the_Mall_of_Tripla.jpg/1280px-Food_court_in_the_Mall_of_Tripla.jpg', ' Illustrative photo, not this venue: Stephan van Helden (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- Surroundings: https://commons.wikimedia.org/wiki/File:CASABLANCA_SUNSET.jpg
('ovillage-sidi-maarouf', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/CASABLANCA_SUNSET.jpg/1280px-CASABLANCA_SUNSET.jpg', ' Photo shows sunset close to O’Village: Zorgane mohcine (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_02.jpg https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_04.jpg https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg
('la-sqala', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_02.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_02.jpg', ' Photos: Taloubant (CC BY-SA 4.0), via Wikimedia Commons.', '["https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_04.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_04.jpg","https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg"]'::jsonb),
-- The place itself: https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D9%83%D8%B1%D8%A9_%D8%A7%D9%84%D8%A3%D8%B1%D8%B6%D9%8A%D8%A9_%D9%84%D9%84%D8%AF%D8%A7%D8%B1%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg
('coupole-zevaco', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/%D8%A7%D9%84%D9%83%D8%B1%D8%A9_%D8%A7%D9%84%D8%A3%D8%B1%D8%B6%D9%8A%D8%A9_%D9%84%D9%84%D8%AF%D8%A7%D8%B1%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg/1280px-%D8%A7%D9%84%D9%83%D8%B1%D8%A9_%D8%A7%D9%84%D8%A3%D8%B1%D8%B6%D9%8A%D8%A9_%D9%84%D9%84%D8%AF%D8%A7%D8%B1%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg', ' Photo: Taloubant (CC BY-SA 4.0), via Wikimedia Commons.', '[]'::jsonb)
) as v(slug, image, credit, more)
where p.slug = v.slug and p.image = '';

commit;

-- Result check: without_photo should be 0.
select count(*) as places, count(*) filter (where image = '') as without_photo from public.places;
