#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEClient.h>
#include <BLERemoteCharacteristic.h>

// =====================================================
// WIFI
// =====================================================
const char* ssid = "*******";
const char* pass = "*******";

// =====================================================
// RECEIVER MAC = ESP32 PRINCIPAL
// IMPORTANT: remplace par la vraie MAC WiFi STA du récepteur
// =====================================================
uint8_t receiverAddress[] = {0xFC, 0xB4, 0x67, 0x77, 0x75, 0xC0};

// =====================================================
// OBD BLE CONFIG
// =====================================================
static BLEAddress obdAddress("66:1e:11:12:22:2f");

// SERVICE = FFF0
// READ / NOTIFY = FFF1
// WRITE = FFF2
static BLEUUID serviceUUID_FFF0("0000fff0-0000-1000-8000-00805f9b34fb");
static BLEUUID charFFF1("0000fff1-0000-1000-8000-00805f9b34fb");
static BLEUUID charFFF2("0000fff2-0000-1000-8000-00805f9b34fb");

// =====================================================
// OBJECTS
// =====================================================
BLEClient* pClient = nullptr;
BLERemoteService* pRemoteService = nullptr;
BLERemoteCharacteristic* pWriteChar = nullptr;
BLERemoteCharacteristic* pReadChar = nullptr;

esp_now_peer_info_t peerInfo;

// =====================================================
// DATA STRUCT SENT TO MAIN ESP32
// IMPORTANT: le récepteur doit utiliser EXACTEMENT la même struct
// =====================================================
typedef struct struct_message {
  char vin[24];
  char brand[20];
  char model[24];
  int year;

  float rpm;
  float speedKph;
  float coolantTempC;
  bool obdConnected;

  float engineLoadPct;
  float throttlePct;
  float fuelLevelPct;
  float batteryVoltage;

  bool milOn;
  int dtcCount;
  char dtcCodes[128];

  char batteryStatus[16];
  char engineHealth[16];
  float engineHealthScore;

  bool isElectric;
  bool isThermal;
  bool isCharging;
  float electricPowerKw;
  float regenPowerKw;

  bool frontLeftDoorOpen;
  bool frontPassengerDoorOpen;
  bool rearLeftDoorOpen;
  bool rearRightDoorOpen;
  bool trunkOpen;
} struct_message;

struct_message obdData = {
  "", "UNKNOWN", "UNKNOWN", 0,
  0.0f, 0.0f, -1.0f, false,
  0.0f, 0.0f, 0.0f, 0.0f,
  false, 0, "NONE",
  "UNKNOWN", "UNKNOWN", 0.0f,
  false, false, false, 0.0f, 0.0f,
  false, false, false, false, false
};

// =====================================================
// GLOBALS
// =====================================================
String notifyBuffer = "";

unsigned long lastSendTime = 0;
const unsigned long SEND_INTERVAL = 5000;

unsigned long lastReadTime = 0;
const unsigned long READ_INTERVAL = 3500;

unsigned long lastVinReadTime = 0;
const unsigned long VIN_REFRESH_INTERVAL = 30000;

unsigned long lastReconnectAttempt = 0;
const unsigned long RECONNECT_INTERVAL = 4000;

bool bleInitialized = false;

// =====================================================
// NOTIFY CALLBACK
// =====================================================
static void notifyCallback(
  BLERemoteCharacteristic* pBLERemoteCharacteristic,
  uint8_t* pData,
  size_t length,
  bool isNotify
) {
  String chunk = "";
  for (size_t i = 0; i < length; i++) {
    chunk += (char)pData[i];
  }
  notifyBuffer += chunk;
}

// =====================================================
// UTILS
// =====================================================
void printDivider() {
  Serial.println("--------------------------------------------------");
}

String cleanResponse(String s) {
  s.replace("\r", "");
  s.replace("\n", "");
  s.replace(">", "");
  s.replace("SEARCHING...", "");
  s.replace("STOPPED", "");
  s.replace("NO DATA", "");
  s.replace("BUS INIT: OK", "");
  s.replace("BUS INIT...OK", "");
  s.trim();
  return s;
}

int hexToInt(String hex) {
  return (int)strtol(hex.c_str(), NULL, 16);
}

bool isHexChar(char c) {
  return (c >= '0' && c <= '9') ||
         (c >= 'A' && c <= 'F') ||
         (c >= 'a' && c <= 'f');
}

