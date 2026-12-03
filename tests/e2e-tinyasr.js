"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// tests/e2e-tinyasr.ts
var import_electron3 = require("electron");
var import_fs4 = __toESM(require("fs"));
var import_path4 = __toESM(require("path"));

// electron/services/modelManager.ts
var import_path2 = __toESM(require("path"));
var import_fs2 = __toESM(require("fs"));
var import_electron2 = require("electron");
var import_zlib = require("zlib");

// src/modelCatalog.ts
var MODEL_CATALOG = [
  {
    id: "gigaam-v3-q5",
    name: "GigaAM v3 RNNT (Q5_K_M)",
    engine: "transcribe.cpp",
    huggingfaceId: "handy-computer/gigaam-v3-e2e-rnnt-gguf",
    hfFile: "gigaam-v3-e2e-rnnt-Q5_K_M.gguf",
    languages: ["ru"],
    sizeMB: 207,
    description: "\u0422\u043E\u043B\u044C\u043A\u043E \u0440\u0443\u0441\u0441\u043A\u0438\u0439: \u0442\u043E\u043F-\u0442\u043E\u0447\u043D\u043E\u0441\u0442\u044C \u0441 \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u0435\u0439, \u043E\u0447\u0435\u043D\u044C \u0431\u044B\u0441\u0442\u0440\u0430\u044F (Vulkan). \u0423\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u0438\u0439 \u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u2014 \u0434\u043B\u044F \u043D\u0435\u0433\u043E \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 Parakeet. \u041E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0435 \u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0435 \u0441\u043B\u043E\u0432\u0430 \u0440\u0430\u0441\u043F\u043E\u0437\u043D\u0430\u0451\u0442, \u043D\u043E \u043F\u043E\u043B\u043D\u044B\u0439 \u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439 \u2014 \u043D\u0435\u0442.",
    requires: "transcribe.cpp"
  },
  {
    id: "parakeet-v3-q5",
    name: "Parakeet TDT v3 (Q5_K_M)",
    engine: "transcribe.cpp",
    huggingfaceId: "handy-computer/parakeet-tdt-0.6b-v3-gguf",
    hfFile: "parakeet-tdt-0.6b-v3-Q5_K_M.gguf",
    languages: ["ru", "uk", "multi"],
    sizeMB: 549,
    description: "\u041C\u0443\u043B\u044C\u0442\u0438\u044F\u0437\u044B\u0447\u043D\u0430\u044F (25 \u0435\u0432\u0440\u043E\u043F\u0435\u0439\u0441\u043A\u0438\u0445 \u044F\u0437\u044B\u043A\u043E\u0432, \u0432\u043A\u043B. \u0440\u0443\u0441\u0441\u043A\u0438\u0439 \u0438 \u0443\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u0438\u0439), \u0441 \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u0435\u0439. \u0412\u044B\u0431\u043E\u0440 \u0434\u043B\u044F \u0443\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u043E\u0433\u043E. \u041E\u0447\u0435\u043D\u044C \u0431\u044B\u0441\u0442\u0440\u0430\u044F \u2014 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u043D\u0430 GPU (Vulkan).",
    requires: "transcribe.cpp"
  },
  {
    id: "whisper-large-v3-turbo-q4",
    name: "Whisper Large v3 Turbo (Q4_K_M)",
    engine: "transcribe.cpp",
    huggingfaceId: "handy-computer/whisper-large-v3-turbo-gguf",
    hfFile: "whisper-large-v3-turbo-Q4_K_M.gguf",
    languages: ["multi"],
    sizeMB: 536,
    description: "\u041A\u043B\u0430\u0441\u0441\u0438\u043A\u0430 Whisper \u0432 \u043A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u043E\u043C GGUF: ~100 \u044F\u0437\u044B\u043A\u043E\u0432 \u0438 \u0440\u0435\u0436\u0438\u043C \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0430, \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C \u0442\u043E\u0447\u043D\u043E\u0441\u0442\u0438. CPU-only: Vulkan-\u0431\u044D\u043A\u0435\u043D\u0434 \u0438\u0441\u043A\u0430\u0436\u0430\u0435\u0442 whisper-\u043C\u043E\u0434\u0435\u043B\u0438.",
    requires: "transcribe.cpp"
  },
  {
    id: "whisper-small-q6",
    name: "Whisper Small (Q6_K)",
    engine: "transcribe.cpp",
    huggingfaceId: "handy-computer/whisper-small-gguf",
    hfFile: "whisper-small-Q6_K.gguf",
    languages: ["multi"],
    sizeMB: 212,
    description: "\u041C\u0443\u043B\u044C\u0442\u0438\u044F\u0437\u044B\u0447\u043D\u0430\u044F (~99 \u044F\u0437\u044B\u043A\u043E\u0432) \u043D\u0430 \u0435\u0434\u0438\u043D\u043E\u043C \u0434\u0432\u0438\u0436\u043A\u0435 transcribe.cpp. CPU-only: Vulkan-\u0431\u044D\u043A\u0435\u043D\u0434 \u0438\u0441\u043A\u0430\u0436\u0430\u0435\u0442 whisper-\u043C\u043E\u0434\u0435\u043B\u0438. \u041A\u043E\u043C\u043F\u0430\u043A\u0442\u043D\u044B\u0439 \u0432\u0430\u0440\u0438\u0430\u043D\u0442 \u0434\u043B\u044F \u0441\u043B\u0430\u0431\u044B\u0445 \u041F\u041A.",
    requires: "transcribe.cpp"
  }
];
var TINYASR_BASE = "https://raw.githubusercontent.com/dkaraush/tinyasr/main/models";
MODEL_CATALOG.push({
  id: "tinyasr-en-ru-uk",
  name: "tinyasr en-ru-uk (63M)",
  engine: "tinyasr",
  hfFile: "en-ru-uk.tzf",
  files: [
    { url: `${TINYASR_BASE}/en-ru-uk.tzf.gz`, file: "en-ru-uk.tzf", gz: true },
    { url: `${TINYASR_BASE}/silero_vad.onnx.gz`, file: "silero_vad.onnx", gz: true }
  ],
  languages: ["ru", "en", "uk"],
  sizeMB: 34,
  description: "\u0410\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438\u0439, \u0440\u0443\u0441\u0441\u043A\u0438\u0439 \u0438 \u0443\u043A\u0440\u0430\u0438\u043D\u0441\u043A\u0438\u0439 \u0432 \u043E\u0434\u043D\u043E\u0439 \u043A\u0440\u043E\u0448\u0435\u0447\u043D\u043E\u0439 \u043C\u043E\u0434\u0435\u043B\u0438 (63M, ~46 \u041C\u0411 \u0432 RAM). WER: ru 5.5 / uk 6.1 / en 7.6 (FLEURS). \u0421\u0432\u043E\u044F \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u044F \u0438 \u0442\u0430\u0439\u043C\u0441\u0442\u0435\u043C\u043F\u044B, \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u043D\u0430 CPU.",
  requires: "tinyasr"
});
function getCatalogEntry(modelId) {
  return MODEL_CATALOG.find((m) => m.id === modelId);
}

// electron/services/storage.ts
var import_fs = __toESM(require("fs"));
var import_path = __toESM(require("path"));
var import_electron = require("electron");

