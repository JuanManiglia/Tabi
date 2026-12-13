// Mapa en tonos del tema oscuro; en claro se deja el de Google.
export const DARK_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#17191C' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9DA1A6' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0F1012' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#1D2024' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1B2A22' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2A2D31' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3A3E44' }] },
  { featureType: 'transit.line', elementType: 'geometry', stylers: [{ color: '#3A3E44' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#DAD7D0' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0B1418' }] },
]