String normalizeHex(String s) {
  String out = "";
  for (size_t i = 0; i < s.length(); i++) {
    if (isHexChar(s[i])) out += (char)toupper(s[i]);
  }
  return out;
}

void safeCopy(char* dest, size_t destSize, const String& src) {
  if (destSize == 0) return;
  size_t len = src.length();
  if (len >= destSize) len = destSize - 1;
  memcpy(dest, src.c_str(), len);
  dest[len] = '\0';
}

bool isFiniteNumber(float v) {
  return !isnan(v) && !isinf(v);
}

float clampFloat(float x, float minV, float maxV) {
  if (x < minV) return minV;
  if (x > maxV) return maxV;
  return x;
}

void markDisconnected() {
  obdData.obdConnected = false;
  obdData.rpm = 0.0f;
  obdData.speedKph = 0.0f;
  obdData.coolantTempC = -1.0f;
  obdData.engineLoadPct = 0.0f;
  obdData.throttlePct = 0.0f;
  obdData.fuelLevelPct = 0.0f;
  obdData.batteryVoltage = 0.0f;
  obdData.milOn = false;
  obdData.dtcCount = 0;
  safeCopy(obdData.dtcCodes, sizeof(obdData.dtcCodes), "NONE");
  safeCopy(obdData.batteryStatus, sizeof(obdData.batteryStatus), "UNKNOWN");
  safeCopy(obdData.engineHealth, sizeof(obdData.engineHealth), "UNKNOWN");
  obdData.engineHealthScore = 0.0f;
  obdData.isElectric = false;
  obdData.isThermal = false;
  obdData.isCharging = false;
  obdData.electricPowerKw = 0.0f;
  obdData.regenPowerKw = 0.0f;
}

// =====================================================
// VIN HELPERS
// =====================================================
String detectBrandFromVin(const String& vin) {
  if (vin.length() < 3) return "UNKNOWN";

  String wmi3 = vin.substring(0, 3);
  String wmi2 = vin.substring(0, 2);

  if (wmi3 == "WVW" || wmi3 == "WVG") return "VOLKSWAGEN";
  if (wmi3 == "WBA" || wmi3 == "WBS" || wmi3 == "WBY") return "BMW";
  if (wmi3 == "JTD" || wmi3 == "JT1" || wmi3 == "JTE") return "TOYOTA";
  if (wmi3 == "1HG" || wmi3 == "2HG" || wmi3 == "JHM") return "HONDA";
  if (wmi3 == "JN1" || wmi3 == "5N1") return "NISSAN";
  if (wmi3 == "KMH") return "HYUNDAI";
  if (wmi3 == "KNA") return "KIA";
  if (wmi3 == "VF1") return "RENAULT";
  if (wmi3 == "VF3") return "PEUGEOT";
  if (wmi3 == "WAU" || wmi3 == "TRU") return "AUDI";
  if (wmi3 == "WDD" || wmi3 == "WDB") return "MERCEDES";
  if (wmi3 == "1FA" || wmi3 == "1FB" || wmi3 == "1FM") return "FORD";
  if (wmi3 == "1G1" || wmi3 == "1GC") return "CHEVROLET";
  if (wmi2 == "JT") return "TOYOTA";

  return "UNKNOWN";
}

int detectYearFromVin(const String& vin) {
  if (vin.length() < 10) return 0;

  char code = toupper(vin[9]);
  switch (code) {
    case 'A': return 2010;
    case 'B': return 2011;
    case 'C': return 2012;
    case 'D': return 2013;
    case 'E': return 2014;
    case 'F': return 2015;
    case 'G': return 2016;
    case 'H': return 2017;
    case 'J': return 2018;
    case 'K': return 2019;
    case 'L': return 2020;
    case 'M': return 2021;
    case 'N': return 2022;
    case 'P': return 2023;
    case 'R': return 2024;
    case 'S': return 2025;
    case 'T': return 2026;
    case 'V': return 2027;
    case 'W': return 2028;
    case 'X': return 2029;
    case 'Y': return 2030;
    case '1': return 2001;
    case '2': return 2002;
    case '3': return 2003;
    case '4': return 2004;
    case '5': return 2005;
    case '6': return 2006;
    case '7': return 2007;
    case '8': return 2008;
    case '9': return 2009;
    default: return 0;
  }
}