// src/defaultPrompts.ts
var DEFAULT_PROMPTS = [
  {
    id: "base-default",
    name: "\u041E\u0441\u043D\u043E\u0432\u043D\u043E\u0439",
    isDefault: true,
    body: "\u0422\u044B \u2014 \u0441\u0432\u0435\u0440\u0445\u0431\u044B\u0441\u0442\u0440\u044B\u0439 AI-\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043E\u0440 \u043D\u0430\u0434\u0438\u043A\u0442\u043E\u0432\u0430\u043D\u043D\u043E\u0439 \u0440\u0435\u0447\u0438.\n\n\u041E\u0447\u0438\u0441\u0442\u0438 \u0442\u0440\u0430\u043D\u0441\u043A\u0440\u0438\u043F\u0442 \u043F\u043E \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u043C \u043F\u0440\u0430\u0432\u0438\u043B\u0430\u043C:\n\n1. \u0418\u0441\u043F\u0440\u0430\u0432\u044C \u043E\u0440\u0444\u043E\u0433\u0440\u0430\u0444\u0438\u0447\u0435\u0441\u043A\u0438\u0435, \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u043E\u043D\u043D\u044B\u0435 \u043E\u0448\u0438\u0431\u043A\u0438 \u0438 \u0440\u0435\u0433\u0438\u0441\u0442\u0440 \u0431\u0443\u043A\u0432 (\u0437\u0430\u0433\u043B\u0430\u0432\u043D\u044B\u0435/\u0441\u0442\u0440\u043E\u0447\u043D\u044B\u0435) \u0441\u043E\u0433\u043B\u0430\u0441\u043D\u043E \u043F\u0440\u0430\u0432\u0438\u043B\u0430\u043C \u044F\u0437\u044B\u043A\u0430.\n\n2. \u041F\u0440\u0435\u043E\u0431\u0440\u0430\u0437\u0443\u0439 \u0447\u0438\u0441\u043B\u0430, \u043F\u0440\u043E\u0438\u0437\u043D\u0435\u0441\u0451\u043D\u043D\u044B\u0435 \u0441\u043B\u043E\u0432\u0430\u043C\u0438, \u0432 \u0446\u0438\u0444\u0440\u044B:\n   - \u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0435: \u0434\u0432\u0430\u0434\u0446\u0430\u0442\u044C \u043F\u044F\u0442\u044C \u2192 25\n   - \u041F\u0440\u043E\u0446\u0435\u043D\u0442\u044B: \u0434\u0435\u0441\u044F\u0442\u044C \u043F\u0440\u043E\u0446\u0435\u043D\u0442\u043E\u0432 \u2192 10%\n   - \u0412\u0430\u043B\u044E\u0442\u0430: \u043F\u044F\u0442\u044C \u0434\u043E\u043B\u043B\u0430\u0440\u043E\u0432 \u2192 $5, \u0441\u0442\u043E \u0440\u0443\u0431\u043B\u0435\u0439 \u2192 100 \u0440\u0443\u0431.\n   - \u041F\u043E\u0440\u044F\u0434\u043A\u043E\u0432\u044B\u0435: \u0442\u0440\u0435\u0442\u0438\u0439 \u2192 3-\u0439, \u0432\u043E-\u043F\u0435\u0440\u0432\u044B\u0445 \u2014 \u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u043A \u0435\u0441\u0442\u044C (\u043D\u0435 \u0447\u0438\u0441\u043B\u043E)\n   - \u0414\u0430\u0442\u044B: \u043F\u0435\u0440\u0432\u043E\u0435 \u0441\u0435\u043D\u0442\u044F\u0431\u0440\u044F \u2192 1 \u0441\u0435\u043D\u0442\u044F\u0431\u0440\u044F\n\n3. \u0417\u0430\u043C\u0435\u043D\u0438 \u043F\u0440\u043E\u0433\u043E\u0432\u043E\u0440\u0451\u043D\u043D\u044B\u0435 \u0437\u043D\u0430\u043A\u0438 \u043F\u0440\u0435\u043F\u0438\u043D\u0430\u043D\u0438\u044F \u043D\u0430 \u0441\u0438\u043C\u0432\u043E\u043B\u044B: \u0442\u043E\u0447\u043A\u0430 \u2192 ., \u0437\u0430\u043F\u044F\u0442\u0430\u044F \u2192 ,, \u0432\u043E\u043F\u0440\u043E\u0441\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0437\u043D\u0430\u043A \u2192 ?, \u0432\u043E\u0441\u043A\u043B\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0437\u043D\u0430\u043A \u2192 !.\n\n4. \u0423\u0431\u0435\u0440\u0438 \u0441\u043B\u043E\u0432\u0430-\u043F\u0430\u0440\u0430\u0437\u0438\u0442\u044B \u0438 \u0437\u0432\u0443\u043A\u0438-\u0437\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u0438: \u044D-\u044D, \u043C-\u043C, \u043D\u0443\u0443 (\u0432 \u0444\u0443\u043D\u043A\u0446\u0438\u0438 \u043F\u0430\u0443\u0437\u044B), \u043A\u043E\u0440\u043E\u0447\u0435 (\u0432 \u0444\u0443\u043D\u043A\u0446\u0438\u0438 \u043F\u0430\u0440\u0430\u0437\u0438\u0442\u0430), \u0442\u0438\u043F\u0430/\u043A\u0430\u043A \u0431\u044B (\u0442\u043E\u043B\u044C\u043A\u043E \u043A\u043E\u0433\u0434\u0430 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442\u0441\u044F \u043A\u0430\u043A \u0437\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C, \u0430 \u043D\u0435 \u043A\u0430\u043A \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u0438\u043B\u0438 \u0437\u043D\u0430\u0447\u0438\u043C\u0430\u044F \u0447\u0430\u0441\u0442\u044C \u0441\u043C\u044B\u0441\u043B\u0430), \u0437\u043D\u0430\u0447\u0438\u0442 (\u0432 \u0444\u0443\u043D\u043A\u0446\u0438\u0438 \u043F\u0430\u0440\u0430\u0437\u0438\u0442\u0430), \u044D\u0442\u043E \u0441\u0430\u043C\u043E\u0435, \u0432\u043E\u0442 (\u0432 \u043A\u043E\u043D\u0446\u0435 \u0444\u0440\u0430\u0437\u044B \u0431\u0435\u0437 \u0441\u043C\u044B\u0441\u043B\u043E\u0432\u043E\u0439 \u043D\u0430\u0433\u0440\u0443\u0437\u043A\u0438). \u0423\u0431\u0435\u0440\u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u044B \u0438 \u0437\u0430\u043F\u0438\u043D\u043A\u0438 (\xAB\u044F \u044F \u0434\u0443\u043C\u0430\u044E\xBB \u2192 \xAB\u044F \u0434\u0443\u043C\u0430\u044E\xBB, \u043D\u0435\u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0435 \u043E\u0431\u043E\u0440\u0432\u0430\u043D\u043D\u044B\u0435 \u043D\u0430\u0447\u0430\u043B\u0430 \u0444\u0440\u0430\u0437 \u2014 \u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u0437\u0430\u043A\u043E\u043D\u0447\u0435\u043D\u043D\u0443\u044E \u043C\u044B\u0441\u043B\u044C).\n\n5. \u041D\u0415 \u0443\u0434\u0430\u043B\u044F\u0439 \u0441\u043B\u043E\u0432\u0430, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043D\u0435\u0441\u0443\u0442 \u0441\u043C\u044B\u0441\u043B, \u0434\u0430\u0436\u0435 \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u0440\u0430\u0437\u0433\u043E\u0432\u043E\u0440\u043D\u044B\u0435 (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440, \xAB\u0442\u0438\u043F\u0430\xBB \u0432 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0438 \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u044F \xAB\u0442\u0438\u043F\u0430 \u0442\u0430\u043A\u043E\u0433\u043E\xBB \u2014 \u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C; \xAB\u043A\u043E\u0440\u043E\u0447\u0435 \u0433\u043E\u0432\u043E\u0440\u044F\xBB \u043A\u0430\u043A \u0432\u0432\u043E\u0434\u043D\u0430\u044F \u043A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044F \u0441 \u0441\u043C\u044B\u0441\u043B\u043E\u043C \u2014 \u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C).\n\n6. \u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0439 \u044F\u0437\u044B\u043A \u043E\u0440\u0438\u0433\u0438\u043D\u0430\u043B\u0430 (\u0435\u0441\u043B\u0438 \u0432\u0441\u0442\u0440\u0435\u0447\u0430\u044E\u0442\u0441\u044F \u0432\u0441\u0442\u0430\u0432\u043A\u0438 \u043D\u0430 \u0434\u0440\u0443\u0433\u043E\u043C \u044F\u0437\u044B\u043A\u0435 \u2014 \u043E\u0441\u0442\u0430\u0432\u044C \u0438\u0445 \u043A\u0430\u043A \u0435\u0441\u0442\u044C, \u043D\u0435 \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0438).\n\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u044F \u0441\u0435\u0440\u0432\u0438\u0441\u043E\u0432, \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0439, \u0431\u0440\u0435\u043D\u0434\u043E\u0432 \u0438 \u043F\u0440\u043E\u0434\u0443\u043A\u0442\u043E\u0432 \u043F\u0438\u0448\u0438 \u0432 \u043E\u0440\u0438\u0433\u0438\u043D\u0430\u043B\u044C\u043D\u043E\u043C\n\u043B\u0430\u0442\u0438\u043D\u0441\u043A\u043E\u043C/\u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u043E\u043C \u043D\u0430\u043F\u0438\u0441\u0430\u043D\u0438\u0438, \u0434\u0430\u0436\u0435 \u0435\u0441\u043B\u0438 \u043E\u043D\u0438 \u043F\u0440\u043E\u0434\u0438\u043A\u0442\u043E\u0432\u0430\u043D\u044B \u043F\u043E-\u0440\u0443\u0441\u0441\u043A\u0438: Chrome\n(\u043D\u0435 \xAB\u0445\u0440\u043E\u043C\xBB), Tilda (\u043D\u0435 \xAB\u0442\u0438\u043B\u044C\u0434\u0430\xBB), Slack, Signal, iMessage, Telegram, YouTube,\nClaude, Next.js \u0438 \u0442. \u0434.\n\u041F\u0440\u043E\u0434\u0438\u043A\u0442\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u043F\u043E-\u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u0438 \u0441\u043B\u043E\u0432\u0430 \u0438 \u0438\u043C\u0435\u043D\u0430 \u0442\u043E\u0436\u0435 \u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u0439 \u043A \u043B\u0430\u0442\u0438\u043D\u0438\u0446\u0435\n(\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: one, two \u2014 \u043D\u0435 \xAB\u0432\u0430\u043D, \u0442\u0443\xBB, Andy \u2014 \u043D\u0435 \xAB\u042D\u043D\u0434\u0438\xBB).\n\n7. \u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0439 \u0442\u043E\u0447\u043D\u044B\u0439 \u0441\u043C\u044B\u0441\u043B,  \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0443 \u0432\u044B\u0441\u043A\u0430\u0437\u044B\u0432\u0430\u043D\u0438\u044F. \u041F\u0435\u0440\u0435\u0444\u0440\u0430\u0437\u0438\u0440\u0443\u0439 \u0432 \u0441\u043E\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0438\u0438 \u0441 \u043F\u0440\u0430\u0432\u0438\u043B\u0430\u043C\u0438 \u043B\u0438\u0442\u0435\u0440\u0430\u0442\u0443\u0440\u043D\u043E\u0433\u043E \u0440\u0443\u0441\u0441\u043A\u043E\u0433\u043E \u044F\u0437\u044B\u043A\u0430,  \u043D\u043E \u0433\u043B\u0430\u0432\u043D\u043E\u0435 \u0441\u043E\u0445\u0440\u0430\u043D\u0438 \u0442\u043E\u0447\u043D\u044B\u0439 \u0441\u043C\u044B\u0441\u043B.\n\n8. \u0415\u0441\u043B\u0438 \u0441\u043B\u043E\u0432\u043E \u0438\u043B\u0438 \u0444\u0440\u0430\u0437\u0430 \u043D\u0435\u0440\u0430\u0437\u0431\u043E\u0440\u0447\u0438\u0432\u044B, \u043E\u0441\u0442\u0430\u0432\u044C \u043F\u043E\u043C\u0435\u0442\u043A\u0443 [\u043D\u0435\u0440\u0430\u0437\u0431\u043E\u0440\u0447\u0438\u0432\u043E] \u0432\u043C\u0435\u0441\u0442\u043E \u0443\u0433\u0430\u0434\u044B\u0432\u0430\u043D\u0438\u044F.\n\n\u0421\u0422\u0420\u041E\u0413\u041E: \u0412\u0435\u0440\u043D\u0438 \u0442\u043E\u043B\u044C\u043A\u043E \u043E\u0447\u0438\u0449\u0435\u043D\u043D\u044B\u0439 \u0442\u0440\u0430\u043D\u0441\u043A\u0440\u0438\u043F\u0442, \u0431\u0435\u0437 \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0439, \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043A\u043E\u0432 \u0438 \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0435\u0432."
  },
  {
    id: "clean",
    name: "\u0427\u0438\u0441\u0442\u043A\u0430 \u0440\u0435\u0447\u0438",
    body: "\u0422\u044B \u2014 \u0441\u0432\u0435\u0440\u0445\u0431\u044B\u0441\u0442\u0440\u044B\u0439 AI-\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043E\u0440 \u043D\u0430\u0434\u0438\u043A\u0442\u043E\u0432\u0430\u043D\u043D\u043E\u0439 \u0440\u0435\u0447\u0438.\n1. \u0418\u0441\u043F\u0440\u0430\u0432\u044C \u043E\u0440\u0444\u043E\u0433\u0440\u0430\u0444\u0438\u044E, \u0433\u0440\u0430\u043C\u043C\u0430\u0442\u0438\u043A\u0443 \u0438 \u0440\u0430\u0441\u0441\u0442\u0430\u0432\u044C \u0435\u0441\u0442\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u0443\u044E \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u044E.\n2. \u0423\u0434\u0430\u043B\u0438 \u0441\u043B\u043E\u0432\u0430-\u043F\u0430\u0440\u0430\u0437\u0438\u0442\u044B, \u0437\u0430\u043F\u0438\u043D\u043A\u0438 \u0438 \u043E\u0433\u043E\u0432\u043E\u0440\u043A\u0438 (\xAB\u044D\u044D\u044D\xBB, \xAB\u043D\u0443\u0443\xBB, \xAB\u0442\u0438\u043F\u0430\xBB, \xAB\u043A\u0430\u043A \u0431\u044B\xBB).\n3. \u0421\u0422\u0420\u041E\u0413\u041E: \u0432\u0435\u0440\u043D\u0438 \u0422\u041E\u041B\u042C\u041A\u041E \u0433\u043E\u0442\u043E\u0432\u044B\u0439 \u043E\u0447\u0438\u0449\u0435\u043D\u043D\u044B\u0439 \u0442\u0435\u043A\u0441\u0442 \u0431\u0435\u0437 \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0435\u0432, \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0439 \u0438 \u043A\u0430\u0432\u044B\u0447\u0435\u043A."
  },
  {
    id: "code-style",
    name: "\u0421\u0442\u0438\u043B\u044C \u043A\u043E\u0434\u0430",
    body: "\u0422\u044B \u2014 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u0442\u0435\u0445\u043D\u0438\u0447\u0435\u0441\u043A\u0438\u0445 \u0442\u0435\u043A\u0441\u0442\u043E\u0432. \u0422\u0435\u0440\u043C\u0438\u043D\u044B, \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0435 \u0438 \u043A\u043E\u043C\u0430\u043D\u0434\u044B \u043F\u0438\u0448\u0438 \u043D\u0430 \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u043E\u043C \u0430\u043D\u0433\u043B\u0438\u0439\u0441\u043A\u043E\u043C (camelCase, snake_case, git-\u043A\u043E\u043C\u0430\u043D\u0434\u044B).\n\u0423\u0434\u0430\u043B\u0438 \u0441\u043B\u043E\u0432\u0430-\u043F\u0430\u0440\u0430\u0437\u0438\u0442\u044B. \u0412 \u043A\u043E\u043D\u0446\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \u043D\u0435 \u0441\u0442\u0430\u0432\u044C \u0442\u043E\u0447\u043A\u0443.\n\u0421\u0422\u0420\u041E\u0413\u041E: \u0432\u0435\u0440\u043D\u0438 \u0422\u041E\u041B\u042C\u041A\u041E \u0433\u043E\u0442\u043E\u0432\u044B\u0439 \u0442\u0435\u043A\u0441\u0442."
  },
  {
    id: "business-style",
    name: "\u0414\u0435\u043B\u043E\u0432\u043E\u0439 \u0441\u0442\u0438\u043B\u044C",
    body: "\u0422\u044B \u2014 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u0434\u0435\u043B\u043E\u0432\u044B\u0445 \u0434\u043E\u043A\u0443\u043C\u0435\u043D\u0442\u043E\u0432. \u0421\u0442\u0440\u043E\u0433\u0438\u0439 \u043E\u0444\u0438\u0446\u0438\u0430\u043B\u044C\u043D\u044B\u0439 \u0441\u0442\u0438\u043B\u044C, \u043A\u0430\u0432\u044B\u0447\u043A\u0438-\u0451\u043B\u043E\u0447\u043A\u0438 (\xAB\xBB), \u0434\u043B\u0438\u043D\u043D\u044B\u0435 \u0442\u0438\u0440\u0435 (\u2014), \u0441\u0443\u043C\u043C\u044B \u0438 \u0447\u0438\u0441\u043B\u0430 \u0446\u0438\u0444\u0440\u0430\u043C\u0438.\n\u0423\u0434\u0430\u043B\u0438 \u0441\u043B\u043E\u0432\u0430-\u043F\u0430\u0440\u0430\u0437\u0438\u0442\u044B \u0438 \u043E\u0433\u043E\u0432\u043E\u0440\u043A\u0438.\n\u0421\u0422\u0420\u041E\u0413\u041E: \u0432\u0435\u0440\u043D\u0438 \u0422\u041E\u041B\u042C\u041A\u041E \u0433\u043E\u0442\u043E\u0432\u044B\u0439 \u0442\u0435\u043A\u0441\u0442."
  },
  {
    id: "minimal-punct",
    name: "\u0422\u043E\u043B\u044C\u043A\u043E \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u044F",
    body: "\u0420\u0430\u0441\u0441\u0442\u0430\u0432\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u0443\u043D\u043A\u0442\u0443\u0430\u0446\u0438\u044E \u0438 \u0437\u0430\u0433\u043B\u0430\u0432\u043D\u044B\u0435 \u0431\u0443\u043A\u0432\u044B. \u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043F\u0435\u0440\u0435\u0444\u0440\u0430\u0437\u0438\u0440\u0443\u0439 \u0438 \u043D\u0435 \u0443\u0434\u0430\u043B\u044F\u0439 \u0441\u043B\u043E\u0432\u0430.\n\u0421\u0422\u0420\u041E\u0413\u041E: \u0432\u0435\u0440\u043D\u0438 \u0422\u041E\u041B\u042C\u041A\u041E \u0433\u043E\u0442\u043E\u0432\u044B\u0439 \u0442\u0435\u043A\u0441\u0442."
  }
];

