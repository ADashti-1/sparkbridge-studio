export interface SketchTemplate {
  id: string;
  name: string;
  description: string;
  recommendedBoard: string;
  tags: string[];
  code: string;
}

export const SKETCH_TEMPLATES: SketchTemplate[] = [
  {
    id: 'blink',
    name: 'Blink',
    description: 'Classic LED blink with serial telemetry heartbeat.',
    recommendedBoard: 'arduino:avr:uno',
    tags: ['starter', 'led', 'serial'],
    code: `// SparkBridge Studio - Blink Starter
const int LED_PIN = LED_BUILTIN;
unsigned long counter = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Blink ready!");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.print("led:1,tick:");
  Serial.println(counter++);
  delay(500);

  digitalWrite(LED_PIN, LOW);
  Serial.print("led:0,tick:");
  Serial.println(counter++);
  delay(500);
}
`,
  },
  {
    id: 'unor4-matrix-pong',
    name: 'UNO R4 12×8 Matrix Pong',
    description: 'Play Pong on the Arduino UNO R4 WiFi onboard 12×8 LED matrix with live mirror.',
    recommendedBoard: 'arduino:renesas_uno:unor4wifi',
    tags: ['uno-r4', 'matrix', 'game'],
    code: `// SparkBridge Studio - UNO R4 12x8 LED Matrix Pong
#include <Arduino_LED_Matrix.h>

Arduino_LED_Matrix matrix;
uint8_t frame[8][12] = {0};

int paddleY = 3;
int ballX = 6, ballY = 4;
int vx = 1, vy = 1;
unsigned long lastStep = 0;

void clearFrame() {
  for (int y = 0; y < 8; y++)
    for (int x = 0; x < 12; x++)
      frame[y][x] = 0;
}

void setup() {
  Serial.begin(115200);
  matrix.begin();
}

void loop() {
  if (millis() - lastStep > 140) {
    lastStep = millis();
    ballX += vx;
    ballY += vy;

    if (ballY <= 0 || ballY >= 7) vy = -vy;
    if (ballX >= 11) vx = -vx;
    if (ballX <= 1 && ballY >= paddleY && ballY <= paddleY + 2) vx = 1;
    if (ballX < 0) { ballX = 6; ballY = 4; vx = 1; }

    // Simple AI tracking when no controller input
    if (ballY > paddleY + 1 && paddleY < 5) paddleY++;
    if (ballY < paddleY + 1 && paddleY > 0) paddleY--;

    clearFrame();
    for (int i = 0; i < 3; i++) frame[paddleY + i][0] = 1;
    frame[ballY][ballX] = 1;
    matrix.renderBitmap(frame, 8, 12);

    Serial.print("{\\"ballX\\":"); Serial.print(ballX);
    Serial.print(",\\"ballY\\":"); Serial.print(ballY);
    Serial.print(",\\"paddleY\\":"); Serial.print(paddleY);
    Serial.println("}");
  }
}
`,
  },
  {
    id: 'ble-gamepad',
    name: 'BLE Gamepad',
    description: 'Low-latency BLE joystick + button controller bridge for ESP32 / UNO R4 WiFi.',
    recommendedBoard: 'esp32:esp32:esp32',
    tags: ['ble', 'gamepad', 'wireless'],
    code: `// SparkBridge Studio - BLE Gamepad Receiver
#include "SparkBridge.h"

void setup() {
  Serial.begin(115200);
  Serial.println("BLE Gamepad Ready");
}

void loop() {
  // Read JSON or 60Hz binary frames from Serial / BLE UART
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    line.trim();
    if (line.length() > 0) {
      Serial.print("echo:");
      Serial.println(line);
    }
  }
  delay(16); // ~60Hz
}
`,
  },
  {
    id: 'wifi-rc-car',
    name: 'Wi-Fi RC Car',
    description: 'Differential drive motor control with Keep Wireless OTA Enabled.',
    recommendedBoard: 'esp32:esp32:esp32',
    tags: ['wifi', 'ota', 'robotics'],
    code: `// SparkBridge Studio - Wi-Fi RC Car (Keep Wireless OTA Enabled)
const int LEFT_PWM = 25;
const int RIGHT_PWM = 26;

int leftSpeed = 0;
int rightSpeed = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LEFT_PWM, OUTPUT);
  pinMode(RIGHT_PWM, OUTPUT);
  Serial.println("Wi-Fi RC Car initialized");
}

void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\\n');
    cmd.trim();
    if (cmd.startsWith("DRIVE:")) {
      int comma = cmd.indexOf(',');
      if (comma > 0) {
        leftSpeed = cmd.substring(6, comma).toInt();
        rightSpeed = cmd.substring(comma + 1).toInt();
      }
    }
  }
  analogWrite(LEFT_PWM, constrain(abs(leftSpeed), 0, 255));
  analogWrite(RIGHT_PWM, constrain(abs(rightSpeed), 0, 255));
  delay(20);
}
`,
  },
  {
    id: 'tilt-pong',
    name: 'Tilt-Controlled Pong',
    description: 'Steer your paddle by tilting your Android phone; streams 60Hz telemetry.',
    recommendedBoard: 'arduino:renesas_uno:unor4wifi',
    tags: ['tilt', 'game', '60hz'],
    code: `// SparkBridge Studio - Tilt-Controlled Pong
float tiltX = 0.0;
float paddlePos = 0.5;
unsigned long lastFrame = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("Tilt-Controlled Pong ready");
}

void loop() {
  if (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    int idx = line.indexOf("tilt:");
    if (idx >= 0) {
      tiltX = line.substring(idx + 5).toFloat();
      paddlePos = constrain(0.5 + tiltX * 0.4, 0.0, 1.0);
    }
  }

  if (millis() - lastFrame >= 33) {
    lastFrame = millis();
    Serial.print("paddle:");
    Serial.print(paddlePos, 2);
    Serial.print(",tilt:");
    Serial.println(tiltX, 2);
  }
}
`,
  },
  {
    id: 'sensor-dashboard',
    name: 'Sensor Dashboard',
    description: 'Streams simulated multi-channel temperature, humidity, and voltage telemetry for the live plotter.',
    recommendedBoard: 'esp32:esp32:esp32s3',
    tags: ['sensors', 'plotter', 'telemetry'],
    code: `// SparkBridge Studio - Multi-Channel Sensor Dashboard
float t = 0.0;

void setup() {
  Serial.begin(115200);
  Serial.println("Sensor Dashboard started");
}

void loop() {
  float temp = 24.0 + 3.5 * sin(t);
  float humidity = 55.0 + 12.0 * cos(t * 0.7);
  float voltage = 3.3 + 0.15 * sin(t * 1.9);

  Serial.print("temp:");
  Serial.print(temp, 2);
  Serial.print(",humidity:");
  Serial.print(humidity, 1);
  Serial.print(",voltage:");
  Serial.println(voltage, 3);

  t += 0.15;
  delay(100);
}
`,
  },
];
