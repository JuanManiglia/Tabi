import { useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from '../ui'
import { SwipeDeck } from '../ui/SwipeDeck'
import type { DeckCard, DeckPhoto } from '../ui/SwipeDeck'
import { useCatalog } from '../data/catalog'
import { createDraftTrip } from '../data/draft'
import { formatDayDate, pad2 } from '../data/places'
import { CITIES, cityOf } from '@/lib/create/cities'
import { buildCityDeck, orderCities, placeScore } from '@/lib/create/deck'
import { buildDraft, maxBasesFor } from '@/lib/create/draft'
import { TASTES } from '@/lib/create/types'
import type { CatalogDish, CatalogPhoto, CatalogPlace, Pace, Taste } from '@/lib/create/types'

// Crear un viaje deslizando: días y ritmo, ciudades, gustos, lugares (ciudad por
// ciudad, con sus platos) y borrador. Todo pasa en el móvil y sin cuenta; al
// final el borrador se guarda como viaje local.

type Step = 'dias' | 'ritmo' | 'gustos' | 'ciudades' | 'lugares' | 'borrador'
const STEPS: Step[] = ['dias', 'ritmo', 'ciudades', 'gustos', 'lugares', 'borrador']

const DISH_KIND = { plato: 'PLATO TÍPICO', dulce: 'DULCE TÍPICO', bebida: 'BEBIDA TÍPICA' } as const
const DISH_ID = 'plato:'
const dayWord = (n: number) => (n === 1 ? '1 DÍA' : `${n} DÍAS`)

const TASTE_TEXT: Record<Taste, { title: string; body: string }> = {
  templos: { title: 'Templos y santuarios', body: 'Pagodas, jardines zen y caminos de torii.' },
  naturaleza: { title: 'Naturaleza', body: 'Montañas, bosques de bambú y jardines.' },
  comida: { title: 'Comer', body: 'Mercados, ramen, sushi e izakayas.' },
  moderna: { title: 'Ciudad moderna', body: 'Rascacielos, neones y miradores.' },
  pop: { title: 'Anime y cultura pop', body: 'Akihabara, manga, recreativos y Ghibli.' },
  onsen: { title: 'Onsen y relax', body: 'Baños termales y ryokan.' },
  arte: { title: 'Arte y museos', body: 'Museos, arte digital y arquitectura.' },
  compras: { title: 'Compras', body: 'Barrios comerciales, papelerías y segunda mano.' },
  noche: { title: 'Vida nocturna', body: 'Callejones de bares y karaoke.' },
  historia: { title: 'Historia', body: 'Castillos, barrios antiguos y samuráis.' },
}

const PACES: { key: Pace; title: string; body: string }[] = [
  { key: 'relajado', title: 'Relajado', body: 'Hasta 3 paradas al día. Tiempo para perderse y sentarse.' },
  { key: 'equilibrado', title: 'Equilibrado', body: 'Unas 4 paradas al día. Lo normal en un primer viaje.' },
  { key: 'intenso', title: 'Intenso', body: 'Hasta 6 paradas al día. Verlo todo, descansar a la vuelta.' },
]

const deckPhoto = (p: CatalogPhoto): DeckPhoto => ({ url: p.url, credit: p.author || p.license ? [p.author, p.license].filter(Boolean).join(' · ') : null })
const photosOf = (p: CatalogPlace): DeckPhoto[] => (p.photos ?? []).map(deckPhoto)

// 'DD/MM/AAAA' → 'YYYY-MM-DD', o null si no es una fecha real.
function parseDate(text: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim())
  if (!m) return null
  const d = Number(m[1])
  const mo = Number(m[2])
  const y = Number(m[3])
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return `${y}-${pad2(mo)}-${pad2(d)}`
}

