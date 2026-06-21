#include "BluetoothSerial.h"
#include "ELMduino.h"

BluetoothSerial SerialBT;
ELM327 myELM327;

const char* name = "OBDII";

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("Demarrage...");

  if (!SerialBT.begin("ESP32_OBD_Master", true)) {
    Serial.println("Erreur: Bluetooth master non initialise");
    while (1) delay(1000);
  }
  Serial.println("Bluetooth master OK");

  Serial.print("Connexion a : ");
  Serial.println(name);

  if (!SerialBT.connect(name)) {
    Serial.println("Erreur: connexion Bluetooth echouee");
    while (1) delay(1000);
  }
  Serial.println("Connexion Bluetooth OK");

  Serial.println("Initialisation ELM327...");
  if (!myELM327.begin(SerialBT, true, 2000)) {
    Serial.println("Erreur: initialisation ELM327 echouee");
    while (1) delay(1000);
  }

  Serial.println("ELM327 OK");
}

void loop() {
  float speed = myELM327.kph();

  if (myELM327.nb_rx_state == ELM_SUCCESS) {
    Serial.print("Vitesse: ");
    Serial.print(speed);
    Serial.println(" km/h");
  } 
  else if (myELM327.nb_rx_state == ELM_GETTING_MSG) {
    // attendre la reponse
  } 
  else {
    Serial.print("Erreur PID speed: ");
    myELM327.printError();
  }

  delay(500);
}