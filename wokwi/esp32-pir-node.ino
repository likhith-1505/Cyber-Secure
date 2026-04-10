#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// Replace this line with your active ngrok URL.
const char* EVENTS_ENDPOINT = "https://depose-plunging-consent.ngrok-free.dev";

const int BUTTON_PIN = 14;
const unsigned long DEBOUNCE_MS = 50;

const char* DEVICE_ID = "ESP32-PIR-001";
const char* DEVICE_NAME = "Garage PIR Node";
const char* SOURCE_TYPE = "Sensor";
const char* SENSOR_TYPE = "PIR";
const char* EVENT_TYPE = "motion_detected";
const char* SEVERITY = "Medium";
const char* ROOM_LOCATION = "Garage";
// Replace with current ESP32-PIR-001 key from seed_trusted_devices.py output.
const char* API_KEY = "REPLACE_WITH_ESP32_PIR_API_KEY";

bool lastStableReading = HIGH;
bool lastRawReading = HIGH;
bool buttonLatched = false;
unsigned long lastDebounceTime = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    return;
  }

  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.print("WiFi connected. IP: ");
  Serial.println(WiFi.localIP());
}

String buildPayload() {
  String payload = "{";
  payload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"device_name\":\"" + String(DEVICE_NAME) + "\",";
  payload += "\"source_device\":\"" + String(DEVICE_NAME) + "\",";
  payload += "\"source_type\":\"" + String(SOURCE_TYPE) + "\",";
  payload += "\"sensor_type\":\"" + String(SENSOR_TYPE) + "\",";
  payload += "\"event_type\":\"" + String(EVENT_TYPE) + "\",";
  payload += "\"severity\":\"" + String(SEVERITY) + "\",";
  payload += "\"room_location\":\"" + String(ROOM_LOCATION) + "\",";
  payload += "\"api_key\":\"" + String(API_KEY) + "\",";
  payload += "\"action_taken\":\"PIR trigger detected from Wokwi simulation\"";
  payload += "}";
  return payload;
}

bool postEvent() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  if (!http.begin(client, EVENTS_ENDPOINT)) {
    Serial.println("HTTP begin failed");
    return false;
  }

  http.addHeader("Content-Type", "application/json");

  const String payload = buildPayload();
  Serial.println("Sending event payload:");
  Serial.println(payload);

  const int code = http.POST(payload);
  const String response = http.getString();

  Serial.print("Backend response code: ");
  Serial.println(code);
  Serial.print("Backend response body: ");
  Serial.println(response);

  http.end();
  return code > 0 && code < 300;
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  connectWiFi();
  Serial.println("Wokwi PIR node ready. Button idle = 1, press = 0.");
}

void loop() {
  connectWiFi();

  const bool rawReading = digitalRead(BUTTON_PIN);
  if (rawReading != lastRawReading) {
    lastDebounceTime = millis();
    lastRawReading = rawReading;
  }

  if ((millis() - lastDebounceTime) > DEBOUNCE_MS && rawReading != lastStableReading) {
    lastStableReading = rawReading;

    if (lastStableReading == LOW && !buttonLatched) {
      Serial.println("Button pressed: PIR trigger detected");
      const bool ok = postEvent();
      Serial.println(ok ? "Event posted successfully" : "Event post failed");
      buttonLatched = true;
    }

    if (lastStableReading == HIGH) {
      buttonLatched = false;
      Serial.println("Button released: ready for next trigger");
    }
  }

  delay(10);
}
