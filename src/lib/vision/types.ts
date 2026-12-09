import { NATIONAL_CAMERAS } from "./cameras-national";

export const CLASS_IDS = [
  "motor",
  "mobil_pribadi",
  "bus",
  "truk",
  "sepeda",
  "orang",
] as const;

export type ClassId = (typeof CLASS_IDS)[number];

export const CLASS_META: Record<
  ClassId,
  { label: string; short: string; coco: string[]; token: string }
> = {
  motor: {
    label: "MC · Motor",
    short: "MC",
    coco: ["motorcycle"],
    token: "var(--color-cls-motor)",
  },
  mobil_pribadi: {
    label: "LV · Mobil",
    short: "LV",
    coco: ["car"],
    token: "var(--color-cls-mobil)",
  },
  bus: {
    label: "BUS · Bus",
    short: "BUS",
    coco: ["bus"],
    token: "var(--color-cls-bus)",
  },
  truk: {
    label: "HV · Truk",
    short: "HV",
    coco: ["truck"],
    token: "var(--color-cls-truk)",
  },
  sepeda: {
    label: "BCY · Sepeda",
    short: "BCY",
    coco: ["bicycle"],
    token: "var(--color-cls-sepeda)",
  },
  orang: {
    label: "Orang",
    short: "ORANG",
    coco: ["person"],
    token: "var(--color-cls-orang)",
  },
};

export const COCO_TO_CLASS: Record<string, ClassId> = Object.fromEntries(
  CLASS_IDS.flatMap((id) => CLASS_META[id].coco.map((c) => [c, id])),
) as Record<string, ClassId>;

export type CameraKind = "hls" | "webcam" | "sim";

export type Camera = {
  id: number;
  name: string;
  location: string;
  streamUrl: string;
  kind: CameraKind;
  builtin?: boolean;
  region?: string;
  city?: string;
};

export type Counts = Record<ClassId, number>;

export type CamSettings = {
  linePercent: number;
  lineX1: number;
  lineY1: number;
  lineX2: number;
  lineY2: number;
  lineXM: number;
  lineYM: number;
  countClasses: ClassId[];
  aiEnabled: boolean;
  useCountingLine: boolean;
  confidence: number;
  sceneMode: "traffic" | "public" | "indoor";
  viewProfile: "front" | "rear" | "side" | "top" | "mixed";
  /** Camera-specific reference used to convert pixel movement to metres. */
  calibrationMeters: number;
  calibrationPixels: number;
};

export type CrossingEvent = {
  id: string;
  cameraId: number;
  cameraName: string;
  label: ClassId;
  at: number;
  direction?: "normal" | "opposite";
  vehicleId?: number;
  speedKmh?: number;
  confidence?: number;
};

export type Detection = {
  id: number;
  label: ClassId;
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  cx: number;
  cy: number;
  behavior?:
    | "MEMANTAU"
    | "BERJALAN"
    | "BERLARI"
    | "DUDUK"
    | "DIAM LAMA"
    | "INDIKASI TERJATUH";
  vx?: number;
  vy?: number;
  motion?: number;
  /** Perspective-normalized estimate; exact values require road calibration. */
  speedKmh?: number;
  /** True after this tracking ID has incremented the counter. */
  counted?: boolean;
  dwellSeconds?: number;
};

export function emptyCounts(): Counts {
  return { motor: 0, mobil_pribadi: 0, bus: 0, truk: 0, sepeda: 0, orang: 0 };
}

export function defaultSettings(): CamSettings {
  return {
    linePercent: 62,
    lineX1: 10,
    lineY1: 62,
    lineX2: 90,
    lineY2: 62,
    lineXM: 50,
    lineYM: 62,
    countClasses: [...CLASS_IDS],
    aiEnabled: true,
    useCountingLine: false,
    confidence: 0.38,
    sceneMode: "traffic",
    viewProfile: "mixed",
    calibrationMeters: 10,
    calibrationPixels: 250,
  };
}

