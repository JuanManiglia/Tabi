-- 060: platos típicos por ciudad (catalog_dishes) y los tres teamLab que faltaban
-- en el catálogo. Las fotos se cargan aparte. Se puede repetir: los platos se
-- actualizan por slug sin tocar las columnas de foto.

create table if not exists public.catalog_dishes (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  city text not null,
  name text not null,
  name_ja text,
  kind text not null check (kind in ('plato', 'dulce', 'bebida')),
  why text not null,
  rank smallint not null check (rank between 1 and 3),
  photo_url text,
  photo_author text,
  photo_license text,
  photo_source text,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists catalog_dishes_city_idx on public.catalog_dishes (city);

alter table public.catalog_dishes enable row level security;

drop policy if exists catalog_dishes_select_published on public.catalog_dishes;
create policy catalog_dishes_select_published on public.catalog_dishes
  for select to anon, authenticated
  using (published);

drop policy if exists catalog_dishes_select_admin on public.catalog_dishes;
create policy catalog_dishes_select_admin on public.catalog_dishes
  for select to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_dishes_insert_admin on public.catalog_dishes;
create policy catalog_dishes_insert_admin on public.catalog_dishes
  for insert to authenticated
  with check (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_dishes_update_admin on public.catalog_dishes;
create policy catalog_dishes_update_admin on public.catalog_dishes
  for update to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.app_admins where user_id = auth.uid()));

drop policy if exists catalog_dishes_delete_admin on public.catalog_dishes;
create policy catalog_dishes_delete_admin on public.catalog_dishes
  for delete to authenticated
  using (exists (select 1 from public.app_admins where user_id = auth.uid()));

