function normalizeText(v) {
  return String(v || "")
    .trim()
    .toUpperCase()
    .replace(/[-\s]+/g, "_");
}

const WMI_BRAND_MAP = {
  "WVW": "VOLKSWAGEN",
  "WVG": "VOLKSWAGEN",
  "WBA": "BMW",

  "1HG": "HONDA",
  "2HG": "HONDA",
  "JHM": "HONDA",

  "JN1": "NISSAN",
  "KMH": "HYUNDAI",
  "KNA": "KIA",

  "VF1": "RENAULT",
  "VF3": "PEUGEOT",

  "WAU": "AUDI",
  "TRU": "AUDI",

  "WDD": "MERCEDES",
  "WDB": "MERCEDES",

  "1FA": "FORD",
  "1FB": "FORD",
  "1FM": "FORD",

  "1G1": "CHEVROLET"
};

const VEHICLE_MODEL_MAP = {
  VOLKSWAGEN: {
    PASSAT: "/car.glb",
    DEFAULT: "/car.glb",
  },
  BMW: {
    DEFAULT: "/car.glb",
  },
  TOYOTA: {
    DEFAULT: "/car.glb",
  },
  HONDA: {
    DEFAULT: "/car.glb",
  },
  DEFAULT: "/car.glb",
};

function detectBrandFromVin(vin = "") {
  const upper = String(vin || "").trim().toUpperCase();
  if (upper.length < 3) return "";
  return WMI_BRAND_MAP[upper.slice(0, 3)] || "";
}

function fallbackModelForBrand(brand) {
  switch (brand) {
    case "VOLKSWAGEN":
      return "PASSAT";
    default:
      return "DEFAULT";
  }
}

export function resolveVehicleModelPath(vehicle = {}) {
  const vin = vehicle?.vin || "";
  const explicitBrand = normalizeText(vehicle?.brand);
  const explicitModel = normalizeText(vehicle?.model);

  const brand = explicitBrand || detectBrandFromVin(vin) || "DEFAULT";
  const brandMap = VEHICLE_MODEL_MAP[brand] || VEHICLE_MODEL_MAP.DEFAULT;

  const model = explicitModel || fallbackModelForBrand(brand);
  return brandMap[model] || brandMap.DEFAULT || VEHICLE_MODEL_MAP.DEFAULT;
}