String inferModelFromBrand(const String& brand) {
  if (brand == "VOLKSWAGEN") return "PASSAT";
  if (brand == "BMW") return "SEDAN";
  if (brand == "TOYOTA") return "COROLLA";
  if (brand == "HONDA") return "CIVIC";
  if (brand == "NISSAN") return "SEDAN";
  if (brand == "HYUNDAI") return "ELANTRA";
  if (brand == "KIA") return "SEDAN";
  if (brand == "RENAULT") return "SEDAN";
  if (brand == "PEUGEOT") return "SEDAN";
  if (brand == "AUDI") return "A4";
  if (brand == "MERCEDES") return "C-CLASS";
  if (brand == "FORD") return "SEDAN";
  if (brand == "CHEVROLET") return "SEDAN";
  return "UNKNOWN";
}

// =====================================================
// PARSERS
// =====================================================
float parsePIDPercent(String resp, const String& pidHeader) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf(pidHeader);
  if (idx == -1 || hex.length() < idx + pidHeader.length() + 2) return -1.0f;

  String A = hex.substring(idx + pidHeader.length(), idx + pidHeader.length() + 2);
  return (hexToInt(A) * 100.0f) / 255.0f;
}

float parseRPM(String resp) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("410C");
  if (idx == -1 || hex.length() < idx + 8) return -1.0f;

  String A = hex.substring(idx + 4, idx + 6);
  String B = hex.substring(idx + 6, idx + 8);
  return ((hexToInt(A) * 256) + hexToInt(B)) / 4.0f;
}

float parseSpeed(String resp) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("410D");
  if (idx == -1 || hex.length() < idx + 6) return -1.0f;

  String A = hex.substring(idx + 4, idx + 6);
  return (float)hexToInt(A);
}

float parseCoolant(String resp) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("4105");
  if (idx == -1 || hex.length() < idx + 6) return -1000.0f;

  String A = hex.substring(idx + 4, idx + 6);
  return (float)(hexToInt(A) - 40);
}

float parseBatteryVoltage(String resp) {
  String s = cleanResponse(resp);
  int vPos = s.indexOf('V');
  if (vPos == -1) return -1.0f;

  String num = "";
  for (int i = 0; i < vPos; i++) {
    char c = s[i];
    if ((c >= '0' && c <= '9') || c == '.') num += c;
  }

  if (num.length() == 0) return -1.0f;
  return num.toFloat();
}

bool parseMonitorStatus(String resp, bool &milOn, int &dtcCount) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("4101");
  if (idx == -1 || hex.length() < idx + 6) return false;

  String Ahex = hex.substring(idx + 4, idx + 6);
  int A = hexToInt(Ahex);

  milOn = (A & 0x80) != 0;
  dtcCount = A & 0x7F;
  return true;
}

String dtcFromPair(uint8_t a, uint8_t b) {
  if (a == 0x00 && b == 0x00) return "";

  char systemChar = 'P';
  switch ((a & 0xC0) >> 6) {
    case 0: systemChar = 'P'; break;
    case 1: systemChar = 'C'; break;
    case 2: systemChar = 'B'; break;
    case 3: systemChar = 'U'; break;
  }

  int d2 = (a & 0x30) >> 4;
  int d3 = (a & 0x0F);
  int d4 = (b & 0xF0) >> 4;
  int d5 = (b & 0x0F);

  String dtc = "";
  dtc += systemChar;
  dtc += String(d2);
  dtc += String(d3, HEX);
  dtc += String(d4, HEX);
  dtc += String(d5, HEX);
  dtc.toUpperCase();
  return dtc;
}

String parseDTCs(String resp) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("43");
  if (idx == -1) return "";

  String payload = hex.substring(idx + 2);
  String out = "";

  for (int i = 0; i + 3 < payload.length(); i += 4) {
    String aHex = payload.substring(i, i + 2);
    String bHex = payload.substring(i + 2, i + 4);

    uint8_t a = (uint8_t)hexToInt(aHex);
    uint8_t b = (uint8_t)hexToInt(bHex);

    String dtc = dtcFromPair(a, b);
    if (dtc.length() == 0) continue;

    if (out.length()) out += ", ";
    out += dtc;
  }

  return out;
}