export default function Crear() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const catalog = useCatalog()

  const [step, setStep] = useState<Step>('dias')
  const [days, setDays] = useState(10)
  const [dateText, setDateText] = useState('')
  const [pace, setPace] = useState<Pace>('equilibrado')
  const [tastes, setTastes] = useState<Taste[]>([])
  const [cityCardAt, setCityCardAt] = useState(0)
  const [chosen, setChosen] = useState<string[]>([])
  const [cityIdx, setCityIdx] = useState(0)
  const [cardAt, setCardAt] = useState(0)
  const [likedIds, setLikedIds] = useState<string[]>([])
  const [rejectedIds, setRejectedIds] = useState<string[]>([])
  const [likedDishIds, setLikedDishIds] = useState<string[]>([])
  // Ajustes hechos sobre el borrador: ciudades que siguen en el viaje, días fijados
  // a mano (el último tocado al final) y lugares de los días quitados.
  const [tripCities, setTripCities] = useState<string[]>([])
  const [fixes, setFixes] = useState<{ city: string; days: number }[]>([])
  const [excluded, setExcluded] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const startDate = parseDate(dateText)
  const dateBad = dateText.trim() !== '' && !startDate

  // Una carta por ciudad, en orden de ruta, con las portadas de sus imprescindibles.
  const cityCards: DeckCard[] = useMemo(() => orderCities(CITIES.map(c => c.key)).map(key => {
    const c = cityOf(key)!
    const from = (c.dayTripFrom ?? []).map(b => cityOf(b)?.name ?? b)
    const photos = catalog.places
      .filter(p => p.city === key && !p.passing && p.photoUrl)
      .sort((x, y) => x.rank - y.rank || (x.slug < y.slug ? -1 : 1))
      .slice(0, 4)
      .flatMap(p => photosOf(p).slice(0, 1))
    return {
      id: key,
      title: c.name,
      kicker: from.length > 0 ? `EXCURSIÓN DE UN DÍA · DESDE ${from.join(' O ').toUpperCase()}` : `${dayWord(c.minNights)} COMO MÍNIMO`,
      body: c.blurb,
      photos,
    }
  }).filter(c => catalog.places.some(p => p.city === c.id && !p.passing)), [catalog.places])

  // Ciudades donde se duerme entre las elegidas: una excursión no cuenta si su base también va.
  const basesOf = (keys: string[]) => keys.filter(k => !(cityOf(k)?.dayTripFrom ?? []).some(b => keys.includes(b))).length
  const fit = maxBasesFor(days)

  // Los mazos se fijan al terminar de elegir ciudades: uno por ciudad, en orden
  // de ruta. Las paradas de paso no se preguntan: las coloca el borrador.
  const ordered = useMemo(() => orderCities(chosen), [chosen])
  const cityDecks = useMemo(() => ordered.map(city => buildCityDeck({ city, places: catalog.places, dishes: catalog.dishes, tastes, days, cityCount: ordered.length })), [ordered, catalog.places, catalog.dishes, tastes, days])
  const city = ordered[cityIdx]
  const cityName = city ? cityOf(city)?.name ?? city : ''
  const cards: DeckCard[] = useMemo(() => (cityDecks[cityIdx] ?? []).map(c => c.kind === 'place' ? {
    id: c.place.id,
    title: c.place.name,
    kicker: [cityOf(c.place.city)?.name ?? c.place.city, c.place.area].filter(Boolean).join(' · ').toUpperCase(),
    body: c.place.why,
    photos: photosOf(c.place),
  } : {
    id: DISH_ID + c.dish.id,
    title: c.dish.name,
    kicker: `${DISH_KIND[c.dish.kind]} · ${(cityOf(c.dish.city)?.name ?? c.dish.city).toUpperCase()}`,
    body: c.dish.why,
    photos: c.dish.photoUrl ? [deckPhoto({ url: c.dish.photoUrl, author: c.dish.photoAuthor, license: c.dish.photoLicense, source: c.dish.photoSource })] : [],
  }), [cityDecks, cityIdx])
  const onDish = (cards[cardAt]?.id ?? '').startsWith(DISH_ID)

  const draft = useMemo(() => {
    if (step !== 'borrador') return null
    const liked = catalog.places.filter(p => likedIds.includes(p.id))
    // Para rellenar: lo que no se eligió pero tampoco se rechazó, lo más afín primero.
    const extras = catalog.places
      .filter(p => !likedIds.includes(p.id) && !rejectedIds.includes(p.id))
      .sort((x, y) => placeScore(y, tastes) - placeScore(x, tastes) || x.rank - y.rank || (x.slug < y.slug ? -1 : x.slug > y.slug ? 1 : 0))
    // Siempre queda una ciudad sin fijar, de donde salen o adonde van los días:
    // si el usuario las ha tocado todas, se sueltan las más antiguas.
    const live = fixes.filter(f => tripCities.includes(f.city))
    const kept = live.slice(Math.max(0, live.length - Math.max(0, tripCities.length - 1)))
    const cityDays: Record<string, number> = {}
    for (const f of kept) cityDays[f.city] = f.days
    return buildDraft({
      liked, extras, days, pace, startDate, cities: tripCities, cityDays, excluded,
      dishes: catalog.dishes.filter((d: CatalogDish) => likedDishIds.includes(d.id)),
    })
  }, [step, catalog.places, catalog.dishes, likedIds, rejectedIds, likedDishIds, tastes, days, pace, startDate, tripCities, fixes, excluded])

  const resetPlaces = () => { setCityIdx(0); setCardAt(0); setLikedIds([]); setRejectedIds([]); setLikedDishIds([]) }
  const openDraft = (cities: string[]) => { setTripCities(cities); setFixes([]); setExcluded([]); setStep('borrador') }

  const back = () => {
    const i = STEPS.indexOf(step)
    if (i === 0) { router.back(); return }
    if (step === 'lugares') resetPlaces()
    if (step === 'gustos') { setCityCardAt(0); setChosen([]) }
    if (step === 'ciudades') { setCityCardAt(0); setChosen([]) }
    setStep(STEPS[i - 1])
  }

  const toggleTaste = (key: Taste) => setTastes(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
  const answerCity = (card: DeckCard, yes: boolean) => {
    const next = yes ? [...chosen, card.id] : chosen
    setChosen(next)
    if (cityCardAt + 1 < cityCards.length) { setCityCardAt(cityCardAt + 1); return }
    // Sin ninguna ciudad no hay viaje: se vuelve a empezar la ronda.
    if (next.length === 0) { setCityCardAt(0); return }
    setStep('gustos')
  }
  const nextCity = () => {
    if (cityIdx + 1 >= ordered.length) openDraft(ordered)
    else { setCityIdx(cityIdx + 1); setCardAt(0) }
  }
  const answerCard = (card: DeckCard, yes: boolean) => {
    if (card.id.startsWith(DISH_ID)) { if (yes) setLikedDishIds(prev => [...prev, card.id.slice(DISH_ID.length)]) }
    else if (yes) setLikedIds(prev => [...prev, card.id])
    else setRejectedIds(prev => [...prev, card.id])
    if (cardAt + 1 >= cards.length) nextCity()
    else setCardAt(cardAt + 1)
  }
  // Quita la ciudad que se está viendo, con todo lo marcado en ella.
  const dropCity = () => {
    if (!city) return
    const rest = ordered.filter(c => c !== city)
    const gone = new Set(catalog.places.filter(p => p.city === city).map(p => p.id))
    const goneDishes = new Set(catalog.dishes.filter(d => d.city === city).map(d => d.id))
    setLikedIds(prev => prev.filter(id => !gone.has(id)))
    setLikedDishIds(prev => prev.filter(id => !goneDishes.has(id)))
    setChosen(rest)
    setCardAt(0)
    if (rest.length === 0) { resetPlaces(); setCityCardAt(0); setStep('ciudades'); return }
    if (cityIdx >= rest.length) openDraft(rest)
  }

  // Borrador: fijar los días de una ciudad, quitarla entera o quitar un día suyo.
  const fixCity = (key: string, n: number) => setFixes(prev => [...prev.filter(f => f.city !== key), { city: key, days: n }])
  const removeCity = (key: string) => {
    setTripCities(prev => prev.filter(c => c !== key))
    setFixes(prev => prev.filter(f => f.city !== key))
  }
  const removeDay = (dayCity: string, cityDaysNow: number, stopIds: string[]) => {
    setExcluded(prev => [...prev, ...stopIds])
    if (cityDaysNow <= 1) removeCity(dayCity)
    else fixCity(dayCity, cityDaysNow - 1)
  }

  const save = async () => {
    if (!draft || saving || draft.days.length === 0) return
    setSaving(true)
    const tripId = await createDraftTrip(draft, { pace, startDate })
    router.replace({ pathname: '/viaje/[tripId]/plan', params: { tripId } })
  }

  const label = (text: string) => <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{text}</Text>
  const heading = (text: string) => <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 34, lineHeight: 36, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.34 }}>{text}</Text>
  const primary = (text: string, onPress: () => void, disabled = false) => (
    <Tap accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>{text}</Text>
    </Tap>
  )

  const stepNo = STEPS.indexOf(step) + 1
  const empty = !catalog.loading && catalog.places.length === 0

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }}>
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Atrás" onPress={back} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.52 }}>← ATRÁS</Text>
        </Pressable>
        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.9 }}>PASO {pad2(stepNo)} / {pad2(STEPS.length)}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 20, marginTop: 4, marginBottom: 18 }}>
        {STEPS.map((s, i) => <View key={s} style={{ flex: 1, height: 4, backgroundColor: i < stepNo ? t.accent : t.line }} />)}
      </View>

      {empty ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12, justifyContent: 'center' }}>
          {heading('Sin catálogo')}
          <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>No se pudieron cargar los lugares. Hace falta conexión la primera vez.</Text>
          {primary('Reintentar', catalog.reload)}
        </View>
      ) : step === 'dias' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 22 }}>
          {heading('¿Cuántos días?')}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Un día menos" onPress={() => setDays(d => Math.max(2, d - 1))} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 28, color: t.fg }}>−</Text>
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text accessibilityLabel={`${days} días`} style={{ fontFamily: font.mono600, fontSize: 64, lineHeight: 68, color: t.fg }}>{pad2(days)}</Text>
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍAS</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Un día más" onPress={() => setDays(d => Math.min(30, d + 1))} style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 28, color: t.fg }}>+</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[7, 10, 14, 21].map(n => (
              <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: days === n }} onPress={() => setDays(n)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: days === n ? t.accent : t.panel }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 13, color: days === n ? t.onAccent : t.fg }}>{n}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ gap: 8 }}>
            {label('FECHA DE LLEGADA · OPCIONAL')}
            <TextInput
              value={dateText}
              onChangeText={setDateText}
              placeholder="DD/MM/AAAA"
              placeholderTextColor={t.done}
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="Fecha de llegada, día, mes y año. Opcional"
              style={{ height: 52, paddingHorizontal: 12, backgroundColor: t.panel, color: t.fg, fontFamily: font.mono600, fontSize: 18, borderWidth: 1.5, borderColor: dateBad ? t.warn : t.panel }}
            />
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: dateBad ? t.warn : t.body }}>
              {dateBad ? 'Esa fecha no existe. Escríbela como 12/11/2027.' : startDate ? `Llegas el ${formatDayDate(startDate) ?? ''}.` : 'Si aún no la sabes, déjalo vacío: la pones después.'}
            </Text>
          </View>
          <View style={{ flex: 1 }} />
          {primary('Seguir', () => setStep('ritmo'), dateBad)}
        </View>
      ) : step === 'ritmo' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 14 }}>
          {heading('¿A qué ritmo?')}
          <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 8 }}>
            {PACES.map(p => {
              const on = pace === p.key
              return (
                <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPace(p.key)} style={{ padding: 16, gap: 4, backgroundColor: t.panel, borderLeftWidth: 4, borderLeftColor: on ? t.accent : t.panel }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 22, color: on ? t.accentText : t.fg, textTransform: 'uppercase', letterSpacing: 0.44 }}>{p.title}</Text>
                  <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{p.body}</Text>
                </Pressable>
              )
            })}
          </View>
          <View style={{ flex: 1 }} />
          {primary('Seguir', () => setStep('ciudades'))}
        </View>
      ) : step === 'gustos' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 14 }}>
          {heading('¿Qué te apetece ver?')}
          <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>Marca lo que más te tire. Sale primero en cada ciudad; lo demás también aparece.</Text>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
            {TASTES.map(key => {
              const on = tastes.includes(key)
              return (
                <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleTaste(key)} style={{ width: '48.5%', minHeight: 84, padding: 12, gap: 4, backgroundColor: t.panel, borderLeftWidth: 4, borderLeftColor: on ? t.accent : t.panel }}>
                  <Text style={{ fontFamily: font.cond700, fontSize: 18, lineHeight: 20, color: on ? t.accentText : t.fg, textTransform: 'uppercase', letterSpacing: 0.36 }}>{TASTE_TEXT[key].title}</Text>
                  <Text numberOfLines={2} style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: t.body }}>{TASTE_TEXT[key].body}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
          {primary(tastes.length === 0 ? 'Me da igual, seguir' : 'Seguir', () => { resetPlaces(); setStep('lugares') })}
        </View>
      ) : step === 'ciudades' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: basesOf(chosen) > fit ? t.warn : t.dim, letterSpacing: 1.1 }}>
              {`ELEGIDAS ${pad2(chosen.length)} · EN ${days} DÍAS CABEN ${fit}`}
            </Text>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(cityCardAt + 1)} / {pad2(cityCards.length)}</Text>
          </View>
          {basesOf(chosen) > fit ? (
            <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body }}>Llevas más ciudades de las que caben con calma. Puedes seguir: en el borrador decides cuál quitar.</Text>
          ) : null}
          <SwipeDeck cards={cityCards} index={cityCardAt} onAnswer={answerCity} yes="Quiero ir" no="Esta vez no" />
        </View>
      ) : step === 'lugares' ? (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            {label(`CIUDAD ${pad2(cityIdx + 1)} / ${pad2(ordered.length)}`)}
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(Math.min(cardAt + 1, cards.length))} / {pad2(cards.length)}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontFamily: font.cond700, fontSize: 28, lineHeight: 30, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{cityName}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${cityName} del viaje`} onPress={dropCity} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 0.8 }}>QUITAR</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={cityIdx + 1 >= ordered.length ? 'Terminar y ver el viaje' : 'Pasar a la siguiente ciudad'} onPress={nextCity} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.8 }}>{cityIdx + 1 >= ordered.length ? 'VER MI VIAJE →' : 'SIGUIENTE CIUDAD →'}</Text>
            </Pressable>
          </View>
          {cards.length === 0 ? (
            <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
              <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Aún no hay lugares de {cityName} en el catálogo.</Text>
              {primary('Seguir', nextCity)}
            </View>
          ) : (
            <SwipeDeck cards={cards} index={cardAt} onAnswer={answerCard} yes={onDish ? 'Quiero probarlo' : 'Quiero ir'} no="Paso" />
          )}
        </View>
      ) : draft ? (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 18 }}>
            {heading(draft.days.length === 0 ? 'Sin viaje todavía' : 'Tu viaje')}
            {draft.days.length === 0 ? (
              <Text style={{ fontFamily: font.sans, fontSize: 15, lineHeight: 22, color: t.body }}>Vuelve atrás y elige al menos una ciudad.</Text>
            ) : (
              <>
                <View style={{ gap: 6 }}>
                  {label(`CIUDADES · ${dayWord(draft.days.length)} EN TOTAL`)}
                  {draft.cityDays.map(c => {
                    const name = cityOf(c.city)?.name ?? c.city
                    const several = draft.cityDays.length > 1
                    const box = { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.bg }
                    return (
                      <View key={c.city} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 6, paddingVertical: 6, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: c.excursion ? t.line : t.accent }}>
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 18, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{name}</Text>
                          <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{c.excursion ? `EXCURSIÓN DESDE ${(cityOf(c.base ?? '')?.name ?? c.base ?? '').toUpperCase()}` : dayWord(c.days)}</Text>
                        </View>
                        {several ? (
                          <>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Un día menos en ${name}`} disabled={!c.canRemoveDay} onPress={() => fixCity(c.city, c.days - 1)} style={{ ...box, opacity: c.canRemoveDay ? 1 : 0.3 }}>
                              <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>−</Text>
                            </Pressable>
                            <Text accessibilityLabel={`${c.days} días en ${name}`} style={{ width: 26, textAlign: 'center', fontFamily: font.mono600, fontSize: 16, color: t.fg }}>{c.days}</Text>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Un día más en ${name}`} disabled={!c.canAdd} onPress={() => fixCity(c.city, c.days + 1)} style={{ ...box, opacity: c.canAdd ? 1 : 0.3 }}>
                              <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>+</Text>
                            </Pressable>
                            <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name} del viaje`} onPress={() => removeCity(c.city)} style={{ minWidth: 56, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR</Text>
                            </Pressable>
                          </>
                        ) : null}
                      </View>
                    )
                  })}
                  {draft.cityDays.length > 1 ? (
                    <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>El viaje dura lo mismo: los días que quitas a una ciudad pasan a las demás.</Text>
                  ) : null}
                </View>
                {draft.days.some(d => d.stops.length === 0) ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`DÍAS LIBRES · ${pad2(draft.days.filter(d => d.stops.length === 0).length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      Con lo que has elegido no se llenan todos los días. Quedan libres al final de cada ciudad: para descansar, repetir o añadir lo tuyo.
                    </Text>
                  </View>
                ) : null}
                {draft.days.map(d => {
                  const inCity = draft.cityDays.find(c => c.city === d.city)?.days ?? 1
                  return (
                    <View key={d.number} style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1 }}>DÍA {pad2(d.number)}{d.date ? ` · ${formatDayDate(d.date)}` : ''}</Text>
                        <View style={{ flex: 1, height: 1, backgroundColor: t.line }} />
                        {draft.cityDays.length > 1 ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar el día ${d.number}`} onPress={() => removeDay(d.city, inCity, d.stops.map(x => x.place.id))} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
                            <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>QUITAR DÍA</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={{ fontFamily: font.cond700, fontSize: 20, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{d.title}</Text>
                      {d.stops.length === 0 ? (
                        <Text style={{ fontFamily: font.sans, fontSize: 13, color: t.dim }}>Día libre.</Text>
                      ) : d.stops.map((x, i) => (
                        <View key={x.place.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          <Text style={{ width: 20, fontFamily: font.mono, fontSize: 11, color: t.dim }}>{pad2(i + 1)}</Text>
                          <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 16, color: x.suggested ? t.dim : t.body, textTransform: 'uppercase' }}>{x.place.name}</Text>
                          {x.suggested ? <Text style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.8 }}>{x.place.passing ? 'DE PASO' : 'SUGERIDO'}</Text> : null}
                        </View>
                      ))}
                      {d.eat.length > 0 ? (
                        <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: t.panel }}>
                          <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.accentText, letterSpacing: 0.8, lineHeight: 19 }}>PROBAR</Text>
                          <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{d.eat.map(e => e.name).join(', ')}</Text>
                        </View>
                      ) : null}
                    </View>
                  )
                })}
                {draft.dishesLeft.length > 0 ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`PLATOS SIN DÍA · ${pad2(draft.dishesLeft.length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{draft.dishesLeft.map(e => e.name).join(', ')}. Su ciudad no está en el viaje o ya tiene los días llenos de comida.</Text>
                  </View>
                ) : null}
                {draft.wishlist.length > 0 ? (
                  <View style={{ padding: 12, gap: 4, backgroundColor: t.panel }}>
                    {label(`NO CABEN · ${pad2(draft.wishlist.length)}`)}
                    <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                      {draft.wishlist.slice(0, 6).map(p => p.name).join(', ')}{draft.wishlist.length > 6 ? '…' : ''}. Con más días o un ritmo más intenso entrarían.
                    </Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.line, gap: 8 }}>
            {primary(saving ? 'Guardando…' : 'Abrir mi viaje', () => { void save() }, saving || draft.days.length === 0)}
            <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim, textAlign: 'center' }}>Se guarda en este móvil. Podrás cambiarlo todo después.</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}
