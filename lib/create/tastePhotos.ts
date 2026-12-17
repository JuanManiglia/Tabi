import type { CatalogPhoto, Taste } from './types'

// Fotos de cada gusto para el primer mazo (Wikimedia Commons, con autor y licencia).
export const TASTE_PHOTOS: Record<Taste, CatalogPhoto[]> = {
  templos: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/GIO_-_Yasaka_Pagoda_seen_from_Higashiyama_near_Gion%2C_Kyoto%2C_Japan%2C_2015.jpg/960px-GIO_-_Yasaka_Pagoda_seen_from_Higashiyama_near_Gion%2C_Kyoto%2C_Japan%2C_2015.jpg","author":"Josep M. Gracia","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:GIO_-_Yasaka_Pagoda_seen_from_Higashiyama_near_Gion,_Kyoto,_Japan,_2015.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Itsukushima_Gate.jpg/1280px-Itsukushima_Gate.jpg","author":"JordyMeow","license":"CC BY-SA 3.0","source":"https://commons.wikimedia.org/wiki/File:Itsukushima_Gate.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/c/c6/Ryoan-ji_National_Treasure_World_heritage_Kyoto_%E5%9B%BD%E5%AE%9D%E3%83%BB%E4%B8%96%E7%95%8C%E9%81%BA%E7%94%A3_%E9%BE%8D%E5%AE%89%E5%AF%BA_%E4%BA%AC%E9%83%BD07.JPG/1280px-Ryoan-ji_National_Treasure_World_heritage_Kyoto_%E5%9B%BD%E5%AE%9D%E3%83%BB%E4%B8%96%E7%95%8C%E9%81%BA%E7%94%A3_%E9%BE%8D%E5%AE%89%E5%AF%BA_%E4%BA%AC%E9%83%BD07.JPG","author":"Nekosuki","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:Ryoan-ji_National_Treasure_World_heritage_Kyoto_%E5%9B%BD%E5%AE%9D%E3%83%BB%E4%B8%96%E7%95%8C%E9%81%BA%E7%94%A3_%E9%BE%8D%E5%AE%89%E5%AF%BA_%E4%BA%AC%E9%83%BD07.JPG"},
  ],
  naturaleza: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/9/95/Lake_Kawaguchiko_Sakura_Mount_Fuji_3.JPG/1280px-Lake_Kawaguchiko_Sakura_Mount_Fuji_3.JPG","author":"Midori","license":"CC BY 3.0","source":"https://commons.wikimedia.org/wiki/File:Lake_Kawaguchiko_Sakura_Mount_Fuji_3.JPG"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Arashiyama_Bamboo_Grove_%2844050138950%29.jpg/1280px-Arashiyama_Bamboo_Grove_%2844050138950%29.jpg","author":"Benh LIEU SONG from Torcy, France","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:Arashiyama_Bamboo_Grove_(44050138950).jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Shinnyodo%2C_Kyoto_-_Shinnyodo7781.jpg/1280px-Shinnyodo%2C_Kyoto_-_Shinnyodo7781.jpg","author":"lumoplank","license":"CC0","source":"https://commons.wikimedia.org/wiki/File:Shinnyodo,_Kyoto_-_Shinnyodo7781.jpg"},
  ],
  comida: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/A_bowl_of_tonkotsu_ramen_at_Ichiran_in_Tokyo_in_July_2026.jpg/1280px-A_bowl_of_tonkotsu_ramen_at_Ichiran_in_Tokyo_in_July_2026.jpg","author":"Gatorfan252525","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:A_bowl_of_tonkotsu_ramen_at_Ichiran_in_Tokyo_in_July_2026.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Shio_ramen_from_Ryukyu_Ramen_Tondou%2C_Shin-Yokohama.jpg/960px-Shio_ramen_from_Ryukyu_Ramen_Tondou%2C_Shin-Yokohama.jpg","author":"Yuet Man Lee","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:Shio_ramen_from_Ryukyu_Ramen_Tondou,_Shin-Yokohama.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/1/19/Nigiri_Moriawase_%28Sushi_Sei%29_%2842217840971%29.jpg/1280px-Nigiri_Moriawase_%28Sushi_Sei%29_%2842217840971%29.jpg","author":"Asok5 from Budapest, Hungary","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:Nigiri_Moriawase_(Sushi_Sei)_(42217840971).jpg"},
  ],
  moderna: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/42/Backstreet_Shinjuku_-_Flickr_-_ckemp.jpg/1280px-Backstreet_Shinjuku_-_Flickr_-_ckemp.jpg","author":"Christopher Kemp from Seattle, US","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:Backstreet_Shinjuku_-_Flickr_-_ckemp.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/d/d9/Shibuya_Scramble_Crossing_%2831000739560%29.jpg/1280px-Shibuya_Scramble_Crossing_%2831000739560%29.jpg","author":"Yoshikazu TAKADA from Tokyo, Japan","license":"CC BY 2.0","source":"https://commons.wikimedia.org/wiki/File:Shibuya_Scramble_Crossing_(31000739560).jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/d/d8/Buildings_with_colorful_neon_street_signs_at_blue_hour%2C_Shinjuku%2C_Tokyo.jpg/960px-Buildings_with_colorful_neon_street_signs_at_blue_hour%2C_Shinjuku%2C_Tokyo.jpg","author":"Basile Morin","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:Buildings_with_colorful_neon_street_signs_at_blue_hour,_Shinjuku,_Tokyo.jpg"},
  ],
  pop: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/CLUB_SEGA_Akihabara_Annex_20111122.jpg/1280px-CLUB_SEGA_Akihabara_Annex_20111122.jpg","author":"Uploader; Vantey","license":"CC BY-SA 2.1 jp","source":"https://commons.wikimedia.org/wiki/File:CLUB_SEGA_Akihabara_Annex_20111122.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Gachapon_in_Tokyo.jpg/1280px-Gachapon_in_Tokyo.jpg","author":"PanierAvide","license":"CC BY 4.0","source":"https://commons.wikimedia.org/wiki/File:Gachapon_in_Tokyo.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Sotokanda%2C_Akihabara_Electric_Town_at_night_20231114.png/1280px-Sotokanda%2C_Akihabara_Electric_Town_at_night_20231114.png","author":"Phineyes","license":"CC0","source":"https://commons.wikimedia.org/wiki/File:Sotokanda,_Akihabara_Electric_Town_at_night_20231114.png"},
  ],
  onsen: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Takanoyu_Onsen_Rotenburo_086.jpg/960px-Takanoyu_Onsen_Rotenburo_086.jpg","author":"RickardA","license":"Public domain","source":"https://commons.wikimedia.org/wiki/File:Takanoyu_Onsen_Rotenburo_086.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Yumotokan-Ogoto_onsen_Rotenburo_%E9%9C%B2%E5%A4%A9%E6%B9%AF%E5%B9%BB%E9%80%8D%E9%81%A5-Yugenshoyo_2.jpg/1280px-Yumotokan-Ogoto_onsen_Rotenburo_%E9%9C%B2%E5%A4%A9%E6%B9%AF%E5%B9%BB%E9%80%8D%E9%81%A5-Yugenshoyo_2.jpg","author":"イーゴス108","license":"CC BY-SA 3.0","source":"https://commons.wikimedia.org/wiki/File:Yumotokan-Ogoto_onsen_Rotenburo_%E9%9C%B2%E5%A4%A9%E6%B9%AF%E5%B9%BB%E9%80%8D%E9%81%A5-Yugenshoyo_2.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/1/12/Atagawa_onsen_Takami_hotel.jpg/1280px-Atagawa_onsen_Takami_hotel.jpg","author":"Masahiro Hayata from Tokyo, Japan","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:Atagawa_onsen_Takami_hotel.jpg"},
  ],
  arte: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/TeamLab_Borderless%2C_Odaiba%2C_Tokyo%2C_Japan_%2849070122548%29.jpg/1280px-TeamLab_Borderless%2C_Odaiba%2C_Tokyo%2C_Japan_%2849070122548%29.jpg","author":"Domenico Convertini from Zurich, Schweiz","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:TeamLab_Borderless,_Odaiba,_Tokyo,_Japan_(49070122548).jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Chichu_Art_Museum_Space_of_Fear_Courtyard_2025.jpg/1280px-Chichu_Art_Museum_Space_of_Fear_Courtyard_2025.jpg","author":"Fotointheworld","license":"CC BY 4.0","source":"https://commons.wikimedia.org/wiki/File:Chichu_Art_Museum_Space_of_Fear_Courtyard_2025.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/6/66/TeamLab_Borderless%2C_Odaiba%2C_Tokyo%2C_Japan_%2849070648111%29.jpg/1280px-TeamLab_Borderless%2C_Odaiba%2C_Tokyo%2C_Japan_%2849070648111%29.jpg","author":"Domenico Convertini from Zurich, Schweiz","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:TeamLab_Borderless,_Odaiba,_Tokyo,_Japan_(49070648111).jpg"},
  ],
  compras: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Asakusa_sensoji07s3200.jpg/1280px-Asakusa_sensoji07s3200.jpg","author":"663highland","license":"CC BY 2.5","source":"https://commons.wikimedia.org/wiki/File:Asakusa_sensoji07s3200.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Endoji-hommachi-dori.jpg/1280px-Endoji-hommachi-dori.jpg","author":"Kiyok","license":"CC BY-SA 3.0","source":"https://commons.wikimedia.org/wiki/File:Endoji-hommachi-dori.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Okayama_Omotecho_Shotengai_-02.jpg/1280px-Okayama_Omotecho_Shotengai_-02.jpg","author":"Aimaimyi","license":"CC BY-SA 3.0","source":"https://commons.wikimedia.org/wiki/File:Okayama_Omotecho_Shotengai_-02.jpg"},
  ],
  noche: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Omoide_yokocho_2024_various_02.jpg/1280px-Omoide_yokocho_2024_various_02.jpg","author":"Nesnad","license":"CC BY 4.0","source":"https://commons.wikimedia.org/wiki/File:Omoide_yokocho_2024_various_02.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/7/77/Golden_Gai%2C_Shinkjuku%2C_Tokyo%2C_Japan_2024.jpg/1280px-Golden_Gai%2C_Shinkjuku%2C_Tokyo%2C_Japan_2024.jpg","author":"Cory Doctorow","license":"CC BY-SA 2.0","source":"https://commons.wikimedia.org/wiki/File:Golden_Gai,_Shinkjuku,_Tokyo,_Japan_2024.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Entrance_to_Omoide_Yokocho.jpg/1280px-Entrance_to_Omoide_Yokocho.jpg","author":"Grendelkhan","license":"CC BY-SA 4.0","source":"https://commons.wikimedia.org/wiki/File:Entrance_to_Omoide_Yokocho.jpg"},
  ],
  historia: [
    {"url":"https://upload.wikimedia.org/wikipedia/commons/thumb/7/7d/Ch%C3%A2teau_de_Himeji02.jpg/1280px-Ch%C3%A2teau_de_Himeji02.jpg","author":"Bernard Gagnon","license":"CC BY-SA 3.0","source":"https://commons.wikimedia.org/wiki/File:Ch%C3%A2teau_de_Himeji02.jpg"},
    {"url":"https://upload.wikimedia.org/wikipedia/commons/b/b2/Antique_Japanese_%28samurai%29_O-Yoroi_armor_2.jpg","author":"AlkaliSoaps","license":"CC BY 2.0","source":"https://commons.wikimedia.org/wiki/File:Antique_Japanese_(samurai)_O-Yoroi_armor_2.jpg"},
  ],
}