const SERANG_CCTV = [
  [1, "Ciceri 1", "Jl. Jend. Sudirman, Sumurpecung, Kota Serang", "ciceri1"],
  [2, "Ciceri 2", "Jl. Jend. Sudirman, Sumurpecung, Kota Serang", "ciceri2"],
  [3, "Ciracas Sepang", "Jl. Ciracas, Serang", "sepang"],
  [4, "Gerbang Tol Serang Timur", "Jl. Akses Tol Serang Timur, Panancangan", "serangtimur"],
  [5, "Jembatan Bogeg 1", "Jl. Syekh Moh. Nawawi Albantani, Banjaragung", "Jembatanbogeg1"],
  [6, "Jembatan Bogeg 2", "Jl. Syekh Moh. Nawawi Albantani, Banjaragung", "Jembatanbogeg2"],
  [7, "Kaligandu", "Perempatan Lampu Merah Kaligandu", "kaligandu"],
  [8, "P3 Royal Baroe 01", "Jl. Sultan Agung Tirtayasa, Cimuncang", "p3royalbaroe01"],
  [9, "P3 Royal Baroe 02", "Jl. Juhdi, Cimuncang", "p3royalbaroe02"],
  [10, "P3 Royal Baroe 03", "Jl. Sultan Agung Tirtayasa, Cimuncang", "p3royalbaroe03"],
  [11, "P3 Taman Sari", "Jl. Kitapa, Cimuncang", "p3tamansari"],
  [12, "P4 Taman Sari", "Jl. Sultan Agung Tirtayasa, Cimuncang", "p4tamansari"],
  [13, "Pocis 01", "Simpang Empat Pocis - Royal Baroe", "pocis01"],
  [14, "Pocis 02", "Simpang Empat Pocis - Royal Baroe", "pocis02"],
  [15, "Royal Baroe 01", "Jl. Sultan Agung Tirtayasa, Cimuncang", "royal01"],
  [16, "Royal Baroe 02", "Jl. Sultan Agung Tirtayasa, Cimuncang", "royalbaroe02"],
  [17, "Royal Baroe 03", "Jl. Sultan Agung Tirtayasa, Cimuncang", "royalbaroe03"],
  [18, "Royal Baroe 04", "Jl. Sultan Agung Tirtayasa, Cimuncang", "royalbaroe04"],
  [19, "Royal Baroe 05", "Jl. Sultan Agung Tirtayasa, Cimuncang", "royalbaroe05"],
  [20, "Stasiun Kota Serang", "Jalan Ki Tapa No. 2, Cimuncang", "stasiunkotser"],
  [21, "Taman Sari 01", "Taman Sari Kota Serang", "tamansari01"],
  [22, "Taman Sari 02", "Taman Sari Kota Serang", "tamansari02"],
  [23, "Terminal Banten Lama", "Terminal Banten Lama Kota Serang", "terminalbantenlama"],
] as const;

