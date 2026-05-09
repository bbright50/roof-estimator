/**
 * Solar API dataLayers fetcher + GeoTIFF parser.
 *
 * Solar API serves rasters in a per-property projected CRS — typically the
 * appropriate UTM zone (EPSG:326xx for the northern hemisphere). The
 * GeoTIFF's GeoKeys carry the EPSG code; we use proj4js to convert WGS84
 * lat/lng to the raster's native CRS for pixel lookups.
 *
 * Pixel size is in projection meters; in UTM that's true ground meters with
 * negligible distortion within the zone, so no cos(lat) correction is needed.
 */

import { fromArrayBuffer } from "geotiff";
import proj4 from "proj4";
import { env } from "../env.ts";

export interface DataLayersResponse {
  imageryDate?: { year: number; month: number; day?: number };
  imageryQuality?: "HIGH" | "MEDIUM" | "LOW";
  dsmUrl?: string;
  rgbUrl?: string;
  maskUrl?: string;
}

/** Raster sample with georeferencing in its native projected CRS. */
export interface Raster {
  /** Single-band raster data, row-major (y * width + x). */
  data: Float32Array | Uint8Array | Uint16Array;
  width: number;
  height: number;
  /** [west, south, east, north] in the raster's native projected CRS units (meters). */
  bboxProj: [number, number, number, number];
  /** True ground meters per pixel. */
  groundMpp: number;
  /** EPSG code of the raster's projection (e.g. 32615 for UTM zone 15N). */
  epsg: number;
  /** proj4 definition string for the raster's CRS. */
  proj4Def: string;
}

export async function fetchDataLayers(
  lat: number,
  lng: number,
  radiusMeters = 50,
  requiredQuality: "HIGH" | "MEDIUM" | "LOW" = "HIGH",
): Promise<DataLayersResponse> {
  const url = new URL("https://solar.googleapis.com/v1/dataLayers:get");
  url.searchParams.set("location.latitude", String(lat));
  url.searchParams.set("location.longitude", String(lng));
  url.searchParams.set("radiusMeters", String(radiusMeters));
  url.searchParams.set("requiredQuality", requiredQuality);
  url.searchParams.set("view", "FULL_LAYERS");
  url.searchParams.set("pixelSizeMeters", "0.25");
  url.searchParams.set("key", env.GOOGLE_SOLAR_KEY);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`dataLayers HTTP ${res.status}: ${await res.text()}`);
  return (await res.json()) as DataLayersResponse;
}

/** dataLayers signed URLs require the API key appended for download. */
export function withKey(signedUrl: string): string {
  const sep = signedUrl.includes("?") ? "&" : "?";
  return `${signedUrl}${sep}key=${env.GOOGLE_SOLAR_KEY}`;
}

/** EPSG codes for UTM Zone 1N..60N — covers all northern-hemisphere targets. */
function utmNorthDef(epsg: number): string {
  if (epsg < 32601 || epsg > 32660) {
    throw new Error(`No proj4 def registered for EPSG:${epsg}. Add it to dsm.ts.`);
  }
  const zone = epsg - 32600;
  return `+proj=utm +zone=${zone} +datum=WGS84 +units=m +no_defs +type=crs`;
}

export async function fetchRaster(signedUrlWithKey: string): Promise<Raster> {
  const res = await fetch(signedUrlWithKey);
  if (!res.ok) throw new Error(`Raster fetch HTTP ${res.status}: ${await res.text()}`);
  const buf = await res.arrayBuffer();
  const tiff = await fromArrayBuffer(buf);
  const image = await tiff.getImage();
  const rasters = await image.readRasters({ interleave: false });
  const data = rasters[0] as Float32Array | Uint8Array | Uint16Array;
  const width = image.getWidth();
  const height = image.getHeight();
  const bbox = image.getBoundingBox() as [number, number, number, number];
  const [rx, ry] = image.getResolution();
  const groundMpp = Math.abs(rx);

  const geoKeys = image.getGeoKeys() ?? {};
  const epsg = (geoKeys as { ProjectedCSTypeGeoKey?: number }).ProjectedCSTypeGeoKey ?? 0;
  if (!epsg) throw new Error("GeoTIFF missing ProjectedCSTypeGeoKey — cannot reproject");
  const proj4Def = utmNorthDef(epsg);

  return {
    data,
    width,
    height,
    bboxProj: bbox,
    groundMpp,
    epsg,
    proj4Def,
  };
}

/** Convert WGS84 (lat, lng) into the raster's native CRS (meters). */
export function wgs84ToRasterCrs(raster: Raster, lat: number, lng: number): { x: number; y: number } {
  const [x, y] = proj4("EPSG:4326", raster.proj4Def, [lng, lat]);
  return { x, y };
}

/** Project (lat, lng) into pixel space (column, row). May fall outside [0, w-1]/[0, h-1]. */
export function latLngToPixel(raster: Raster, lat: number, lng: number): { x: number; y: number } {
  const { x: px, y: py } = wgs84ToRasterCrs(raster, lat, lng);
  const [west, south, east, north] = raster.bboxProj;
  return {
    x: ((px - west) / (east - west)) * raster.width,
    y: ((north - py) / (north - south)) * raster.height,
  };
}