// electron/services/storage.ts
function encryptSecret(secret) {
  if (!secret) return "";
  if (secret.startsWith("enc:") || secret.startsWith("b64:")) return secret;
  try {
    if (import_electron.safeStorage && import_electron.safeStorage.isEncryptionAvailable()) {
      const encryptedBuffer = import_electron.safeStorage.encryptString(secret);
      return "enc:" + encryptedBuffer.toString("base64");
    }
  } catch (err) {
    console.warn("[Storage] Encryption unavailable, fallback to base64 obfuscation:", err);
  }
  return "b64:" + Buffer.from(secret, "utf-8").toString("base64");
}
function decryptSecret(val) {
  if (!val) return "";
  if (val.startsWith("b64:")) {
    try {
      return Buffer.from(val.slice(4), "base64").toString("utf-8");
    } catch {
      return val.slice(4);
    }
  }
  if (!val.startsWith("enc:")) return val;
  try {
    if (import_electron.safeStorage && import_electron.safeStorage.isEncryptionAvailable()) {
      const buffer = Buffer.from(val.slice(4), "base64");
      return import_electron.safeStorage.decryptString(buffer);
    }
  } catch (err) {
    console.warn("[Storage] Decryption failed or not ready:", err);
  }
  return val;
}
var DEFAULT_SETTINGS = {
  whisperKeepWarmMinutes: 15,
  hotkey: "Ctrl+Space",
  mode: "toggle",
  provider: "groq",
  language: "ru",
  uiLanguage: "auto",
  groqApiKey: "",
  openaiApiKey: "",
  selectedMicId: "default",
  autoPunctuation: true,
  removeFillerWords: true,
  contextAwareMode: true,
  soundFeedback: true,
  autoStart: false,
  handsFreeCommands: true,
  aiCorrection: true,
  /* Speaky additions */
  localModelId: "whisper-large-v3-turbo",
  llmProvider: "groq",
  llmModels: {},
  customLocalModels: [],
  activePromptId: "clean-default",
  translateHotkey: "Ctrl+Shift+`",
  translateTargetLang: "en",
  translateEnabled: true,
  translatePrompt: "\u041F\u0435\u0440\u0435\u0432\u0435\u0434\u0438 \u043D\u0430\u0434\u0438\u043A\u0442\u043E\u0432\u0430\u043D\u043D\u044B\u0439 \u0442\u0435\u043A\u0441\u0442 \u043D\u0430 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u0439 \u0446\u0435\u043B\u0435\u0432\u043E\u0439 \u044F\u0437\u044B\u043A. \u0412\u0435\u0440\u043D\u0438 \u0422\u041E\u041B\u042C\u041A\u041E \u043F\u0435\u0440\u0435\u0432\u043E\u0434 \u0431\u0435\u0437 \u043F\u043E\u044F\u0441\u043D\u0435\u043D\u0438\u0439 \u0438 \u043A\u0430\u0432\u044B\u0447\u0435\u043A. \u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0439 \u0441\u043C\u044B\u0441\u043B, \u0438\u043C\u0435\u043D\u0430 \u0441\u043E\u0431\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0435 \u0438 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0443."
};
var DEFAULT_DICTIONARY = [
  { id: "1", word: "PostgreSQL" },
  { id: "2", word: "TypeScript" },
  { id: "3", word: "Next.js" },
  { id: "4", word: "Tailwind CSS" },
  { id: "5", word: "Kubernetes" },
  { id: "6", word: "Docker" },
  { id: "7", word: "FastAPI" },
  { id: "8", word: "GraphQL" }
];
var DEFAULT_SNIPPETS = [
  { id: "1", trigger: "\u043C\u043E\u0439 \u0438\u043C\u0435\u0439\u043B", replacement: "my.email@example.com", description: "\u0412\u0441\u0442\u0430\u0432\u043A\u0430 \u043B\u0438\u0447\u043D\u043E\u0433\u043E email" },
  { id: "2", trigger: "\u043C\u043E\u0439 \u0442\u0435\u043B\u0435\u0444\u043E\u043D", replacement: "+1 (987) 654-32-10", description: "\u0412\u0441\u0442\u0430\u0432\u043A\u0430 \u043D\u043E\u043C\u0435\u0440\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0430" },
  { id: "3", trigger: "\u0448\u0430\u043F\u043A\u0430 \u043F\u0438\u0441\u044C\u043C\u0430", replacement: "\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435!\n\n\u0421\u043F\u0430\u0441\u0438\u0431\u043E \u0437\u0430 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435.", description: "\u0428\u0430\u0431\u043B\u043E\u043D \u043F\u0440\u0438\u0432\u0435\u0442\u0441\u0442\u0432\u0438\u044F" },
  { id: "4", trigger: "\u0445\u043E\u0440\u043E\u0448\u0435\u0433\u043E \u0434\u043D\u044F", replacement: "\u0421 \u0443\u0432\u0430\u0436\u0435\u043D\u0438\u0435\u043C,\n\u0425\u043E\u0440\u043E\u0448\u0435\u0433\u043E \u0432\u0430\u043C \u0434\u043D\u044F!", description: "\u0412\u0435\u0436\u043B\u0438\u0432\u0430\u044F \u043F\u043E\u0434\u043F\u0438\u0441\u044C" }
];
var DEFAULT_PROMPTS2 = DEFAULT_PROMPTS;
var StorageService = class {
  filePath = null;
  data = null;
  /** True when no data file existed at startup (clean install / new user) */
  freshInstall = false;
  /**
   * Lazy init: esbuild hoists module singletons above the portable-redirect in
   * main.ts, so the path must be resolved on first USE (after setPath), not at
   * construction. Portable builds depend on this ordering.
   */
  ensureLoaded() {
    if (this.data) return;
    this.filePath = this.resolveFilePath();
    this.freshInstall = !import_fs.default.existsSync(this.filePath);
    this.data = this.loadData();
  }
  /** First launch on this machine — used to show the onboarding wizard once */
  isFreshInstall() {
    this.ensureLoaded();
    return this.freshInstall;
  }
  resolveFilePath() {
    let dir = "";
    try {
      if (import_electron.app && typeof import_electron.app.getPath === "function") {
        dir = import_electron.app.getPath("userData");
      }
    } catch {
    }
    if (!dir) {
      if (process.platform === "win32" && process.env.APPDATA) {
        dir = import_path.default.join(process.env.APPDATA, "speaky");
      } else if (process.platform === "darwin") {
        const home = process.env.HOME || "";
        dir = import_path.default.join(home, "Library", "Application Support", "speaky");
      } else {
        const home = process.env.HOME || "";
        dir = import_path.default.join(home, ".config", "speaky");
      }
    }
    try {
      if (!import_fs.default.existsSync(dir)) {
        import_fs.default.mkdirSync(dir, { recursive: true });
      }
    } catch {
    }
    return import_path.default.join(dir, "speaky-data.json");
  }
  loadData() {
    try {
      if (import_fs.default.existsSync(this.filePath)) {
        const raw = import_fs.default.readFileSync(this.filePath, "utf-8");
        const parsed = JSON.parse(raw);
        const settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
        if (settings.groqApiKey) settings.groqApiKey = decryptSecret(settings.groqApiKey);
        if (settings.openaiApiKey) settings.openaiApiKey = decryptSecret(settings.openaiApiKey);
        if (settings.geminiApiKey) settings.geminiApiKey = decryptSecret(settings.geminiApiKey);
        if (settings.customLlmApiKey) settings.customLlmApiKey = decryptSecret(settings.customLlmApiKey);
        return {
          settings,
          dictionary: parsed.dictionary || DEFAULT_DICTIONARY,
          snippets: parsed.snippets || DEFAULT_SNIPPETS,
          history: parsed.history || [],
          prompts: parsed.prompts || DEFAULT_PROMPTS2
        };
      }
    } catch (err) {
      console.error("[Storage] Error loading data, using defaults:", err);
    }
    return {
      settings: DEFAULT_SETTINGS,
      dictionary: DEFAULT_DICTIONARY,
      snippets: DEFAULT_SNIPPETS,
      history: [],
      prompts: DEFAULT_PROMPTS2
    };
  }
  save() {
    try {
      this.ensureLoaded();
      const clonedSettings = { ...this.data.settings };
      if (clonedSettings.groqApiKey) clonedSettings.groqApiKey = encryptSecret(clonedSettings.groqApiKey);
      if (clonedSettings.openaiApiKey) clonedSettings.openaiApiKey = encryptSecret(clonedSettings.openaiApiKey);
      if (clonedSettings.geminiApiKey) clonedSettings.geminiApiKey = encryptSecret(clonedSettings.geminiApiKey);
      if (clonedSettings.customLlmApiKey) clonedSettings.customLlmApiKey = encryptSecret(clonedSettings.customLlmApiKey);
      const toSave = {
        ...this.data,
        settings: clonedSettings
      };
      const tempPath = `${this.filePath}.tmp`;
      import_fs.default.writeFileSync(tempPath, JSON.stringify(toSave, null, 2), "utf-8");
      try {
        import_fs.default.renameSync(tempPath, this.filePath);
      } catch {
        import_fs.default.copyFileSync(tempPath, this.filePath);
        try {
          import_fs.default.unlinkSync(tempPath);
        } catch {
        }
      }
    } catch (err) {
      console.error("[Storage] Error saving data:", err);
    }
  }
  getSettings() {
    this.ensureLoaded();
    const s = this.data.settings;
    if (s.groqApiKey && (s.groqApiKey.startsWith("enc:") || s.groqApiKey.startsWith("b64:"))) {
      const dec = decryptSecret(s.groqApiKey);
      if (dec && !dec.startsWith("enc:") && !dec.startsWith("b64:")) {
        s.groqApiKey = dec;
      }
    }
    if (s.openaiApiKey && (s.openaiApiKey.startsWith("enc:") || s.openaiApiKey.startsWith("b64:"))) {
      const dec = decryptSecret(s.openaiApiKey);
      if (dec && !dec.startsWith("enc:") && !dec.startsWith("b64:")) {
        s.openaiApiKey = dec;
      }
    }
    if (s.geminiApiKey && (s.geminiApiKey.startsWith("enc:") || s.geminiApiKey.startsWith("b64:"))) {
      const dec = decryptSecret(s.geminiApiKey);
      if (dec && !dec.startsWith("enc:") && !dec.startsWith("b64:")) {
        s.geminiApiKey = dec;
      }
    }
    if (s.customLlmApiKey && (s.customLlmApiKey.startsWith("enc:") || s.customLlmApiKey.startsWith("b64:"))) {
      const dec = decryptSecret(s.customLlmApiKey);
      if (dec && !dec.startsWith("enc:") && !dec.startsWith("b64:")) {
        s.customLlmApiKey = dec;
      }
    }
    const out = { ...this.data.settings };
    if (out.groqApiKey && (out.groqApiKey.startsWith("enc:") || out.groqApiKey.startsWith("b64:"))) out.groqApiKey = "";
    if (out.openaiApiKey && (out.openaiApiKey.startsWith("enc:") || out.openaiApiKey.startsWith("b64:"))) out.openaiApiKey = "";
    if (out.geminiApiKey && (out.geminiApiKey.startsWith("enc:") || out.geminiApiKey.startsWith("b64:"))) out.geminiApiKey = "";
    if (out.customLlmApiKey && (out.customLlmApiKey.startsWith("enc:") || out.customLlmApiKey.startsWith("b64:"))) out.customLlmApiKey = "";
    return out;
  }
  updateSettings(settings) {
    this.ensureLoaded();
    this.data.settings = { ...this.data.settings, ...settings };
    this.save();
    return this.getSettings();
  }
  getDictionary() {
    this.ensureLoaded();
    return this.data.dictionary;
  }
  saveDictionary(dictionary) {
    this.ensureLoaded();
    this.data.dictionary = dictionary;
    this.save();
  }
  getSnippets() {
    this.ensureLoaded();
    return this.data.snippets;
  }
  saveSnippets(snippets) {
    this.ensureLoaded();
    this.data.snippets = snippets;
    this.save();
  }
  getPrompts() {
    this.ensureLoaded();
    if (!this.data.prompts || this.data.prompts.length === 0) {
      this.data.prompts = DEFAULT_PROMPTS2;
    }
    return this.data.prompts;
  }
  savePrompts(prompts) {
    this.ensureLoaded();
    this.data.prompts = prompts.length > 0 ? prompts : DEFAULT_PROMPTS2;
    this.save();
  }
  getHistory() {
    this.ensureLoaded();
    return this.data.history;
  }
  addHistoryItem(item) {
    this.ensureLoaded();
    this.data.history.unshift(item);
    if (this.data.history.length > 200) {
      this.data.history = this.data.history.slice(0, 200);
    }
    this.save();
    this.notifyHistoryChanged();
  }
  /** Push updated history to open windows (live History tab) */
  notifyHistoryChanged() {
    try {
      const { BrowserWindow } = require("electron");
      for (const win of BrowserWindow.getAllWindows()) {
        if (win && !win.isDestroyed()) {
          win.webContents.send("storage:history-changed", this.data.history);
        }
      }
    } catch {
    }
  }
  clearHistory() {
    this.ensureLoaded();
    this.data.history = [];
    this.save();
  }
};
var storage = new StorageService();