insert into public.catalog_dishes (slug, city, name, name_ja, kind, why, rank)
values
  ('tokio-sushi-estilo-edo', 'tokio', 'Sushi estilo Edo', '江戸前寿司', 'plato', 'Nigiri de pescado marinado o curado, nacido en el Tokio del siglo XIX como comida rápida.', 1),
  ('tokio-ramen-de-shoyu', 'tokio', 'Ramen de shōyu', '醤油ラーメン', 'plato', 'Fideos en caldo claro de soja, el estilo clásico de Tokio, en barras donde se pide por máquina.', 1),
  ('tokio-monjayaki', 'tokio', 'Monjayaki', 'もんじゃ焼き', 'plato', 'Masa líquida a la plancha que se come con espátula; en la calle Monja de Tsukishima.', 2),
  ('tokio-tempura', 'tokio', 'Tempura', '天ぷら', 'plato', 'Marisco y verduras rebozados y fritos al momento; en Tokio, con aceite de sésamo.', 2),
  ('tokio-tonkatsu', 'tokio', 'Tonkatsu', 'とんかつ', 'plato', 'Chuleta de cerdo empanada con col en tiras, un clásico de la cocina occidentalizada de Tokio.', 2),
  ('tokio-unadon', 'tokio', 'Unadon', '鰻丼', 'plato', 'Anguila glaseada sobre arroz; al estilo de Tokio se cuece al vapor antes de asarla y queda muy tierna.', 2),
  ('tokio-ningyo-yaki', 'tokio', 'Ningyō-yaki', '人形焼', 'dulce', 'Bizcochitos con forma de farol o pagoda rellenos de anko, hechos al momento en Asakusa.', 3),
  ('tokio-hoppy', 'tokio', 'Hoppy', 'ホッピー', 'bebida', 'Bebida con sabor a cerveza que se mezcla con shōchū, típica de las tabernas populares de Tokio.', 3),
  ('kioto-kaiseki', 'kioto', 'Kaiseki', '懐石料理', 'plato', 'Menú de pequeños platos de temporada muy cuidados; la alta cocina que nació en Kioto.', 1),
  ('kioto-matcha-de-uji', 'kioto', 'Matcha de Uji', '宇治抹茶', 'bebida', 'Té verde en polvo batido, cultivado en la vecina Uji y servido en casas de té de la ciudad.', 1),
  ('kioto-yudofu', 'kioto', 'Yudōfu', '湯豆腐', 'plato', 'Tofu calentado en caldo de alga, famoso junto a los templos de Nanzen-ji y Arashiyama.', 2),
  ('kioto-yatsuhashi', 'kioto', 'Yatsuhashi', '八ツ橋', 'dulce', 'Triángulos de masa de arroz con canela rellenos de anko, el recuerdo dulce de Kioto.', 2),
  ('kioto-obanzai', 'kioto', 'Obanzai', 'おばんざい', 'plato', 'Platillos caseros de verduras, tofu y pescado, la cocina diaria de las familias de Kioto.', 2),
  ('kioto-nishin-soba', 'kioto', 'Nishin soba', 'にしんそば', 'plato', 'Soba en caldo con arenque guisado en dulce, ideado en Kioto cuando no llegaba pescado fresco.', 3),
  ('kioto-saba-zushi', 'kioto', 'Saba-zushi', '鯖寿司', 'plato', 'Sushi prensado de caballa curada, herencia del pescado que llegaba en salazón desde el mar.', 3),
  ('osaka-takoyaki', 'osaka', 'Takoyaki', 'たこ焼き', 'plato', 'Bolas de masa con pulpo recién hechas en plancha; nacieron en Osaka y se venden en cada esquina.', 1),
  ('osaka-okonomiyaki', 'osaka', 'Okonomiyaki', 'お好み焼き', 'plato', 'Tortita a la plancha con col y lo que elijas, mezclado en la masa al estilo de Osaka.', 1),
  ('osaka-kushikatsu', 'osaka', 'Kushikatsu', '串カツ', 'plato', 'Brochetas empanadas y fritas de Shinsekai; la salsa es común y no se moja dos veces.', 2),
  ('osaka-kitsune-udon', 'osaka', 'Kitsune udon', 'きつねうどん', 'plato', 'Udon en caldo suave con tofu frito dulce, un plato que se originó en Osaka.', 2),
  ('osaka-butaman', 'osaka', 'Butaman', '豚まん', 'plato', 'Bollo al vapor relleno de cerdo y cebolla, el tentempié que los de Osaka llevan a casa.', 2),
  ('osaka-negiyaki', 'osaka', 'Negiyaki', 'ねぎ焼き', 'plato', 'Primo del okonomiyaki con montones de cebolleta en lugar de col y salsa de soja.', 3),
  ('osaka-mix-juice', 'osaka', 'Mix juice', 'ミックスジュース', 'bebida', 'Batido de plátano, melocotón y leche, un clásico de las cafeterías antiguas de Osaka.', 3),
  ('nara-kakinoha-zushi', 'nara', 'Kakinoha-zushi', '柿の葉寿司', 'plato', 'Sushi de caballa o salmón envuelto en hoja de caqui, que lo conservaba tierra adentro.', 1),
  ('nara-mochi-de-yomogi', 'nara', 'Mochi de yomogi', 'よもぎ餅', 'dulce', 'Mochi verde de artemisa relleno de anko, majado a toda velocidad en las tiendas de Nara.', 1),
  ('nara-somen-de-miwa', 'nara', 'Sōmen de Miwa', '三輪そうめん', 'plato', 'Fideos finísimos de Miwa, al sur de Nara, considerada la cuna del sōmen japonés.', 2),
  ('nara-sake-de-nara', 'nara', 'Sake de Nara', '奈良の日本酒', 'bebida', 'Nara se tiene por cuna del sake refinado; se cata en bodegas cercanas al parque.', 2),
  ('koyasan-shojin-ryori', 'koyasan', 'Shōjin ryōri', '精進料理', 'plato', 'Cocina vegetariana budista servida en los templos donde se duerme en Kōyasan.', 1),
  ('koyasan-goma-dofu', 'koyasan', 'Goma-dōfu', 'ごま豆腐', 'plato', 'Cuajado cremoso de sésamo y kudzu, la especialidad que los monjes de Kōyasan afinaron.', 1),
  ('koyasan-koya-dofu', 'koyasan', 'Kōya-dōfu', '高野豆腐', 'plato', 'Tofu liofilizado por el frío del monte y guisado en caldo, que toma su nombre de Kōyasan.', 2),
  ('koyasan-yakimochi', 'koyasan', 'Yakimochi', 'やきもち', 'dulce', 'Pastelito de arroz tostado a la plancha y relleno de anko, para reponer fuerzas entre templos.', 3),
  ('nikko-yuba', 'nikko', 'Yuba', '湯波', 'plato', 'Nata de la leche de soja en láminas, herencia de los monjes y orgullo de la cocina de Nikkō.', 1),
  ('nikko-kakigori-de-hielo-natural', 'nikko', 'Kakigōri de hielo natural', '天然氷のかき氷', 'dulce', 'Hielo raspado muy fino hecho con agua de montaña congelada al aire libre durante el invierno.', 2),
  ('nikko-manju-de-yuba-frito', 'nikko', 'Manjū de yuba frito', '揚げゆばまんじゅう', 'dulce', 'Bollito de anko envuelto en masa con yuba, frito y con una pizca de sal; se come paseando.', 2),
  ('nikko-yokan-de-nikko', 'nikko', 'Yōkan de Nikkō', '日光羊羹', 'dulce', 'Gelatina firme de judía roja hecha con el agua de la zona, dulce de peregrinos desde hace siglos.', 3),
  ('kamakura-shirasu-don', 'kamakura', 'Shirasu-don', 'しらす丼', 'plato', 'Arroz con boquerones diminutos, crudos o hervidos, recién pescados en la bahía de Sagami.', 1),
  ('kamakura-kenchin-jiru', 'kamakura', 'Kenchin-jiru', 'けんちん汁', 'plato', 'Sopa de verduras y tofu que se atribuye al templo zen Kenchō-ji de Kamakura.', 2),
  ('kamakura-hato-sable', 'kamakura', 'Hato sablé', '鳩サブレー', 'dulce', 'Galleta de mantequilla con forma de paloma, el dulce más famoso de Kamakura.', 2),
  ('kamakura-helado-de-boniato-morado', 'kamakura', 'Helado de boniato morado', '紫いもソフト', 'dulce', 'Helado suave de color violeta que se toma recorriendo la calle Komachi-dōri.', 3),
  ('hakone-huevos-negros-de-owakudani', 'hakone', 'Huevos negros de Ōwakudani', '黒たまご', 'plato', 'Huevos cocidos en aguas sulfurosas que ennegrecen la cáscara; se venden en el valle volcánico.', 1),
  ('hakone-soba-con-jinenjo', 'hakone', 'Soba con jinenjo', '自然薯そば', 'plato', 'Fideos de trigo sarraceno con ñame silvestre rallado, especialidad de Hakone-Yumoto.', 2),
  ('hakone-yumochi', 'hakone', 'Yumochi', '湯もち', 'dulce', 'Mochi muy blando con yuzu y trocitos de yōkan, creado en una confitería de Hakone-Yumoto.', 3),
  ('kawaguchiko-hoto', 'kawaguchiko', 'Hōtō', 'ほうとう', 'plato', 'Guiso de miso con fideos anchos y calabaza, el plato de montaña de Yamanashi para el frío.', 1),
  ('kawaguchiko-udon-de-yoshida', 'kawaguchiko', 'Udon de Yoshida', '吉田うどん', 'plato', 'Udon muy firme con col y carne, propio de Fujiyoshida, a los pies del Fuji.', 2),
  ('kawaguchiko-shingen-mochi', 'kawaguchiko', 'Shingen mochi', '信玄餅', 'dulce', 'Mochi con harina de soja tostada y sirope de azúcar moreno, el dulce de Yamanashi.', 2),
  ('kawaguchiko-vino-koshu', 'kawaguchiko', 'Vino Koshu', '甲州ワイン', 'bebida', 'Blanco ligero de la uva autóctona koshu, de Yamanashi, la principal región vinícola de Japón.', 3),
  ('takayama-ternera-de-hida', 'takayama', 'Ternera de Hida', '飛騨牛', 'plato', 'Wagyu veteado de la región, en brochetas, sushi o a la parrilla en el casco antiguo.', 1),
  ('takayama-mitarashi-dango', 'takayama', 'Mitarashi dango', 'みたらし団子', 'dulce', 'Brochetas de bolitas de arroz a la brasa; en Takayama se pintan con soja sin azúcar.', 2),
  ('takayama-ramen-de-takayama', 'takayama', 'Ramen de Takayama', '高山ラーメン', 'plato', 'Fideos finos y rizados en caldo de soja ligero, llamados aquí chūka soba.', 2),
  ('takayama-hoba-miso', 'takayama', 'Hōba miso', '朴葉味噌', 'plato', 'Miso con cebolleta y setas asado sobre una hoja de magnolia, típico de las montañas de Hida.', 2),
  ('takayama-sake-de-takayama', 'takayama', 'Sake de Takayama', '飛騨の地酒', 'bebida', 'Las bodegas del barrio de Sanmachi ofrecen catas del sake hecho con agua fría de los Alpes.', 3),
  ('kanazawa-kaisen-don', 'kanazawa', 'Kaisen-don', '海鮮丼', 'plato', 'Cuenco de arroz cubierto de pescado y marisco del mar de Japón, estrella del mercado Ōmichō.', 1),
  ('kanazawa-jibuni', 'kanazawa', 'Jibuni', '治部煮', 'plato', 'Guiso de pato con verduras en caldo espeso con wasabi, receta de la antigua cocina samurái.', 2),
  ('kanazawa-nodoguro', 'kanazawa', 'Nodoguro', 'のどぐろ', 'plato', 'Pescado de carne grasa y delicada, a la brasa o en sushi, muy apreciado en Kanazawa.', 2),
  ('kanazawa-helado-con-pan-de-oro', 'kanazawa', 'Helado con pan de oro', '金箔ソフト', 'dulce', 'Helado envuelto en una lámina de oro comestible; Kanazawa produce casi todo el pan de oro japonés.', 2),
  ('kanazawa-wagashi-de-kanazawa', 'kanazawa', 'Wagashi de Kanazawa', '金沢の和菓子', 'dulce', 'Dulces de té de estación, fruto de la tradición del té que cultivaron sus señores feudales.', 3),
  ('hiroshima-okonomiyaki-de-hiroshima', 'hiroshima', 'Okonomiyaki de Hiroshima', '広島風お好み焼き', 'plato', 'Se monta por capas, con mucha col y fideos, y se prensa en la plancha sin mezclar.', 1),
  ('hiroshima-dotenabe-de-ostras', 'hiroshima', 'Dotenabe de ostras', '牡蠣の土手鍋', 'plato', 'Ostras de la bahía cocidas en una olla con los bordes untados de miso.', 1),
  ('hiroshima-tantanmen-sin-caldo', 'hiroshima', 'Tantanmen sin caldo', '汁なし担々麺', 'plato', 'Fideos picantes con carne y pimienta sanshō que se remueven bien; la moda local.', 2),
  ('hiroshima-limonada-de-setouchi', 'hiroshima', 'Limonada de Setouchi', '瀬戸内レモネード', 'bebida', 'Hecha con limones del mar Interior; Hiroshima es la mayor productora de Japón.', 3),
  ('miyajima-anago-meshi', 'miyajima', 'Anago-meshi', 'あなごめし', 'plato', 'Arroz cubierto de congrio asado y glaseado, el plato que nació frente a la isla.', 1),
  ('miyajima-momiji-manju', 'miyajima', 'Momiji manjū', 'もみじ饅頭', 'dulce', 'Bizcocho con forma de hoja de arce relleno de anko o crema, creado en Miyajima.', 1),
  ('miyajima-ostras-a-la-parrilla', 'miyajima', 'Ostras a la parrilla', '焼き牡蠣', 'plato', 'Ostras de Hiroshima asadas en su concha en los puestos de la calle Omotesandō.', 2),
  ('miyajima-nigiri-ten', 'miyajima', 'Nigiri-ten', 'にぎり天', 'plato', 'Brocheta de pasta de pescado frita, a veces con queso u ostra, para comer paseando.', 3)
