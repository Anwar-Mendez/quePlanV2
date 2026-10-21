import type { FeaturedBusiness, MapDestination } from '../types/destination';

export const MAP_INITIAL_ZOOM = 15;

export const mapDestinations: MapDestination[] = [
  { id: 'cancun', name: 'Cancún', lat: 21.13384, lng: -86.8513 },
  { id: 'playa-del-carmen', name: 'Playa del Carmen', lat: 20.6296, lng: -87.0739 },
  { id: 'tulum', name: 'Tulum', lat: 20.2114, lng: -87.4654 },
  { id: 'chetumal', name: 'Chetumal', lat: 18.5001, lng: -88.2961 },
];

export const mapCategories = ['Comercios', 'Actividades', 'Restaurantes'];

export const featuredBusiness: FeaturedBusiness = {
  name: 'Café local',
  thumbLabel: 'Café',
  meta: 'Gastronomía · Centro',
  price: 'Desde $120 MXN',
  placeId: 'cafe-nomada',
};
