export type PlaceId = 'grass' | 'canyon' | 'ice';

export type PlaceStyle = {
  id: PlaceId;
  name: string;
  skyTop: string;
  skyLow: string;
  /** Hills from farthest to nearest. */
  hills: [string, string];
  ground: string;
  edge: string;
};

export const PLACES: PlaceStyle[] = [
  {
    id: 'grass', name: 'Grass hills',
    skyTop: '#4db5ea', skyLow: '#d3f1f5', hills: ['#93cf9b', '#5fb562'], ground: '#6b4a2f', edge: '#55a630',
  },
  {
    id: 'canyon', name: 'Windy canyon',
    skyTop: '#f0924c', skyLow: '#ffe2a8', hills: ['#dd8a5c', '#b95a3c'], ground: '#8a3b26', edge: '#e0a15a',
  },
  {
    id: 'ice', name: 'Ice peaks',
    skyTop: '#3f6fae', skyLow: '#d9ecfa', hills: ['#a9c8e6', '#7ba6d3'], ground: '#5b8fc4', edge: '#f4fbff',
  },
];

export const placeById = (id: PlaceId): PlaceStyle => PLACES.find((p) => p.id === id)!;