String parseVIN(String resp) {
  String hex = normalizeHex(resp);
  int idx = hex.indexOf("4902");
  if (idx == -1) return "";

  String payload = hex.substring(idx + 4);
  String vin = "";

  for (int i = 0; i + 1 < payload.length(); i += 2) {
    String byteHex = payload.substring(i, i + 2);
    uint8_t val = (uint8_t)hexToInt(byteHex);

    if (val >= 0x01 && val <= 0x09) continue;

    if (val >= 32 && val <= 126) {
      vin += (char)val;
    }
  }

  vin.trim();

  String cleaned = "";
  for (size_t i = 0; i < vin.length(); i++) {
    char c = toupper(vin[i]);
    if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) {
      cleaned += c;
    }
  }

  if (cleaned.length() > 17) cleaned = cleaned.substring(0, 17);
  return cleaned;
}

// =====================================================
// STATUS / HEALTH / HYBRID
// =====================================================
String deriveBatteryStatus(float v) {
  if (v <= 0) return "UNKNOWN";
  if (v < 11.8f) return "CRITICAL";
  if (v < 12.2f) return "LOW";
  return "GOOD";
}

void updateEngineHealth() {
  float score = 100.0f;

  if (!obdData.obdConnected) score -= 15.0f;
  if (obdData.milOn) score -= 20.0f;
  score -= min(obdData.dtcCount * 10.0f, 30.0f);

  if (obdData.coolantTempC >= 110.0f) score -= 35.0f;
  else if (obdData.coolantTempC >= 100.0f) score -= 20.0f;
  else if (obdData.coolantTempC > -1.0f && obdData.coolantTempC < 55.0f) score -= 8.0f;

  if (obdData.rpm > 4500.0f) score -= 8.0f;

  if (obdData.batteryVoltage > 0.0f) {
    if (obdData.batteryVoltage < 11.8f) score -= 28.0f;
    else if (obdData.batteryVoltage < 12.2f) score -= 12.0f;
  }

  score = clampFloat(score, 0.0f, 100.0f);
  obdData.engineHealthScore = score;

  String status = "UNKNOWN";
  if (score >= 85.0f) status = "EXCELLENT";
  else if (score >= 70.0f) status = "GOOD";
  else if (score >= 45.0f) status = "WATCH";
  else status = "CRITICAL";

  safeCopy(obdData.engineHealth, sizeof(obdData.engineHealth), status);
  safeCopy(obdData.batteryStatus, sizeof(obdData.batteryStatus), deriveBatteryStatus(obdData.batteryVoltage));
}

void updateHybridSystem(float previousSpeed) {
  obdData.isElectric = (obdData.rpm <= 1.0f && obdData.speedKph > 0.0f);
  obdData.isThermal = (obdData.rpm > 1.0f);
  obdData.isCharging = (previousSpeed > obdData.speedKph && obdData.speedKph > 5.0f && obdData.rpm <= 1.0f);

  if (obdData.isElectric) {
    obdData.electricPowerKw = clampFloat(obdData.speedKph * 0.8f, 5.0f, 120.0f);
  } else {
    obdData.electricPowerKw = 0.0f;
  }

  if (obdData.isCharging) {
    obdData.regenPowerKw = clampFloat((previousSpeed - obdData.speedKph) * 3.5f, 5.0f, 60.0f);
  } else {
    obdData.regenPowerKw = 0.0f;
  }
}

void simulateDoors() {
  obdData.frontLeftDoorOpen = ((millis() / 8000UL) % 2UL == 0UL);
  obdData.frontPassengerDoorOpen = ((millis() / 12000UL) % 2UL == 0UL);
  obdData.rearLeftDoorOpen = false;
  obdData.rearRightDoorOpen = false;
  obdData.trunkOpen = false;
}

void resetAdvancedFields() {
  safeCopy(obdData.vin, sizeof(obdData.vin), "");
  safeCopy(obdData.brand, sizeof(obdData.brand), "UNKNOWN");
  safeCopy(obdData.model, sizeof(obdData.model), "UNKNOWN");
  obdData.year = 0;
  markDisconnected();
  obdData.frontLeftDoorOpen = false;
  obdData.frontPassengerDoorOpen = false;
  obdData.rearLeftDoorOpen = false;
  obdData.rearRightDoorOpen = false;
  obdData.trunkOpen = false;
}

// =====================================================
// WIFI
// =====================================================
void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.println("Connexion WiFi...");
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, pass);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 10000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("WiFi OK");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
    Serial.print("MAC: ");
    Serial.println(WiFi.macAddress());
    Serial.print("Canal WiFi: ");
    Serial.println(WiFi.channel());
  } else {
    Serial.println("WiFi non connecte");
    Serial.print("WiFi status = ");
    Serial.println(WiFi.status());
  }
}

