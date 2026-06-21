#include <bouraouifedi-commits-project-1_inferencing.h>

#define BLYNK_TEMPLATE_ID "TMPL2loAezQBs"
#define BLYNK_TEMPLATE_NAME "CHAHIA"
#define BLYNK_AUTH_TOKEN "c3nmoH6pDeVqK_wBNBLDYJZiaLveSgCF"

#include <WiFi.h>
#include <PubSubClient.h>
#include <BlynkSimpleEsp32.h>
#include <DHT.h>
#include <ArduinoJson.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <TinyGPS++.h>
#include <HardwareSerial.h>


// =====================================================
// CONFIGURATION
// =====================================================
const char* ssid = "iPhonee";
const char* password = "Codebreakers97";
const char* mqtt_server = "172.20.10.5";
const int mqtt_port = 1883;
const char* mqtt_topic = "chahia/telemetry";

// =====================================================
// PINS
// =====================================================
#define DHTPIN 4
#define DHTTYPE DHT22
#define IR_PIN 27
#define TRIG_PIN 26
#define ECHO_PIN 25
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17

// =====================================================
// OBJETS
// =====================================================
WiFiClient espClient;
PubSubClient mqttClient(espClient);
DHT dht(DHTPIN, DHTTYPE);
HardwareSerial gpsSerial(2);
TinyGPSPlus gps;

// =====================================================
// STRUCTURE OBD (IDENTIQUE À L'ESP32 OBD2)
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

struct_message obdData;
volatile bool newObdData = false;

// =====================================================
// DONNÉES CAPTEURS
// =====================================================
float temperature = 0.0f;
float humidity = 0.0f;
float distanceCm = 0.0f;
float volumeLiters = 0.0f;
bool irDetected = false;

float gpsLat = 0.0f, gpsLng = 0.0f;
float gpsAlt = 0.0f, gpsSpeed = 0.0f;
int gpsSat = 0;
bool gpsFixed = false;

// =====================================================
// TIMERS
// =====================================================
unsigned long lastMqttPublish = 0;
unsigned long lastBlynkSend = 0;
unsigned long lastObdReceive = 0;
unsigned long lastWiFiReconnectAttempt = 0;
unsigned long lastStatusPrint = 0;
int wifiReconnectAttempts = 0;

const unsigned long MQTT_INTERVAL = 2000;
const unsigned long BLYNK_INTERVAL = 5000;
const unsigned long OBD_TIMEOUT_MS = 15000;
const unsigned long WIFI_RECONNECT_INTERVAL = 10000;
const unsigned long STATUS_PRINT_INTERVAL = 10000;
const int MAX_WIFI_ATTEMPTS = 5;

const float HAUTEUR_VIDE_MAX = 40.0f;
const float RAYON_BAC = 10.0f;
const float PI_VAL = 3.14159f;

// Variables pour anti-rebond IR
bool lastIRState = HIGH;
unsigned long lastIRDebounceTime = 0;
const unsigned long IR_DEBOUNCE_DELAY = 50;

// Variables pour GPS
unsigned long lastGPSRead = 0;
const unsigned long GPS_READ_INTERVAL = 200;

// =====================================================
// ESP-NOW CALLBACK (COMPATIBLE CORE 2.x ET 3.x)
// =====================================================
#if ESP_ARDUINO_VERSION_MAJOR >= 3
void onDataRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
  if (len == sizeof(struct_message)) {
    memcpy(&obdData, incomingData, sizeof(struct_message));
    newObdData = true;
    lastObdReceive = millis();
    Serial.println("📡 OBD data received via ESP-NOW");
  }
}
#else
void onDataRecv(const uint8_t *mac, const uint8_t *incomingData, int len) {
  if (len == sizeof(struct_message)) {
    memcpy(&obdData, incomingData, sizeof(struct_message));
    newObdData = true;
    lastObdReceive = millis();
    Serial.println("📡 OBD data received via ESP-NOW");
  }
}
#endif

// =====================================================
// GESTION WiFi
// =====================================================
bool connectToWiFi() {
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);
  
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(1000);
    Serial.print(".");
    attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi Connected");
    Serial.print("IP: "); Serial.println(WiFi.localIP());
    Serial.print("RSSI: "); Serial.print(WiFi.RSSI()); Serial.println(" dBm");
    wifiReconnectAttempts = 0;
    return true;
  } else {
    Serial.println("\n❌ WiFi Connection Failed");
    return false;
  }
}

