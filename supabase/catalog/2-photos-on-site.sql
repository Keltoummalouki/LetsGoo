-- DEV and PRODUCTION. Points places at the photo copies in public/images/places.
-- Made by npm run photos.
--
-- PRODUCTION: deploy the site with those files FIRST. Run early, every photo breaks until
-- you deploy; undo-photos-on-site.sql puts the original addresses back.
-- It only replaces the exact addresses below, so photos you changed yourself stay.
-- Running it twice is safe. The credits in each description still apply.
with moved(old_url, new_url) as (values
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Casablanca_Finance_City_19.jpg/1280px-Casablanca_Finance_City_19.jpg', '/images/places/aeria-mall-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Casablanca_morocco.jpg/1280px-Casablanca_morocco.jpg', '/images/places/ancienne-medina-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Balustrade_M%C3%A9dina_Casablanca.JPG/1280px-Balustrade_M%C3%A9dina_Casablanca.JPG', '/images/places/ancienne-medina-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/CFC_Casa_Tower.jpg/1280px-CFC_Casa_Tower.jpg', '/images/places/anfa-park-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Casablanca_Finance_City_22.jpg/1280px-Casablanca_Finance_City_22.jpg', '/images/places/anfa-park-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/AnfaPlace_Mall_fa%C3%A7ade_arri%C3%A8re.jpg/1280px-AnfaPlace_Mall_fa%C3%A7ade_arri%C3%A8re.jpg', '/images/places/anfaplace-mall-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/AnfaPlaceMall_interieur.jpg/1280px-AnfaPlaceMall_interieur.jpg', '/images/places/anfaplace-mall-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Salzburg_-_Lehen_-_Stadtgalerie_Lehen_-_2014_09_12_-_Lehen_feiert-9.jpg/1280px-Salzburg_-_Lehen_-_Stadtgalerie_Lehen_-_2014_09_12_-_Lehen_feiert-9.jpg', '/images/places/artorium-fondation-tgcc-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/The_Nine_British_Art_-_internal_gallery_view.jpg/1280px-The_Nine_British_Art_-_internal_gallery_view.jpg', '/images/places/atelier-21-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Diabat_golf_course.jpg/1280px-Diabat_golf_course.jpg', '/images/places/casa-green-golf-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Surfing_lesson%2C_Essaouira%2C_Morocco.jpg/1280px-Surfing_lesson%2C_Essaouira%2C_Morocco.jpg', '/images/places/casa-surfhouse-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Cin%C3%A9ma_Rialto_%C3%A0_Casablanca_le_19_juillet_2026_-_Photo_Bertrand_SOUBEYRAND.jpg/1280px-Cin%C3%A9ma_Rialto_%C3%A0_Casablanca_le_19_juillet_2026_-_Photo_Bertrand_SOUBEYRAND.jpg', '/images/places/cinema-rialto-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/Art_Deco_Interior_of_Rialto_Theatre_-_City_Centre_-_Casablanca_-_Morocco.jpg/1280px-Art_Deco_Interior_of_Rialto_Theatre_-_City_Centre_-_Casablanca_-_Morocco.jpg', '/images/places/cinema-rialto-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/0/09/%D0%90%D0%B2%D0%B5%D0%BD%D1%8E_%D0%94%D0%B5%D1%81_%D0%A4%D0%B0%D1%80.jpg/1280px-%D0%90%D0%B2%D0%B5%D0%BD%D1%8E_%D0%94%D0%B5%D1%81_%D0%A4%D0%B0%D1%80.jpg', '/images/places/cinema-rif-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Promenade_sur_la_Corniche_Ain_Diab_%C3%A0_Casablanca_-_photo_Bertrand_SOUBEYRAND.jpg/1280px-Promenade_sur_la_Corniche_Ain_Diab_%C3%A0_Casablanca_-_photo_Bertrand_SOUBEYRAND.jpg', '/images/places/corniche-ain-diab-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/%D8%A7%D9%84%D9%83%D8%B1%D8%A9_%D8%A7%D9%84%D8%A3%D8%B1%D8%B6%D9%8A%D8%A9_%D9%84%D9%84%D8%AF%D8%A7%D8%B1%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg/1280px-%D8%A7%D9%84%D9%83%D8%B1%D8%A9_%D8%A7%D9%84%D8%A3%D8%B1%D8%B6%D9%8A%D8%A9_%D9%84%D9%84%D8%AF%D8%A7%D8%B1%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg', '/images/places/coupole-zevaco-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/Carousel_%2849940785726%29.jpg/1280px-Carousel_%2849940785726%29.jpg', '/images/places/crazy-park-tamaris-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Arcades_Gameorama.jpg/1280px-Arcades_Gameorama.jpg', '/images/places/dream-world-maarif-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Vaulted_concrete_ceiling%2C_Notre_Dame_of_Lourdes_Church_%28Casablanca%29.jpg/1280px-Vaulted_concrete_ceiling%2C_Notre_Dame_of_Lourdes_Church_%28Casablanca%29.jpg', '/images/places/eglise-notre-dame-de-lourdes-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Our_lady_of_lourdes_church_casablanca_%282%29.jpg/1280px-Our_lady_of_lourdes_church_casablanca_%282%29.jpg', '/images/places/eglise-notre-dame-de-lourdes-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Pergola_Casablanca_4.JPG/1280px-Pergola_Casablanca_4.JPG', '/images/places/eglise-sacre-coeur-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Pergola_Casablanca_1.JPG/1280px-Pergola_Casablanca_1.JPG', '/images/places/eglise-sacre-coeur-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/Salon_international_du_cheval_d%27El_Jadida_2014_-_Saut_d%27obstacles_1.jpg/1280px-Salon_international_du_cheval_d%27El_Jadida_2014_-_Saut_d%27obstacles_1.jpg', '/images/places/etrier-de-casablanca-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/Sunshine_inside_the_woods.jpg/1280px-Sunshine_inside_the_woods.jpg', '/images/places/foret-de-bouskoura-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Sunshine_on_mosque_Hassan_II_in_Casablanca%2C_Morocco_-_Flickr_-_Milamber%27s_portfolio.jpg/1280px-Sunshine_on_mosque_Hassan_II_in_Casablanca%2C_Morocco_-_Flickr_-_Milamber%27s_portfolio.jpg', '/images/places/hassan-ii-mosque-guided-tour-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Mezquita_Hassan_II_%28reflejo_en_agua%29.jpg/1280px-Mezquita_Hassan_II_%28reflejo_en_agua%29.jpg', '/images/places/hassan-ii-mosque-guided-tour-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Marina_Mall_inside.jpg/1280px-Marina_Mall_inside.jpg', '/images/places/hello-park-marina-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Bungee-Trampolin.jpg/1280px-Bungee-Trampolin.jpg', '/images/places/kojump-bouskoura-1.webp'),
  ('https://upload.wikimedia.org/wikipedia/commons/f/fa/House_of_Air_The_Matrix.jpg', '/images/places/kojump-casablanca-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Climbing_Wall_%2850724752333%29.jpg/1280px-Climbing_Wall_%2850724752333%29.jpg', '/images/places/kojump-casablanca-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_02.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_02.jpg', '/images/places/la-sqala-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_04.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_04.jpg', '/images/places/la-sqala-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg/1280px-%D8%A7%D9%84%D8%B5%D9%82%D8%A7%D9%84%D8%A9_%D8%A7%D9%84%D8%AF%D8%A7%D8%B1_%D8%A7%D9%84%D8%A8%D9%8A%D8%B6%D8%A7%D8%A1_01.jpg', '/images/places/la-sqala-3.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Innenansicht_der_Fotohof_Galerie.jpg/1280px-Innenansicht_der_Fotohof_Galerie.jpg', '/images/places/loft-art-gallery-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Mahkama_du_Pacha_ou_Palais_du_M%C3%A9chouar.jpg/1280px-Mahkama_du_Pacha_ou_Palais_du_M%C3%A9chouar.jpg', '/images/places/mahkama-du-pacha-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Casa_didier55_004.jpg/1280px-Casa_didier55_004.jpg', '/images/places/marche-central-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/%D8%A7%D9%84%D8%B3%D9%88%D9%82_%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2%D9%8A_02.jpg/1280px-%D8%A7%D9%84%D8%B3%D9%88%D9%82_%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2%D9%8A_02.jpg', '/images/places/marche-central-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Marina_Mall_Casablanca.jpg/1280px-Marina_Mall_Casablanca.jpg', '/images/places/marina-shopping-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Marina_Casablanca.jpg/1280px-Marina_Casablanca.jpg', '/images/places/marina-shopping-3.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Beethoven-Kino_Baden_03.jpg/1280px-Beethoven-Kino_Baden_03.jpg', '/images/places/megarama-casablanca-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Le_Morocco_Mall_ouvre_ses_portes_%C3%A0_Casablanca_%286555301965%29.jpg/1280px-Le_Morocco_Mall_ouvre_ses_portes_%C3%A0_Casablanca_%286555301965%29.jpg', '/images/places/morocco-mall-1.webp'),
  ('https://upload.wikimedia.org/wikipedia/commons/a/ac/Morocco_mall.jpg', '/images/places/morocco-mall-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Mus%C3%A9e_gen%C3%A8se.jpg/1280px-Mus%C3%A9e_gen%C3%A8se.jpg', '/images/places/musee-abderrahman-slaoui-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Abderrahman_Slaoui_Entr%C3%A9e.jpg/1280px-Abderrahman_Slaoui_Entr%C3%A9e.jpg', '/images/places/musee-abderrahman-slaoui-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/One_of_the_halls_at_the_Moroccan_Jewish_Museum%2C_Casablanca.jpg/1280px-One_of_the_halls_at_the_Moroccan_Jewish_Museum%2C_Casablanca.jpg', '/images/places/musee-du-judaisme-marocain-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Moroccan_Jewish_Museum%2C_Casablanca_Morocco.jpg/1280px-Moroccan_Jewish_Museum%2C_Casablanca_Morocco.jpg', '/images/places/musee-du-judaisme-marocain-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Casablanca_Art_Deco_%285529236731%29.jpg/1280px-Casablanca_Art_Deco_%285529236731%29.jpg', '/images/places/musee-memoire-villa-carl-ficke-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/CASABLANCA_SUNSET.jpg/1280px-CASABLANCA_SUNSET.jpg', '/images/places/ovillage-sidi-maarouf-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/Mejorset_Full_Panoramic_Padel_Court_Delivered_by_SG_Padel.jpg/1280px-Mejorset_Full_Panoramic_Padel_Court_Delivered_by_SG_Padel.jpg', '/images/places/padel-house-maarif-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5b/Casablanca_%285281127436%29.jpg/1280px-Casablanca_%285281127436%29.jpg', '/images/places/parc-de-l-hermitage-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Parc_de_la_Ligue_arabe_Casablanca.jpg/1280px-Parc_de_la_Ligue_arabe_Casablanca.jpg', '/images/places/parc-de-la-ligue-arabe-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Parc_de_la_Ligue_Arabe_Avenue.JPG/1280px-Parc_de_la_Ligue_Arabe_Avenue.JPG', '/images/places/parc-de-la-ligue-arabe-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Velodrome_de_Casablanca.jpg/1280px-Velodrome_de_Casablanca.jpg', '/images/places/parc-du-velodrome-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/%D8%B5%D9%88%D8%B1%D8%A9_%D9%84%D8%AD%D8%AF%D9%8A%D9%82%D8%A9_%D9%81%D9%8A_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8.JPG/1280px-%D8%B5%D9%88%D8%B1%D8%A9_%D9%84%D8%AD%D8%AF%D9%8A%D9%82%D8%A9_%D9%81%D9%8A_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8.JPG', '/images/places/parc-isesco-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/PVR_ICON_Palladium_theatre_at_High_Street_Phoenix_Mall_in_Mumbai.jpg/1280px-PVR_ICON_Palladium_theatre_at_High_Street_Phoenix_Mall_in_Mumbai.jpg', '/images/places/pathe-californie-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Le_phare_d%27El_Hank%2C_Casablanca%2C_Maroc.jpg/1280px-Le_phare_d%27El_Hank%2C_Casablanca%2C_Maroc.jpg', '/images/places/phare-el-hank-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/El_Hank_Lighthouse_P1010158_%283190394301%29.jpg/1280px-El_Hank_Lighthouse_P1010158_%283190394301%29.jpg', '/images/places/phare-el-hank-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Place_Mohammed_V_-_Casablanca_-_2022.jpg/1280px-Place_Mohammed_V_-_Casablanca_-_2022.jpg', '/images/places/place-mohammed-v-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/La_plus_belle_place_de_Casablanca_-_Place_Mohamed_V_-%2CFontaine_aux_pigeons.jpg/1280px-La_plus_belle_place_de_Casablanca_-_Place_Mohamed_V_-%2CFontaine_aux_pigeons.jpg', '/images/places/place-mohammed-v-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Beach_Ain_Diab_%28Morocco%2C_Casablanca%29_-_panoramio.jpg/1280px-Beach_Ain_Diab_%28Morocco%2C_Casablanca%29_-_panoramio.jpg', '/images/places/plage-ain-diab-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Ain_Diab%2C_Casablanca_20052%2C_Morocco_-_panoramio.jpg/1280px-Ain_Diab%2C_Casablanca_20052%2C_Morocco_-_panoramio.jpg', '/images/places/plage-ain-diab-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Casablanca_By_Night_-_panoramio_%285%29.jpg/1280px-Casablanca_By_Night_-_panoramio_%285%29.jpg', '/images/places/plage-lalla-meryem-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Casablanca_by_Night_-_panoramio_%285%29.jpg/1280px-Casablanca_by_Night_-_panoramio_%285%29.jpg', '/images/places/plage-lalla-meryem-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Casa_didier55_003.jpg/1280px-Casa_didier55_003.jpg', '/images/places/quartier-habous-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Habbous_13.jpg/1280px-Habbous_13.jpg', '/images/places/quartier-habous-2.webp'),
  ('https://upload.wikimedia.org/wikipedia/commons/d/d3/Habbous_11.jpg', '/images/places/quartier-habous-3.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Golf-mekn%C3%A8s.jpg/1280px-Golf-mekn%C3%A8s.jpg', '/images/places/royal-golf-anfa-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Sidi_Abderrahman_%28js%292.jpg/1280px-Sidi_Abderrahman_%28js%292.jpg', '/images/places/sidi-abderrahmane-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Sidi_Abderrahmane_1.JPG/1280px-Sidi_Abderrahmane_1.JPG', '/images/places/sidi-abderrahmane-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Full_House_%28176182191%29.jpeg/1280px-Full_House_%28176182191%29.jpeg', '/images/places/studio-des-arts-vivants-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Food_court_in_the_Mall_of_Tripla.jpg/1280px-Food_court_in_the_Mall_of_Tripla.jpg', '/images/places/tachfine-center-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Water_slide_and_pool.jpg/1280px-Water_slide_and_pool.jpg', '/images/places/tamaris-aquaparc-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Bowling_%28CherryX%29.jpg/1280px-Bowling_%28CherryX%29.jpg', '/images/places/tamaris-bowling-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Escape_Quest_-_The_Black_Widow_1.jpg/1280px-Escape_Quest_-_The_Black_Widow_1.jpg', '/images/places/the-doorz-escape-room-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Villa_des_arts_Casablanca_01.jpg/1280px-Villa_des_arts_Casablanca_01.jpg', '/images/places/villa-des-arts-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Villa_des_arts_Casablanca_02.jpg/1280px-Villa_des_arts_Casablanca_02.jpg', '/images/places/villa-des-arts-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Arcade%2C_Adventure_Zone%2C_Duluth_4_3_18_%2840347185355%29.jpg/1280px-Arcade%2C_Adventure_Zone%2C_Duluth_4_3_18_%2840347185355%29.jpg', '/images/places/waw-sela-park-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/InclusiveGameLab_Person-Playing-Virtual-Reality_4_CC-BY-SA.jpg/1280px-InclusiveGameLab_Person-Playing-Virtual-Reality_4_CC-BY-SA.jpg', '/images/places/waw-sela-park-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Funfair-fair-fun-fair-bumper-car_%2823698566274%29.jpg/1280px-Funfair-fair-fun-fair-bumper-car_%2823698566274%29.jpg', '/images/places/yasmine-fun-park-californie-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Ball_pit_with_playground_slide.jpg/1280px-Ball_pit_with_playground_slide.jpg', '/images/places/yasmine-fun-park-maarif-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Color_balls_2.jpg/1280px-Color_balls_2.jpg', '/images/places/yasmine-fun-park-tachfine-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/DSC_0457_%287191856972%29.jpg/1280px-DSC_0457_%287191856972%29.jpg', '/images/places/zoo-ain-sebaa-1.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/DSC_0498_%287190914936%29.jpg/1280px-DSC_0498_%287190914936%29.jpg', '/images/places/zoo-ain-sebaa-2.webp'),
  ('https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/DSC_0443_%287191686894%29.jpg/1280px-DSC_0443_%287191686894%29.jpg', '/images/places/zoo-ain-sebaa-3.webp')
)
update public.places p set
  image = coalesce((select new_url from moved where old_url = p.image), p.image),
  visit = case when jsonb_typeof(p.visit->'photos') = 'array' and p.visit->'photos' <> '[]'
    then jsonb_set(p.visit, '{photos}', (
      select jsonb_agg(coalesce(m.new_url, photo.url) order by photo.position)
      from jsonb_array_elements_text(p.visit->'photos') with ordinality photo(url, position)
      left join moved m on m.old_url = photo.url
    ))
    else p.visit end
where exists (
  select 1 from moved
  where old_url = p.image or p.visit->'photos' @> to_jsonb(old_url)
);

-- Result check.
select count(*) as places,
  count(*) filter (where image like '/images/places/%') as photos_on_site,
  count(*) filter (where image like 'https://%') as photos_elsewhere
from public.places;
