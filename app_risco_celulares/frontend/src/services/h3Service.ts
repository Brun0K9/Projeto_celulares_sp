import { cellToBoundary, cellToLatLng, isValidCell, latLngToCell } from 'h3-js';
import type { LatLng } from '../types';

export const H3_RESOLUTION = 8;

/** Índice H3 resolução 8: 15 caracteres hex, iniciado por '8'. */
const H3_RES8_PATTERN = /^8[0-9a-f]{14}$/;

export function latLngToH3Cell(lat: number, lng: number): string {
  return latLngToCell(lat, lng, H3_RESOLUTION).toLowerCase();
}

export function isH3Cell(cell: string): boolean {
  return H3_RES8_PATTERN.test(cell) && isValidCell(cell);
}

/** Contorno da célula como pares [lat, lng] (formato do Leaflet). */
export function h3CellToBoundary(cell: string): [number, number][] {
  return cellToBoundary(cell) as [number, number][];
}

export function h3CellToLatLng(cell: string): LatLng {
  const [lat, lng] = cellToLatLng(cell);
  return { lat, lng };
}