void handleWiFiReconnect() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiReconnectAttempts = 0;
    return;
  }
  
  if (millis() - lastWiFiReconnectAttempt < WIFI_RECONNECT_INTERVAL) {
    return;
  }
  
  lastWiFiReconnectAttempt = millis();
  wifiReconnectAttempts++;
  
  if (wifiReconnectAttempts > MAX_WIFI_ATTEMPTS) {
    Serial.println("⚠️ Too many WiFi failures - deep reset");
    WiFi.disconnect(true, true);
    delay(1000);
    WiFi.mode(WIFI_OFF);
    delay(500);
    WiFi.mode(WIFI_STA);
    delay(500);
    wifiReconnectAttempts = 0;
  }
  
  Serial.print("🔄 WiFi Reconnect ");
  Serial.print(wifiReconnectAttempts);
  Serial.print("/");
  Serial.println(MAX_WIFI_ATTEMPTS);
  
  WiFi.reconnect();
  
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 8000) {
    delay(100);
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("✅ WiFi Reconnected!");
    wifiReconnectAttempts = 0;
  }
}

// =====================================================
// MQTT
// =====================================================
void ensureMqttConnected() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqttClient.connected()) return;
  
  Serial.print("🔄 MQTT connecting...");
  String clientId = "ESP32_" + String(WiFi.macAddress());
  
  if (mqttClient.connect(clientId.c_str())) {
    Serial.println(" ✅");
  } else {
    Serial.print(" ❌ rc=");
    Serial.println(mqttClient.state());
  }
}

// =====================================================
// LECTURE CAPTEURS
// =====================================================
void readSensors() {
  // Lecture DHT22
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t)) temperature = t;
  if (!isnan(h)) humidity = h;

  // Lecture IR avec anti-rebond
  bool currentIRReading = digitalRead(IR_PIN);
  
  if (currentIRReading != lastIRState) {
    lastIRDebounceTime = millis();
  }
  
  if ((millis() - lastIRDebounceTime) > IR_DEBOUNCE_DELAY) {
    if (currentIRReading == LOW && irDetected == false) {
      irDetected = true;
      Serial.println("🔴 IR Detection: OBJECT DETECTED");
    } else if (currentIRReading == HIGH && irDetected == true) {
      irDetected = false;
      Serial.println("🟢 IR Detection: CLEAR");
    }
  }
  
  lastIRState = currentIRReading;

  // Lecture ultrason
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  if (duration > 0) {
    distanceCm = (duration * 0.0343f) / 2.0f;
  }
  
  float level = HAUTEUR_VIDE_MAX - distanceCm;
  if (level < 0) level = 0;
  if (level > HAUTEUR_VIDE_MAX) level = HAUTEUR_VIDE_MAX;
  volumeLiters = PI_VAL * RAYON_BAC * RAYON_BAC * level / 1000.0f;

  // Lecture GPS - Traitement continu des données série
  while (gpsSerial.available() > 0) {
    char c = gpsSerial.read();
    gps.encode(c);
  }
  
  // Mise à jour données GPS
  if (millis() - lastGPSRead >= GPS_READ_INTERVAL) {
    lastGPSRead = millis();
    
    if (gps.location.isValid() && gps.location.age() < 2000) {
      gpsFixed = true;
      gpsLat = gps.location.lat();
      gpsLng = gps.location.lng();
      gpsSat = gps.satellites.isValid() ? gps.satellites.value() : 0;
    } else {
      gpsFixed = false;
    }
    
    if (gps.altitude.isValid()) {
      gpsAlt = gps.altitude.meters();
    }
    
    if (gps.speed.isValid()) {
      gpsSpeed = gps.speed.kmph();
    }
  }
}

// =====================================================
// VÉRIFICATION OBD TIMEOUT
// =====================================================
void checkObdTimeout() {
  if (lastObdReceive == 0) return;
  if (millis() - lastObdReceive > OBD_TIMEOUT_MS) {
    obdData.obdConnected = false;
    lastObdReceive = 0;
    Serial.println("⚠️ OBD timeout");
  }
}