const TANGERANG_CCTV = [
  ["01jsnyfnzn18d0ca1m7p4ctvx1", "Jayanti 1 Arah Serang", "Jayanti"],
  ["01jsnyfnzqgp8ey0jpz4hec4xa", "Jayanti 2 Arah Gembong", "Jayanti"],
  ["01jsnyfnzs6e5818bdsed2jppp", "Cikupa Kedaton 1", "Cikupa"],
  ["01jsnyfnzt5nxdn9t5fzt0265r", "Cikupa Mas", "Cikupa"],
  ["01jsnyfnzv75f3w6m701qt8rn5", "Cisauk 1", "Cisauk"],
  ["01jsnyfnzwk8thm9m03a4prrfh", "Cisauk 2", "Cisauk"],
  ["01jsr079n4btzjemf6r9br473w", "Simpang Rajeg Kukun 1", "Rajeg"],
  ["01jsr0j5nwjcbthcb6aypa6dcr", "Simpang Rajeg Kukun 2", "Rajeg"],
  ["01jsr0t8vyed4mcezqccqfngha", "Simpang Pasar Kemis 1", "Pasar Kemis"],
  ["01jsr3dmjxav35pvcja8j4c6ac", "Simpang Pasar Kemis 2", "Pasar Kemis"],
  ["01jsr485tfw1cwwa1v6c3jpgfd", "Simpang Sepatan 1", "Sepatan"],
  ["01jsr4h8jwz9f0akrk9bd48qt7", "Simpang Sepatan 2", "Sepatan"],
  ["01jsrc5g3cz9wsb0305zte4h04", "Simpang Islamic 1", "Kelapa Dua"],
  ["01jsrcb5aqka89ned967d8gz1k", "Simpang Islamic 2", "Kelapa Dua"],
  ["01jsrcpqn62mej02bc0h565epz", "Simpang Dadap 1", "Kosambi"],
  ["01jsrctg4pc3xdf5vkjjg4pcfd", "Jembatan Dadap", "Kosambi"],
  ["01jsrdvkp3ssgqrtemf8kn8gv6", "Simpang Legok 1", "Legok"],
  ["01jsre3pj905zcym25730bhw5q", "Simpang Legok 2", "Legok"],
  ["01jsrefb2z1e8y217vqdn6q60f", "Simpang Adiyasa 1", "Cisoka"],
  ["01jsrepbfdrenxw1k42nxw94c5", "Simpang Adiyasa 2", "Cisoka"],
  ["01jsrev0qphd8m3v37rqf1xf9y", "Pemda Tigaraksa", "Tigaraksa"],
  ["01jv64k58jgtdzt54ywvxyr134", "Simpang Alun Alun Tigaraksa", "Tigaraksa"],
  ["01jzvpeyhgex8qb9j5h2dct3a7", "Jl. Pemda Tigaraksa", "Tigaraksa"],
  ["01jzvpwyqcs2g5kk9rc1s37e4y", "Jl. Pemda Tigaraksa 2", "Tigaraksa"],
  ["01jzvqax0cms7wh04jqhw61t3r", "Kecamatan Mauk", "Mauk"],
  ["01jzvqg6wswbn9vc37nyyf0qg1", "Tugu Mauk", "Mauk"],
  ["01jzvqtpxmrvd9pcbbsh2jq61q", "Jl. Pantura Bitung 1", "Curug"],
  ["01jzvr0hphd8c104283f8g1d9n", "Jl. Pantura Bitung 2", "Curug"],
  ["01k4mapmw669p23ks3dkpkb066", "Simpang Bugel Tigaraksa", "Tigaraksa"],
  ["01k4p20xkjzafpgg5bayy3kj8q", "Simpang Bugel Arah Puspem", "Tigaraksa"],
] as const;

const TOL_TAMER_CCTV = [
  ["Cikupa Entrance", "https://cctv.mms-corp.id/cikupa-entrance/index.m3u8"],
  ["KM 96+500 B", "https://cctv.mms-corp.id/km96-ambon/index.m3u8"],
  ["Balaraja Barat Entrance", "https://cctv.mms-corp.id/balbar-entrance/index.m3u8"],
  ["KM 94+800 B", "https://cctv.mms-corp.id/km94-bandung/index.m3u8"],
  ["KM 94+800 A", "https://cctv.mms-corp.id/km94-ambon/index.m3u8"],
  ["Balaraja Timur Entrance", "https://cctv.mms-corp.id/baltim-entrance/index.m3u8"],
  ["Balaraja Barat Exit", "https://cctv.mms-corp.id/balbar-exit/index.m3u8"],
  ["Cikupa Exit", "https://cctv.mms-corp.id/cikupa-exit/index.m3u8"],
  ["Serang Timur Entrance", "https://cctv.mms-corp.id/sertim-entrance/index.m3u8"],
  ["Serang Timur Exit", "https://cctv.mms-corp.id/sertim-exit/index.m3u8"],
  ["Cilegon Timur Entrance", "https://cctv.mms-corp.id/ciltim-entrance/index.m3u8"],
  ["Cilegon Timur Exit", "https://cctv.mms-corp.id/ciltim-exit/index.m3u8"],
  ["Merak Exit", "https://cctv.mms-corp.id/merak-exit/index.m3u8"],
  ["Merak Entrance", "https://cctv.mms-corp.id/merak-entrance/index.m3u8"],
  ["Balaraja Timur Exit", "https://cctv.mms-corp.id/baltim-exit/index.m3u8"],
  ["KM 29+700 B", "https://cctv.mms-corp.id/km29-bandung/index.m3u8"],
] as const;

