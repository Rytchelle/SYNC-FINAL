# ESP32 VibrationML - PlatformIO

## Configuração

Antes de fazer upload, edite o arquivo `src/main.cpp`:

```cpp
// Altere para suas credenciais WiFi
const char* WIFI_SSID = "SeuWiFi";
const char* WIFI_PASSWORD = "SuaSenha";

// Altere para a URL do backend no Render (sem https://)
const char* SERVER_HOST = "seu-app.onrender.com";
const int SERVER_PORT = 443;
```

## Upload

1. Abra esta pasta no VS Code com PlatformIO
2. Conecte o ESP32
3. Clique em Upload (seta para direita)

## Funcionamento

- Liga → Conecta WiFi automaticamente
- Se cair → Reconecta sozinho
- LED Verde = Normal
- LED Amarelo = Alerta
- LED Vermelho = Anomalia
