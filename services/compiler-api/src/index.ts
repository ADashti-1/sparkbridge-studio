import cors from "cors";
import express, { type Request, type Response } from "express";
import { getBoard, SUPPORTED_BOARDS } from "./boards";
import {
  compileSketch,
  detectCompilerEnvironment,
  type CompileRequest,
} from "./compiler";
import type { OtaConfig } from "./otaWrapper";

const PORT = Number.parseInt(process.env.PORT ?? "4000", 10);

const app = express();
app.use(cors());
app.use(express.json({ limit: "4mb" }));

app.get("/health", async (_req: Request, res: Response) => {
  const env = await detectCompilerEnvironment();
  res.json({
    ok: true,
    service: "@sparkbridge/compiler-api",
    mode: env.mode,
    version: env.version,
    installedCores: env.installedCores,
    boardCount: SUPPORTED_BOARDS.length,
  });
});

app.get("/boards", (_req: Request, res: Response) => {
  res.json({ boards: SUPPORTED_BOARDS });
});

app.post("/compile", async (req: Request, res: Response) => {
  const body = req.body as Partial<CompileRequest>;
  if (!body || typeof body.fqbn !== "string" || typeof body.sketch !== "string") {
    res.status(400).json({
      ok: false,
      error: "Request body must include string fields 'fqbn' and 'sketch'.",
    });
    return;
  }

  const result = await compileSketch({
    fqbn: body.fqbn,
    sketch: body.sketch,
    files: Array.isArray(body.files) ? body.files : undefined,
    keepOtaEnabled: Boolean(body.keepOtaEnabled),
    otaConfig: body.otaConfig,
  });

  res.status(result.ok ? 200 : 422).json(result);
});

interface OtaBaseRequest extends OtaConfig {
  fqbn?: string;
}

app.post("/templates/ota-base", async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as OtaBaseRequest;
  const fqbn = body.fqbn ?? "esp32:esp32:esp32";
  const board = getBoard(fqbn);

  if (!board) {
    res.status(400).json({ ok: false, error: `Unsupported board FQBN: ${fqbn}` });
    return;
  }
  if (!board.otaCapable) {
    res.status(400).json({
      ok: false,
      error: `Board ${fqbn} does not support wireless OTA.`,
    });
  return;
  }

  const mode = body.mode === "ap" ? "ap" : "sta";
  const sketch = `// SparkBridge Studio 1-Click Wireless OTA Base Firmware (${mode.toUpperCase()} mode)
#include "SparkBridgeOTA.h"

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("SparkBridge OTA Base booting...");
  sparkBridgeOta.begin(${JSON.stringify(mode)});
}

void loop() {
  sparkBridgeOta.loop();
  delay(10);
}
`;

  const result = await compileSketch({
    fqbn,
    sketch,
    keepOtaEnabled: true,
    otaConfig: { ...body, mode },
  });

  res.status(result.ok ? 200 : 422).json({
    ...result,
    templateMode: mode,
    sketch,
  });
});

app.listen(PORT, () => {
  console.log(`SparkBridge compiler-api listening on http://localhost:${PORT}`);
});
