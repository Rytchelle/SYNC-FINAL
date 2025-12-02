// src/main.cpp
// ESP32 + MPU6050 - ENVIO VIA WI-FI (HTTP) - PRODUÇÃO
// Funciona de forma autônoma, sem depender do monitor serial

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <Wire.h>

// ============================================================
// CONFIGURAÇÕES - ALTERE CONFORME SUA REDE
// ============================================================
const char* WIFI_SSID = "iPhone de Kauã";
const char* WIFI_PASSWORD = "kaua1234";
const char* SERVER_HOST = "web-production-e3898.up.railway.app";
const int SERVER_PORT = 443;

// ============================================================
// CONFIGURAÇÕES DO SENSOR
// ============================================================
const int SAMPLE_RATE_HZ = 200;
const int NUM_SAMPLES = 50;        // 50 amostras = 250ms de coleta
const int I2C_SDA = 21;
const int I2C_SCL = 22;
const int SEND_DELAY_MS = 100;     // 100ms entre envios

// ============================================================
// PINOS DOS LEDS E SOM
// ============================================================
const int LED_GREEN = 15;
const int LED_YELLOW = 4;
const int LED_RED = 5;
const int SOM_PIN = 18;

// ============================================================
// TIMEOUTS E RECONEXÃO
// ============================================================
const unsigned long WIFI_TIMEOUT_MS = 10000;
const unsigned long HTTP_TIMEOUT_MS = 15000;           // Aumentado para Railway (cold start)
const unsigned long RECONNECT_INTERVAL_MS = 5000;
const unsigned long HEALTH_CHECK_INTERVAL_MS = 60000;  // Verifica servidor a cada 60s
const int MAX_CONSECUTIVE_FAILURES = 5;                // Mais tolerante a falhas

// ============================================================
// VARIÁVEIS GLOBAIS
// ============================================================
Adafruit_MPU6050 mpu;
WiFiClientSecure secureClient;
String serverUrl;
String healthUrl;
unsigned long lastReconnectAttempt = 0;
unsigned long lastHealthCheck = 0;
unsigned long lastSuccessfulSend = 0;
bool serverReady = false;
int consecutiveFailures = 0;
bool systemHealthy = true;

// Estado dos LEDs - SIMPLES
// Verde = Normal, Amarelo = Alerta, Vermelho = Anomalia

// ============================================================
// FUNÇÕES DOS LEDS
// ============================================================
void setLED(const char* color) {
  // Desliga TODOS os LEDs primeiro
  digitalWrite(LED_RED, LOW);
  digitalWrite(LED_YELLOW, LOW);
  digitalWrite(LED_GREEN, LOW);
  
  // Pequeno delay para garantir
  delay(5);
  
  // Liga APENAS o LED correto
  if (strcmp(color, "green") == 0) {
    digitalWrite(LED_GREEN, HIGH);
    Serial.printf("[setLED] VERDE ON (pino %d)\n", LED_GREEN);
  } else if (strcmp(color, "yellow") == 0) {
    digitalWrite(LED_YELLOW, HIGH);
    Serial.printf("[setLED] AMARELO ON (pino %d)\n", LED_YELLOW);
  } else if (strcmp(color, "red") == 0) {
    digitalWrite(LED_RED, HIGH);
    Serial.printf("[setLED] VERMELHO ON (pino %d)\n", LED_RED);
  }
}



void playAnomalySound() {
  // Som curto para não travar o sistema
  tone(SOM_PIN, 2000, 300);
  delay(350);
}

// ============================================================
// CONEXÃO WI-FI COM RECONEXÃO AUTOMÁTICA
// ============================================================
bool connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    return true;
  }
  
  Serial.println("\n[WiFi] Conectando...");
  Serial.printf("[WiFi] SSID: %s\n", WIFI_SSID);
  
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  
  unsigned long startAttempt = millis();
  
  while (WiFi.status() != WL_CONNECTED) {
    if (millis() - startAttempt > WIFI_TIMEOUT_MS) {
      Serial.println("\n[WiFi] TIMEOUT - Falha na conexão!");
      return false;
    }
    // Pisca amarelo enquanto conecta
    digitalWrite(LED_YELLOW, HIGH);
    delay(150);
    digitalWrite(LED_YELLOW, LOW);
    delay(150);
    Serial.print(".");
  }
  
  Serial.println();
  Serial.println("[WiFi] CONECTADO!");
  Serial.printf("[WiFi] IP Local: %s\n", WiFi.localIP().toString().c_str());
  Serial.printf("[WiFi] RSSI: %d dBm\n", WiFi.RSSI());
  
  return true;
}