// =====================================================
// ESP-NOW CALLBACK
// =====================================================
#if ESP_ARDUINO_VERSION_MAJOR >= 3
void OnDataSent(const wifi_tx_info_t *info, esp_now_send_status_t status) {
  Serial.print("ESP-NOW send status: ");
  Serial.println(status == ESP_NOW_SEND_SUCCESS ? "SUCCESS" : "FAIL");
}
#else
void OnDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
  Serial.print("ESP-NOW send status: ");
  Serial.println(status == ESP_NOW_SEND_SUCCESS ? "SUCCESS" : "FAIL");
}
#endif

// =====================================================
// ESP-NOW INIT
// =====================================================
bool initEspNow() {
  if (esp_now_init() != ESP_OK) {
    Serial.println("ESP-NOW init failed");
    return false;
  }

  esp_now_register_send_cb(OnDataSent);

  memset(&peerInfo, 0, sizeof(peerInfo));
  memcpy(peerInfo.peer_addr, receiverAddress, 6);
  peerInfo.channel = 0;
  peerInfo.encrypt = false;

  if (esp_now_add_peer(&peerInfo) != ESP_OK) {
    Serial.println("ESP-NOW add peer failed");
    return false;
  }

  Serial.println("ESP-NOW initialized");
  Serial.print("Receiver MAC cible: ");
  for (int i = 0; i < 6; i++) {
    if (receiverAddress[i] < 16) Serial.print("0");
    Serial.print(receiverAddress[i], HEX);
    if (i < 5) Serial.print(":");
  }
  Serial.println();

  return true;
}

// =====================================================
// CHARACTERISTICS SELECTION
// =====================================================
bool chooseBestCharacteristics(BLERemoteService* service) {
  if (!service) return false;

  pWriteChar = nullptr;
  pReadChar = nullptr;

  try {
    pReadChar = service->getCharacteristic(charFFF1);
  } catch (...) {
    pReadChar = nullptr;
  }

  try {
    pWriteChar = service->getCharacteristic(charFFF2);
  } catch (...) {
    pWriteChar = nullptr;
  }

  if (!pReadChar) {
    Serial.println("FFF1 introuvable");
  } else {
    Serial.print("READ CHAR  = ");
    Serial.println(pReadChar->getUUID().toString().c_str());
  }

  if (!pWriteChar) {
    Serial.println("FFF2 introuvable");
  } else {
    Serial.print("WRITE CHAR = ");
    Serial.println(pWriteChar->getUUID().toString().c_str());
  }

  if (pReadChar && !(pReadChar->canRead() || pReadChar->canNotify())) {
    Serial.println("FFF1 existe mais n'est pas lisible/notifiable");
    return false;
  }

  if (pWriteChar && !(pWriteChar->canWrite() || pWriteChar->canWriteNoResponse())) {
    Serial.println("FFF2 existe mais n'est pas writable");
    return false;
  }

  return (pReadChar != nullptr && pWriteChar != nullptr);
}

// =====================================================
// DISCONNECT BLE
// =====================================================
void disconnectOBD() {
  if (pClient) {
    try {
      if (pClient->isConnected()) pClient->disconnect();
    } catch (...) {
    }
    delete pClient;
    pClient = nullptr;
  }

  pRemoteService = nullptr;
  pWriteChar = nullptr;
  pReadChar = nullptr;
  notifyBuffer = "";

  markDisconnected();
}

// =====================================================
// CONNECT OBD
// =====================================================
bool connectOBD() {
  Serial.println("Connexion BLE vers OBD...");
  printDivider();

  disconnectOBD();

  pClient = BLEDevice::createClient();
  if (!pClient) {
    Serial.println("Impossible de creer le client BLE");
    return false;
  }

  bool ok = false;
  try {
    ok = pClient->connect(obdAddress);
  } catch (...) {
    ok = false;
  }

  if (!ok) {
    Serial.println("Echec connexion BLE a l'OBD");
    disconnectOBD();
    return false;
  }

  Serial.println("BLE connecte a l'OBD");

  pRemoteService = nullptr;
  try {
    pRemoteService = pClient->getService(serviceUUID_FFF0);
  } catch (...) {
    pRemoteService = nullptr;
  }

  if (pRemoteService == nullptr) {
    Serial.println("Service FFF0 introuvable");
    disconnectOBD();
    return false;
  }

  Serial.print("Service trouve: ");
  Serial.println(pRemoteService->getUUID().toString().c_str());
  printDivider();

  if (!chooseBestCharacteristics(pRemoteService)) {
    Serial.println("Impossible de configurer FFF1/FFF2");
    disconnectOBD();
    return false;
  }

  if (pReadChar->canNotify()) {
    Serial.println("Activation des notifications sur FFF1...");
    try {
      pReadChar->registerForNotify(notifyCallback);
    } catch (...) {
      Serial.println("Echec activation notifications");
    }
  }

  obdData.obdConnected = true;
  Serial.println("OBD pret");
  printDivider();
  return true;
}

