// GEGENEREERD door web/scripts/build-hook-libs.mjs uit web/src/lib/journal-prompts.ts — niet met de hand aanpassen.
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/lib/journal-prompts.ts
var journal_prompts_exports = {};
__export(journal_prompts_exports, {
  PROMPTS: () => PROMPTS,
  promptFor: () => promptFor
});
module.exports = __toCommonJS(journal_prompts_exports);
var PROMPTS = [
  "Waar moest je vandaag om glimlachen?",
  "Waar ben je nu dankbaar voor?",
  "Wat was vandaag lastig, en wat heb je ervan geleerd?",
  "Beschrijf \xE9\xE9n kleine overwinning van vandaag.",
  "Wat zou je vandaag anders doen?",
  "Waar kijk je morgen naar uit?",
  "Hoe voel je je nu echt?",
  "Wat heb je vandaag voor iemand anders gedaan?",
  "Wat bracht je vandaag dichter bij je grote doel?"
];
function promptFor(date) {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return PROMPTS[h % PROMPTS.length];
}