// ============================================================
// VERIFICAÇÃO DO SERVIDOR E DIAGNÓSTICOS
// ============================================================
bool checkServerHealth() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[Health] Wi-Fi desconectado");
    return false;
  }
  
  HTTPClient http;
  http.begin(secureClient, healthUrl);
  http.setTimeout(5000);
  
  Serial.printf("[Health] Verificando servidor: %s\n", healthUrl.c_str());
  
  int httpCode = http.GET();
  bool ready = false;
  
  if (httpCode == HTTP_CODE_OK) {
    String body = http.getString();
    body.trim();
    if (body == "1") {
      ready = true;
      Serial.println("[Health] Servidor OK!");
    } else {
      Serial.printf("[Health] Resposta inesperada: '%s'\n", body.c_str());
    }
  } else {
    Serial.printf("[Health] Erro HTTP: %d\n", httpCode);
  }
  
  http.end();
  return ready;
}

void performSystemDiagnostics() {
  Serial.println("\n[Diagnóstico] ==================");
  Serial.printf("[Diagnóstico] Wi-Fi Status: %s\n", 
                WiFi.status() == WL_CONNECTED ? "CONECTADO" : "DESCONECTADO");
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[Diagnóstico] IP: %s\n", WiFi.localIP().toString().c_str());
    Serial.printf("[Diagnóstico] RSSI: %d dBm\n", WiFi.RSSI());
    Serial.printf("[Diagnóstico] Gateway: %s\n", WiFi.gatewayIP().toString().c_str());
  }
  
  Serial.printf("[Diagnóstico] Falhas consecutivas: %d/%d\n", 
                consecutiveFailures, MAX_CONSECUTIVE_FAILURES);
  Serial.printf("[Diagnóstico] Último envio bem-sucedido: %lu ms atrás\n", 
                millis() - lastSuccessfulSend);
  Serial.printf("[Diagnóstico] Sistema saudável: %s\n", 
                systemHealthy ? "SIM" : "NÃO");
  Serial.println("[Diagnóstico] ==================\n");
}

// ============================================================
// INICIALIZAÇÃO DO MPU6050
// ============================================================
bool initMPU6050() {
  Serial.println("\n[MPU6050] Inicializando...");
  
  Wire.begin(I2C_SDA, I2C_SCL);
  delay(100);
  
  if (!mpu.begin()) {
    Serial.println("[MPU6050] ERRO - Sensor não encontrado!");
    return false;
  }
  
  mpu.setAccelerometerRange(MPU6050_RANGE_4_G);
  mpu.setGyroRange(MPU6050_RANGE_500_DEG);
  mpu.setFilterBandwidth(MPU6050_BAND_260_HZ);
  
  Serial.println("[MPU6050] Sensor inicializado!");
  return true;
}