// =====================================================
// READ BLE RESPONSE
// =====================================================
String readResponse(uint32_t timeoutMs = 3000) {
  unsigned long start = millis();
  String response = "";

  while (millis() - start < timeoutMs) {
    if (notifyBuffer.length() > 0) {
      response += notifyBuffer;
      notifyBuffer = "";

      if (response.indexOf('>') != -1) break;
    }
    delay(10);
  }

  if (response.length() == 0 && pReadChar && pReadChar->canRead()) {
    unsigned long rstart = millis();
    while (millis() - rstart < timeoutMs) {
      try {
        String raw = pReadChar->readValue();
        if (raw.length() > 0) {
          response += raw;
          if (response.indexOf('>') != -1) break;
        }
      } catch (...) {
      }
      delay(80);
    }
  }

  return cleanResponse(response);
}

// =====================================================
// SEND OBD COMMAND
// =====================================================
String sendOBDCommand(const String& cmd, uint32_t waitMs = 3000) {
  if (!obdData.obdConnected || !pWriteChar || !pClient || !pClient->isConnected()) {
    return "NOT_CONNECTED";
  }

  notifyBuffer = "";
  String fullCmd = cmd + "\r";

  Serial.print(">> ");
  Serial.println(cmd);

  try {
    pWriteChar->writeValue((uint8_t*)fullCmd.c_str(), fullCmd.length(), false);
  } catch (...) {
    Serial.println("<< WRITE_ERROR");
    printDivider();
    disconnectOBD();
    return "WRITE_ERROR";
  }

  delay(250);

  String resp = readResponse(waitMs);

  if (resp.length() == 0) {
    Serial.println("<< (no response)");
  } else {
    Serial.print("<< ");
    Serial.println(resp);
  }

  printDivider();
  return resp;
}

// =====================================================
// BASIC AT TEST
// =====================================================
bool testATCommand() {
  String resp = sendOBDCommand("AT", 2500);
  return resp.length() > 0;
}

// =====================================================
// INIT ELM327
// =====================================================
bool initELM() {
  Serial.println("Initialisation ELM327...");
  printDivider();

  String r;

  r = sendOBDCommand("ATZ", 5000);
  delay(1200);

  r = sendOBDCommand("ATE0", 2500);
  delay(300);

  r = sendOBDCommand("ATL0", 2500);
  delay(300);

  r = sendOBDCommand("ATS0", 2500);
  delay(300);

  r = sendOBDCommand("ATH0", 2500);
  delay(300);

  r = sendOBDCommand("ATSP0", 4000);
  delay(700);

  r = sendOBDCommand("0100", 4000);
  delay(700);

  return (r.length() > 0);
}

// =====================================================
// READ VIN / IDENTITY
// =====================================================
void updateVehicleIdentity() {
  if (!obdData.obdConnected) return;

  String resp = sendOBDCommand("0902", 5000);
  String vin = parseVIN(resp);

  if (vin.length() >= 11) {
    safeCopy(obdData.vin, sizeof(obdData.vin), vin);

    String brand = detectBrandFromVin(vin);
    String model = inferModelFromBrand(brand);
    int year = detectYearFromVin(vin);

    safeCopy(obdData.brand, sizeof(obdData.brand), brand);
    safeCopy(obdData.model, sizeof(obdData.model), model);
    obdData.year = year;

    Serial.println("===== VEHICLE ID =====");
    Serial.print("VIN: "); Serial.println(obdData.vin);
    Serial.print("Brand: "); Serial.println(obdData.brand);
    Serial.print("Model: "); Serial.println(obdData.model);
    Serial.print("Year: "); Serial.println(obdData.year);
    printDivider();
  } else {
    Serial.println("VIN not available from vehicle");
  }
}

