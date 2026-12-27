import canyonArt from '../assets/art/canyon.webp';
import grassArt from '../assets/art/grass.webp';
import iceArt from '../assets/art/ice.webp';

export type PlaceId = 'grass' | 'canyon' | 'ice';

export type PlaceStyle = {
  id: PlaceId;
  name: string;
  /** In coins. Zero is free from the start. */
  price: number;
  /** Painted background. */
  art: string;
  skyTop: string;
  skyLow: string;
  /** Plain hills shown until the painting loads, from farthest to nearest. */
  hills: [string, string];
  ground: string;
  edge: string;
};

export const PLACES: PlaceStyle[] = [
  {
    id: 'grass', name: 'Grass hills', price: 0, art: grassArt,
    skyTop: '#4db5ea', skyLow: '#d3f1f5', hills: ['#93cf9b', '#5fb562'], ground: '#6b4a2f', edge: '#55a630',
  },
  {
    id: 'canyon', name: 'Windy canyon', price: 4, art: canyonArt,
    skyTop: '#f0924c', skyLow: '#ffe2a8', hills: ['#dd8a5c', '#b95a3c'], ground: '#8a3b26', edge: '#e0a15a',
  },
  {
    id: 'ice', name: 'Ice peaks', price: 8, art: iceArt,
    skyTop: '#3f6fae', skyLow: '#d9ecfa', hills: ['#a9c8e6', '#7ba6d3'], ground: '#5b8fc4', edge: '#f4fbff',
  },
];

export const placeById = (id: PlaceId): PlaceStyle => PLACES.find((p) => p.id === id)!;
