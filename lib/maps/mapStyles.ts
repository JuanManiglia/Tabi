export const TABI_DARK_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry',        stylers: [{ color: '#1e1b18' }] },
  { elementType: 'labels.icon',     stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill',   stylers: [{ color: '#a89e94' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1e1b18' }] },

  { featureType: 'administrative.country',  elementType: 'geometry.stroke', stylers: [{ color: '#3d3631' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#d4c8b8' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#8a7f74' }] },

  { featureType: 'poi',          stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park',     elementType: 'geometry',         stylers: [{ color: '#1a2018' }] },
  { featureType: 'poi.park',     elementType: 'labels.text.fill', stylers: [{ color: '#6b8568' }] },

  { featureType: 'road',          elementType: 'geometry',         stylers: [{ color: '#28241f' }] },
  { featureType: 'road',          elementType: 'labels.text.fill', stylers: [{ color: '#8a7f74' }] },
  { featureType: 'road.arterial', elementType: 'geometry',         stylers: [{ color: '#332e28' }] },
  { featureType: 'road.highway',  elementType: 'geometry',         stylers: [{ color: '#3d3631' }] },
  { featureType: 'road.highway',  elementType: 'geometry.stroke',  stylers: [{ color: '#2a2520' }] },
  { featureType: 'road.local',    elementType: 'labels.text.fill', stylers: [{ color: '#6c625a' }] },

  { featureType: 'transit',         stylers: [{ visibility: 'off' }] },

  { featureType: 'water', elementType: 'geometry',         stylers: [{ color: '#0f0d0b' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#4a5670' }] },

  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#221e1a' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#1e1b18' }] },
]

export const TABI_LIGHT_MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry',        stylers: [{ color: '#faf7f0' }] },
  { elementType: 'labels.icon',     stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill',   stylers: [{ color: '#6b6560' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#faf7f0' }] },

  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#1a1714' }] },

  { featureType: 'poi',      stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry',         stylers: [{ color: '#e8efe1' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#789470' }] },

  { featureType: 'road',          elementType: 'geometry',         stylers: [{ color: '#ffffff' }] },
  { featureType: 'road',          elementType: 'labels.text.fill', stylers: [{ color: '#8a8580' }] },
  { featureType: 'road.arterial', elementType: 'geometry',         stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway',  elementType: 'geometry',         stylers: [{ color: '#f3ece0' }] },
  { featureType: 'road.highway',  elementType: 'geometry.stroke',  stylers: [{ color: '#e8e0d2' }] },

  { featureType: 'transit', stylers: [{ visibility: 'off' }] },

  { featureType: 'water', elementType: 'geometry',         stylers: [{ color: '#d8e3ec' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6b7a8a' }] },

  { featureType: 'landscape.natural',  elementType: 'geometry', stylers: [{ color: '#f1ede8' }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#faf7f0' }] },
]