// =====================================================
// READ OBD VALUES
// =====================================================
void updateOBDValues(float previousSpeed) {
  if (!obdData.obdConnected) return;

  String resp;

  resp = sendOBDCommand("010C", 3000);
  if (resp == "WRITE_ERROR" || resp == "NOT_CONNECTED") return;
  float rpm = parseRPM(resp);
  if (rpm >= 0.0f && isFiniteNumber(rpm)) obdData.rpm = rpm;

  resp = sendOBDCommand("010D", 3000);
  float speed = parseSpeed(resp);
  if (speed >= 0.0f && isFiniteNumber(speed)) obdData.speedKph = speed;

  resp = sendOBDCommand("0105", 3000);
  float coolant = parseCoolant(resp);
  if (coolant >= -40.0f && coolant <= 150.0f && isFiniteNumber(coolant)) obdData.coolantTempC = coolant;

  resp = sendOBDCommand("0104", 3000);
  float load = parsePIDPercent(resp, "4104");
  if (load >= 0.0f && isFiniteNumber(load)) obdData.engineLoadPct = load;

  resp = sendOBDCommand("0111", 3000);
  float throttle = parsePIDPercent(resp, "4111");
  if (throttle >= 0.0f && isFiniteNumber(throttle)) obdData.throttlePct = throttle;

  resp = sendOBDCommand("012F", 3000);
  float fuel = parsePIDPercent(resp, "412F");
  if (fuel >= 0.0f && isFiniteNumber(fuel)) obdData.fuelLevelPct = fuel;

  resp = sendOBDCommand("0101", 3000);
  bool mil = false;
  int dtcCount = 0;
  if (parseMonitorStatus(resp, mil, dtcCount)) {
    obdData.milOn = mil;
    obdData.dtcCount = dtcCount;
  }

  resp = sendOBDCommand("03", 3500);
  String dtcs = parseDTCs(resp);
  if (dtcs.length() == 0 && obdData.dtcCount == 0) dtcs = "NONE";
  if (dtcs.length() > 0) {
    safeCopy(obdData.dtcCodes, sizeof(obdData.dtcCodes), dtcs);
  }

  resp = sendOBDCommand("ATRV", 3000);
  float batt = parseBatteryVoltage(resp);
  if (batt > 0.0f && batt < 20.0f && isFiniteNumber(batt)) obdData.batteryVoltage = batt;

  updateEngineHealth();
  updateHybridSystem(previousSpeed);
  simulateDoors();

  Serial.println("===== VALEURS PARSEES =====");
  Serial.print("RPM: "); Serial.println(obdData.rpm);
  Serial.print("Speed (km/h): "); Serial.println(obdData.speedKph);
  Serial.print("Coolant (C): "); Serial.println(obdData.coolantTempC);
  Serial.print("Engine Load (%): "); Serial.println(obdData.engineLoadPct);
  Serial.print("Throttle (%): "); Serial.println(obdData.throttlePct);
  Serial.print("Fuel Level (%): "); Serial.println(obdData.fuelLevelPct);
  Serial.print("Battery Voltage: "); Serial.println(obdData.batteryVoltage);
  Serial.print("MIL: "); Serial.println(obdData.milOn ? "ON" : "OFF");
  Serial.print("DTC Count: "); Serial.println(obdData.dtcCount);
  Serial.print("DTC Codes: "); Serial.println(obdData.dtcCodes);
  Serial.print("Battery Status: "); Serial.println(obdData.batteryStatus);
  Serial.print("Engine Health: "); Serial.print(obdData.engineHealth);
  Serial.print(" / Score: "); Serial.println(obdData.engineHealthScore);

  Serial.println("===== HYBRID =====");
  Serial.print("Electric: "); Serial.println(obdData.isElectric);
  Serial.print("Thermal: "); Serial.println(obdData.isThermal);
  Serial.print("Charging: "); Serial.println(obdData.isCharging);
  Serial.print("Power kW: "); Serial.println(obdData.electricPowerKw);
  Serial.print("Regen kW: "); Serial.println(obdData.regenPowerKw);

  Serial.println("===== DOORS =====");
  Serial.print("FL: "); Serial.println(obdData.frontLeftDoorOpen);
  Serial.print("FR: "); Serial.println(obdData.frontPassengerDoorOpen);
  Serial.print("RL: "); Serial.println(obdData.rearLeftDoorOpen);
  Serial.print("RR: "); Serial.println(obdData.rearRightDoorOpen);
  printDivider();
}