// =====================================================
// PUBLICATION MQTT
// =====================================================
void publishToMqtt() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!mqttClient.connected()) {
    ensureMqttConnected();
    return;
  }

  DynamicJsonDocument doc(3072);
  
  doc["deviceId"] = "ESP32-01";
  doc["lotId"] = "LOT-001";
  doc["ts"] = millis() / 1000;
  doc["source"] = "esp32-mqtt";
  doc["rssi"] = WiFi.RSSI();
  
  doc["temperature"] = temperature;
  doc["humidity"] = humidity;
  doc["irDetection"] = irDetected;
  doc["poids"] = volumeLiters;
  
  JsonObject location = doc.createNestedObject("location");
  location["latitude"] = gpsLat;
  location["longitude"] = gpsLng;
  location["altitude"] = gpsAlt;
  location["speedKmph"] = gpsSpeed;
  location["gpsFixed"] = gpsFixed;
  location["satellites"] = gpsSat;
  
  JsonObject ai = doc.createNestedObject("ai");
  ai["riskClass"] = "LOW";
  ai["riskScore"] = 0.0;
  ai["modelVersion"] = "none";
  
  JsonObject vehicle = doc.createNestedObject("vehicle");
  vehicle["vin"] = obdData.vin;
  vehicle["brand"] = obdData.brand;
  vehicle["model"] = obdData.model;
  vehicle["year"] = obdData.year;
  vehicle["speedKph"] = obdData.speedKph;
  vehicle["rpm"] = obdData.rpm;
  vehicle["coolantTempC"] = obdData.coolantTempC;
  vehicle["obdConnected"] = obdData.obdConnected;
  vehicle["engineLoadPct"] = obdData.engineLoadPct;
  vehicle["throttlePct"] = obdData.throttlePct;
  vehicle["fuelLevelPct"] = obdData.fuelLevelPct;
  vehicle["batteryVoltage"] = obdData.batteryVoltage;
  vehicle["batteryStatus"] = obdData.batteryStatus;
  vehicle["milOn"] = obdData.milOn;
  vehicle["dtcCount"] = obdData.dtcCount;
  vehicle["dtcCodes"] = obdData.dtcCodes;
  vehicle["engineHealthScore"] = obdData.engineHealthScore;
  vehicle["engineHealthStatus"] = obdData.engineHealth;
  vehicle["isElectric"] = obdData.isElectric;
  vehicle["isThermal"] = obdData.isThermal;
  vehicle["isCharging"] = obdData.isCharging;
  vehicle["electricPowerKw"] = obdData.electricPowerKw;
  vehicle["regenPowerKw"] = obdData.regenPowerKw;
  vehicle["frontLeftDoorOpen"] = obdData.frontLeftDoorOpen;
  vehicle["frontPassengerDoorOpen"] = obdData.frontPassengerDoorOpen;
  vehicle["rearLeftDoorOpen"] = obdData.rearLeftDoorOpen;
  vehicle["rearRightDoorOpen"] = obdData.rearRightDoorOpen;
  vehicle["trunkOpen"] = obdData.trunkOpen;

  char buffer[3072];
  serializeJson(doc, buffer);
  
  if (mqttClient.publish(mqtt_topic, buffer)) {
    Serial.println("📤 MQTT published");
  }
  mqttClient.loop();
}

// =====================================================
// ENVOI BLYNK
// =====================================================
void sendToBlynk() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (!Blynk.connected()) return;
  
  Blynk.virtualWrite(V0, temperature);
  Blynk.virtualWrite(V1, humidity);
  Blynk.virtualWrite(V2, volumeLiters);
  Blynk.virtualWrite(V3, irDetected ? 1 : 0);
  Blynk.virtualWrite(V4, obdData.speedKph);
  Blynk.virtualWrite(V5, obdData.rpm);
  Blynk.virtualWrite(V6, gpsFixed ? 1 : 0);
  Blynk.virtualWrite(V7, WiFi.RSSI());
  
  Serial.println("☁️ Blynk sent");
}