const TOL_SERANG_PANIMBANG_SP1_CCTV = [
  ["Kamera 01", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/1/index.m3u8"],
  ["Kamera 15", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/15/index.m3u8"],
  ["Kamera 17", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/17/index.m3u8"],
  ["Kamera 23", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/23/index.m3u8"],
  ["Kamera 03", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/3/index.m3u8"],
  ["Kamera 05", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/5/index.m3u8"],
  ["Kamera 06", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/6/index.m3u8"],
  ["Kamera 07", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/7/index.m3u8"],
  ["Kamera 13", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/13/index.m3u8"],
  ["Kamera 14", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/14/index.m3u8"],
  ["Kamera 02", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/2/index.m3u8"],
  ["Kamera 04", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/4/index.m3u8"],
  ["Kamera 08", "https://cctv.wikaserangpanimbang.com/camera/bearer/tiod/1/8/index.m3u8"],
] as const;

const DEPOK_CCTV = [
  ["PASAR PUCUNG 1", "2022802"], ["SP Sektor Melati 2", "2022805"],
  ["SP PASAR PUCUNG", "2022803"], ["SP SEKTOR MELATI", "2022804"],
  ["SP BBM A", "2022808"], ["SP BBM", "2022809"],
  ["SP PEKAPURAN 1", "20228012"], ["SP JEMBATAN STINK 1", "20228016"],
  ["SP 4 GANDUL 1", "20228020"], ["SP 4 GANDUL 2", "20228021"],
  ["SP KSU TOLE ISKANDAR 2", "20228025"], ["SP KSU TOLE ISKANDAR", "20228024"],
  ["SP HEX CIPAYUNG", "20228030"], ["UI UBSI Arah Jakarta", "10109058"],
  ["UI UBSI Arah Margonda", "10109059"], ["Simpang GDC 1", "10109034"],
  ["Simpang GDC 2", "10109035"], ["Ir. Juanda Adikarya 1", "10109042"],
  ["Ir. Juanda Arah Saminten", "10109066"], ["JPO Detos–Margo City 1", "1010902"],
  ["JPO Detos–Margo City 2", "1010903"], ["Jembatan Panus", "10109018"],
  ["Dermaga Komunitas Ciliwung Depok", "103023131"], ["Pospol Turjagwali", "1030273"],
  ["Taman Elok Duren Seribu", "10301860"], ["SP GANG NANGKA 1", "20228010"],
  ["SP GANG NANGKA 2", "20228011"], ["SP POLSEK SUKMAJAYA", "20228051"],
  ["SP RADEN SALEH", "20228052"], ["SP AL HUDA 1", "20228053"],
  ["SP AL HUDA 2", "20228054"], ["SP MARGO", "20228060"],
  ["SP MARGO 2", "20228061"], ["Terowongan Dewi Sartika", "20228064"],
  ["Terowongan Dewi Sartika 2", "20228065"], ["SP JATIJAJAR", "20228067"],
  ["SP JATIJAJAR 2", "20228068"], ["UI UBSI Margonda", "10109060"],
  ["Lingkar UI Arah Jakarta", "10109050"], ["JPO Ramayana 1", "10109011"],
  ["Ir. Juanda Adikarya 2", "10109043"], ["JPO Ramayana 2", "10109010"],
  ["Taman Pondok Sukmajaya", "10301869"], ["Taman Jawa Beji", "10301829"],
  ["Taman Tapos 1", "10301876"], ["Taman Tapos 2", "10301877"],
  ["Taman Beji Timur", "10301844"], ["SP AKSES UI 1", "20228014"],
  ["SP AKSES UI 2", "20228015"], ["SP Parung Bingung", "20228069"],
  ["SP PEKAPURAN 2", "20228013"], ["SP JEMBATAN STINK 2", "20228017"],
  ["SP WATES", "20228022"], ["SP WATES 2", "20228023"],
  ["SP KODIM", "20228062"], ["SP Tugu Batu", "20228026"],
  ["SP TUGU BATU 2", "20228027"], ["SP PLN GDC", "2022806"],
  ["SP PLN GDC 2", "2022807"], ["SP PARUNG BINGUNG 2", "20228070"],
  ["Pesona Khayangan", "20228028"], ["Pesona Khayangan 2", "20228029"],
  ["PJU BALAI KOTA", "20228063"], ["Lajur Kartini", "20228056"],
  ["SP GDC", "20228057"], ["Pospol Turjagwali 2", "1030274"],
] as const;

const BANTENPROV_CCTV = [
  ["65be9f99-c9ce-4045-a722-a51ad11aafd4", "ATCS BANTEN PAL LIMA TIMUR", "ATCS"],
  ["db52373d-894f-4279-9c2f-c9d50d3bc2b1", "ATCS BANTEN PAL LIMA BARAT", "ATCS"],
  ["a8a5eed6-d340-4002-89b8-89cd445c9210", "ATCS BANTEN KEBUN JAHE TIMUR", "ATCS"],
  ["f4901c8e-e3b2-4356-969d-ca5762d1f699", "ATCS BANTEN KEBUN JAHE SELATAN", "ATCS"],
  ["70dd78e7-741b-4fb9-a0a1-7ceb6ba2f80d", "ATCS BANTEN SAYABULU UTARA", "ATCS"],
  ["3b069c46-4e41-4903-ad22-22f17f0624e0", "ATCS BANTEN SAYABULU TIMUR", "ATCS"],
  ["99cc7673-dc89-4220-a0c2-e62964e1e27c", "ATCS BANTEN SAYABULU SELATAN", "ATCS"],
  ["d9b5c4af-23f4-411c-b0af-b2c263a65e1f", "ATCS BANTEN BATOK BALI TIMUR", "ATCS"],
  ["f4dcd999-d5f1-43f3-84b1-244332ebc7ca", "ATCS BANTEN BATOK BALI SELATAN", "ATCS"],
  ["fcf9d25c-12f4-49d5-9ff5-48336e5dbad7", "ATCS BANTEN BRIMOB UTARA", "ATCS"],
  ["5301c3c5-f007-4ce2-88a1-220ccfd20a7c", "ATCS BANTEN BRIMOB TIMUR", "ATCS"],
  ["9d20643b-6988-492f-b6af-49fb4eba0c98", "ATCS BANTEN BATOK BALI BARAT", "ATCS"],
  ["16cd60dc-c7ad-425e-bd7d-6b96ed5e1a5b", "ATCS BANTEN BRIMOB BARAT", "ATCS"],
  ["190604dd-4a61-427f-8b2b-c8c3e918f351", "ATCS BANTEN KEPANDEAN SELATAN", "ATCS"],
  ["ffc44a84-39c5-4c94-92d7-c4121a4426db", "ATCS BANTEN PISANG MAS UTARA", "ATCS"],
  ["7b5a6593-ad43-491c-ae85-192f7744d4c3", "ATCS BANTEN PISANG MAS TIMUR", "ATCS"],
  ["785bb760-4398-43c9-a08f-b054d9bd651d", "ATCS BANTEN PISANG MAS SELATAN", "ATCS"],
  ["89e2c32e-6782-499e-a7f2-877ec8100a19", "ATCS BANTEN PISANG MAS BARAT", "ATCS"],
  ["6707cf59-2bd0-4849-90d6-24e7ef0e4b96", "ATCS BANTEN CICERI UTARA", "ATCS"],
  ["2c118679-fefa-4f8b-9c72-a48a9fe5c4c4", "ATCS BANTEN PAL LIMA SELATAN", "ATCS"],
  ["ebbfacb6-525d-423a-a1dc-239cc01fcf8f", "ATCS BANTEN CICERI SELATAN", "ATCS"],
  ["f7a5eca7-f07f-4726-8550-9c9aea4c66b5", "ATCS BANTEN SEMPU SELATAN", "ATCS"],
  ["e179c444-7b37-497c-93e6-7878e0243a5d", "ATCS BANTEN BORU UTARA", "ATCS"],
  ["ba85b7cc-eb88-40c1-b490-925d804476b9", "ATCS BANTEN BORU TIMUR", "ATCS"],
  ["a942d95b-e9be-422b-87df-431ba4fa1b8b", "ATCS BANTEN BORU SELATAN", "ATCS"],
  ["baefe319-b8ce-443e-94ab-980ab2205d3f", "ATCS BANTEN SUMUR PECUNG TIMUR", "ATCS"],
  ["79d696b2-7ac6-4a0b-b6f7-efc5e76e642e", "ATCS BANTEN SUMUR PECUNG BARAT", "ATCS"],
  ["39506f95-da19-4b31-ba0f-d0b248ece8bc", "ATCS BANTEN SUMUR PECUNG UTARA", "ATCS"],
  ["86112b09-8c77-4483-b607-8fee161d8ad9", "Lt-1 Ruang Pendaftaran IGD", "RSUD BANTEN"],
  ["7e48e9e9-4161-4d76-bfcd-028d4865749e", "PARKIRAN", "BAPENDA"],
  ["3f0e8fb8-7271-4c78-bf9d-8d766b4962a5", "LANTAI 1", "BAPENDA"],
  ["e4019c7f-7960-435d-960c-cacdf4afe157", "LANTAI 2", "BAPENDA"],
  ["9ccff807-bbfe-44a2-b27a-80450fd8471b", "GERBANG 1", "KP3B"],
  ["30b2ec26-b449-44ef-a5c0-c2a1ee7f953b", "POS GERBANG 1", "KP3B"],
  ["83856d86-2982-44c9-b529-6665ccadea12", "GERBANG 2 DPRD", "KP3B"],
  ["d5999b43-3161-4c7d-b87b-7ad417149d30", "ATCS BANTEN KEBUN JAHE BARAT", "ATCS"],
  ["e2e72734-e1b0-412e-8dd1-7eecfea6f778", "ATCS BANTEN KEPANDEAN TIMUR", "ATCS"],
  ["87ccf2f1-d66f-4e77-a6c8-8a2d9471bbeb", "ATCS BANTEN CICERI UTARA", "ATCS"],
  ["1915d942-112c-4c5c-b76c-034fc5ca7c58", "ATCS BANTEN BORU BARAT", "ATCS"],
  ["4cc041a1-3505-4f45-ae10-adf8bc000a8a", "ATCS BANTEN SUMUR PECUNG SELATAN", "ATCS"],
  ["535b49b5-2098-4f5b-9e48-81c698d1be8d", "ATCS BANTEN PAL LIMA UTARA", "ATCS"],
  ["eb5e795a-dfe2-4de6-b610-cef2a1e2f34c", "ATCS BANTEN KEPANDEAN BARAT", "ATCS"],
  ["b3b978b9-ec21-497e-a92d-0c03b1b83ee4", "ATCS BANTEN BATOK BALI UTARA", "ATCS"],
  ["b9d75234-7f45-44ae-b2d8-6d185e84dff8", "ATCS BANTEN KEBUN JAHE UTARA", "ATCS"],
  ["7c91385c-ed15-499b-8c07-e5f25b3d8228", "ATCS BANTEN BRIMOB SELATAN", "ATCS"],
  ["c625ea26-8cbd-410b-b52f-e5697cb56bed", "DEPAN GEDUNG NEGARA", "RUMDIN GUBERNUR"],
  ["b8b8c502-2679-4068-8f02-b549fefb303f", "ALUN-ALUN KOTA SERANG", "ALUN-ALUN"],
  ["d1b25253-280d-48fa-89d8-ef2c27adda9b", "ATCS BANTEN PAL LIMA TIMUR", "ATCS"],
  ["6f4e33ed-f9c7-4587-bbe0-a0e71363add6", "ATCS BANTEN SAYABULU TIMUR", "ATCS"],
  ["6030cdf3-e76f-437f-8d5e-131588b834e2", "ATCS BANTEN BRIMOB TIMUR", "ATCS"],
  ["0aa5daf2-3108-4e8b-a932-02a649e483d2", "ATCS BANTEN PISANG MAS BARAT", "ATCS"],
  ["2a9853a8-f53b-48cb-bbff-fc6edfbf0dfa", "ATCS BANTEN BORU BARAT", "ATCS"],
  ["16eefa0e-e538-4aa3-8f90-426f7afb71c5", "RSUD Lt 1-Pendaftaran + Kasir Kamera 1", "RSUD BANTEN"],
  ["28da252f-08c5-401a-9238-f30759020c02", "RSUD Lt-1 Pendaftaran & Kasir Kamera 2", "RSUD BANTEN"],
  ["90a149da-c5db-48ef-85d5-5e3a6becd7e5", "RSUD Lt1 Apotik", "RSUD BANTEN"],
  ["0dbd98cb-bdfc-416c-8da2-9b894b052ce7", "Lt-1 Ruang IGD", "RSUD BANTEN"],
  ["a29a3ef6-5e5c-4bef-80cd-817538fc5a4e", "ATCS BANTEN PAL LIMA TIMUR", "ATCS"],
  ["c878505f-5104-45e7-b4db-5ed348414274", "Jl. Kaum - 1", "KAB. LEBAK"],
  ["6ff089e1-c655-4496-ad53-86e76b14d442", "Jl. Kaum - 2", "KAB. LEBAK"],
  ["16febc4f-992d-4928-9736-d70c02810c97", "Jl. Kaum - 3", "KAB. LEBAK"],
  ["b728076e-c704-426f-8435-931aade6a6ca", "Jl. Alun-Alun Selatan 1", "KAB. LEBAK"],
  ["2573b9f6-6591-4e3d-be73-585e5a875eb8", "Jl. Alun-Alun Selatan 2", "KAB. LEBAK"],
  ["d72fbd4c-ead6-4c9d-b796-3e61249a0fe7", "Jl. Alun-Alun Selatan 3", "KAB. LEBAK"],
  ["286bfabf-cdf2-460c-b429-d95cbfa19004", "Jl. R.M. Nata Atmaja - 1", "KAB. LEBAK"],
  ["988f9611-c898-44d1-a100-06797f792c8c", "Jl. R.M. Nata Atmaja - 2", "KAB. LEBAK"],
  ["41d33aa8-dd48-45a8-bc38-476de213d1b9", "Jl. R.M. Nata Atmaja - 3", "KAB. LEBAK"],
  ["8baaab58-7f4f-40f9-a8c6-1d0fe96691c4", "Jl R.T. Hardiwinangun - 1", "KAB. LEBAK"],
  ["618e6d19-fd4a-48e3-a5cb-5c40ef95827d", "Jl R.T. Hardiwinangun - 2", "KAB. LEBAK"],
] as const;

export const DEFAULT_CAMERAS: Camera[] = [
  {
    id: 101,
    name: "Simulasi Persimpangan",
    location: "Studio AI · Mode latih",
    streamUrl: "sim://intersection",
    kind: "sim",
    builtin: true,
    region: "lokal",
    city: "Lokal & Simulasi",
  },
  {
    id: 100,
    name: "Kamera Perangkat",
    location: "Webcam lokal",
    streamUrl: "webcam://local",
    kind: "webcam",
    builtin: true,
    region: "lokal",
    city: "Lokal & Simulasi",
  },
  ...SERANG_CCTV.map(([id, name, location, streamName]) => ({
    id,
    name,
    location,
    streamUrl: `https://stream.serangkota.go.id/LiveApp/streams/${streamName}.m3u8`,
    kind: "hls" as const,
    builtin: true,
    region: "banten",
    city: "Kota Serang",
  })),
  ...TANGERANG_CCTV.map(([streamId, name, location], index) => ({
    id: 1000 + index,
    name,
    location: `${location}, Kabupaten Tangerang`,
    streamUrl: `https://cctv-dishub.tangerangkab.go.id/storage/video/${streamId}/${streamId}.m3u8`,
    kind: "hls" as const,
    builtin: true,
    region: "banten",
    city: "Kab. Tangerang",
  })),
  ...TOL_TAMER_CCTV.map(([name, streamUrl], index) => ({
    id: 2000 + index,
    name,
    location: "Tol Tangerang–Merak",
    streamUrl,
    kind: "hls" as const,
    builtin: true,
    region: "banten",
    city: "Tol Tangerang–Merak",
  })),
  ...TOL_SERANG_PANIMBANG_SP1_CCTV.map(([name, streamUrl], index) => ({
    id: 5000 + index,
    name,
    location: "Tol Serang–Panimbang Seksi 1 · Serang–Rangkasbitung",
    streamUrl,
    kind: "hls" as const,
    builtin: true,
    region: "banten",
    city: "Tol Serang–Panimbang",
  })),
  ...DEPOK_CCTV.map(([name, streamId], index) => ({
    id: 3000 + index,
    name,
    location: "Kota Depok · Dishub",
    streamUrl: `https://dishub.depok.go.id/vi/${streamId}.m3u8`,
    kind: "hls" as const,
    builtin: true,
    region: "jabar",
    city: "Kota Depok",
  })),
  ...BANTENPROV_CCTV.map(([streamId, name, area], index) => ({
    id: 4000 + index,
    name,
    location: `${area}, Provinsi Banten`,
    streamUrl: `https://cctv.bantenprov.go.id/service/api/stream-cctv/${streamId}/index.m3u8`,
    kind: "hls" as const,
    builtin: true,
    region: "banten",
    city: "ATCS Provinsi Banten",
  })),
  ...NATIONAL_CAMERAS,
];

export const STORAGE_KEY = "diky-vision-v21";
export const SESSION_KEY = "diky-vision-session";
export const DEMO_USER = { username: "admin", password: "admin123" };