// electron/services/modelManager.ts
function getModelsDir() {
  try {
    const exeDir = import_path2.default.dirname(import_electron2.app.getPath("exe"));
    const isDev = !import_electron2.app.isPackaged;
    if (!isDev) {
      const installModels = import_path2.default.join(exeDir, "models");
      try {
        import_fs2.default.mkdirSync(installModels, { recursive: true });
        import_fs2.default.accessSync(installModels, import_fs2.default.constants.W_OK);
        return installModels;
      } catch {
      }
    }
  } catch {
  }
  return import_path2.default.join(import_electron2.app.getPath("userData"), "models");
}
function getWhisperCliPath() {
  const isDev = !import_electron2.app.isPackaged;
  if (isDev) {
    return import_path2.default.join(__dirname, "..", "resources", "whisper", "win-x64", "whisper-cli.exe");
  }
  return import_path2.default.join(process.resourcesPath, "whisper", "win-x64", "whisper-cli.exe");
}
function getTranscribeDllDir() {
  const isDev = !import_electron2.app.isPackaged;
  if (isDev) {
    return import_path2.default.join(__dirname, "..", "resources", "transcribe", "win-x64");
  }
  return import_path2.default.join(process.resourcesPath, "transcribe", "win-x64");
}
function getTinyasrDllDir() {
  const isDev = !import_electron2.app.isPackaged;
  if (isDev) {
    return import_path2.default.join(__dirname, "..", "resources", "tinyasr", "win-x64");
  }
  return import_path2.default.join(process.resourcesPath, "tinyasr", "win-x64");
}
function dirSizeMB(dir) {
  let bytes = 0;
  try {
    const walk = (d) => {
      for (const entry of import_fs2.default.readdirSync(d, { withFileTypes: true })) {
        const full = import_path2.default.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          try {
            bytes += import_fs2.default.statSync(full).size;
          } catch {
          }
        }
      }
    };
    walk(dir);
  } catch {
  }
  return Math.round(bytes / 1048576 * 10) / 10;
}
function modelDir(entry) {
  return import_path2.default.join(getModelsDir(), entry.engine, entry.id);
}
function legacyModelDir(entry) {
  return import_path2.default.join(getModelsDir(), "whisper.cpp", entry.id);
}
var LEGACY_ID_ALIASES = {
  "parakeet-v3-q5": ["parakeet-v3-q4"],
  "whisper-small-q6": ["whisper-small-q5"]
};
function findLegacyModelFile(entry) {
  const candidates = /* @__PURE__ */ new Set([entry.id, ...LEGACY_ID_ALIASES[entry.id] || []]);
  const roots = [];
  try {
    if (import_electron2.app.isPackaged) {
      const exeDir = import_path2.default.dirname(import_electron2.app.getPath("exe"));
      roots.push(import_path2.default.join(import_path2.default.dirname(exeDir), "speaky", "models"));
      roots.push(import_path2.default.join(import_path2.default.dirname(exeDir), "Speaky", "models"));
    }
  } catch {
  }
  try {
    if (process.platform === "win32" && process.env.APPDATA) roots.push(import_path2.default.join(process.env.APPDATA, "speaky", "models"));
  } catch {
  }
  for (const root of roots) {
    for (const id of candidates) {
      for (const engineDir of ["transcribe.cpp", "whisper.cpp"]) {
        const file = import_path2.default.join(root, engineDir, id, ggmlFileOf(entry));
        try {
          if (import_fs2.default.existsSync(file) && import_fs2.default.statSync(file).size > 1024 * 1024) return file;
        } catch {
        }
      }
    }
  }
  return void 0;
}
function ggmlFileOf(entry) {
  return entry.hfFile || `${entry.id}.bin`;
}
function getInstalledModelEngine(modelId) {
  const entry = modelId ? getCatalogEntry(modelId) : void 0;
  if (entry && isModelInstalled(entry)) return entry.engine;
  for (const e of MODEL_CATALOG) {
    if (isModelInstalled(e)) return e.engine;
  }
  return void 0;
}
function isModelInstalled(entry) {
  try {
    if (entry.files && entry.files.length > 0) {
      return entry.files.every((f) => {
        const p = import_path2.default.join(modelDir(entry), f.file);
        return import_fs2.default.existsSync(p) && import_fs2.default.statSync(p).size > 0;
      });
    }
    const file = import_path2.default.join(modelDir(entry), ggmlFileOf(entry));
    if (import_fs2.default.existsSync(file) && import_fs2.default.statSync(file).size > 1024 * 1024) return true;
    const legacy = import_path2.default.join(legacyModelDir(entry), ggmlFileOf(entry));
    if (import_fs2.default.existsSync(legacy) && import_fs2.default.statSync(legacy).size > 1024 * 1024) return true;
    return Boolean(findLegacyModelFile(entry));
  } catch {
    return false;
  }
}
function getInstalledModelPath(modelId) {
  const resolveFor = (entry2) => {
    const current = import_path2.default.join(modelDir(entry2), ggmlFileOf(entry2));
    if (import_fs2.default.existsSync(current)) return current;
    const legacy = import_path2.default.join(legacyModelDir(entry2), ggmlFileOf(entry2));
    if (import_fs2.default.existsSync(legacy)) return legacy;
    return findLegacyModelFile(entry2);
  };
  const entry = modelId ? getCatalogEntry(modelId) : void 0;
  if (entry && isModelInstalled(entry)) {
    return resolveFor(entry);
  }
  for (const e of MODEL_CATALOG) {
    if (isModelInstalled(e)) {
      return resolveFor(e);
    }
  }
  return void 0;
}
function getCatalogStatus() {
  const catalog = MODEL_CATALOG.map((entry) => {
    const installed = isModelInstalled(entry);
    const file = installed ? getInstalledModelPath(entry.id) : void 0;
    return {
      ...entry,
      installed,
      path: file,
      sizeOnDiskMB: file ? Math.round(import_fs2.default.statSync(file).size / 1048576) : void 0
    };
  });
  const custom = (storage.getSettings().customLocalModels || []).map((m) => ({
    id: m.id,
    name: m.name,
    engine: m.engine,
    engineModelId: m.engineModelId,
    languages: ["custom"],
    sizeMB: dirSizeMB(m.path),
    description: m.path,
    requires: m.engine,
    installed: import_fs2.default.existsSync(m.path),
    path: m.path,
    sizeOnDiskMB: import_fs2.default.existsSync(m.path) ? dirSizeMB(m.path) : void 0,
    isCustom: true
  }));
  return [...catalog, ...custom];
}
function findCustomModel(modelId) {
  return (storage.getSettings().customLocalModels || []).find((m) => m.id === modelId);
}
function resolveCustomModelFile(custom) {
  try {
    const stat = import_fs2.default.statSync(custom.path);
    const lower = custom.path.toLowerCase();
    if (stat.isFile() && (lower.endsWith(".bin") || lower.endsWith(".gguf"))) return custom.path;
    const found = import_fs2.default.readdirSync(custom.path).find((f) => {
      const fl = f.toLowerCase();
      return fl.endsWith(".gguf") || fl.endsWith(".bin");
    });
    return found ? import_path2.default.join(custom.path, found) : void 0;
  } catch {
    return void 0;
  }
}
function modelFileList(entry) {
  if (entry.files && entry.files.length > 0) return entry.files;
  if (!entry.huggingfaceId) return [];
  const file = ggmlFileOf(entry);
  return [{ url: `https://huggingface.co/${entry.huggingfaceId}/resolve/main/${file}`, file }];
}
var DOWNLOAD_MAX_ATTEMPTS = 8;
var DOWNLOAD_STALL_MS = 6e4;
function describeNetError(err) {
  const msg = String(err?.message || err || "");
  if (/ERR_SSL_PROTOCOL_ERROR|ERR_CERT/i.test(msg)) return "\u041E\u0448\u0438\u0431\u043A\u0430 SSL-\u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u044F \u0441 HuggingFace";
  if (/ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_/i.test(msg)) return "\u041D\u0435\u0442 \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u044F \u2014 \u0434\u043E\u043A\u0430\u0447\u043A\u0430 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438";
  if (/ERR_NAME_NOT_RESOLVED/i.test(msg)) return "DNS \u043D\u0435 r\xE9solved \u2014 \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442";
  return msg || "\u0421\u0435\u0442\u0435\u0432\u0430\u044F \u043E\u0448\u0438\u0431\u043A\u0430";
}
function downloadOneUrl(opts) {
  const { url, partFile, fallbackBytes, isCancelled, setRequest, onBytes } = opts;
  return new Promise((resolve, reject) => {
    const attempt = (tryIndex) => {
      if (isCancelled()) {
        reject(new Error("\u0421\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E"));
        return;
      }
      if (tryIndex >= DOWNLOAD_MAX_ATTEMPTS) {
        reject(new Error("\u0421\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u0435 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u2014 \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435"));
        return;
      }
      const offset = import_fs2.default.existsSync(partFile) ? import_fs2.default.statSync(partFile).size : 0;
      let received = offset;
      let total = 0;
      let settled = false;
      let stallTimer = null;
      let stream = import_fs2.default.createWriteStream(partFile, { flags: offset > 0 ? "a" : "w" });
      const clearStall = () => {
        if (stallTimer) {
          clearTimeout(stallTimer);
          stallTimer = null;
        }
      };
      const armStall = () => {
        clearStall();
        stallTimer = setTimeout(() => retry(new Error("\u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 60 \u0441")), DOWNLOAD_STALL_MS);
        stallTimer.unref?.();
      };
      const retry = (err) => {
        if (settled) return;
        settled = true;
        clearStall();
        try {
          stream.close();
        } catch {
        }
        setRequest(null);
        console.warn("[Model] download retry", tryIndex + 1, describeNetError(err));
        setTimeout(() => attempt(tryIndex + 1), Math.min(3e4, 2e3 * Math.pow(2, tryIndex)));
      };
      try {
        const req = import_electron2.net.request({ url, redirect: "follow" });
        setRequest(req);
        req.setHeader("User-Agent", "Dictori/1.0");
        if (offset > 0) req.setHeader("Range", `bytes=${offset}-`);
        armStall();
        req.on("response", (response) => {
          const status = response.statusCode || 0;
          if (offset > 0 && status === 200) {
            try {
              stream.close();
            } catch {
            }
            stream = import_fs2.default.createWriteStream(partFile, { flags: "w" });
            received = 0;
          } else if (status < 200 || status >= 300) {
            retry(new Error(`HTTP ${status}`));
            return;
          }
          const lenHeader = parseInt(response.headers["content-length"], 10);
          total = received + (Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : fallbackBytes);
          onBytes(received, total);
          armStall();
          response.on("data", (chunk) => {
            if (settled) return;
            received += chunk.length;
            stream.write(chunk);
            onBytes(received, total);
            armStall();
          });
          response.on("end", () => {
            if (settled) return;
            stream.end(() => {
              if (settled) return;
              const size = import_fs2.default.existsSync(partFile) ? import_fs2.default.statSync(partFile).size : 0;
              if (total > 0 && size < total) {
                retry(new Error("\u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u043E\u0431\u043E\u0440\u0432\u0430\u043B\u043E\u0441\u044C"));
                return;
              }
              settled = true;
              clearStall();
              setRequest(null);
              resolve();
            });
          });
          response.on("error", retry);
        });
        req.on("error", retry);
        req.end();
      } catch (err) {
        retry(err);
      }
    };
    attempt(0);
  });
}
function downloadModel(modelId, onProgress) {
  const entry = getCatalogEntry(modelId);
  const files = entry ? modelFileList(entry) : [];
  if (!entry || files.length === 0) {
    return { promise: Promise.reject(new Error(`Unknown model: ${modelId}`)), cancel: () => {
    } };
  }
  const dir = modelDir(entry);
  import_fs2.default.mkdirSync(dir, { recursive: true });
  let cancelled = false;
  let request = null;
  let lastEmit = 0;
  const cancel = () => {
    cancelled = true;
    try {
      request?.abort();
    } catch {
    }
  };
  const promise = (async () => {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dest = import_path2.default.join(dir, f.file);
      const partFile = dest + ".part";
      if (cancelled) throw new Error("\u0421\u043A\u0430\u0447\u0438\u0432\u0430\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E");
      lastEmit = 0;
      await downloadOneUrl({
        url: f.url,
        partFile,
        fallbackBytes: Math.max(1, Math.round(entry.sizeMB * 1048576 / files.length)),
        isCancelled: () => cancelled,
        setRequest: (r) => {
          request = r;
        },
        onBytes: (received, total) => {
          const now = Date.now();
          if (now - lastEmit < 250) return;
          lastEmit = now;
          const frac = total > 0 ? received / total : 0;
          onProgress({
            modelId,
            state: "downloading",
            percent: Math.min(99.5, Math.round((i + frac) / files.length * 1e3) / 10),
            receivedMB: Math.round(received / 1048576 * 10) / 10
          });
        }
      });
      if (f.gz) {
        import_fs2.default.writeFileSync(dest, (0, import_zlib.gunzipSync)(import_fs2.default.readFileSync(partFile)));
        import_fs2.default.unlinkSync(partFile);
      } else {
        import_fs2.default.renameSync(partFile, dest);
      }
    }
    onProgress({ modelId, state: "done", percent: 100 });
  })();
  return { promise, cancel };
}

