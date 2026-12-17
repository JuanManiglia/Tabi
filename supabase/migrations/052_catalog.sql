-- 052: catálogo de lugares para "Crear viaje deslizando" (V16).
-- Fichas curadas por ciudad (Tokio y Kioto de inicio). Las fotos vienen de Wikimedia Commons
-- con autor y licencia; photo_ok queda en false hasta que una persona las apruebe.
-- Lectura pública de lo publicado; escritura solo para quien esté en app_admins.

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;

drop policy if exists app_admins_select_own on public.app_admins;
create policy app_admins_select_own on public.app_admins
  for select to authenticated
  using (user_id = auth.uid());

create table if not exists public.catalog_places (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  city text not null,
  area text,
  name text not null,
  name_ja text,
  category text not null,
  tastes text[] not null,
  setting text not null check (setting in ('interior', 'exterior', 'mixto')),
  stay_min integer not null check (stay_min > 0),
  why text not null,
  rank smallint not null check (rank between 1 and 3),
  lat double precision not null,
  lng double precision not null,
  google_place_id text,
  photo_url text,
  photo_author text,
  photo_license text,
  photo_source text,
  published boolean not null default true,
  photo_ok boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists catalog_places_city_idx on public.catalog_places (city);

alter table public.catalog_places enable row level security;

drop policy if exists catalog_select_published on public.catalog_places;
create policy catalog_select_published on public.catalog_places
  for select to anon, authenticated
  using (published);

drop policy if exists catalog_select_admin on public.catalog_places;
create policy catalog_select_admin on public.catalog_places
  for select to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_insert_admin on public.catalog_places;
create policy catalog_insert_admin on public.catalog_places
  for insert to authenticated
  with check (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_update_admin on public.catalog_places;
create policy catalog_update_admin on public.catalog_places
  for update to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_delete_admin on public.catalog_places;
create policy catalog_delete_admin on public.catalog_places
  for delete to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()));

