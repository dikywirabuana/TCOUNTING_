import type { Camera } from "@/lib/vision/types";

export const PROVINCES = [
  { id: "banten", label: "Banten" },
  { id: "aceh", label: "Aceh" },
  { id: "sumut", label: "Sumatera Utara" },
  { id: "sumbar", label: "Sumatera Barat" },
  { id: "riau", label: "Riau" },
  { id: "kepri", label: "Kepulauan Riau" },
  { id: "jambi", label: "Jambi" },
  { id: "sumsel", label: "Sumatera Selatan" },
  { id: "bengkulu", label: "Bengkulu" },
  { id: "lampung", label: "Lampung" },
  { id: "babel", label: "Kep. Bangka Belitung" },
  { id: "dki", label: "DKI Jakarta" },
  { id: "jabar", label: "Jawa Barat" },
  { id: "jateng", label: "Jawa Tengah" },
  { id: "diy", label: "DI Yogyakarta" },
  { id: "jatim", label: "Jawa Timur" },
  { id: "bali", label: "Bali" },
  { id: "ntb", label: "Nusa Tenggara Barat" },
  { id: "ntt", label: "Nusa Tenggara Timur" },
  { id: "kalbar", label: "Kalimantan Barat" },
  { id: "kalteng", label: "Kalimantan Tengah" },
  { id: "kalsel", label: "Kalimantan Selatan" },
  { id: "kaltim", label: "Kalimantan Timur" },
  { id: "kaltara", label: "Kalimantan Utara" },
  { id: "sulut", label: "Sulawesi Utara" },
  { id: "sulteng", label: "Sulawesi Tengah" },
  { id: "sulsel", label: "Sulawesi Selatan" },
  { id: "sultra", label: "Sulawesi Tenggara" },
  { id: "gorontalo", label: "Gorontalo" },
  { id: "sulbar", label: "Sulawesi Barat" },
  { id: "maluku", label: "Maluku" },
  { id: "malut", label: "Maluku Utara" },
  { id: "papua", label: "Papua" },
  { id: "papbar", label: "Papua Barat" },
  { id: "papsel", label: "Papua Selatan" },
  { id: "papteng", label: "Papua Tengah" },
  { id: "pappeg", label: "Papua Pegunungan" },
  { id: "papsb", label: "Papua Barat Daya" },
  { id: "lokal", label: "Lokal & Simulasi" },
] as const;

export type ProvinceId = (typeof PROVINCES)[number]["id"];

const LEGACY_REGION: Record<string, { province: ProvinceId; city: string }> = {
  serang: { province: "banten", city: "Kota Serang" },
  tangerang: { province: "banten", city: "Kab. Tangerang" },
  tamer: { province: "banten", city: "Tol Tangerang–Merak" },
  sp1: { province: "banten", city: "Tol Serang–Panimbang" },
  banten: { province: "banten", city: "ATCS Provinsi Banten" },
  depok: { province: "jabar", city: "Kota Depok" },
  lokal: { province: "lokal", city: "Lokal & Simulasi" },
};

const PROVINCE_IDS = new Set<string>(PROVINCES.map((p) => p.id));

export function provinceOf(camera: Camera): ProvinceId {
  const raw = camera.region ?? "lokal";
  if (PROVINCE_IDS.has(raw)) return raw as ProvinceId;
  return LEGACY_REGION[raw]?.province ?? "lokal";
}

export function cityOf(camera: Camera): string {
  if (camera.city) return camera.city;
  const raw = camera.region ?? "lokal";
  return LEGACY_REGION[raw]?.city ?? camera.location ?? "Lainnya";
}

export type CityGroup = {
  id: string;
  label: string;
  items: Camera[];
};

export type ProvinceGroup = {
  id: ProvinceId;
  label: string;
  items: Camera[];
  cities: CityGroup[];
};

export type NasionalGroup = {
  id: "nasional";
  label: string;
  items: Camera[];
  provinces: ProvinceGroup[];
};

export type ExplorerTree = {
  banten: ProvinceGroup | null;
  nasional: NasionalGroup | null;
};

export function provinceLabel(id: ProvinceId | string): string {
  return PROVINCES.find((p) => p.id === id)?.label ?? String(id);
}

export function cameraSearchText(camera: Camera): string {
  const province = provinceOf(camera);
  return [
    camera.name,
    camera.location,
    camera.city,
    camera.region,
    province,
    provinceLabel(province),
    province !== "banten" ? "cctv nasional" : "provinsi banten",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function cameraMatchesQuery(camera: Camera, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = cameraSearchText(camera);
  return q.split(/\s+/).every((token) => hay.includes(token));
}

export function groupCamerasByProvince(cameras: Camera[]): ProvinceGroup[] {
  const byProv = new Map<ProvinceId, Map<string, Camera[]>>();
  for (const camera of cameras) {
    const province = provinceOf(camera);
    const city = cityOf(camera);
    let cities = byProv.get(province);
    if (!cities) {
      cities = new Map();
      byProv.set(province, cities);
    }
    const list = cities.get(city) ?? [];
    list.push(camera);
    cities.set(city, list);
  }
  return PROVINCES.flatMap((province) => {
    const cities = byProv.get(province.id);
    if (!cities) return [];
    const cityGroups: CityGroup[] = [...cities.entries()].map(
      ([label, items]) => ({
        id: `${province.id}::${label}`,
        label,
        items,
      }),
    );
    return [
      {
        id: province.id,
        label: province.label,
        items: cityGroups.flatMap((city) => city.items),
        cities: cityGroups,
      },
    ];
  });
}

export function groupCamerasForExplorer(cameras: Camera[]): ExplorerTree {
  const all = groupCamerasByProvince(cameras);
  const banten = all.find((group) => group.id === "banten") ?? null;
  const otherProvinces = all.filter((group) => group.id !== "banten");
  const nasional: NasionalGroup | null =
    otherProvinces.length > 0
      ? {
          id: "nasional",
          label: "CCTV Nasional",
          items: otherProvinces.flatMap((group) => group.items),
          provinces: otherProvinces,
        }
      : null;
  return { banten, nasional };
}