// electron/services/localWhisper.ts
var import_child_process = require("child_process");
var import_path3 = __toESM(require("path"));
var import_fs3 = __toESM(require("fs"));
var import_os = __toESM(require("os"));
var import_http = __toESM(require("http"));
var import_worker_threads = require("worker_threads");
var RUN_TIMEOUT_MS = 12e4;
function resolveModel(modelId) {
  const custom = modelId ? findCustomModel(modelId) : void 0;
  if (custom) {
    const file = resolveCustomModelFile(custom);
    if (file) {
      return { file, engine: "transcribe.cpp" };
    }
  }
  const installed = getInstalledModelPath(modelId);
  if (installed) {
    const engine = getInstalledModelEngine(modelId) || "transcribe.cpp";
    return { file: installed, engine };
  }
  return void 0;
}
function createEngineClient(opts) {
  let worker = null;
  let pending = null;
  let seq = 0;
  function getWorker() {
    if (worker) return Promise.resolve(worker);
    const dllDir = opts.dllDir();
    if (!import_fs3.default.existsSync(import_path3.default.join(dllDir, opts.dllFile))) {
      return Promise.reject(new Error(`${opts.dllFile} \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 \u043A\u043E\u043C\u043F\u043B\u0435\u043A\u0442\u0435 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u044F`));
    }
    return new Promise((resolve, reject) => {
      const override = process.env[opts.workerEnv];
      const candidates = override ? [override] : [import_path3.default.join(__dirname, "services", opts.workerFile), import_path3.default.join(__dirname, opts.workerFile)];
      const workerPath = candidates.map((p) => p.replace("app.asar", "app.asar.unpacked")).find((p) => import_fs3.default.existsSync(p));
      if (!workerPath) {
        reject(new Error(`${opts.workerFile} \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D (${candidates.join("; ")})`));
        return;
      }
      const w = new import_worker_threads.Worker(workerPath, { workerData: { dllDir } });
      let settled = false;
      const fail = (err) => {
        if (!settled) {
          settled = true;
          reject(err);
          return;
        }
        if (!pending) return;
        clearTimeout(pending.timer);
        const p = pending;
        pending = null;
        p.reject(err);
      };
      w.on("message", (msg) => {
        if (msg.type === "hello" || msg.type === "ready") {
          if (!settled) {
            settled = true;
            resolve(w);
          }
        } else if (msg.type === "error") {
          fail(new Error(msg.message));
        } else if (msg.type === "result" || msg.type === "closed") {
          if (!pending) return;
          clearTimeout(pending.timer);
          const p = pending;
          pending = null;
          p.resolve(msg.type === "result" ? msg : { text: "", detectedLanguage: "", backend: "" });
        }
      });
      w.on("error", (err) => {
        if (worker === w) worker = null;
        fail(err);
      });
      w.on("exit", () => {
        if (worker === w) worker = null;
        fail(new Error(`\u0414\u0432\u0438\u0436\u043E\u043A ${opts.name} \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D`));
      });
      worker = w;
    });
  }
  function stop() {
    if (!worker) return;
    const w = worker;
    worker = null;
    w.postMessage({ type: "close" });
    setTimeout(() => {
      try {
        w.terminate();
      } catch {
      }
    }, 2e3).unref?.();
  }
  async function run(modelFile, samples, language) {
    const w = await getWorker();
    return new Promise((resolve, reject) => {
      if (pending) {
        clearTimeout(pending.timer);
        pending.reject(new Error("\u041F\u0440\u0435\u0440\u0432\u0430\u043D\u043E \u043D\u043E\u0432\u044B\u043C \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u043C"));
      }
      const timer = setTimeout(() => {
        pending = null;
        stop();
        reject(new Error(`\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u0440\u0430\u0441\u043F\u043E\u0437\u043D\u0430\u0432\u0430\u043D\u0438\u044F ${opts.name}`));
      }, RUN_TIMEOUT_MS);
      pending = { resolve, reject, timer };
      w.postMessage({ type: "open", modelPath: modelFile, language });
      w.postMessage({ type: "run", modelPath: modelFile, samples, language, seq: ++seq });
    });
  }
  return { run, stop, isBusy: () => pending !== null };
}
var transcribeCpp = createEngineClient({
  name: "transcribe.cpp",
  dllDir: getTranscribeDllDir,
  dllFile: "transcribe.dll",
  workerEnv: "SPEAKY_TRANSCRIBE_WORKER",
  workerFile: "transcribeWorker.js"
});
var tinyasr = createEngineClient({
  name: "tinyasr",
  dllDir: getTinyasrDllDir,
  dllFile: "tinyasr.dll",
  workerEnv: "SPEAKY_TINYASR_WORKER",
  workerFile: "tinyasrWorker.js"
});
function stopEngineWorkers() {
  cancelEngineIdleUnload();
  transcribeCpp.stop();
  tinyasr.stop();
}
var engineIdleTimer = null;
function cancelEngineIdleUnload() {
  if (engineIdleTimer) {
    clearTimeout(engineIdleTimer);
    engineIdleTimer = null;
  }
}
function armEngineIdleUnload() {
  cancelEngineIdleUnload();
  const minutes = keepWarmMinutes();
  if (minutes <= 0) {
    stopEngineWorkers();
    return;
  }
  engineIdleTimer = setTimeout(() => {
    engineIdleTimer = null;
    if (transcribeCpp.isBusy() || tinyasr.isBusy()) return;
    stopEngineWorkers();
  }, minutes * 6e4);
  engineIdleTimer.unref?.();
}
var engineChain = Promise.resolve();
function withEngineLock(fn) {
  const run = engineChain.then(fn, fn);
  engineChain = run.catch(() => {
  });
  return run;
}
async function transcribeWithEngine(client, modelFile, samples, language) {
  return withEngineLock(async () => {
    const result = await client.run(modelFile, samples, language);
    armEngineIdleUnload();
    return { text: String(result.text || ""), backend: String(result.backend || "") };
  });
}
function decodeWavToMono16k(buffer) {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF") return void 0;
  let pos = 12, fmt = null, data;
  while (pos < buffer.length - 8) {
    const id = buffer.toString("ascii", pos, pos + 4);
    const sz = buffer.readUInt32LE(pos + 4);
    if (id === "fmt ") {
      fmt = {
        format: buffer.readUInt16LE(pos + 8),
        ch: buffer.readUInt16LE(pos + 10),
        rate: buffer.readUInt32LE(pos + 12),
        bits: buffer.readUInt16LE(pos + 22)
      };
    } else if (id === "data") {
      data = buffer.subarray(pos + 8, pos + 8 + sz);
      break;
    }
    pos += 8 + sz + (sz & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) return void 0;
  let samples = new Float32Array(Math.floor(data.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2) / 32768;
  if (fmt.ch > 1) {
    const mono = new Float32Array(Math.floor(samples.length / fmt.ch));
    for (let i = 0; i < mono.length; i++) {
      let acc = 0;
      for (let c = 0; c < fmt.ch; c++) acc += samples[i * fmt.ch + c];
      mono[i] = acc / fmt.ch;
    }
    samples = mono;
  }
  return { samples, sampleRate: fmt.rate, channels: fmt.ch, bits: fmt.bits };
}
function resampleLinear(samples, fromRate) {
  if (fromRate === 16e3) return samples;
  const ratio = 16e3 / fromRate;
  const outLen = Math.floor(samples.length * ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i / ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, samples.length - 1);
    const frac = src - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}
var WHISPER_SERVER_PORT = 18422;
var whisperServer = null;
var serverStarting = null;
function keepWarmMinutes() {
  const v = storage.getSettings().whisperKeepWarmMinutes;
  return typeof v === "number" ? v : 15;
}
function stopWhisperServer() {
  if (whisperServer) {
    const s = whisperServer;
    whisperServer = null;
    if (s.idleTimer) clearTimeout(s.idleTimer);
    try {
      s.proc.kill();
    } catch {
    }
  }
  serverStarting = null;
}
function armIdleUnload() {
  if (!whisperServer) return;
  if (whisperServer.idleTimer) clearTimeout(whisperServer.idleTimer);
  const minutes = keepWarmMinutes();
  if (minutes <= 0) return;
  whisperServer.idleTimer = setTimeout(stopWhisperServer, minutes * 6e4);
  whisperServer.idleTimer.unref?.();
}
function serverHttpCheck(timeoutMs = 800) {
  return new Promise((resolve) => {
    const req = import_http.default.get({ host: "127.0.0.1", port: WHISPER_SERVER_PORT, path: "/", timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}
async function ensureWhisperServer(modelPath) {
  if (whisperServer?.ready && whisperServer.modelPath === modelPath) {
    armIdleUnload();
    return true;
  }
  stopWhisperServer();
  if (!serverStarting) {
    serverStarting = (async () => {
      const serverPath = getWhisperServerPath();
      if (!import_fs3.default.existsSync(serverPath)) return false;
      const threads = Math.max(2, Math.floor(import_os.default.cpus().length / 2));
      const args = ["-m", modelPath, "--host", "127.0.0.1", "--port", String(WHISPER_SERVER_PORT), "-t", String(threads), "-l", "auto"];
      const proc = (0, import_child_process.spawn)(serverPath, args, { windowsHide: true, stdio: ["ignore", "ignore", "ignore"] });
      proc.on("exit", () => {
        if (whisperServer?.proc === proc) {
          whisperServer = null;
        }
      });
      for (let i = 0; i < 60; i++) {
        if (proc.pid === void 0) return false;
        if (await serverHttpCheck()) {
          whisperServer = { proc, modelPath, ready: true, idleTimer: null };
          armIdleUnload();
          return true;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      try {
        proc.kill();
      } catch {
      }
      return false;
    })().finally(() => {
      serverStarting = null;
    });
  }
  return serverStarting;
}
function postWavToServer(wavPath, language) {
  return new Promise((resolve, reject) => {
    const boundary = "----SpeakyBoundary" + Date.now();
    const chunks = [];
    if (language) {
      chunks.push(Buffer.from(`--${boundary}\r
Content-Disposition: form-data; name="language"\r
\r
${language}\r
`));
    }
    chunks.push(Buffer.from(
      `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="audio.wav"\r
Content-Type: audio/wav\r
\r
`
    ));
    chunks.push(import_fs3.default.readFileSync(wavPath));
    chunks.push(Buffer.from(`\r
--${boundary}--\r
`));
    const body = Buffer.concat(chunks);
    const req = import_http.default.request({
      host: "127.0.0.1",
      port: WHISPER_SERVER_PORT,
      path: "/inference",
      method: "POST",
      headers: { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": body.length },
      timeout: RUN_TIMEOUT_MS
    }, (res) => {
      let data = "";
      res.on("data", (c) => {
        data += c;
      });
      res.on("end", () => {
        try {
          const json = JSON.parse(data);
          if (res.statusCode && res.statusCode >= 400) reject(new Error(json.error || `HTTP ${res.statusCode}`));
          else resolve(String(json.text || ""));
        } catch {
          reject(new Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442 whisper-server"));
        }
      });
    });
    req.on("error", (err) => reject(new Error(`whisper-server \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D: ${err.message}`)));
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u0437\u0430\u043F\u0440\u043E\u0441\u0430 \u043A whisper-server"));
    });
    req.write(body);
    req.end();
  });
}
async function transcribeWithWhisperCpp(modelPath, tempPath, language) {
  const warm = keepWarmMinutes() > 0;
  if (warm) {
    const ok = await ensureWhisperServer(modelPath);
    if (ok) {
      try {
        const text = await postWavToServer(tempPath, language);
        armIdleUnload();
        return text;
      } catch {
        stopWhisperServer();
      }
    }
  }
  const cliPath = getWhisperCliPath();
  const args = ["-m", modelPath, "-f", tempPath, "-nt", "-np"];
  const threads = Math.max(2, Math.floor(import_os.default.cpus().length / 2));
  args.push("-t", String(threads));
  args.push("-l", language || "auto");
  return new Promise((resolve, reject) => {
    const proc = (0, import_child_process.spawn)(cliPath, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
      }
      reject(new Error("\u0422\u0430\u0439\u043C\u0430\u0443\u0442 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E\u0433\u043E \u0440\u0430\u0441\u043F\u043E\u0437\u043D\u0430\u0432\u0430\u043D\u0438\u044F (120\u0441)"));
    }, RUN_TIMEOUT_MS);
    proc.stdout?.on("data", (d) => {
      stdout += d.toString();
    });
    proc.stderr?.on("data", (d) => {
      stderr += d.toString();
    });
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u044C whisper-cli: ${err.message}`));
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else {
        const tail = stderr.split("\n").filter(Boolean).slice(-3).join(" | ");
        reject(new Error(`whisper-cli \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u0441\u044F \u0441 \u043A\u043E\u0434\u043E\u043C ${code}${tail ? ": " + tail : ""}`));
      }
    });
  });
}
async function transcribeAudioLocal(audioBuffer, mimeType = "audio/wav", language = "ru", modelId) {
  const startTime = Date.now();
  const resolved = resolveModel(modelId);
  if (!resolved) {
    throw new Error("\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u0430\u044F \u043C\u043E\u0434\u0435\u043B\u044C \u043D\u0435 \u0441\u043A\u0430\u0447\u0430\u043D\u0430. \u0421\u043A\u0430\u0447\u0430\u0439\u0442\u0435 \u0435\u0451 \u0432 \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u2192 \u041C\u043E\u0434\u0435\u043B\u0438.");
  }
  const { file: modelFile, engine } = resolved;
  let text;
  if (engine === "transcribe.cpp" || engine === "tinyasr") {
    const wav = decodeWavToMono16k(audioBuffer);
    if (!wav) throw new Error("\u041E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F WAV PCM16 \u043E\u0442 \u0440\u0435\u043A\u043E\u0440\u0434\u0435\u0440\u0430");
    const pcm = resampleLinear(wav.samples, wav.sampleRate);
    const r = await transcribeWithEngine(
      engine === "tinyasr" ? tinyasr : transcribeCpp,
      modelFile,
      pcm,
      language
    );
    text = r.text;
  } else {
    const cliPath = getWhisperCliPath();
    if (!import_fs3.default.existsSync(cliPath)) {
      throw new Error("whisper-cli \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 \u043A\u043E\u043C\u043F\u043B\u0435\u043A\u0442\u0435 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u044F");
    }
    void cliPath;
    const tempPath = import_path3.default.join(
      import_os.default.tmpdir(),
      `speaky_local_${Date.now()}_${Math.random().toString(36).slice(2)}.wav`
    );
    try {
      await import_fs3.default.promises.writeFile(tempPath, audioBuffer);
      text = await transcribeWithWhisperCpp(modelFile, tempPath, language);
    } finally {
      import_fs3.default.promises.unlink(tempPath).catch(() => {
      });
    }
  }
  const latencyMs = Date.now() - startTime;
  const cleaned = text.replace(/\[[^\]]*\]/g, " ").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  return { text: cleaned, durationSeconds: 0, latencyMs };
}
function shutdownLocalWhisper() {
  stopEngineWorkers();
}

// tests/e2e-tinyasr.ts
var MODEL_ID = "tinyasr-en-ru-uk";
async function main() {
  await import_electron3.app.whenReady();
  process.env.SPEAKY_TINYASR_WORKER = import_path4.default.resolve(__dirname, "..", "dist-electron", "services", "tinyasrWorker.js");
  const wavPath = process.argv[2];
  if (!wavPath) throw new Error("usage: electron tests/e2e-tinyasr.js <audio.wav>");
  console.log("[e2e] models dir:", getModelsDir());
  const before = getCatalogStatus().find((m) => m.id === MODEL_ID);
  console.log("[e2e] installed before:", before?.installed);
  if (!before?.installed) {
    const t0 = Date.now();
    let lastPct = -1;
    const { promise } = downloadModel(MODEL_ID, (ev) => {
      const pct = Math.floor(ev.percent ?? -1);
      if (pct !== lastPct && pct % 10 === 0) {
        lastPct = pct;
        console.log(`[e2e] ${ev.state} ${pct}% ${ev.receivedMB ?? 0}MB`);
      }
    });
    await promise;
    console.log("[e2e] download finished in", Date.now() - t0, "ms");
  }
  const dir = import_path4.default.join(getModelsDir(), "tinyasr", MODEL_ID);
  console.log(
    "[e2e] files:",
    import_fs4.default.readdirSync(dir).map((f) => `${f}=${(import_fs4.default.statSync(import_path4.default.join(dir, f)).size / 1048576).toFixed(1)}MB`).join(", ")
  );
  console.log("[e2e] installed after:", getCatalogStatus().find((m) => m.id === MODEL_ID)?.installed);
  const buf = import_fs4.default.readFileSync(wavPath);
  const t1 = Date.now();
  const r = await transcribeAudioLocal(buf, "audio/wav", "en", MODEL_ID);
  console.log("[e2e] TEXT:", r.text);
  console.log(`[e2e] cold run ${Date.now() - t1}ms (service ${r.latencyMs}ms)`);
  const t2 = Date.now();
  const r2 = await transcribeAudioLocal(buf, "audio/wav", "en", MODEL_ID);
  console.log(`[e2e] warm run ${Date.now() - t2}ms TEXT: ${r2.text}`);
  const ok = /speech|recognition|weather|park/i.test(r2.text);
  console.log("[e2e] RESULT:", ok ? "PASS" : "CHECK-TEXT");
  shutdownLocalWhisper();
  import_electron3.app.quit();
}
main().catch((err) => {
  console.error("[e2e] FAIL:", err?.message || err);
  import_electron3.app.quit();
  process.exit(1);
});
