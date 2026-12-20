export type Location = { lng: number; lat: number }
export const START_HEADING=219
export const START: Location = { lng: 144.967738, lat: -37.817249 }
export const BOUNDS = { minLng: 144.945, maxLng: 144.99, minLat: -37.83, maxLat: -37.798 }
const R = 6371008.8
const rad = Math.PI / 180
export function distance(a: Location, b: Location): number {
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}
export function move(origin: Location, heading: number, meters: number): Location {
  const theta = heading * rad, lat = origin.lat * rad, lng = origin.lng * rad
  const d = meters / R
  const y = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(theta))
  const x = lng + Math.atan2(Math.sin(theta) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(y))
  return { lng: x / rad, lat: y / rad }
}
export function inBounds(p: Location): boolean {
  return p.lng >= BOUNDS.minLng && p.lng <= BOUNDS.maxLng && p.lat >= BOUNDS.minLat && p.lat <= BOUNDS.maxLat
}
export function direction(forward: number, right: number, cameraHeading: number): number {
  return (cameraHeading + Math.atan2(right, forward) / rad + 360) % 360
}
export function cardinal(heading: number): string {
  return ['N','NE','E','SE','S','SW','W','NW'][Math.round(((heading % 360 + 360) % 360) / 45) % 8]
}
export function formatDistance(meters: number): string {
  return meters < 1000 ? Math.round(meters) + ' m' : (meters / 1000).toFixed(2) + ' km'
}
function inRing(p: Location, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [xx, yy] = ring[j]
    if (((y > p.lat) !== (yy > p.lat)) && p.lng < (xx - x) * (p.lat - y) / (yy - y) + x) inside = !inside
  }
  return inside
}
export function inPolygon(p: Location, polygon: number[][][]): boolean {
  return !!polygon.length && inRing(p, polygon[0]) && !polygon.slice(1).some(ring => inRing(p, ring))
}