// =====================================================
// AFFICHAGE STATUT
// =====================================================
void printStatus() {
  Serial.println();
  Serial.println("╔══════════════════════════════════════════════╗");
  Serial.println("║           ESP32 CHAHIA - STATUS              ║");
  Serial.println("╚══════════════════════════════════════════════╝");
  
  Serial.print("📶 WiFi: ");
  Serial.print(WiFi.status() == WL_CONNECTED ? "✅" : "❌");
  Serial.print(" | RSSI: "); Serial.print(WiFi.RSSI()); Serial.println(" dBm");
  
  Serial.print("📡 MQTT: ");
  Serial.print(mqttClient.connected() ? "✅" : "❌");
  Serial.println();
  
  Serial.print("☁️ Blynk: ");
  Serial.print(Blynk.connected() ? "✅" : "❌");
  Serial.println();
  
  Serial.print("🚗 OBD: ");
  Serial.print(obdData.obdConnected ? "✅" : "❌");
  if (obdData.obdConnected) {
    Serial.print(" | VIN: "); Serial.print(obdData.vin);
  }
  Serial.println();
  
  Serial.println("──────────────────────────────────────────────");
  Serial.print("🌡️ Temp: "); Serial.print(temperature); Serial.print("°C");
  Serial.print(" | 💧 Hum: "); Serial.print(humidity); Serial.print("%");
  Serial.print(" | 📦 Volume: "); Serial.print(volumeLiters); Serial.println("L");
  
  Serial.print("🔍 IR: ");
  Serial.print(irDetected ? "DETECTED" : "CLEAR");
  Serial.println();
  
  Serial.print("📍 GPS: ");
  Serial.print(gpsFixed ? "FIXED" : "NO FIX");
  if (gpsFixed) {
    Serial.print(" | Lat: "); Serial.print(gpsLat, 6);
    Serial.print(" | Lng: "); Serial.print(gpsLng, 6);
    Serial.print(" | Sat: "); Serial.print(gpsSat);
  } else {
    Serial.print(" | Chars in buffer: "); Serial.print(gpsSerial.available());
    Serial.print(" | Chars processed: "); Serial.print(gps.charsProcessed());
    Serial.print(" | Sentences: "); Serial.print(gps.sentencesWithFix());
  }
  Serial.println();
  Serial.println("══════════════════════════════════════════════");
}

// =====================================================
// INIT ESP-NOW
// =====================================================
void initEspNowReceiver() {
  if (esp_now_init() != ESP_OK) {
    Serial.println("❌ ESP-NOW init failed");
    return;
  }
  
  esp_now_register_recv_cb(onDataRecv);
  Serial.println("✅ ESP-NOW receiver ready");
}

// =====================================================
// INIT GPS
// =====================================================
void initGPS() {
  Serial.print("🛰️ Initializing GPS... ");
  gpsSerial.begin(9600, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  
  // Attendre que le GPS envoie des données valides
  unsigned long startTime = millis();
  bool gpsDataReceived = false;
  
  while (millis() - startTime < 5000) {
    while (gpsSerial.available() > 0) {
      char c = gpsSerial.read();
      gps.encode(c);
      if (gps.charsProcessed() > 0) {
        gpsDataReceived = true;
      }
    }
    if (gpsDataReceived) break;
    delay(10);
  }
  
  if (gpsDataReceived) {
    Serial.print("✅ GPS OK - Data received: ");
    Serial.print(gps.charsProcessed());
    Serial.println(" chars");
  } else {
    Serial.println("⚠️ GPS not responding - check wiring");
  }
}

// =====================================================
// SETUP
// =====================================================
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n🚀 ESP32 Chahia - MQTT + Blynk + OBD2");
  
  pinMode(IR_PIN, INPUT_PULLUP);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  
  dht.begin();
  
  // Initialisation GPS
  initGPS();
  
  connectToWiFi();
  
  if (WiFi.status() == WL_CONNECTED) {
    mqttClient.setServer(mqtt_server, mqtt_port);
    mqttClient.setBufferSize(4096);
    ensureMqttConnected();
    
    Blynk.config(BLYNK_AUTH_TOKEN);
    Blynk.connect(3000);
  }
  
  WiFi.mode(WIFI_AP_STA);
  initEspNowReceiver();
  
  Serial.println("✅ Setup complete");
}

// =====================================================
// LOOP
// =====================================================
void loop() {
  handleWiFiReconnect();
  
  readSensors();
  checkObdTimeout();
  
  if (WiFi.status() == WL_CONNECTED) {
    if (millis() - lastMqttPublish >= MQTT_INTERVAL) {
      lastMqttPublish = millis();
      publishToMqtt();
    }
    
    if (millis() - lastBlynkSend >= BLYNK_INTERVAL) {
      lastBlynkSend = millis();
      Blynk.run();
      sendToBlynk();
    }
    
    if (mqttClient.connected()) {
      mqttClient.loop();
    }
  }
  
  if (millis() - lastStatusPrint >= STATUS_PRINT_INTERVAL) {
    lastStatusPrint = millis();
    printStatus();
  }
  
  delay(10);
}