// ============================================================
// COLETA E ENVIO DE DADOS
// ============================================================
void collectAndSendData() {
  // Prepara JSON
  size_t docSize = JSON_ARRAY_SIZE(NUM_SAMPLES) + NUM_SAMPLES * JSON_ARRAY_SIZE(3) + JSON_OBJECT_SIZE(3) + 2000;
  DynamicJsonDocument jsonDoc(docSize);
  JsonArray data = jsonDoc.createNestedArray("data");
  jsonDoc["sensor_id"] = "esp32_mpu6050_01";
  
  // Coleta amostras
  unsigned long sampleIntervalMs = 1000 / SAMPLE_RATE_HZ;
  unsigned long nextSampleTime = millis();
  int samples = 0;
  
  Serial.printf("[Coleta] Coletando %d amostras a %d Hz...\n", NUM_SAMPLES, SAMPLE_RATE_HZ);
  
  while (samples < NUM_SAMPLES) {
    if ((long)(millis() - nextSampleTime) >= 0) {
      sensors_event_t accel, gyro, temp;
      mpu.getEvent(&accel, &gyro, &temp);
      
      JsonArray sample = data.createNestedArray();
      
      // Valida valores antes de adicionar
      float x = accel.acceleration.x;
      float y = accel.acceleration.y;
      float z = accel.acceleration.z;
      
      // Substitui NaN/Inf por 0
      if (isnan(x) || isinf(x)) x = 0.0f;
      if (isnan(y) || isinf(y)) y = 0.0f;
      if (isnan(z) || isinf(z)) z = 0.0f;
      
      sample.add(x);
      sample.add(y);
      sample.add(z);
      
      // Log de algumas amostras para debug
      if (samples == 0 || samples == NUM_SAMPLES - 1) {
        Serial.printf("[Coleta] Amostra %d: X=%.3f Y=%.3f Z=%.3f\n", samples, x, y, z);
      }
      
      samples++;
      nextSampleTime += sampleIntervalMs;
    } else {
      delay(1);  // Pequeno delay para não travar
    }
  }
  
  // Envia para o servidor
  Serial.printf("[HTTP] Enviando %d amostras...\n", NUM_SAMPLES);
  
  HTTPClient http;
  http.begin(secureClient, serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(HTTP_TIMEOUT_MS);
  
  String payload;
  serializeJson(jsonDoc, payload);
  
  int httpCode = http.POST(payload);
  bool sendSuccess = false;
  
  if (httpCode > 0) {
    if (httpCode == HTTP_CODE_OK) {
      String resp = http.getString();
      Serial.println("[HTTP] ✓ Dados enviados com sucesso!");
      
      // Reset contador de falhas
      consecutiveFailures = 0;
      lastSuccessfulSend = millis();
      systemHealthy = true;
      sendSuccess = true;
      
      DynamicJsonDocument respDoc(2048);
      DeserializationError err = deserializeJson(respDoc, resp);
      
      if (!err) {
        bool is_anomaly = respDoc["is_anomaly"] | false;
        float confidence = respDoc["confidence"] | 0.0f;
        float distance = respDoc["distance"] | 0.0f;
        float threshold = respDoc["threshold"] | 1.0f;
        
        // Calcula razão distância/threshold para decisão dos LEDs
        float ratio = (threshold > 0) ? (distance / threshold) : 0.0f;
        
        Serial.printf("[ML] Anomalia: %s, Confiança: %.1f%%, Distância: %.2f, Threshold: %.2f, Ratio: %.2f\n", 
                     is_anomaly ? "SIM" : "NÃO", confidence * 100, distance, threshold, ratio);
        
        // Atualiza LEDs baseado no resultado do ML
        // VERMELHO: Anomalia confirmada
        // AMARELO: Alerta (próximo do threshold)
        // VERDE: Normal
        
        if (is_anomaly) {
          setLED("red");
          Serial.println("[LED] 🔴 VERMELHO - Anomalia!");
          playAnomalySound();
        } else if (ratio > 0.3) {
          setLED("yellow");
          Serial.println("[LED] 🟡 AMARELO - Alerta");
        } else {
          setLED("green");
          Serial.println("[LED] 🟢 VERDE - Normal");
        }
      }
    } else {
      Serial.printf("[HTTP] ✗ Erro HTTP: %d\n", httpCode);
      consecutiveFailures++;
    }
  } else {
    Serial.printf("[HTTP] ✗ Falha de conexão: %s\n", http.errorToString(httpCode).c_str());
    consecutiveFailures++;
  }
  
  http.end();
  
  // Verifica se precisa de diagnóstico
  if (!sendSuccess) {
    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      Serial.printf("[Sistema] %d falhas consecutivas! Iniciando diagnóstico...\n", consecutiveFailures);
      systemHealthy = false;
      performSystemDiagnostics();
      
      // Pisca vermelho para indicar problema
      for (int i = 0; i < consecutiveFailures && i < 5; i++) {
        digitalWrite(LED_RED, HIGH);
        delay(150);
        digitalWrite(LED_RED, LOW);
        delay(150);
      }
    }
  }
}