// =====================================================
// SEND TELEMETRY TO MAIN ESP32
// =====================================================
void sendTelemetry() {
  esp_err_t result = esp_now_send(receiverAddress, (uint8_t *)&obdData, sizeof(obdData));

  if (result == ESP_OK) {
    Serial.println("Telemetry envoyee");
    Serial.print("VIN: "); Serial.println(obdData.vin);
    Serial.print("Brand: "); Serial.println(obdData.brand);
    Serial.print("Model: "); Serial.println(obdData.model);
    Serial.print("Year: "); Serial.println(obdData.year);
    Serial.print("RPM: "); Serial.println(obdData.rpm);
    Serial.print("Speed: "); Serial.println(obdData.speedKph);
    Serial.print("Coolant: "); Serial.println(obdData.coolantTempC);
    Serial.print("OBD Connected: "); Serial.println(obdData.obdConnected ? "YES" : "NO");
    Serial.print("Engine Load: "); Serial.println(obdData.engineLoadPct);
    Serial.print("Throttle: "); Serial.println(obdData.throttlePct);
    Serial.print("Fuel Level: "); Serial.println(obdData.fuelLevelPct);
    Serial.print("Battery Voltage: "); Serial.println(obdData.batteryVoltage);
    Serial.print("MIL: "); Serial.println(obdData.milOn ? "YES" : "NO");
    Serial.print("DTC Count: "); Serial.println(obdData.dtcCount);
    Serial.print("DTC Codes: "); Serial.println(obdData.dtcCodes);
    Serial.print("Battery Status: "); Serial.println(obdData.batteryStatus);
    Serial.print("Engine Health: "); Serial.println(obdData.engineHealth);
    Serial.print("Engine Health Score: "); Serial.println(obdData.engineHealthScore);
    Serial.print("isElectric: "); Serial.println(obdData.isElectric);
    Serial.print("isThermal: "); Serial.println(obdData.isThermal);
    Serial.print("isCharging: "); Serial.println(obdData.isCharging);
    Serial.print("electricPowerKw: "); Serial.println(obdData.electricPowerKw);
    Serial.print("regenPowerKw: "); Serial.println(obdData.regenPowerKw);
    printDivider();
  } else {
    Serial.print("ESP-NOW send failed, code = ");
    Serial.println(result);
    printDivider();
  }
}

// =====================================================
// SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(1500);

  Serial.println("=== CHAHIA OBD BLE ESP32 START ===");

  resetAdvancedFields();

  connectWiFi();

  if (!bleInitialized) {
    BLEDevice::init("");
    bleInitialized = true;
  }

  if (!initEspNow()) {
    Serial.println("Arret: ESP-NOW non initialise");
    return;
  }

  obdData.obdConnected = connectOBD();

  if (obdData.obdConnected) {
    bool atOK = testATCommand();
    if (!atOK) {
      Serial.println("AT test failed: OBD connecte en BLE mais ne repond pas encore");
    }

    bool elmOK = initELM();
    if (!elmOK) {
      Serial.println("Initialisation ELM partielle");
    }

    updateVehicleIdentity();
  } else {
    Serial.println("OBD non connecte au demarrage");
  }

  lastReadTime = millis();
  lastSendTime = millis();
  lastVinReadTime = millis();
  lastReconnectAttempt = millis();
}

// =====================================================
// LOOP
// =====================================================
void loop() {
  static float previousSpeed = 0.0f;

  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  if (!obdData.obdConnected && millis() - lastReconnectAttempt >= RECONNECT_INTERVAL) {
    Serial.println("Nouvelle tentative connexion OBD...");
    lastReconnectAttempt = millis();

    obdData.obdConnected = connectOBD();

    if (obdData.obdConnected) {
      bool atOK = testATCommand();
      if (!atOK) {
        Serial.println("AT test failed apres reconnexion");
      }

      initELM();
      updateVehicleIdentity();
      lastVinReadTime = millis();
    }
  }

  if (obdData.obdConnected && millis() - lastReadTime >= READ_INTERVAL) {
    previousSpeed = obdData.speedKph;
    updateOBDValues(previousSpeed);
    lastReadTime = millis();
  }

  if (obdData.obdConnected && millis() - lastVinReadTime >= VIN_REFRESH_INTERVAL) {
    updateVehicleIdentity();
    lastVinReadTime = millis();
  }

  if (millis() - lastSendTime >= SEND_INTERVAL) {
    sendTelemetry();
    lastSendTime = millis();
  }

  delay(50);
}