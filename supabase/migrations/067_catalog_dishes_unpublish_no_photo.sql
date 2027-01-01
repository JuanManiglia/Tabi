-- 067 · Despublica los 15 platos del catálogo que no tienen foto libre válida.
-- Regla del álbum: todo plato visible lleva foto. No se borran: en cuanto haya
-- foto basta con ponerla y volver a `published = true`.
-- La condición `photo_url is null` evita despublicar uno al que ya se le haya puesto foto.

update public.catalog_dishes
set published = false, updated_at = now()
where photo_url is null
  and slug in (
    'nikko-manju-de-yuba-frito',
    'kamakura-helado-de-boniato-morado',
    'kamakura-cerveza-de-kamakura',
    'hakone-yumochi',
    'hakone-yuba-don',
    'miyajima-nigiri-ten',
    'miyajima-kaki-curry-pan',
    'miyajima-anago-man',
    'tokio-sake-de-tokio',
    'osaka-hako-zushi',
    'osaka-tsurigane-manju',
    'osaka-hiyashi-ame',
    'hiroshima-hassaku-daifuku',
    'nara-yamato-cha',
    'kawaguchiko-cerveza-del-fuji'
  );

-- Comprobación: debe devolver 0 filas (ningún plato publicado sin foto).
select slug from public.catalog_dishes where published and photo_url is null;