// ============================================================
// SETUP
// ============================================================
void setup() {
  // Configura pinos
  pinMode(LED_GREEN, OUTPUT);
  pinMode(LED_YELLOW, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(SOM_PIN, OUTPUT);
  
  // LEDs desligados inicialmente
  digitalWrite(LED_GREEN, LOW);
  digitalWrite(LED_YELLOW, LOW);
  digitalWrite(LED_RED, LOW);
  digitalWrite(SOM_PIN, LOW);
  
  // Serial apenas para debug (não é necessário para funcionar)
  Serial.begin(115200);
  delay(500);
  
  Serial.println("\n");
  Serial.println("========================================");
  Serial.println("  ESP32 + MPU6050 - Detector de Anomalias");
  Serial.println("  Modo: Wi-Fi HTTP (Producao)");
  Serial.println("========================================");
  
  // Monta URLs (HTTPS para Railway)
  serverUrl = String("https://") + SERVER_HOST + "/predict";
  healthUrl = String("https://") + SERVER_HOST + "/health";
  
  Serial.printf("[Config] Servidor: %s\n", serverUrl.c_str());
  Serial.printf("[Config] Health: %s\n", healthUrl.c_str());
  
  // Inicializa MPU6050
  while (!initMPU6050()) {
    Serial.println("[Setup] MPU6050 falhou, tentando novamente em 3s...");
    for (int i = 0; i < 3; i++) {
      digitalWrite(LED_RED, HIGH);
      delay(200);
      digitalWrite(LED_RED, LOW);
      delay(200);
    }
    delay(2400);
  }
  
  // LED verde indica sensor OK
  digitalWrite(LED_GREEN, HIGH);
  delay(500);
  digitalWrite(LED_GREEN, LOW);
  
  // Conecta ao Wi-Fi
  while (!connectWiFi()) {
    Serial.println("[Setup] Wi-Fi falhou, tentando novamente em 5s...");
    delay(5000);
  }
  
  // Configura cliente HTTPS (sem verificação de certificado)
  secureClient.setInsecure();
  
  // Verifica servidor
  Serial.println("[Setup] Verificando servidor...");
  if (checkServerHealth()) {
    Serial.println("[Setup] Servidor OK!");
    serverReady = true;
  } else {
    Serial.println("[Setup] Servidor nao respondeu, mas vou tentar enviar mesmo assim.");
  }
  
  // Estado inicial: verde aceso (operação normal)
  setLED("green");
  Serial.println("[LED] 🟢 VERDE - Sistema pronto, operação normal");
  
  Serial.println("\n[Setup] Sistema pronto! Iniciando coleta...\n");
}

// ============================================================
// LOOP PRINCIPAL COM RECONEXÃO AUTOMÁTICA
// ============================================================
void loop() {
  unsigned long now = millis();
  
  // Verifica saúde do sistema periodicamente
  if (now - lastHealthCheck > HEALTH_CHECK_INTERVAL_MS) {
    lastHealthCheck = now;
    
    if (WiFi.status() == WL_CONNECTED) {
      Serial.println("[Health] Verificação periódica do servidor...");
      serverReady = checkServerHealth();
      
      if (!serverReady) {
        Serial.println("[Health] Servidor não responde, mas continuando tentativas...");
      }
    }
  }
  
  // Verifica conexão Wi-Fi e reconecta se necessário
  if (WiFi.status() != WL_CONNECTED || !systemHealthy) {
    if (now - lastReconnectAttempt > RECONNECT_INTERVAL_MS) {
      lastReconnectAttempt = now;
      
      if (WiFi.status() != WL_CONNECTED) {
        Serial.println("[Reconexão] Wi-Fi desconectado, reconectando...");
      } else {
        Serial.println("[Reconexão] Sistema não saudável, forçando reconexão...");
      }
      
      // Amarelo durante reconexão
      setLED("yellow");
      
      // Tenta reconectar
      if (connectWiFi()) {
        consecutiveFailures = 0;
        systemHealthy = true;
        setLED("green");
        Serial.println("[Reconexão] ✓ Reconectado com sucesso!");
      } else {
        Serial.println("[Reconexão] ✗ Falha na reconexão, tentando novamente...");
      }
    }
    
    // Não envia dados se não estiver conectado
    if (WiFi.status() != WL_CONNECTED) {
      delay(1000);
      return;
    }
  }
  
  // Coleta e envia dados apenas se conectado
  if (WiFi.status() == WL_CONNECTED) {
    collectAndSendData();
  }
  
  // Delay mínimo entre batches para máxima responsividade
  delay(SEND_DELAY_MS);
}
