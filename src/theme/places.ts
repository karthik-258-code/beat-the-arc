import canyonArt from '../assets/art/canyon.webp';
import cloudsArt from '../assets/art/clouds.webp';
import grassArt from '../assets/art/grass.webp';
import iceArt from '../assets/art/ice.webp';
import lavaArt from '../assets/art/lava.webp';
import moonArt from '../assets/art/moon.webp';
import sandArt from '../assets/art/sand.webp';
import canyonMap from '../assets/art/map-canyon.webp';
import cloudsMap from '../assets/art/map-clouds.webp';
import grassMap from '../assets/art/map-grass.webp';
import iceMap from '../assets/art/map-ice.webp';
import lavaMap from '../assets/art/map-lava.webp';
import moonMap from '../assets/art/map-moon.webp';
import sandMap from '../assets/art/map-sand.webp';

export type PlaceId = 'grass' | 'sand' | 'canyon' | 'clouds' | 'ice' | 'lava' | 'moon';

export type PlaceStyle = {
  id: PlaceId;
  name: string;
  /** In coins. Zero is free from the start. */
  price: number;
  /** Painted background. */
  art: string;
  /** The land behind the story map. */
  map: string;
  skyTop: string;
  skyLow: string;
  /** Plain hills shown until the painting loads, from farthest to nearest. */
  hills: [string, string];
  ground: string;
  edge: string;
  weather: Weather;
  /** Color of what a rolling ball throws up, or nothing. */
  spray?: string;
};

/** What floats in the air. */
export type Weather = {
  kind: 'none' | 'leaves' | 'snow' | 'embers' | 'dust';
  color: string;
  /** How many pieces, in the game and behind the start page. */
  count: number;
};

export const PLACES: PlaceStyle[] = [
  {
    id: 'grass', name: 'Grass hills', price: 0, art: grassArt, map: grassMap,
    skyTop: '#4db5ea', skyLow: '#d3f1f5', hills: ['#93cf9b', '#5fb562'], ground: '#6b4a2f', edge: '#55a630',
    weather: { kind: 'none', color: '#ffffff', count: 0 },
  },
  {
    id: 'sand', name: 'Sunny beach', price: 3, art: sandArt, map: sandMap,
    skyTop: '#3fa9e6', skyLow: '#d9f4f6', hills: ['#fbe6ae', '#e8bf78'], ground: '#b98546', edge: '#ffe2a0',
    weather: { kind: 'dust', color: '#fff3cf', count: 22 }, spray: '#ffe2a0',
  },
  {
    id: 'canyon', name: 'Windy canyon', price: 4, art: canyonArt, map: canyonMap,
    skyTop: '#f0924c', skyLow: '#ffe2a8', hills: ['#dd8a5c', '#b95a3c'], ground: '#8a3b26', edge: '#e0a15a',
    weather: { kind: 'leaves', color: '#8c3d1f', count: 45 }, spray: '#e0a15a',
  },
  {
    id: 'clouds', name: 'Above the clouds', price: 6, art: cloudsArt, map: cloudsMap,
    skyTop: '#5aa9ea', skyLow: '#ffe3d2', hills: ['#ffffff', '#c9d6f2'], ground: '#8fa9d8', edge: '#ffffff',
    weather: { kind: 'dust', color: '#ffffff', count: 40 }, spray: '#ffffff',
  },
  {
    id: 'ice', name: 'Ice peaks', price: 8, art: iceArt, map: iceMap,
    skyTop: '#3f6fae', skyLow: '#d9ecfa', hills: ['#a9c8e6', '#7ba6d3'], ground: '#5b8fc4', edge: '#f4fbff',
    weather: { kind: 'snow', color: '#ffffff', count: 60 }, spray: '#ffffff',
  },
  {
    id: 'lava', name: 'Lava rocks', price: 8, art: lavaArt, map: lavaMap,
    skyTop: '#33142c', skyLow: '#f08a48', hills: ['#6a3648', '#3a2230'], ground: '#3a2028', edge: '#ff8a34',
    weather: { kind: 'embers', color: '#ffa040', count: 55 }, spray: '#ff8a34',
  },
  {
    id: 'moon', name: 'The moon', price: 9, art: moonArt, map: moonMap,
    skyTop: '#070b1e', skyLow: '#27346a', hills: ['#8f97b8', '#666e94'], ground: '#6d7391', edge: '#e4e8f4',
    weather: { kind: 'dust', color: '#c9d2f0', count: 26 }, spray: '#e4e8f4',
  },
];

export const placeById = (id: PlaceId): PlaceStyle => PLACES.find((p) => p.id === id)!;