-- Fichas iniciales. photo_ok no se toca al re-ejecutar para no perder una aprobación.
insert into public.catalog_places (slug, city, area, name, name_ja, category, tastes, setting, stay_min, why, rank, lat, lng, google_place_id, photo_url, photo_author, photo_license, photo_source, published, photo_ok)
values
  ('tokio-senso-ji', 'tokio', 'Asakusa', 'Sensō-ji', '浅草寺', 'attraction', array['templos','historia'], 'mixto', 75, 'El templo budista más antiguo de Tokio, con la puerta Kaminarimon y la calle comercial Nakamise.', 1, 35.714556, 139.796639, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Sensoji_2023.jpg/1280px-Sensoji_2023.jpg', 'Akonnchiroll', 'CC0', 'https://commons.wikimedia.org/wiki/File:Sensoji_2023.jpg', true, false),
  ('tokio-meiji-jingu', 'tokio', 'Shibuya', 'Meiji Jingū', '明治神宮', 'attraction', array['templos','naturaleza'], 'exterior', 90, 'Santuario sintoísta dentro de un bosque plantado a mano, junto a la estación de Harajuku.', 1, 35.676111, 139.699167, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ed/Courtyard_of_Meiji_Shrine_20190717.jpg/1280px-Courtyard_of_Meiji_Shrine_20190717.jpg', 'Tokuzo in Edomura', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Courtyard_of_Meiji_Shrine_20190717.jpg', true, false),
  ('tokio-shibuya-sky', 'tokio', 'Shibuya', 'Shibuya Crossing y Shibuya Sky', '渋谷スクランブル交差点', 'attraction', array['moderna','noche'], 'mixto', 90, 'Uno de los cruces más transitados del mundo, visto desde la azotea de Shibuya Sky al atardecer.', 1, 35.659503, 139.700544, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d1/Shibuya_scramble_crossing_during_Halloween_2023%2C_actually_less_crowded_than_usual%2C_high_police_presence_2.jpg/1280px-Shibuya_scramble_crossing_during_Halloween_2023%2C_actually_less_crowded_than_usual%2C_high_police_presence_2.jpg', 'Syced', 'CC0', 'https://commons.wikimedia.org/wiki/File:Shibuya_scramble_crossing_during_Halloween_2023,_actually_less_crowded_than_usual,_high_police_presence_2.jpg', true, false),
  ('tokio-skytree', 'tokio', 'Sumida', 'Tokyo Skytree', '東京スカイツリー', 'attraction', array['moderna'], 'mixto', 90, 'Torre de 634 metros con miradores a 350 y 450 metros y centro comercial en la base.', 2, 35.710056, 139.810722, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Tokyo_Skytree_2023.jpg/1280px-Tokyo_Skytree_2023.jpg', 'Akonnchiroll', 'CC0', 'https://commons.wikimedia.org/wiki/File:Tokyo_Skytree_2023.jpg', true, false),
  ('tokio-teamlab-planets', 'tokio', 'Toyosu', 'teamLab Planets', 'チームラボプラネッツ', 'attraction', array['arte','moderna'], 'interior', 120, 'Salas de arte digital que se recorren descalzo, con agua hasta las rodillas en la primera.', 1, 35.6492, 139.7897, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/At_teamLab_Planets_%2848277798316%29.jpg/1280px-At_teamLab_Planets_%2848277798316%29.jpg', 'Big Ben in Japan from Kawasaki, Japan', 'CC BY-SA 2.0', 'https://commons.wikimedia.org/wiki/File:At_teamLab_Planets_(48277798316).jpg', true, false),
  ('tokio-ueno', 'tokio', 'Ueno', 'Parque de Ueno y Museo Nacional', '上野恩賜公園', 'attraction', array['arte','historia','naturaleza'], 'mixto', 180, 'Parque con el mayor museo de arte e historia de Japón, además de templos y un estanque de lotos.', 2, 35.712222, 139.771111, null, 'https://upload.wikimedia.org/wikipedia/commons/9/9b/UenoPark_Hanami.jpg', 'The original uploader was Sdalu at English Wikipedia.', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:UenoPark_Hanami.jpg', true, false),
  ('tokio-akihabara', 'tokio', 'Akihabara', 'Akihabara', '秋葉原', 'shopping', array['pop','compras'], 'interior', 150, 'Barrio de tiendas de videojuegos, figuras y manga repartidas en edificios de varias plantas.', 1, 35.698333, 139.773056, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ef/Akiba_denkigai.jpg/1280px-Akiba_denkigai.jpg', 'Jmho', 'CC0', 'https://commons.wikimedia.org/wiki/File:Akiba_denkigai.jpg', true, false),
  ('tokio-tsukiji', 'tokio', 'Tsukiji', 'Mercado Exterior de Tsukiji', '築地場外市場', 'food', array['comida'], 'exterior', 90, 'Callejones con puestos de tamagoyaki, sushi y marisco a la parrilla; mejor antes de las once.', 1, 35.661389, 139.769722, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/2018_Tsukiji_fish_market.jpg/1280px-2018_Tsukiji_fish_market.jpg', 'Kakidai', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:2018_Tsukiji_fish_market.jpg', true, false),
  ('tokio-shinjuku-gyoen', 'tokio', 'Shinjuku', 'Shinjuku Gyoen', '新宿御苑', 'nature', array['naturaleza'], 'exterior', 90, 'Jardín de 58 hectáreas con tres estilos, famoso por los cerezos en abril y los arces en noviembre.', 2, 35.687169, 139.710644, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/Shinjuku_Gyoen_National_Garden_-_sakura_3.JPG/1280px-Shinjuku_Gyoen_National_Garden_-_sakura_3.JPG', 'Kakidai', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Shinjuku_Gyoen_National_Garden_-_sakura_3.JPG', true, false),
  ('tokio-golden-gai', 'tokio', 'Shinjuku', 'Golden Gai', 'ゴールデン街', 'nightlife', array['noche'], 'interior', 90, 'Seis callejones con unos 200 bares minúsculos de cinco o seis asientos cada uno.', 2, 35.6939, 139.705, null, 'https://upload.wikimedia.org/wikipedia/commons/d/d6/Shinjuku_Golden_Gai.jpg', 'てらたにこういち', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Shinjuku_Golden_Gai.jpg', true, false),
  ('tokio-takeshita', 'tokio', 'Harajuku', 'Calle Takeshita', '竹下通り', 'shopping', array['pop','compras'], 'exterior', 60, 'Calle peatonal de moda juvenil, crepes y tiendas de accesorios kawaii junto a la estación de Harajuku.', 2, 35.67125, 139.70481, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Takeshita_Street.jpg/1280px-Takeshita_Street.jpg', 'Syced', 'CC0', 'https://commons.wikimedia.org/wiki/File:Takeshita_Street.jpg', true, false),
  ('tokio-palacio-imperial', 'tokio', 'Chiyoda', 'Jardines Orientales del Palacio Imperial', '皇居東御苑', 'nature', array['historia','naturaleza'], 'exterior', 75, 'Restos del castillo de Edo, murallas de piedra y jardines gratuitos en pleno centro.', 3, 35.6875, 139.7575, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cf/Ohiroma_Honmaru_Edo_Castle_8.JPG/1280px-Ohiroma_Honmaru_Edo_Castle_8.JPG', 'Gryffindor', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Ohiroma_Honmaru_Edo_Castle_8.JPG', true, false),
  ('tokio-odaiba', 'tokio', 'Odaiba', 'Odaiba', 'お台場', 'attraction', array['moderna','pop'], 'mixto', 150, 'Isla de la bahía con el Gundam a tamaño real, centros comerciales y vistas del Rainbow Bridge.', 3, 35.63, 139.775, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/2018_FCG_Headquarters_Building_2.jpg/1280px-2018_FCG_Headquarters_Building_2.jpg', 'Kakidai', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:2018_FCG_Headquarters_Building_2.jpg', true, false),
  ('tokio-ghibli', 'tokio', 'Mitaka', 'Museo Ghibli', '三鷹の森ジブリ美術館', 'attraction', array['pop','arte'], 'interior', 150, 'Museo de Studio Ghibli en Mitaka; las entradas se compran con semanas de antelación.', 2, 35.696233, 139.570431, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Ghibli_Museum%2C_Mitaka%2C_Tokyo%2C_20240823_1131_5545.jpg/1280px-Ghibli_Museum%2C_Mitaka%2C_Tokyo%2C_20240823_1131_5545.jpg', 'Jakub Hałun', 'CC BY 4.0', 'https://commons.wikimedia.org/wiki/File:Ghibli_Museum,_Mitaka,_Tokyo,_20240823_1131_5545.jpg', true, false),
  ('tokio-yanaka', 'tokio', 'Yanaka', 'Yanaka', '谷中', 'attraction', array['historia','comida'], 'exterior', 120, 'Barrio de casas bajas y templos que sobrevivió a los bombardeos, con la calle Yanaka Ginza.', 2, 35.723789, 139.768422, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Tokyo_-_Yanaka_141A.jpg/1280px-Tokyo_-_Yanaka_141A.jpg', 'Joe Mabel', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Tokyo_-_Yanaka_141A.jpg', true, false),
  ('tokio-nezu', 'tokio', 'Bunkyō', 'Santuario de Nezu', '根津神社', 'attraction', array['templos','historia'], 'exterior', 60, 'Santuario tranquilo con un túnel de torii rojos y un jardín de azaleas que florece en abril.', 3, 35.720226, 139.760717, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/da/Nezu_Shrine_2010.jpg/1280px-Nezu_Shrine_2010.jpg', 'Wiiii', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Nezu_Shrine_2010.jpg', true, false),
  ('tokio-tokyo-tower', 'tokio', 'Minato', 'Torre de Tokio', '東京タワー', 'attraction', array['moderna','historia'], 'mixto', 60, 'Torre roja de 1958 inspirada en la Eiffel, con mirador a 150 metros y otro a 250.', 2, 35.658611, 139.745556, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/58/Tokyo_Tower_2023.jpg/1280px-Tokyo_Tower_2023.jpg', 'Akonnchiroll', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Tokyo_Tower_2023.jpg', true, false),
  ('tokio-ginza', 'tokio', 'Ginza', 'Ginza', '銀座', 'shopping', array['compras','moderna'], 'mixto', 120, 'Avenida de grandes almacenes y boutiques, peatonal los fines de semana por la tarde.', 3, 35.671356, 139.765622, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/170312_Ginza_Tokyo_Japan01s3.jpg/1280px-170312_Ginza_Tokyo_Japan01s3.jpg', '663highland', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:170312_Ginza_Tokyo_Japan01s3.jpg', true, false),
  ('tokio-omoide-yokocho', 'tokio', 'Shinjuku', 'Omoide Yokochō', '思い出横丁', 'food', array['comida','noche'], 'interior', 75, 'Callejón junto a las vías de Shinjuku con puestos de yakitori y humo desde los años cuarenta.', 2, 35.69307, 139.6995, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9d/Shinjuku-West_Omoide-Yokocho.jpg/1280px-Shinjuku-West_Omoide-Yokocho.jpg', 'MaedaAkihiko', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Shinjuku-West_Omoide-Yokocho.jpg', true, false),
  ('tokio-nakano-broadway', 'tokio', 'Nakano', 'Nakano Broadway', '中野ブロードウェイ', 'shopping', array['pop','compras'], 'interior', 120, 'Centro comercial con cientos de tiendas de anime, cartas y coleccionismo de segunda mano.', 3, 35.709167, 139.665556, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Nakano_broadway_entrance.JPG/1280px-Nakano_broadway_entrance.JPG', 'User:Kentin', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Nakano_broadway_entrance.JPG', true, false),
  ('tokio-roppongi-hills', 'tokio', 'Roppongi', 'Roppongi Hills y Museo de Arte Mori', '六本木ヒルズ', 'attraction', array['arte','moderna'], 'interior', 150, 'Museo de arte contemporáneo en el piso 53 con mirador y vista de Tokio de noche.', 2, 35.660506, 139.729067, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Mori_Art_Museum_Entrance_2013.jpg/1280px-Mori_Art_Museum_Entrance_2013.jpg', 'Wing1990hk', 'CC BY 3.0', 'https://commons.wikimedia.org/wiki/File:Mori_Art_Museum_Entrance_2013.jpg', true, false),
  ('tokio-spa-laqua', 'tokio', 'Bunkyō', 'Spa LaQua', '東京ドーム天然温泉 スパ ラクーア', 'wellness', array['onsen'], 'interior', 150, 'Spa con baños de agua termal junto al Tokyo Dome, bueno para descansar tras días de caminata.', 3, 35.7056, 139.752, null, null, null, null, null, true, false),
  ('kioto-fushimi-inari', 'kioto', 'Fushimi', 'Fushimi Inari Taisha', '伏見稲荷大社', 'attraction', array['templos','naturaleza'], 'exterior', 120, 'Miles de torii rojos que suben por el monte Inari; el trayecto completo dura unas dos horas.', 1, 34.967202, 135.773386, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Fushimiinari-taisha%2C_naihaiden-1.jpg/1280px-Fushimiinari-taisha%2C_naihaiden-1.jpg', 'Saigen Jiro', 'CC0', 'https://commons.wikimedia.org/wiki/File:Fushimiinari-taisha,_naihaiden-1.jpg', true, false),
  ('kioto-kiyomizu-dera', 'kioto', 'Higashiyama', 'Kiyomizu-dera', '清水寺', 'attraction', array['templos','historia'], 'exterior', 90, 'Templo con una terraza de madera sobre la ladera y calles antiguas de camino hacia él.', 1, 34.994831, 135.785003, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ae/Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg/1280px-Kiyomizu-dera%2C_Kyoto%2C_November_2016_-02.jpg', 'Martin Falbisoner', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Kiyomizu-dera,_Kyoto,_November_2016_-02.jpg', true, false),
  ('kioto-kinkaku-ji', 'kioto', 'Kita', 'Kinkaku-ji', '金閣寺', 'attraction', array['templos','historia'], 'exterior', 60, 'Pabellón de tres plantas cubierto de pan de oro que se refleja en un estanque.', 1, 35.0395, 135.7285, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Water_reflection_of_Kinkaku-ji_Temple_a_sunny_day%2C_Kyoto%2C_Japan.jpg/1280px-Water_reflection_of_Kinkaku-ji_Temple_a_sunny_day%2C_Kyoto%2C_Japan.jpg', 'Basile Morin', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Water_reflection_of_Kinkaku-ji_Temple_a_sunny_day,_Kyoto,_Japan.jpg', true, false),
  ('kioto-ginkaku-ji', 'kioto', 'Sakyō', 'Ginkaku-ji', '銀閣寺', 'attraction', array['templos','naturaleza'], 'exterior', 60, 'Templo del siglo XV con un jardín de arena y musgo, al inicio del Camino de la Filosofía.', 2, 35.026667, 135.798333, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fb/Silver_Pavilion_%28Ginkaku%29_20260921.jpg/1280px-Silver_Pavilion_%28Ginkaku%29_20260921.jpg', '掬茶', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Silver_Pavilion_(Ginkaku)_20260921.jpg', true, false),
  ('kioto-arashiyama-bambu', 'kioto', 'Arashiyama', 'Bosque de bambú de Arashiyama', '嵐山竹林の小径', 'nature', array['naturaleza'], 'exterior', 45, 'Sendero entre bambúes de veinte metros; hay que ir antes de las ocho para evitar la multitud.', 1, 35.009465, 135.666772, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/97/2021_Sagano_Bamboo_forest_in_Arashiyama%2C_Kyoto%2C_Japan.jpg/1280px-2021_Sagano_Bamboo_forest_in_Arashiyama%2C_Kyoto%2C_Japan.jpg', 'Naokijp', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:2021_Sagano_Bamboo_forest_in_Arashiyama,_Kyoto,_Japan.jpg', true, false),
  ('kioto-tenryu-ji', 'kioto', 'Arashiyama', 'Tenryū-ji', '天龍寺', 'attraction', array['templos','naturaleza'], 'mixto', 75, 'Templo zen con un jardín de estanque del siglo XIV y salida directa al bosque de bambú.', 2, 35.01599, 135.67379, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/42/Tenryuji_Kyoto.jpg/1280px-Tenryuji_Kyoto.jpg', 'osakaosaka', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Tenryuji_Kyoto.jpg', true, false),
  ('kioto-nijo', 'kioto', 'Nakagyō', 'Castillo de Nijō', '二条城', 'attraction', array['historia','arte'], 'mixto', 90, 'Residencia del shogun con suelos de ruiseñor y puertas pintadas sobre pan de oro.', 2, 35.014167, 135.7475, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Nijo_Castle.jpg/1280px-Nijo_Castle.jpg', 'Keith Pomakis', 'CC BY-SA 2.5', 'https://commons.wikimedia.org/wiki/File:Nijo_Castle.jpg', true, false),
  ('kioto-gion', 'kioto', 'Gion', 'Gion y Hanamikōji', '祇園', 'attraction', array['historia','noche'], 'exterior', 90, 'Calles de casas de té de madera donde a veces se ve a una maiko camino de su cita.', 1, 35.00349, 135.77505, null, 'https://upload.wikimedia.org/wikipedia/commons/3/33/Hanamikoji-dori.jpg', 'xiquinhosilva', 'CC BY 2.0', 'https://commons.wikimedia.org/wiki/File:Hanamikoji-dori.jpg', true, false),
  ('kioto-nishiki', 'kioto', 'Nakagyō', 'Mercado Nishiki', '錦市場', 'food', array['comida','compras'], 'mixto', 75, 'Calle cubierta de 400 metros con encurtidos, tofu, tamagoyaki y cuchillos de cocina.', 1, 35.005028, 135.766139, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c7/Nishiki_ichiba_kyoto.jpg/1280px-Nishiki_ichiba_kyoto.jpg', 'Pitan', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Nishiki_ichiba_kyoto.jpg', true, false),
  ('kioto-camino-filosofia', 'kioto', 'Sakyō', 'Camino de la Filosofía', '哲学の道', 'nature', array['naturaleza','templos'], 'exterior', 60, 'Paseo de dos kilómetros junto a un canal entre Ginkaku-ji y Nanzen-ji, bordeado de cerezos.', 2, 35.025128, 135.796167, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Japan_Kyoto_philosophers_walk_DSC00297.jpg/1280px-Japan_Kyoto_philosophers_walk_DSC00297.jpg', 'David Monniaux', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Japan_Kyoto_philosophers_walk_DSC00297.jpg', true, false),
  ('kioto-sanjusangendo', 'kioto', 'Higashiyama', 'Sanjūsangen-dō', '三十三間堂', 'attraction', array['templos','arte'], 'interior', 45, 'Salón de 120 metros con mil estatuas de Kannon de madera dorada alineadas.', 2, 34.987885, 135.771713, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Sanjusangendo_temple01s1408.jpg/1280px-Sanjusangendo_temple01s1408.jpg', '663highland', 'CC BY 2.5', 'https://commons.wikimedia.org/wiki/File:Sanjusangendo_temple01s1408.jpg', true, false),
  ('kioto-tofuku-ji', 'kioto', 'Higashiyama', 'Tōfuku-ji', '東福寺', 'attraction', array['templos','naturaleza'], 'exterior', 60, 'Templo zen con un valle de arces visible desde un puente de madera a mediados de noviembre.', 3, 34.975707, 135.773676, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f2/TofukujiSanmon.jpg/1280px-TofukujiSanmon.jpg', 'PlusMinus', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:TofukujiSanmon.jpg', true, false),
  ('kioto-yasaka', 'kioto', 'Gion', 'Santuario de Yasaka', '八坂神社', 'attraction', array['templos','noche'], 'exterior', 30, 'Santuario al final de la calle Shijō, con cientos de linternas que se encienden al caer la noche.', 2, 35.003645, 135.778529, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/25/Kyoto_Yasaka-jinja_B%C3%BChne_%26_Nebentor_2.jpg/1280px-Kyoto_Yasaka-jinja_B%C3%BChne_%26_Nebentor_2.jpg', 'Zairon', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Kyoto_Yasaka-jinja_B%C3%BChne_%26_Nebentor_2.jpg', true, false),
  ('kioto-pontocho', 'kioto', 'Nakagyō', 'Pontochō', '先斗町', 'food', array['comida','noche'], 'exterior', 90, 'Callejón estrecho junto al río Kamo con restaurantes de kaiseki y terrazas en verano.', 2, 35.00796, 135.77111, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Pontocho_by_Wolfiewolf_in_Nabeyacho%2C_Kyoto.jpg/1280px-Pontocho_by_Wolfiewolf_in_Nabeyacho%2C_Kyoto.jpg', 'Wolfiewolf from Pontocho street in Nakagyo, Kyoto', 'CC BY 2.0', 'https://commons.wikimedia.org/wiki/File:Pontocho_by_Wolfiewolf_in_Nabeyacho,_Kyoto.jpg', true, false),
  ('kioto-nanzen-ji', 'kioto', 'Sakyō', 'Nanzen-ji', '南禅寺', 'attraction', array['templos','historia'], 'mixto', 60, 'Templo zen con una gran puerta Sanmon y un acueducto de ladrillo del siglo XIX.', 3, 35.011111, 135.794167, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/251213_Nanzen-ji_Kyoto_Japan01s3.jpg/1280px-251213_Nanzen-ji_Kyoto_Japan01s3.jpg', '663highland', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:251213_Nanzen-ji_Kyoto_Japan01s3.jpg', true, false),
  ('kioto-palacio-imperial', 'kioto', 'Kamigyō', 'Palacio Imperial de Kioto', '京都御所', 'attraction', array['historia','naturaleza'], 'mixto', 75, 'Antigua residencia del emperador, hoy abierta sin cita previa dentro de un gran parque.', 3, 35.025278, 135.762222, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Kyoto-gosho_Kenreimon_%28open%29.JPG/1280px-Kyoto-gosho_Kenreimon_%28open%29.JPG', 'Saigen Jiro', 'CC0', 'https://commons.wikimedia.org/wiki/File:Kyoto-gosho_Kenreimon_(open).JPG', true, false),
  ('kioto-ryoan-ji', 'kioto', 'Ukyō', 'Ryōan-ji', '龍安寺', 'attraction', array['templos','arte'], 'mixto', 45, 'Jardín seco con quince piedras sobre grava; desde ningún punto se ven todas a la vez.', 3, 35.034444, 135.718333, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/250201_Ryoan-ji_Kyoto_Japan06s3.jpg/1280px-250201_Ryoan-ji_Kyoto_Japan06s3.jpg', '663highland', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:250201_Ryoan-ji_Kyoto_Japan06s3.jpg', true, false),
  ('kioto-kurama', 'kioto', 'Kurama', 'Kurama-dera y Kibune', '鞍馬寺', 'nature', array['naturaleza','templos'], 'exterior', 240, 'Ruta de montaña de Kurama a Kibune entre cedros, con restaurantes sobre el río en verano.', 3, 35.118061, 135.770742, null, 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Kurama-dera_sanmon.jpg/1280px-Kurama-dera_sanmon.jpg', 'KENPEI', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Kurama-dera_sanmon.jpg', true, false)
on conflict (slug) do update set
  city = excluded.city,
  area = excluded.area,
  name = excluded.name,
  name_ja = excluded.name_ja,
  category = excluded.category,
  tastes = excluded.tastes,
  setting = excluded.setting,
  stay_min = excluded.stay_min,
  why = excluded.why,
  rank = excluded.rank,
  lat = excluded.lat,
  lng = excluded.lng,
  google_place_id = excluded.google_place_id,
  photo_url = excluded.photo_url,
  photo_author = excluded.photo_author,
  photo_license = excluded.photo_license,
  photo_source = excluded.photo_source,
  published = excluded.published,
  updated_at = now();