on conflict (slug) do update set
  city = excluded.city, name = excluded.name, name_ja = excluded.name_ja, kind = excluded.kind,
  why = excluded.why, rank = excluded.rank, published = excluded.published, updated_at = now();

insert into public.catalog_places (slug, city, area, name, name_ja, category, tastes, setting, stay_min, why, rank, lat, lng, passing, published)
values
  ('tokio-teamlab-borderless', 'tokio', 'Azabudai', 'teamLab Borderless', 'チームラボボーダレス', 'attraction', array['arte','moderna'], 'interior', 150, 'Museo de arte digital sin recorrido fijo en Azabudai Hills: las obras pasan de una sala a otra.', 2, 35.662002, 139.743418, false, true),
  ('osaka-teamlab-botanical', 'osaka', 'Nagai', 'teamLab Botanical Garden Osaka', 'チームラボ ボタニカルガーデン 大阪', 'attraction', array['arte','moderna'], 'exterior', 90, 'Jardín botánico del parque Nagai que al anochecer se ilumina con obras de arte interactivas.', 2, 34.611119, 135.520557, false, true),
  ('kioto-teamlab-biovortex', 'kioto', 'Estación de Kioto', 'teamLab Biovortex Kyoto', 'チームラボ バイオヴォルテックス 京都', 'attraction', array['arte','moderna'], 'interior', 150, 'Gran museo de arte digital inmersivo abierto en 2025, a un paseo de la estación de Kioto.', 2, 34.983746, 135.765418, false, true)
on conflict (slug) do nothing;
