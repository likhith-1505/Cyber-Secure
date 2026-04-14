#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";
const char* EVENTS_ENDPOINT = "http://host.wokwi.internal:8000/api/events";
const char* HEALTH_ENDPOINT = "http://host.wokwi.internal:8000/health";

const int BUTTON_PIN = 14;
const unsigned long DEBOUNCE_MS = 50;

const char* DEVICE_ID = "ESP32-PIR-001";
const char* DEVICE_NAME = "Garage PIR Sensor";
const char* SOURCE_TYPE = "Sensor";
const char* SENSOR_TYPE = "PIR";
const char* EVENT_TYPE = "motion_detected";
const char* SEVERITY = "Medium";
const char* ROOM_LOCATION = "Garage";
const char* API_KEY = "43zQHXeLHHKQsA069TOBOtTrMwzc29f8uBBbxjXHfLs";

bool lastStableReading = HIGH;
bool lastRawReading = HIGH;
bool buttonLatched = false;
unsigned long lastDebounceTime = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD, 6);

  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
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

  HTTPClient http;
  http.setTimeout(10000);

  if (!http.begin(EVENTS_ENDPOINT)) {
    Serial.println("HTTP begin failed");
    return false;
  }

  http.addHeader("Content-Type", "application/json");

  String payload = buildPayload();
  Serial.println("Sending event payload:");
  Serial.println(payload);

  int code = http.POST(payload);
  String response = http.getString();

  Serial.print("Backend response code: ");
  Serial.println(code);
  Serial.print("Backend response body: ");
  Serial.println(response);

  http.end();
  return code >= 200 && code < 300;
}

bool testBackendHealth() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  HTTPClient http;
  http.setTimeout(10000);

  if (!http.begin(HEALTH_ENDPOINT)) {
    Serial.println("Health check begin failed");
    return false;
  }

  int code = http.GET();
  String response = http.getString();

  Serial.print("Health check response code: ");
  Serial.println(code);
  Serial.print("Health check response body: ");
  Serial.println(response);

  http.end();
  return code >= 200 && code < 300;
}

void setup() {
  Serial.begin(115200);
  delay(500);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  connectWiFi();
  bool healthOk = testBackendHealth();
  Serial.println(healthOk ? "Local backend reachable" : "Local backend NOT reachable");
  Serial.println("Wokwi PIR node ready. Button idle = 1, press = 0.");
}

void loop() {
  const bool rawReading = digitalRead(BUTTON_PIN);

  if (rawReading != lastRawReading) {
    lastDebounceTime = millis();
    lastRawReading = rawReading;
  }

  if ((millis() - lastDebounceTime) > DEBOUNCE_MS && rawReading != lastStableReading) {
    lastStableReading = rawReading;

    if (lastStableReading == LOW && !buttonLatched) {
      Serial.println("Button pressed: PIR trigger detected");
      bool ok = postEvent();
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