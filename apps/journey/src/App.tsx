import { useState, useRef, useEffect, type ReactElement } from "react";
import LoginScreen from "./LoginScreen";
import NamazStrip, { currentPrayer, findPrayerItems, PRAYERS } from "./NamazStrip";
import FocusBar, { type DailyFocus } from "./FocusBar";
import { login, logout, isLoggedIn, onAuthChange, loadState, saveState } from "./sync";
import {
  type Category,
  type Item,
  type ItemType,
  type Difficulty,
  ensureDefaultCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listItems,
  createItem,
  updateItem,
  setItemCompleted,
  setItemCompletionCount,
  deleteItem as deleteItemRecord,
} from "./data";

type Mood = "😊" | "😌" | "😔" | "😤" | "🥱" | "🤩";

interface JournalEntry {
  id: string;
  date: string;
  title: string;
  content: string;
  mood: Mood;
  wordCount: number;
}

// "Doel van vandaag" — a short, free-text goal list the user resets by
// hand every day. Unlike the "dagelijks" items in the Doelen modal, this
// list itself is emptied on a new day (not just marked "not done today"),
// so the user has to actively set new goals each day. The XP it earns is
// tracked separately in `dailyGoalXp` and, unlike the list, is never reset.
interface DailyGoal {
  id: string;
  text: string;
  done: boolean;
}

const MAX_DAILY_GOALS = 5;
const DAILY_GOAL_XP = 10;

const MOODS: { emoji: Mood; label: string }[] = [
  { emoji: "🤩", label: "Amazing" },
  { emoji: "😊", label: "Good" },
  { emoji: "😌", label: "Calm" },
  { emoji: "🥱", label: "Tired" },
  { emoji: "😔", label: "Low" },
  { emoji: "😤", label: "Stressed" },
];

const PROMPTS = [
  "What made you smile today?",
  "What are you grateful for right now?",
  "What challenged you today, and what did you learn?",
  "Describe one small win from today.",
  "What would you do differently today?",
  "What are you looking forward to tomorrow?",
  "How are you really feeling right now?",
  "What's something kind you did or witnessed today?",
];

const SAMPLE_ENTRIES: JournalEntry[] = [
  {
    id: "1",
    date: "2026-09-02",
    title: "A quieter Tuesday",
    content:
      "Woke up early and made coffee before anyone else was awake. That half hour of silence before the day started felt like a gift. Had a good conversation with my colleague about the new project direction — we're finally aligned. Evening walk cleared my head.",
    mood: "😌",
    wordCount: 47,
  },
  {
    id: "2",
    date: "2026-09-01",
    title: "Productive and proud",
    content:
      "Finished the report I'd been putting off for two weeks. The feeling after submitting it was incredible. Cooked dinner from scratch for the first time in a while — nothing fancy, just pasta, but it felt good to slow down.",
    mood: "😊",
    wordCount: 44,
  },
  {
    id: "3",
    date: "2026-08-30",
    title: "Rough around the edges",
    content:
      "Everything felt slightly off today. Couldn't concentrate in the morning, meetings ran long, and I forgot to eat lunch. By evening I was drained. Went to bed early and decided tomorrow would be better.",
    mood: "😔",
    wordCount: 38,
  },
  {
    id: "4",
    date: "2026-08-28",
    title: "Weekend reset",
    content:
      "Spent the morning at the farmers market, came home and read for two hours straight. Didn't look at my phone until noon. This is the version of myself I want to be more often.",
    mood: "🤩",
    wordCount: 36,
  },
];

function formatDate(dateStr: string) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function formatDateShort(dateStr: string) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function getDayOfWeek(dateStr: string) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short" });
}

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// Lokale datum (Nederlandse tijd op het toestel), "YYYY-MM-DD". Vroeger was dit
// UTC (toISOString), waardoor alles tussen 00:00 en 01:00/02:00 nog bij
// gisteren hoorde. pb_hooks/xp.pb.js rekent nu ook in Nederlandse tijd.
function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getTodayStr() {
  return localDateStr(new Date());
}

// Pulls a human-readable message out of a PocketBase ClientResponseError
// (which nests it under `.response.message`), falling back to a generic
// error so a failed save is never silent.
function getErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    const anyErr = err as {
      response?: { message?: string; data?: Record<string, { message?: string } | undefined> };
      message?: string;
    };
    const fieldErrors = Object.entries(anyErr.response?.data ?? {})
      .filter(([, v]) => v?.message)
      .map(([field, v]) => `${field}: ${v!.message}`);
    const base = anyErr.response?.message || anyErr.message;
    if (base && fieldErrors.length > 0) return `${base} (${fieldErrors.join(", ")})`;
    if (fieldErrors.length > 0) return fieldErrors.join(", ");
    if (base) return base;
  }
  return "Something went wrong. Please try again.";
}

type View = "write" | "entries" | "stats" | "doelen" | "admin";

// ─── XP / Level system ─────────────────────────────────────────────────────────
// Server is the source of truth for xp_value (see pb_hooks/xp.pb.js); these
// mirrors are only used client-side to preview an item's XP before saving.

const BASE_XP: Record<ItemType, number> = { dagelijks: 5, einddoel: 200, trofee: 400 };
const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = { makkelijk: 1, gemiddeld: 2, moeilijk: 3 };

function previewXp(type: ItemType, difficulty: Difficulty): number {
  return BASE_XP[type] * DIFFICULTY_MULTIPLIER[difficulty];
}

// "dagelijks" items reset every day: they only count as done "today" if
// last_completed_date is today's date (see pb_hooks/xp.pb.js for how the
// server awards XP again once a new day starts). Compared as plain strings,
// not parsed as dates — parsing a stored date value turned out to throw in
// production (PocketBase's DateTime doesn't coerce cleanly through `new
// Date(...)`), which is exactly why last_completed_date is a plain string.
// einddoel/trofee items are one-time, so `completed` alone is still the
// source of truth for them. A repeatable item is always "available" again
// (it's an ongoing habit, not a one-off task to clear), so it never counts
// as outstanding.
function isDoneToday(item: Item): boolean {
  if (item.repeatable) return true;
  if (item.type !== "dagelijks") return item.completed;
  const todayStr = getTodayStr();
  return item.completed && item.last_completed_date === todayStr;
}

// Which items were achieved on a given "YYYY-MM-DD" day, for the "look
// back and see when I earned this" calendar/entry views. einddoel/trofee
// have a real completed_at timestamp — a genuine one-time (or, for a
// repeatable item, most-recent) achievement date, so those are reliable.
// dagelijks items only ever remember their single most recent completion
// day (last_completed_date resets are the whole point — see isDoneToday
// above), not a full day-by-day log, so a daily goal can only ever show up
// on its latest known day here, never retroactively on earlier days it was
// also completed. completed_at is sliced to its first 10 chars rather than
// parsed as a Date, same reasoning as last_completed_date: it's already a
// "YYYY-MM-DD..."-prefixed string, and parsing a stored date value has
// broken this app before (see pb_hooks/xp.pb.js).
function itemsAchievedOn(items: Item[], dateStr: string): { milestones: Item[]; dailies: Item[] } {
  const milestones = items.filter(
    (i) => i.type !== "dagelijks" && i.completed && i.completed_at.slice(0, 10) === dateStr,
  );
  const dailies = items.filter((i) => i.type === "dagelijks" && i.last_completed_date === dateStr);
  return { milestones, dailies };
}

// The server (pb_hooks/xp.pb.js) bumps streak_count on each fresh daily
// completion but never zeros it out the moment a day is skipped — there's
// no cron. So, same as isDoneToday above, a broken streak is derived here
// lazily: streak_count is still "alive" as long as the item was last
// completed today or yesterday; any older gap displays as 0 even though
// the stored value hasn't been reset yet (it will reset the next time the
// item is completed again).
function effectiveStreak(item: Item): number {
  if (item.type !== "dagelijks") return 0;
  const now = new Date();
  const todayStr = localDateStr(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = localDateStr(yesterday);
  if (item.last_completed_date === todayStr || item.last_completed_date === yesterdayStr) {
    return item.streak_count;
  }
  return 0;
}

// A trofee is read-only — the user never checks it off directly. Its
// unlock status is purely derived: unlocked once every "trede" linked to
// it (via linked_trophy) is completed. A trofee with no linked tredes
// (a standalone trophy, not part of a backbone) falls back to its own
// `completed` flag, which the server still sets directly for those.
function isTrophyUnlocked(trophy: Item, allItems: Item[]): boolean {
  const tredes = allItems.filter((i) => i.linked_trophy === trophy.id);
  if (tredes.length === 0) return trophy.completed;
  return tredes.every((t) => t.completed);
}

const TYPE_META: Record<ItemType, { label: string; icon: string }> = {
  dagelijks: { label: "Dagelijks doel", icon: "✅" },
  einddoel: { label: "Einddoel", icon: "🌟" },
  trofee: { label: "Trofee", icon: "🏆" },
};

const DIFFICULTY_META: Record<Difficulty, { label: string; icon: string }> = {
  makkelijk: { label: "Makkelijk", icon: "🙂" },
  gemiddeld: { label: "Gemiddeld", icon: "😐" },
  moeilijk: { label: "Moeilijk", icon: "🔥" },
};

// Cumulative XP needed to REACH level n — an oplopende curve (n^1.5), so each
// level costs more than the last. Tune XP_CURVE_BASE to speed up/slow down
// leveling; the shape (exponent) controls how much steeper it gets over time.
const XP_CURVE_BASE = 100;
function xpForLevel(n: number): number {
  return Math.round(XP_CURVE_BASE * Math.pow(n, 1.5));
}
function levelFromXp(totalXp: number): { level: number; xpIntoLevel: number; xpForNext: number } {
  let level = 0;
  while (xpForLevel(level + 1) <= totalXp) level++;
  return { level, xpIntoLevel: totalXp - xpForLevel(level), xpForNext: xpForLevel(level + 1) - xpForLevel(level) };
}

// The avatar's visual stage is deliberately decoupled from the raw level
// number: it only advances every STAGE_SIZE levels, and is capped at
// MAX_STAGE (the number of art variants GrowingCharacter currently has).
// Swap in more stages later by raising MAX_STAGE — nothing else changes.
const STAGE_SIZE = 5;
const MAX_STAGE = 4;
function stageFromLevel(level: number): number {
  return Math.min(MAX_STAGE, Math.floor(level / STAGE_SIZE));
}

const STAGE_LABELS = [
  "Stage 1 — Base",
  "Stage 2 — Charging",
  "Stage 3 — Super",
  "Stage 4 — Max",
  "Stage 5 — Legendary",
];

// Stage 1 — Base
function Stage0Character() {
  return (
    <svg viewBox="0 0 800 1100" className="w-full h-full" style={{ overflow: "visible" }}>
      <defs>
<filter id="filter0_f_4_2" x="232" y="982" width="336" height="96" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="9" result="effect1_foregroundBlur_4_2"/>
</filter>
<filter id="filter1_f_4_2" x="150" y="400" width="500" height="660" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="35" result="effect1_foregroundBlur_4_2"/>
</filter>
<clipPath id="clip0_4_2">
<rect width="400" height="580" fill="white" transform="translate(200 445)"/>
</clipPath>
      </defs>
      <g filter="url(#filter0_f_4_2)">
<ellipse cx="400" cy="1030" rx="150" ry="30" fill="black" fillOpacity="0.55"/>
</g>
<g filter="url(#filter1_f_4_2)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="730" rx="180" ry="260" fill="#4D8CF2" fillOpacity="0.3"/>
</g>
<g style={{ mixBlendMode: "screen" }} opacity="0.6">
<path d="M400 1029.15C332.533 1005.77 309.067 935.615 329.6 874.231C319.333 906.385 301.733 897.615 306.133 865.462C314.933 833.308 342.8 827.462 350.133 798.231C341.333 830.385 366.267 837.692 372.133 805.538C379.467 769 361.867 748.538 400 681.308C438.133 748.538 420.533 769 427.867 805.538C433.733 837.692 458.667 830.385 449.867 798.231C457.2 827.462 485.067 833.308 493.867 865.462C498.267 897.615 480.667 906.385 470.4 874.231C490.933 935.615 467.467 1005.77 400 1029.15Z" fill="#8CC6FF"/>
<path d="M400 998.462C360.4 982.385 347.2 937.077 360.4 896.154C353.067 918.077 341.333 912.231 344.267 890.308C350.133 868.385 369.2 864 375.067 843.538C369.2 868.385 386.8 871.308 391.2 849.385C397.067 824.538 385.333 811.385 400 764.615C414.667 811.385 402.933 824.538 408.8 849.385C413.2 871.308 430.8 868.385 424.933 843.538C430.8 864 449.867 868.385 455.733 890.308C458.667 912.231 446.933 918.077 439.6 896.154C452.8 937.077 439.6 982.385 400 998.462Z" fill="#E8F3FF"/>
</g>
<g clipPath="url(#clip0_4_2)">
<path d="M376 795C372 875 358 921 356 967V993H396L400 897L376 795Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M424 795C428 875 442 921 444 967V993H404L400 897L424 795Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M346 987H400V1011C400 1019 394 1023 386 1023H356C348 1023 346 1017 346 1011V987Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M454 987H400V1011C400 1019 406 1023 414 1023H444C452 1023 454 1017 454 1011V987Z" fill="#D9670F" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M352 695C352 665 374 650 400 650C426 650 448 665 448 695L460 801C438 817 362 817 340 801L352 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 650C426 650 448 665 448 695L460 801C448 808 426 812 400 812V650Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M382 655L400 697L418 655C412 651 388 651 382 655Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 793H460L456 823H344L340 793Z" fill="#C0392B" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 795H414V821H386V795Z" fill="#A62D22" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M358 695C322 705 310 745 314 785L342 790C342 755 352 730 374 720L358 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M314 780C306 805 310 833 322 849L352 841C344 823 342 801 342 785L314 780Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M330 885C344.359 885 356 874.255 356 861C356 847.745 344.359 837 330 837C315.641 837 304 847.745 304 861C304 874.255 315.641 885 330 885Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M442 695C478 705 490 745 486 785L458 790C458 755 448 730 426 720L442 695Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M486 780C494 805 490 833 478 849L448 841C456 823 458 801 458 785L486 780Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M470 885C484.359 885 496 874.255 496 861C496 847.745 484.359 837 470 837C455.641 837 444 847.745 444 861C444 874.255 455.641 885 470 885Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M384 635H416L414 659H386L384 635Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 537C360 537 338 569 338 603C338 641 366 665 400 665C434 665 462 641 462 603C462 569 440 537 400 537Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 623C346.627 623 352 615.837 352 607C352 598.163 346.627 591 340 591C333.373 591 328 598.163 328 607C328 615.837 333.373 623 340 623Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M460 623C466.627 623 472 615.837 472 607C472 598.163 466.627 591 460 591C453.373 591 448 598.163 448 607C448 615.837 453.373 623 460 623Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<g opacity="0.8">
<path d="M400 659V745" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M370 685C390 697 410 697 430 685" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M326 837C328.667 823.667 333.333 811.667 340 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M474 837C471.333 823.667 466.667 811.667 460 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
</g>
<path d="M318 855H342H318ZM318 865H342H318Z" fill="black"/>
<path d="M318 855H342M318 865H342" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M458 855H482H458ZM458 865H482H458Z" fill="black"/>
<path d="M458 855H482M458 865H482" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M350 591L398 605L396 614L352 602L350 591Z" fill="#161616"/>
<path d="M450 591L402 605L404 614L448 602L450 591Z" fill="#161616"/>
<path d="M356 617C369.333 607.667 383.333 608.333 398 619C390 627 376 626.333 356 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M444 617C430.667 607.667 416.667 608.333 402 619C410 627 424 626.333 444 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M381 626C385.418 626 389 622.418 389 618C389 613.582 385.418 610 381 610C376.582 610 373 613.582 373 618C373 622.418 376.582 626 381 626Z" fill="#20344F"/>
<path d="M419 626C423.418 626 427 622.418 427 618C427 613.582 423.418 610 419 610C414.582 610 411 613.582 411 618C411 622.418 414.582 626 419 626Z" fill="#20344F"/>
<path d="M378 617.6C379.436 617.6 380.6 616.436 380.6 615C380.6 613.564 379.436 612.4 378 612.4C376.564 612.4 375.4 613.564 375.4 615C375.4 616.436 376.564 617.6 378 617.6Z" fill="white"/>
<path d="M416 617.6C417.436 617.6 418.6 616.436 418.6 615C418.6 613.564 417.436 612.4 416 612.4C414.564 612.4 413.4 613.564 413.4 615C413.4 616.436 414.564 617.6 416 617.6Z" fill="white"/>
<path d="M403 624L400 635" stroke="#D99B6B" strokeWidth="3" strokeLinecap="round"/>
<path d="M382 645C394 651 406 650.667 418 644" stroke="#161616" strokeWidth="5" strokeLinecap="round"/>
<path d="M336 621L312 537L350 565L346 485L382 553L396 471L414 549L450 485L452 565L490 537L466 621C456 595 436 577 400 577C364 577 346 595 336 621Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 577L376 549L366 583L386 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M414 577L424 549L434 583L414 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M350 563L364 523L376 561L350 563Z" fill="#FFE07A"/>
<path d="M412 561L426 523L440 563L412 561Z" fill="#FFD24D"/>
</g>
    </svg>
  );
}

// Stage 2 — Charging
function Stage1Character() {
  return (
    <svg viewBox="0 0 800 1100" className="w-full h-full" style={{ overflow: "visible" }}>
      <defs>
<filter id="filter0_f_4_39" x="232" y="982" width="336" height="96" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="9" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter1_f_4_39" x="100" y="300" width="600" height="800" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="40" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter2_f_4_39" x="297" y="757" width="16" height="16" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter3_f_4_39" x="497" y="697" width="14" height="14" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter4_f_4_39" x="357" y="597" width="13" height="13" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter5_f_4_39" x="467" y="557" width="15" height="15" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter6_f_4_39" x="407" y="467" width="12" height="12" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<filter id="filter7_f_4_39" x="327" y="897" width="15" height="15" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="1.5" result="effect1_foregroundBlur_4_39"/>
</filter>
<clipPath id="clip0_4_39">
<rect width="400" height="580" fill="white" transform="translate(200 445)"/>
</clipPath>
      </defs>
      <g filter="url(#filter0_f_4_39)">
<ellipse cx="400" cy="1030" rx="150" ry="30" fill="black" fillOpacity="0.55"/>
</g>
<g filter="url(#filter1_f_4_39)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="700" rx="220" ry="320" fill="#FFCC40" fillOpacity="0.35"/>
</g>
<g opacity="0.9">
<path d="M400 1031.38C301.867 996.923 267.733 893.538 297.6 803.077C282.667 850.462 257.067 837.538 263.467 790.154C276.267 742.769 316.8 734.154 327.467 691.077C314.667 738.462 350.933 749.231 359.467 701.846C370.133 648 344.533 617.846 400 518.769C455.467 617.846 429.867 648 440.533 701.846C449.067 749.231 485.333 738.462 472.533 691.077C483.2 734.154 523.733 742.769 536.533 790.154C542.933 837.538 517.333 850.462 502.4 803.077C532.267 893.538 498.133 996.923 400 1031.38Z" fill="#FFC842" stroke="#E8A61C" strokeWidth="4" strokeLinejoin="round"/>
<path d="M400 986.154C342.4 962.462 323.2 895.692 342.4 835.385C331.733 867.692 314.667 859.077 318.933 826.769C327.467 794.462 355.2 788 363.733 757.846C355.2 794.462 380.8 798.769 387.2 766.462C395.733 729.846 378.667 710.462 400 641.538C421.333 710.462 404.267 729.846 412.8 766.462C419.2 798.769 444.8 794.462 436.267 757.846C444.8 788 472.533 794.462 481.067 826.769C485.333 859.077 468.267 867.692 457.6 835.385C476.8 895.692 457.6 962.462 400 986.154Z" fill="#FFF0A6"/>
</g>
<g filter="url(#filter2_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="305" cy="765" r="5" fill="#FFF299"/>
</g>
<g filter="url(#filter3_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="504" cy="704" r="4" fill="#FFF299"/>
</g>
<g filter="url(#filter4_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="363.5" cy="603.5" r="3.5" fill="#FFF299"/>
</g>
<g filter="url(#filter5_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="474.5" cy="564.5" r="4.5" fill="#FFF299"/>
</g>
<g filter="url(#filter6_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="413" cy="473" r="3" fill="#FFF299"/>
</g>
<g filter="url(#filter7_f_4_39)" style={{ mixBlendMode: "screen" }}>
<circle cx="334.5" cy="904.5" r="4.5" fill="#FFF299"/>
</g>
<g clipPath="url(#clip0_4_39)">
<path d="M376 795C372 875 358 921 356 967V993H396L400 897L376 795Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M424 795C428 875 442 921 444 967V993H404L400 897L424 795Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M346 987H400V1011C400 1019 394 1023 386 1023H356C348 1023 346 1017 346 1011V987Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M454 987H400V1011C400 1019 406 1023 414 1023H444C452 1023 454 1017 454 1011V987Z" fill="#D9670F" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M352 695C352 665 374 650 400 650C426 650 448 665 448 695L460 801C438 817 362 817 340 801L352 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 650C426 650 448 665 448 695L460 801C448 808 426 812 400 812V650Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M382 655L400 697L418 655C412 651 388 651 382 655Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 793H460L456 823H344L340 793Z" fill="#C0392B" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 795H414V821H386V795Z" fill="#A62D22" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M358 695C322 705 310 745 314 785L342 790C342 755 352 730 374 720L358 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M314 780C306 805 310 833 322 849L352 841C344 823 342 801 342 785L314 780Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M330 885C344.359 885 356 874.255 356 861C356 847.745 344.359 837 330 837C315.641 837 304 847.745 304 861C304 874.255 315.641 885 330 885Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M442 695C478 705 490 745 486 785L458 790C458 755 448 730 426 720L442 695Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M486 780C494 805 490 833 478 849L448 841C456 823 458 801 458 785L486 780Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M470 885C484.359 885 496 874.255 496 861C496 847.745 484.359 837 470 837C455.641 837 444 847.745 444 861C444 874.255 455.641 885 470 885Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M384 635H416L414 659H386L384 635Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 537C360 537 338 569 338 603C338 641 366 665 400 665C434 665 462 641 462 603C462 569 440 537 400 537Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 623C346.627 623 352 615.837 352 607C352 598.163 346.627 591 340 591C333.373 591 328 598.163 328 607C328 615.837 333.373 623 340 623Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M460 623C466.627 623 472 615.837 472 607C472 598.163 466.627 591 460 591C453.373 591 448 598.163 448 607C448 615.837 453.373 623 460 623Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<g opacity="0.8">
<path d="M400 659V745" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M370 685C390 697 410 697 430 685" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M326 837C328.667 823.667 333.333 811.667 340 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M474 837C471.333 823.667 466.667 811.667 460 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
</g>
<path d="M318 855H342H318ZM318 865H342H318Z" fill="black"/>
<path d="M318 855H342M318 865H342" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M458 855H482H458ZM458 865H482H458Z" fill="black"/>
<path d="M458 855H482M458 865H482" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M350 591L398 605L396 614L352 602L350 591Z" fill="#161616"/>
<path d="M450 591L402 605L404 614L448 602L450 591Z" fill="#161616"/>
<path d="M356 617C369.333 607.667 383.333 608.333 398 619C390 627 376 626.333 356 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M444 617C430.667 607.667 416.667 608.333 402 619C410 627 424 626.333 444 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M381 626C385.418 626 389 622.418 389 618C389 613.582 385.418 610 381 610C376.582 610 373 613.582 373 618C373 622.418 376.582 626 381 626Z" fill="#20344F"/>
<path d="M419 626C423.418 626 427 622.418 427 618C427 613.582 423.418 610 419 610C414.582 610 411 613.582 411 618C411 622.418 414.582 626 419 626Z" fill="#20344F"/>
<path d="M378 617.6C379.436 617.6 380.6 616.436 380.6 615C380.6 613.564 379.436 612.4 378 612.4C376.564 612.4 375.4 613.564 375.4 615C375.4 616.436 376.564 617.6 378 617.6Z" fill="white"/>
<path d="M416 617.6C417.436 617.6 418.6 616.436 418.6 615C418.6 613.564 417.436 612.4 416 612.4C414.564 612.4 413.4 613.564 413.4 615C413.4 616.436 414.564 617.6 416 617.6Z" fill="white"/>
<path d="M403 624L400 635" stroke="#D99B6B" strokeWidth="3" strokeLinecap="round"/>
<path d="M382 645C394 651 406 650.667 418 644" stroke="#161616" strokeWidth="5" strokeLinecap="round"/>
<path d="M336 621L312 537L350 565L346 485L382 553L396 471L414 549L450 485L452 565L490 537L466 621C456 595 436 577 400 577C364 577 346 595 336 621Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 577L376 549L366 583L386 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M414 577L424 549L434 583L414 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M350 563L364 523L376 561L350 563Z" fill="#FFE07A"/>
<path d="M412 561L426 523L440 563L412 561Z" fill="#FFD24D"/>
</g>
    </svg>
  );
}

// Stage 3 — Super
function Stage2Character() {
  return (
    <svg viewBox="0 0 800 1100" className="w-full h-full" style={{ overflow: "visible" }}>
      <defs>
<filter id="filter0_f_4_76" x="232" y="982" width="336" height="96" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="9" result="effect1_foregroundBlur_4_76"/>
</filter>
<filter id="filter1_f_4_76" x="25" y="135" width="750" height="1010" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="47.5" result="effect1_foregroundBlur_4_76"/>
</filter>
<clipPath id="clip1_4_76">
<rect width="34" height="25.5" fill="white" transform="translate(250 880)"/>
</clipPath>
<clipPath id="clip2_4_76">
<rect width="28" height="21" fill="white" transform="translate(540 860)"/>
</clipPath>
<clipPath id="clip3_4_76">
<rect width="24" height="18" fill="white" transform="translate(300 780)"/>
</clipPath>
<clipPath id="clip4_4_76">
<rect width="30" height="22.5" fill="white" transform="translate(520 760)"/>
</clipPath>
<clipPath id="clip5_4_76">
<rect width="26" height="19.5" fill="white" transform="translate(360 940)"/>
</clipPath>
<clipPath id="clip6_4_76">
<rect width="400" height="580" fill="white" transform="translate(200 445)"/>
</clipPath>
      </defs>
      <g filter="url(#filter0_f_4_76)">
<ellipse cx="400" cy="1030" rx="150" ry="30" fill="black" fillOpacity="0.55"/>
</g>
<g filter="url(#filter1_f_4_76)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="640" rx="280" ry="410" fill="#FFB826" fillOpacity="0.45"/>
</g>
<path d="M400 1033C265.067 985 218.133 841 259.2 715C238.667 781 203.467 763 212.267 697C229.867 631 285.6 619 300.267 559C282.667 625 332.533 640 344.267 574C358.933 499 323.733 457 400 319C476.267 457 441.067 499 455.733 574C467.467 640 517.333 625 499.733 559C514.4 619 570.133 631 587.733 697C596.533 763 561.333 781 540.8 715C581.867 841 534.933 985 400 1033Z" fill="#FFB020" stroke="#E89410" strokeWidth="4" strokeLinejoin="round"/>
<path d="M400 970C320.8 937 294.4 844 320.8 760C306.133 805 282.667 793 288.533 748C300.267 703 338.4 694 350.133 652C338.4 703 373.6 709 382.4 664C394.133 613 370.667 586 400 490C429.333 586 405.867 613 417.6 664C426.4 709 461.6 703 449.867 652C461.6 694 499.733 703 511.467 748C517.333 793 493.867 805 479.2 760C505.6 844 479.2 937 400 970Z" fill="#FFE680"/>
<g style={{ mixBlendMode: "screen" }}>
<path d="M164 373L182 438L164 451L194 555" stroke="#FFF4C2" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M616 360L592 450L616 465L586 585" stroke="#FFF4C2" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip1_4_76)">
<path d="M253.4 897L261.9 885.1L275.5 883.4L282.3 893.6L273.8 903.8L258.5 902.1L253.4 897Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip2_4_76)">
<path d="M542.8 874L549.8 864.2L561 862.8L566.6 871.2L559.6 879.6L547 878.2L542.8 874Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip3_4_76)">
<path d="M302.4 792L308.4 783.6L318 782.4L322.8 789.6L316.8 796.8L306 795.6L302.4 792Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip4_4_76)">
<path d="M523 775L530.5 764.5L542.5 763L548.5 772L541 781L527.5 779.5L523 775Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip5_4_76)">
<path d="M362.6 953L369.1 943.9L379.5 942.6L384.7 950.4L378.2 958.2L366.5 956.9L362.6 953Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip6_4_76)">
<path d="M376 795C372 875 358 921 356 967V993H396L400 897L376 795Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M424 795C428 875 442 921 444 967V993H404L400 897L424 795Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M346 987H400V1011C400 1019 394 1023 386 1023H356C348 1023 346 1017 346 1011V987Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M454 987H400V1011C400 1019 406 1023 414 1023H444C452 1023 454 1017 454 1011V987Z" fill="#D9670F" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M352 695C352 665 374 650 400 650C426 650 448 665 448 695L460 801C438 817 362 817 340 801L352 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 650C426 650 448 665 448 695L460 801C448 808 426 812 400 812V650Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M382 655L400 697L418 655C412 651 388 651 382 655Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 793H460L456 823H344L340 793Z" fill="#C0392B" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 795H414V821H386V795Z" fill="#A62D22" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M358 695C322 705 310 745 314 785L342 790C342 755 352 730 374 720L358 695Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M314 780C306 805 310 833 322 849L352 841C344 823 342 801 342 785L314 780Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M330 885C344.359 885 356 874.255 356 861C356 847.745 344.359 837 330 837C315.641 837 304 847.745 304 861C304 874.255 315.641 885 330 885Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M442 695C478 705 490 745 486 785L458 790C458 755 448 730 426 720L442 695Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M486 780C494 805 490 833 478 849L448 841C456 823 458 801 458 785L486 780Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M470 885C484.359 885 496 874.255 496 861C496 847.745 484.359 837 470 837C455.641 837 444 847.745 444 861C444 874.255 455.641 885 470 885Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M384 635H416L414 659H386L384 635Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 537C360 537 338 569 338 603C338 641 366 665 400 665C434 665 462 641 462 603C462 569 440 537 400 537Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 623C346.627 623 352 615.837 352 607C352 598.163 346.627 591 340 591C333.373 591 328 598.163 328 607C328 615.837 333.373 623 340 623Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M460 623C466.627 623 472 615.837 472 607C472 598.163 466.627 591 460 591C453.373 591 448 598.163 448 607C448 615.837 453.373 623 460 623Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<g opacity="0.8">
<path d="M400 659V745" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M370 685C390 697 410 697 430 685" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M326 837C328.667 823.667 333.333 811.667 340 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M474 837C471.333 823.667 466.667 811.667 460 801" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
</g>
<path d="M318 855H342H318ZM318 865H342H318Z" fill="black"/>
<path d="M318 855H342M318 865H342" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M458 855H482H458ZM458 865H482H458Z" fill="black"/>
<path d="M458 855H482M458 865H482" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M350 591L398 605L396 614L352 602L350 591Z" fill="#161616"/>
<path d="M450 591L402 605L404 614L448 602L450 591Z" fill="#161616"/>
<path d="M356 617C369.333 607.667 383.333 608.333 398 619C390 627 376 626.333 356 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M444 617C430.667 607.667 416.667 608.333 402 619C410 627 424 626.333 444 617Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M381 626C385.418 626 389 622.418 389 618C389 613.582 385.418 610 381 610C376.582 610 373 613.582 373 618C373 622.418 376.582 626 381 626Z" fill="#20344F"/>
<path d="M419 626C423.418 626 427 622.418 427 618C427 613.582 423.418 610 419 610C414.582 610 411 613.582 411 618C411 622.418 414.582 626 419 626Z" fill="#20344F"/>
<path d="M378 617.6C379.436 617.6 380.6 616.436 380.6 615C380.6 613.564 379.436 612.4 378 612.4C376.564 612.4 375.4 613.564 375.4 615C375.4 616.436 376.564 617.6 378 617.6Z" fill="white"/>
<path d="M416 617.6C417.436 617.6 418.6 616.436 418.6 615C418.6 613.564 417.436 612.4 416 612.4C414.564 612.4 413.4 613.564 413.4 615C413.4 616.436 414.564 617.6 416 617.6Z" fill="white"/>
<path d="M403 624L400 635" stroke="#D99B6B" strokeWidth="3" strokeLinecap="round"/>
<path d="M382 645C394 651 406 650.667 418 644" stroke="#161616" strokeWidth="5" strokeLinecap="round"/>
<path d="M336 621L312 537L350 565L346 485L382 553L396 471L414 549L450 485L452 565L490 537L466 621C456 595 436 577 400 577C364 577 346 595 336 621Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 577L376 549L366 583L386 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M414 577L424 549L434 583L414 577Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M350 563L364 523L376 561L350 563Z" fill="#FFE07A"/>
<path d="M412 561L426 523L440 563L412 561Z" fill="#FFD24D"/>
</g>
    </svg>
  );
}

// Stage 4 — Max
function Stage3Character() {
  return (
    <svg viewBox="0 0 800 1100" className="w-full h-full" style={{ overflow: "visible" }}>
      <defs>
<filter id="filter0_f_4_113" x="232" y="982" width="336" height="96" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="9" result="effect1_foregroundBlur_4_113"/>
</filter>
<filter id="filter1_f_4_113" x="-80" y="-160" width="960" height="1390" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="60" result="effect1_foregroundBlur_4_113"/>
</filter>
<filter id="filter2_f_4_113" x="195" y="125" width="410" height="870" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="27.5" result="effect1_foregroundBlur_4_113"/>
</filter>
<clipPath id="clip1_4_113">
<rect width="30" height="22.5" fill="white" transform="translate(280 690)"/>
</clipPath>
<clipPath id="clip2_4_113">
<rect width="34" height="25.5" fill="white" transform="translate(540 660)"/>
</clipPath>
<clipPath id="clip3_4_113">
<rect width="38" height="28.5" fill="white" transform="translate(150 940)"/>
</clipPath>
<clipPath id="clip4_4_113">
<rect width="30" height="22.5" fill="white" transform="translate(600 930)"/>
</clipPath>
<clipPath id="clip5_4_113">
<rect width="26" height="19.5" fill="white" transform="translate(380 600)"/>
</clipPath>
      </defs>
      <g filter="url(#filter0_f_4_113)">
<ellipse cx="400" cy="1030" rx="150" ry="30" fill="black" fillOpacity="0.55"/>
</g>
<g filter="url(#filter1_f_4_113)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="535" rx="360" ry="575" fill="#FFC740" fillOpacity="0.5"/>
</g>
<path d="M400 1036.85C209.867 964.231 143.733 746.385 201.6 555.769C172.667 655.615 123.067 628.385 135.467 528.538C160.267 428.692 238.8 410.538 259.467 319.769C234.667 419.615 304.933 442.308 321.467 342.462C342.133 229 292.533 165.462 400 -43.3077C507.467 165.462 457.867 229 478.533 342.462C495.067 442.308 565.333 419.615 540.533 319.769C561.2 410.538 639.733 428.692 664.533 528.538C676.933 628.385 627.333 655.615 598.4 555.769C656.267 746.385 590.133 964.231 400 1036.85Z" fill="#FFD84D" stroke="#FFB020" strokeWidth="4" strokeLinejoin="round"/>
<path d="M400 941.538C288.4 891.615 251.2 750.923 288.4 623.846C267.733 691.923 234.667 673.769 242.933 605.692C259.467 537.615 313.2 524 329.733 460.462C313.2 537.615 362.8 546.692 375.2 478.615C391.733 401.462 358.667 360.615 400 215.385C441.333 360.615 408.267 401.462 424.8 478.615C437.2 546.692 486.8 537.615 470.267 460.462C486.8 524 540.533 537.615 557.067 605.692C565.333 673.769 532.267 691.923 511.6 623.846C548.8 750.923 511.6 891.615 400 941.538Z" fill="#FFF6C8"/>
<g filter="url(#filter2_f_4_113)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="560" rx="150" ry="380" fill="white" fillOpacity="0.85"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M120 229.13L150 338.696L120 356.957L165 512.174L135 530.435L172.5 630.87" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M680 209.348L642.5 340.217L680 358.913L635 527.174L672.5 545.87L627.5 620.652" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M191 144.348L213 217.391L196.5 229.565L224 302.609" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M613.5 128.261L591.5 201.304L613.5 213.478L586 292.609" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<path d="M214.4 842L225.4 826.6L243 824.4L251.8 837.6L240.8 850.8L221 848.6L214.4 842Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
<path d="M564 820L574 806L590 804L598 816L588 828L570 826L564 820Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
<g clipPath="url(#clip1_4_113)">
<path d="M283 705L290.5 694.5L302.5 693L308.5 702L301 711L287.5 709.5L283 705Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip2_4_113)">
<path d="M543.4 677L551.9 665.1L565.5 663.4L572.3 673.6L563.8 683.8L548.5 682.1L543.4 677Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<path d="M333.2 916L341.2 904.8L354 903.2L360.4 912.8L352.4 922.4L338 920.8L333.2 916Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
<g clipPath="url(#clip3_4_113)">
<path d="M153.8 959L163.3 945.7L178.5 943.8L186.1 955.2L176.6 966.6L159.5 964.7L153.8 959Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip4_4_113)">
<path d="M603 945L610.5 934.5L622.5 933L628.5 942L621 951L607.5 949.5L603 945Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip5_4_113)">
<path d="M382.6 613L389.1 603.9L399.5 602.6L404.7 610.4L398.2 618.2L386.5 616.9L382.6 613Z" fill="#6B5836" stroke="#3D3020" strokeWidth="3" strokeLinejoin="round"/>
</g>
<path d="M320 587L290 477L332 533L340 457L376 521L400 443L424 521L460 457L468 533L510 477L480 587C460 555 420 541 400 541C380 541 340 555 320 587Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M376 753C352 789 320 825 296 867L274 985H326L348 889C358 841 370 797 380 769L376 753Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M424 753C448 789 480 825 504 867L526 985H474L452 889C442 841 430 797 420 769L424 753Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M268 981H330V1007C330 1017 322 1023 312 1023H280C270 1023 264 1015 264 1007L268 981Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M532 981H470V1007C470 1017 478 1023 488 1023H520C530 1023 536 1015 536 1007L532 981Z" fill="#D9670F" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M334 635C320 651 316 677 324 705L346 769H454L476 705C484 677 480 651 466 635C438 621 362 621 334 635Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 627V769H454L476 705C484 677 480 651 466 635C446 623 422 622 400 627Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M380 635L400 677L420 635C412 629 388 629 380 635Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M342 767H458L454 797H346L342 767Z" fill="#C0392B" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 769H414V795H386V769Z" fill="#A62D22" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M338 639C298 651 268 687 262 735C278 749 300 749 316 737C320 699 328 665 354 649L338 639Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M266 729C282 759 320 769 356 757L352 725C322 735 294 733 292 721L266 729Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M366 773C380.359 773 392 762.255 392 749C392 735.745 380.359 725 366 725C351.641 725 340 735.745 340 749C340 762.255 351.641 773 366 773Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M462 639C502 651 532 687 538 735C522 749 500 749 484 737C480 699 472 665 446 649L462 639Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M534 729C518 759 480 769 444 757L448 725C478 735 506 733 508 721L534 729Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M434 773C448.359 773 460 762.255 460 749C460 735.745 448.359 725 434 725C419.641 725 408 735.745 408 749C408 762.255 419.641 773 434 773Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M382 605H418L416 633H384L382 605Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 507C360 507 338 539 338 575C338 615 366 639 400 639C434 639 462 615 462 575C462 539 440 507 400 507Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M340 595C346.627 595 352 587.837 352 579C352 570.163 346.627 563 340 563C333.373 563 328 570.163 328 579C328 587.837 333.373 595 340 595Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M460 595C466.627 595 472 587.837 472 579C472 570.163 466.627 563 460 563C453.373 563 448 570.163 448 579C448 587.837 453.373 595 460 595Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<g opacity="0.8">
<path d="M400 643V737" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M366 673C388.667 686.333 411.333 686.333 434 673" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M290 737C294 723.667 300.667 713 310 705" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
<path d="M510 737C506 723.667 499.333 713 490 705" stroke="#1F3C72" strokeWidth="4" strokeLinecap="round"/>
</g>
<path d="M356 743H376H356ZM356 753H376H356Z" fill="black"/>
<path d="M356 743H376M356 753H376" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M424 743H444H424ZM424 753H444H424Z" fill="black"/>
<path d="M424 743H444M424 753H444" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M348 559L398 575L396 585L350 571L348 559Z" fill="#161616"/>
<path d="M452 559L402 575L404 585L450 571L452 559Z" fill="#161616"/>
<path d="M354 587C368.667 577.667 383.333 578.333 398 589C388.667 597 374 596.333 354 587Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M446 587C431.333 577.667 416.667 578.333 402 589C411.333 597 426 596.333 446 587Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M379 595C382.866 595 386 591.866 386 588C386 584.134 382.866 581 379 581C375.134 581 372 584.134 372 588C372 591.866 375.134 595 379 595Z" fill="#20344F"/>
<path d="M421 595C424.866 595 428 591.866 428 588C428 584.134 424.866 581 421 581C417.134 581 414 584.134 414 588C414 591.866 417.134 595 421 595Z" fill="#20344F"/>
<path d="M376.5 587.8C377.77 587.8 378.8 586.77 378.8 585.5C378.8 584.23 377.77 583.2 376.5 583.2C375.23 583.2 374.2 584.23 374.2 585.5C374.2 586.77 375.23 587.8 376.5 587.8Z" fill="white"/>
<path d="M418.5 587.8C419.77 587.8 420.8 586.77 420.8 585.5C420.8 584.23 419.77 583.2 418.5 583.2C417.23 583.2 416.2 584.23 416.2 585.5C416.2 586.77 417.23 587.8 418.5 587.8Z" fill="white"/>
<path d="M376 611C392 605.667 408 605.667 424 611C420 625.667 412 633.667 400 635C388 633.667 380 625.667 376 611Z" fill="#7A2B1E" stroke="#161616" strokeWidth="5" strokeLinejoin="round"/>
<path d="M384 615C394.667 612.333 405.333 612.333 416 615L412 621C404 619 396 619 388 621L384 615Z" fill="white"/>
<path d="M336 587L320 497L352 541L366 477L384 537L400 467L416 537L434 477L448 541L480 497L464 587C448 555 420 541 400 541C380 541 352 555 336 587Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M352 533L366 489L380 533H352Z" fill="#FFE07A"/>
<path d="M420 533L434 489L448 533H420Z" fill="#FFD24D"/>
<path d="M64 1060L184 1036.67L256 1071.67L352 1025L424 1067L520 1029.67L604 1071.67L712 1041.33L748 1067" stroke="#1A130A" strokeWidth="8" strokeLinecap="round"/>
<path d="M256 1071.67L280 1118.33M424 1067L400 1120.67M604 1071.67L640 1125.33" stroke="#1A130A" strokeWidth="6" strokeLinecap="round"/>
    </svg>
  );
}

// Stage 5 — Legendary
function Stage4Character() {
  return (
    <svg viewBox="0 0 800 1100" className="w-full h-full" style={{ overflow: "visible" }}>
      <defs>
<filter id="filter0_f_36_236" x="210" y="978" width="380" height="104" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="10" result="effect1_foregroundBlur_36_236"/>
</filter>
<filter id="filter1_f_36_236" x="-110" y="-190" width="1020" height="1440" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="65" result="effect1_foregroundBlur_36_236"/>
</filter>
<filter id="filter2_f_36_236" x="180" y="90" width="440" height="940" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
<feFlood floodOpacity="0" result="BackgroundImageFix"/>
<feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/>
<feGaussianBlur stdDeviation="30" result="effect1_foregroundBlur_36_236"/>
</filter>
<clipPath id="clip1_36_236">
<rect width="34" height="25.5" fill="white" transform="translate(320 880)"/>
</clipPath>
<clipPath id="clip2_36_236">
<rect width="28" height="21" fill="white" transform="translate(380 560)"/>
</clipPath>
<clipPath id="clip3_36_236">
<rect width="30" height="22.5" fill="white" transform="translate(470 720)"/>
</clipPath>
<clipPath id="clip4_36_236">
<rect width="520" height="660" fill="white" transform="translate(140 365)"/>
</clipPath>
      </defs>
      <g filter="url(#filter0_f_36_236)">
<ellipse cx="400" cy="1030" rx="170" ry="32" fill="black" fillOpacity="0.55"/>
</g>
<g filter="url(#filter1_f_36_236)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="530" rx="380" ry="590" fill="#CCDB33" fillOpacity="0.55"/>
</g>
<g filter="url(#filter2_f_36_236)" style={{ mixBlendMode: "screen" }}>
<ellipse cx="400" cy="560" rx="160" ry="410" fill="#F7FFCC" fillOpacity="0.9"/>
</g>
<path d="M184.8 824L196.8 807.2L216 804.8L225.6 819.2L213.6 833.6L192 831.2L184.8 824Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<path d="M594.2 801L604.7 786.3L621.5 784.2L629.9 796.8L619.4 809.4L600.5 807.3L594.2 801Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<path d="M253.2 676L261.2 664.8L274 663.2L280.4 672.8L272.4 682.4L258 680.8L253.2 676Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<path d="M563.6 658L572.6 645.4L587 643.6L594.2 654.4L585.2 665.2L569 663.4L563.6 658Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<g clipPath="url(#clip1_36_236)">
<path d="M323.4 897L331.9 885.1L345.5 883.4L352.3 893.6L343.8 903.8L328.5 902.1L323.4 897Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
</g>
<path d="M134 950L144 936L160 934L168 946L158 958L140 956L134 950Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<path d="M623.2 936L631.2 924.8L644 923.2L650.4 932.8L642.4 942.4L628 940.8L623.2 936Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
<g clipPath="url(#clip2_36_236)">
<path d="M382.8 574L389.8 564.2L401 562.8L406.6 571.2L399.6 579.6L387 578.2L382.8 574Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip3_36_236)">
<path d="M473 735L480.5 724.5L492.5 723L498.5 732L491 741L477.5 739.5L473 735Z" fill="#5F5A4E" stroke="#2C2A24" strokeWidth="3" strokeLinejoin="round"/>
</g>
<path d="M400 1040.62C191.467 963.077 118.933 730.461 182.4 526.923C150.667 633.538 96.2667 604.461 109.867 497.846C137.067 391.231 223.2 371.846 245.867 274.923C218.667 381.538 295.733 405.769 313.867 299.154C336.533 178 282.133 110.154 400 -112.769C517.867 110.154 463.467 178 486.133 299.154C504.267 405.769 581.333 381.538 554.133 274.923C576.8 371.846 662.933 391.231 690.133 497.846C703.733 604.461 649.333 633.538 617.6 526.923C681.067 730.461 608.533 963.077 400 1040.62Z" fill="#CBE23F" stroke="#93B31C" strokeWidth="4" strokeLinejoin="round"/>
<path d="M400 938.846C277.6 885.539 236.8 735.308 277.6 599.615C254.933 672.308 218.667 652.923 227.733 580.231C245.867 507.538 304.8 493 322.933 425.154C304.8 507.538 359.2 517.231 372.8 444.538C390.933 362.154 354.667 318.538 400 163.462C445.333 318.538 409.067 362.154 427.2 444.538C440.8 517.231 495.2 507.538 477.067 425.154C495.2 493 554.133 507.538 572.267 580.231C581.333 652.923 545.067 672.308 522.4 599.615C563.2 735.308 522.4 885.539 400 938.846Z" fill="#F4FBB8"/>
<g style={{ mixBlendMode: "screen" }} opacity="0.9">
<path d="M400 1087C586.856 1087 738.333 1052.53 738.333 1010C738.333 967.474 586.856 933 400 933C213.144 933 61.6667 967.474 61.6667 1010C61.6667 1052.53 213.144 1087 400 1087Z" stroke="#E4F59A" strokeWidth="10"/>
<path d="M400 1067.2C548.196 1067.2 668.333 1041.59 668.333 1010C668.333 978.409 548.196 952.8 400 952.8C251.804 952.8 131.667 978.409 131.667 1010C131.667 1041.59 251.804 1067.2 400 1067.2Z" stroke="#C6E24D" strokeWidth="6"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M90 179.375L120 291.875L90 310.625L135 470L105 488.75L142.5 610.625" stroke="#F4FBB8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M90 179.375L120 291.875L90 310.625L135 470L105 488.75L142.5 610.625" stroke="#B6D42E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M710 169.583L672.5 303.75L710 322.917L665 495.417L702.5 514.583L657.5 610.417" stroke="#F4FBB8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M710 169.583L672.5 303.75L710 322.917L665 495.417L702.5 514.583L657.5 610.417" stroke="#B6D42E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M151 98.75L173 173.75L156.5 186.25L184 280" stroke="#F4FBB8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M151 98.75L173 173.75L156.5 186.25L184 280" stroke="#B6D42E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M649 88.75L627 163.75L649 176.25L621.5 270" stroke="#F4FBB8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M649 88.75L627 163.75L649 176.25L621.5 270" stroke="#B6D42E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g style={{ mixBlendMode: "screen" }}>
<path d="M390 55.8334L372 120L396 131.667L378 213.333" stroke="#F4FBB8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M390 55.8334L372 120L396 131.667L378 213.333" stroke="#B6D42E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
</g>
<g clipPath="url(#clip4_36_236)">
<path d="M322 515L290 389L346 461L348 379L386 451L400 371L414 451L452 379L454 461L510 389L478 515C456 481 422 467 400 467C378 467 344 481 322 515Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M370 519H430L502 581H298L370 519Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M290 629C316.51 629 338 609.301 338 585C338 560.699 316.51 541 290 541C263.49 541 242 560.699 242 585C242 609.301 263.49 629 290 629Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M510 629C536.51 629 558 609.301 558 585C558 560.699 536.51 541 510 541C483.49 541 462 560.699 462 585C462 609.301 483.49 629 510 629Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M296 571C252 585 226 631 228 685C244 701 272 703 290 691C294 651 300 611 326 591L296 571Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M504 571C548 585 574 631 572 685C556 701 528 703 510 691C506 651 500 611 474 591L504 571Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M316 581C308 619 316 657 342 673H458C484 657 492 619 484 581C458 565 342 565 316 581Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 569V673H458C484 657 492 619 484 581C460 567 430 566 400 569Z" fill="#E7B183"/>
<path d="M346 671L356 767H444L454 671H346Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 671V767H444L454 671H400Z" fill="#E7B183"/>
<path d="M386 789C352 833 318 865 298 907L280 997H340L356 905C366 865 378 829 392 807L386 789Z" fill="#2C4E90" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M414 789C448 833 482 865 502 907L520 997H460L444 905C434 865 422 829 408 807L414 789Z" fill="#274786" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M274 991H342V1011C342 1019 336 1023 328 1023H288C280 1023 274 1017 274 1011V991Z" fill="#E8721C" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M526 991H458V1011C458 1019 464 1023 472 1023H512C520 1023 526 1017 526 1011V991Z" fill="#D9670F" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M338 763H462L456 807H344L338 763Z" fill="#C0392B" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M386 765H414L410 809H390L386 765Z" fill="#A62D22" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M228 681C242 715 290 729 336 713L330 673C290 689 256 683 254 667L228 681Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M572 681C558 715 510 729 464 713L470 673C510 689 544 683 546 667L572 681Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M346 731C362.569 731 376 718.464 376 703C376 687.536 362.569 675 346 675C329.431 675 316 687.536 316 703C316 718.464 329.431 731 346 731Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M454 731C470.569 731 484 718.464 484 703C484 687.536 470.569 675 454 675C437.431 675 424 687.536 424 703C424 718.464 437.431 731 454 731Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M400 423C362 423 350 457 350 483C350 517 372 541 400 541C428 541 450 517 450 483C450 457 438 423 400 423Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M352 500C358.075 500 363 493.284 363 485C363 476.716 358.075 470 352 470C345.925 470 341 476.716 341 485C341 493.284 345.925 500 352 500Z" fill="#F4C398" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M448 500C454.075 500 459 493.284 459 485C459 476.716 454.075 470 448 470C441.925 470 437 476.716 437 485C437 493.284 441.925 500 448 500Z" fill="#E7B183" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<g opacity="0.85">
<path d="M400 579C395 617 395 655 400 671" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M330 597C356.667 622.333 379.333 633 398 629" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M470 597C443.333 622.333 420.667 633 402 629" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M400 673V765" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M368 697H432" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M366 723H434" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M366 747H434" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M354 685C359.333 711.667 366.667 737 376 761" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M446 685C440.667 711.667 433.333 737 424 761" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M252 617C265.333 630.333 278.667 636.333 292 635" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
<path d="M548 617C534.667 630.333 521.333 636.333 508 635" stroke="#C9895A" strokeWidth="4" strokeLinecap="round"/>
</g>
<g opacity="0.95">
<path d="M244 687L290 713L244 687Z" fill="black"/>
<path d="M244 687L290 713" stroke="#EDE3CF" strokeWidth="6" strokeLinecap="round"/>
<path d="M252 671L310 699L252 671Z" fill="black"/>
<path d="M252 671L310 699" stroke="#EDE3CF" strokeWidth="6" strokeLinecap="round"/>
<path d="M556 687L510 713L556 687Z" fill="black"/>
<path d="M556 687L510 713" stroke="#EDE3CF" strokeWidth="6" strokeLinecap="round"/>
<path d="M548 671L490 699L548 671Z" fill="black"/>
<path d="M548 671L490 699" stroke="#EDE3CF" strokeWidth="6" strokeLinecap="round"/>
</g>
<path d="M332 695H360H332ZM332 707H360H332Z" fill="black"/>
<path d="M332 695H360M332 707H360" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M440 695H468H440ZM440 707H468H440Z" fill="black"/>
<path d="M440 695H468M440 707H468" stroke="#C98F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M346 461L392 477L390 487L348 473L346 461Z" fill="#161616"/>
<path d="M454 461L408 477L410 487L452 473L454 461Z" fill="#161616"/>
<path d="M352 493C366.667 486.333 381.333 487.667 396 497C385.333 502.333 370.667 501 352 493Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M448 493C433.333 486.333 418.667 487.667 404 497C414.667 502.333 429.333 501 448 493Z" fill="white" stroke="#161616" strokeWidth="4" strokeLinejoin="round"/>
<path d="M377 501.5C380.59 501.5 383.5 498.59 383.5 495C383.5 491.41 380.59 488.5 377 488.5C373.41 488.5 370.5 491.41 370.5 495C370.5 498.59 373.41 501.5 377 501.5Z" fill="#20344F"/>
<path d="M423 501.5C426.59 501.5 429.5 498.59 429.5 495C429.5 491.41 426.59 488.5 423 488.5C419.41 488.5 416.5 491.41 416.5 495C416.5 498.59 419.41 501.5 423 501.5Z" fill="#20344F"/>
<path d="M374.5 494.7C375.715 494.7 376.7 493.715 376.7 492.5C376.7 491.285 375.715 490.3 374.5 490.3C373.285 490.3 372.3 491.285 372.3 492.5C372.3 493.715 373.285 494.7 374.5 494.7Z" fill="white"/>
<path d="M420.5 494.7C421.715 494.7 422.7 493.715 422.7 492.5C422.7 491.285 421.715 490.3 420.5 490.3C419.285 490.3 418.3 491.285 418.3 492.5C418.3 493.715 419.285 494.7 420.5 494.7Z" fill="white"/>
<path d="M404 505L399 519" stroke="#CF8F5F" strokeWidth="3" strokeLinecap="round"/>
<path d="M368 525C389.333 519.667 410.667 519.667 432 525C426.667 537 416 543.667 400 545C384 543.667 373.333 537 368 525Z" fill="#7A2B1E" stroke="#161616" strokeWidth="5" strokeLinejoin="round"/>
<path d="M376 527C392 524.333 408 524.333 424 527L420 534C406.667 531.333 393.333 531.333 380 534L376 527Z" fill="white"/>
<path d="M322 515L304 433L338 475L352 421L372 471L388 411L402 469L418 411L434 471L452 421L466 475L496 433L478 515C460 483 428 469 400 469C372 469 340 483 322 515Z" fill="#F5C022" stroke="#161616" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
<path d="M338 469L352 427L366 469H338Z" fill="#FFE07A"/>
<path d="M434 469L448 427L462 469H434Z" fill="#FFD24D"/>
</g>
<path d="M54.6667 1060L178 1035L252 1077.5L350.667 1020L424.667 1067.5L523.333 1025L609.667 1075L720.667 1040L757.667 1067.5" stroke="#0D1626" strokeWidth="8" strokeLinecap="round"/>
<path d="M252 1077.5L276.667 1125M424.667 1067.5L400 1127.5M609.667 1075L646.667 1130" stroke="#0D1626" strokeWidth="6" strokeLinecap="round"/>
    </svg>
  );
}

const STAGE_COMPONENTS = [Stage0Character, Stage1Character, Stage2Character, Stage3Character, Stage4Character];

function GrowingCharacter({ level }: { level: number }) {
  const Stage = STAGE_COMPONENTS[Math.max(0, Math.min(STAGE_COMPONENTS.length - 1, level))];
  return <Stage />;
}



// ─── Main App ─────────────────────────────────────────────────────────────────

interface AppState {
  entries: JournalEntry[];
  // Optional for backward compat with state saved before "Doel van
  // vandaag" existed. dailyGoalsDate is the day dailyGoals was last set
  // for — a different (or missing) date means the list is stale and gets
  // cleared on load. dailyGoalXp is cumulative and never reset.
  dailyGoals?: DailyGoal[];
  dailyGoalsDate?: string;
  dailyGoalXp?: number;
  // Groot doel ("waar doe ik het voor") en het antwoord op de dagvraag.
  northStar?: string;
  dailyFocus?: DailyFocus;
}

interface XpToast {
  id: string;
  xp: number;
  leveledUp: boolean;
  newLevel: number;
}

export default function App() {
  const [isAuthed, setIsAuthed] = useState(isLoggedIn);
  const [stateLoaded, setStateLoaded] = useState(false);
  const recordIdRef = useRef<string | null>(null);
  const skipNextSaveRef = useRef(false);
  // Tracks the title/content/mood of today's entry as last persisted, so the
  // auto-save effect below can tell a real edit apart from the one-time
  // hydration that populates title/content/mood from a loaded entry.
  const lastSavedRef = useRef<{ title: string; content: string; mood: Mood }>({ title: "", content: "", mood: "😊" });

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>([]);
  const [northStar, setNorthStar] = useState("");
  const [dailyFocus, setDailyFocus] = useState<DailyFocus | null>(null);
  const [dailyGoalXp, setDailyGoalXp] = useState(0);
  const [view, setView] = useState<View>("write");
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [itemsLoaded, setItemsLoaded] = useState(false);
  const [xpToastQueue, setXpToastQueue] = useState<XpToast[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  const todayStr = getTodayStr();
  const todayEntry = entries.find((e) => e.date === todayStr);
  const [title, setTitle] = useState(todayEntry?.title ?? "");
  const [content, setContent] = useState(todayEntry?.content ?? "");
  const [mood, setMood] = useState<Mood>(todayEntry?.mood ?? "😊");
  const [saved, setSaved] = useState(false);
  const [prompt] = useState(PROMPTS[Math.floor(Math.random() * PROMPTS.length)]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return onAuthChange((loggedIn) => {
      setIsAuthed(loggedIn);
      if (!loggedIn) {
        setStateLoaded(false);
        setEntries([]);
        setDailyGoals([]);
        setDailyGoalXp(0);
        recordIdRef.current = null;
        setItemsLoaded(false);
        setCategories([]);
        setItems([]);
      }
    });
  }, []);

  useEffect(() => {
    if (!isAuthed || stateLoaded) return;
    let cancelled = false;
    loadState<AppState>({ entries: SAMPLE_ENTRIES })
      .then(({ recordId, data }) => {
        if (cancelled) return;
        recordIdRef.current = recordId;
        skipNextSaveRef.current = true;
        setEntries(data.entries);
        setDailyGoals(data.dailyGoalsDate === todayStr ? (data.dailyGoals ?? []) : []);
        setDailyGoalXp(data.dailyGoalXp ?? 0);
        setNorthStar(data.northStar ?? "");
        setDailyFocus(data.dailyFocus ?? null);
        setStateLoaded(true);
      })
      .catch((err) => {
        console.error("Sync: failed to load app state, continuing offline", err);
        if (cancelled) return;
        setEntries(SAMPLE_ENTRIES);
        setDailyGoals([]);
        setDailyGoalXp(0);
        setStateLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthed, stateLoaded]);

  useEffect(() => {
    if (!isAuthed || itemsLoaded) return;
    let cancelled = false;
    Promise.all([ensureDefaultCategories(), listItems()])
      .then(([cats, its]) => {
        if (cancelled) return;
        setCategories(cats);
        setItems(its);
        setItemsLoaded(true);
      })
      .catch((err) => {
        console.error("Sync: failed to load categories/items, continuing offline", err);
        if (cancelled) return;
        setItemsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthed, itemsLoaded]);

  useEffect(() => {
    if (!stateLoaded) return;
    const loadedToday = entries.find((e) => e.date === todayStr);
    if (loadedToday) {
      setTitle(loadedToday.title);
      setContent(loadedToday.content);
      setMood(loadedToday.mood);
      lastSavedRef.current = { title: loadedToday.title, content: loadedToday.content, mood: loadedToday.mood };
    }
  }, [stateLoaded]);

  // Auto-save: once the user pauses typing/switching mood for a beat, save
  // today's entry automatically — no need to remember to click Save. Skips
  // when nothing has actually changed since the last save (which is also
  // what keeps this from firing right after the hydration effect above
  // populates title/content/mood from a freshly loaded entry).
  useEffect(() => {
    if (!stateLoaded) return;
    const last = lastSavedRef.current;
    if (title === last.title && content === last.content && mood === last.mood) return;
    const timer = setTimeout(() => {
      saveEntry();
    }, 1000);
    return () => clearTimeout(timer);
  }, [title, content, mood, stateLoaded]);

  useEffect(() => {
    if (!stateLoaded || !recordIdRef.current) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveState(recordIdRef.current, {
      entries,
      dailyGoals,
      dailyGoalsDate: todayStr,
      dailyGoalXp,
      northStar: northStar || undefined,
      dailyFocus: dailyFocus ?? undefined,
    });
  }, [entries, dailyGoals, dailyGoalXp, northStar, dailyFocus, stateLoaded]);

  useEffect(() => {
    if (xpToastQueue.length === 0) return;
    const timer = setTimeout(() => setXpToastQueue((q) => q.slice(1)), 3200);
    return () => clearTimeout(timer);
  }, [xpToastQueue]);

  useEffect(() => {
    if (!syncError) return;
    const timer = setTimeout(() => setSyncError(null), 5000);
    return () => clearTimeout(timer);
  }, [syncError]);

  const wordCount = countWords(content);
  const hasUnsavedChanges =
    title !== lastSavedRef.current.title ||
    content !== lastSavedRef.current.content ||
    mood !== lastSavedRef.current.mood;

  const streak = (() => {
    let s = 0;
    const d = new Date();
    for (let i = 0; i < 60; i++) {
      const ds = localDateStr(d);
      if (entries.some((e) => e.date === ds)) { s++; d.setDate(d.getDate() - 1); }
      else break;
    }
    return s;
  })();

  const totalWords = entries.reduce((a, e) => a + e.wordCount, 0);

  const totalXp = items.reduce((sum, i) => sum + (i.total_xp_earned || 0), 0) + dailyGoalXp;
  const xpByCategory = items.reduce((acc, i) => {
    acc[i.category] = (acc[i.category] ?? 0) + (i.total_xp_earned || 0);
    return acc;
  }, {} as Record<string, number>);
  const { level, xpIntoLevel, xpForNext } = levelFromXp(totalXp);
  const stage = stageFromLevel(level);

  async function handleAddCategory(name: string, icon: string) {
    const category = await createCategory(name, icon);
    setCategories((prev) => [...prev, category].sort((a, b) => a.name.localeCompare(b.name)));
  }

  async function handleAddItem(input: {
    category: string;
    text: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable?: boolean;
    linked_trophy?: string;
    step_order?: number;
    track_label?: string;
  }) {
    const item = await createItem(input);
    setItems((prev) => [item, ...prev]);
  }

  async function handleToggleItem(item: Item) {
    const nowCompleted = !isDoneToday(item);
    try {
      const updated = await setItemCompleted(item.id, nowCompleted);
      const xpDelta = updated.total_xp_earned - item.total_xp_earned;
      if (nowCompleted && xpDelta > 0) {
        const prevLevel = levelFromXp(totalXp).level;
        const newLevel = levelFromXp(totalXp + xpDelta).level;
        setXpToastQueue((q) => [
          ...q,
          { id: `${updated.id}-${updated.completed_at}`, xp: xpDelta, leveledUp: newLevel > prevLevel, newLevel },
        ]);
      }
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    } catch (err) {
      console.error("Sync: failed to update item", err);
      setSyncError(getErrorMessage(err));
    }
  }

  // Snelkoppeling: journey openen met ?namaz=nu vinkt het gebed af waarvan
  // de tijd nu is aangebroken (bijv. als bladwijzer op je beginscherm).
  const namazParamHandledRef = useRef(false);
  const [namazNotice, setNamazNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!itemsLoaded || namazParamHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("namaz");
    if (!wanted) return;
    namazParamHandledRef.current = true;
    params.delete("namaz");
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);

    const key = currentPrayer();
    const label = PRAYERS.find((p) => p.key === key)?.label;
    const item = key ? findPrayerItems(items)[key] : undefined;
    if (!key || !label) {
      setNamazNotice("Het is nog geen tijd voor sabah.");
    } else if (!item) {
      setNamazNotice(`Geen doel gevonden voor ${label}.`);
    } else if (isDoneToday(item)) {
      setNamazNotice(`${label} stond al afgevinkt.`);
    } else {
      void handleToggleItem(item);
      setNamazNotice(`${label} afgevinkt ✓`);
    }
    setTimeout(() => setNamazNotice(null), 3500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsLoaded]);

  async function handleLogCompletion(item: Item) {
    try {
      const updated = await setItemCompletionCount(item.id, item.completion_count + 1);
      const xpDelta = updated.total_xp_earned - item.total_xp_earned;
      if (xpDelta > 0) {
        const prevLevel = levelFromXp(totalXp).level;
        const newLevel = levelFromXp(totalXp + xpDelta).level;
        setXpToastQueue((q) => [
          ...q,
          { id: `${updated.id}-${updated.completion_count}`, xp: xpDelta, leveledUp: newLevel > prevLevel, newLevel },
        ]);
      }
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    } catch (err) {
      console.error("Sync: failed to log completion", err);
      setSyncError(getErrorMessage(err));
    }
  }

  async function handleUndoCompletion(item: Item) {
    if (item.completion_count <= 0) return;
    try {
      const updated = await setItemCompletionCount(item.id, item.completion_count - 1);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    } catch (err) {
      console.error("Sync: failed to undo completion", err);
      setSyncError(getErrorMessage(err));
    }
  }

  async function handleDeleteItem(id: string) {
    try {
      await deleteItemRecord(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      console.error("Sync: failed to delete item", err);
    }
  }

  async function handleUpdateCategory(id: string, patch: { name?: string; icon?: string }) {
    const updated = await updateCategory(id, patch);
    setCategories((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)).sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  async function handleDeleteCategory(id: string) {
    await deleteCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleUpdateItem(
    id: string,
    patch: Partial<{
      text: string;
      category: string;
      type: ItemType;
      difficulty: Difficulty;
      repeatable: boolean;
      linked_trophy: string;
      step_order: number;
      track_label: string;
    }>,
  ) {
    const updated = await updateItem(id, patch);
    setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  }

  function addDailyGoal(text: string) {
    const trimmed = text.trim();
    if (!trimmed || dailyGoals.length >= MAX_DAILY_GOALS) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    setDailyGoals([...dailyGoals, { id, text: trimmed, done: false }]);
  }

  function toggleDailyGoal(id: string) {
    const goal = dailyGoals.find((g) => g.id === id);
    if (!goal) return;
    const nowDone = !goal.done;
    setDailyGoals(dailyGoals.map((g) => (g.id === id ? { ...g, done: nowDone } : g)));
    setDailyGoalXp(Math.max(0, dailyGoalXp + (nowDone ? DAILY_GOAL_XP : -DAILY_GOAL_XP)));
    if (nowDone) {
      const prevLevel = levelFromXp(totalXp).level;
      const newLevel = levelFromXp(totalXp + DAILY_GOAL_XP).level;
      setXpToastQueue((q) => [
        ...q,
        { id: `daily-goal-${id}-${Date.now()}`, xp: DAILY_GOAL_XP, leveledUp: newLevel > prevLevel, newLevel },
      ]);
    }
  }

  function removeDailyGoal(id: string) {
    const goal = dailyGoals.find((g) => g.id === id);
    if (!goal) return;
    setDailyGoals(dailyGoals.filter((g) => g.id !== id));
    if (goal.done) {
      setDailyGoalXp(Math.max(0, dailyGoalXp - DAILY_GOAL_XP));
    }
  }

  const moodCounts = MOODS.map((m) => ({
    ...m,
    count: entries.filter((e) => e.mood === m.emoji).length,
  }));
  const topMood = moodCounts.reduce((a, b) => (b.count > a.count ? b : a));

  function saveEntry() {
    const entry: JournalEntry = {
      id: todayStr,
      date: todayStr,
      title: title || formatDate(todayStr),
      content,
      mood,
      wordCount,
    };
    setEntries((prev) => [entry, ...prev.filter((e) => e.date !== todayStr)]);
    lastSavedRef.current = { title, content, mood };
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const navItems: { key: View; label: string }[] = [
    { key: "write", label: "Write" },
    { key: "entries", label: "Entries" },
    { key: "stats", label: "Insights" },
    { key: "doelen", label: "Doelen" },
  ];

  if (!isAuthed) {
    return <LoginScreen onLogin={login} />;
  }

  if (!stateLoaded || !itemsLoaded) {
    return (
      <div className="h-full flex items-center justify-center" style={{ backgroundColor: "var(--background)" }}>
        <p className="font-display italic text-lg" style={{ color: "var(--muted-foreground)" }}>
          Loading your journal…
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col" style={{ backgroundColor: "var(--background)" }}>
      {/* Header */}
      <header
        className="paper-texture flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--card)" }}
      >
        <div className="flex items-center justify-center sm:justify-start gap-3">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="w-8 h-8" />
          <span className="font-display text-lg font-semibold" style={{ color: "var(--foreground)" }}>
            My Journal
          </span>
        </div>

        <nav className="flex items-center justify-center sm:justify-start flex-wrap gap-1">
          {navItems.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className="px-4 py-1.5 rounded-full text-sm font-medium transition-all"
              style={{
                backgroundColor: view === v.key ? "var(--primary)" : "transparent",
                color: view === v.key ? "var(--primary-foreground)" : "var(--muted-foreground)",
              }}
            >
              {v.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center justify-center sm:justify-end flex-wrap gap-2 sm:gap-3">
          <span
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold"
            style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
            title={`${xpIntoLevel}/${xpForNext} XP naar level ${level + 1}`}
          >
            ⚡ Lv {level}
          </span>
          <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            🔥 {streak} day{streak !== 1 ? "s" : ""}
          </span>
          <button
            onClick={() => setView("admin")}
            className="text-xs underline"
            style={{ color: "var(--muted-foreground)" }}
          >
            Admin
          </button>
          <button
            onClick={logout}
            className="text-xs underline"
            style={{ color: "var(--muted-foreground)" }}
          >
            Log out
          </button>
        </div>
      </header>

      {stateLoaded && (
        <FocusBar
          key={recordIdRef.current ?? "local"}
          northStar={northStar}
          setNorthStar={setNorthStar}
          focus={dailyFocus}
          setFocus={setDailyFocus}
          items={items}
        />
      )}
      <NamazStrip items={items} isDone={isDoneToday} onToggle={handleToggleItem} />
      {namazNotice && (
        <div
          className="px-4 py-2 text-sm text-center font-medium"
          style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
        >
          {namazNotice}
        </div>
      )}

      {/* Main */}
      <main className="flex-1 overflow-hidden overflow-y-auto relative">
        {view === "write" && (
          <WriteView
            date={todayStr}
            title={title}
            setTitle={setTitle}
            content={content}
            setContent={setContent}
            mood={mood}
            setMood={setMood}
            wordCount={wordCount}
            saved={saved}
            hasUnsavedChanges={hasUnsavedChanges}
            onSave={saveEntry}
            prompt={prompt}
            textareaRef={textareaRef}
            stage={stage}
            level={level}
            xpIntoLevel={xpIntoLevel}
            xpForNext={xpForNext}
            dailyGoals={dailyGoals}
            onAddDailyGoal={addDailyGoal}
            onToggleDailyGoal={toggleDailyGoal}
            onRemoveDailyGoal={removeDailyGoal}
          />
        )}
        {view === "entries" && (
          <EntriesView
            entries={entries}
            selectedEntry={selectedEntry}
            setSelectedEntry={setSelectedEntry}
            items={items}
          />
        )}
        {view === "stats" && (
          <StatsView
            entries={entries}
            streak={streak}
            totalWords={totalWords}
            moodCounts={moodCounts}
            topMood={topMood}
            stage={stage}
            level={level}
            totalXp={totalXp}
            xpIntoLevel={xpIntoLevel}
            xpForNext={xpForNext}
            xpByCategory={xpByCategory}
            categories={categories}
            items={items}
          />
        )}
        {view === "doelen" && (
          <DoelenView
            categories={categories}
            items={items}
            stage={stage}
            level={level}
            xpIntoLevel={xpIntoLevel}
            xpForNext={xpForNext}
            streak={streak}
            xpByCategory={xpByCategory}
            onToggleItem={handleToggleItem}
            onLogCompletion={handleLogCompletion}
            onUndoCompletion={handleUndoCompletion}
          />
        )}
        {view === "admin" && (
          <AdminView
            categories={categories}
            items={items}
            onAddCategory={handleAddCategory}
            onAddItem={handleAddItem}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onUpdateItem={handleUpdateItem}
            onDeleteItem={handleDeleteItem}
          />
        )}
      </main>

      {/* XP / level-up toast */}
      {xpToastQueue.length > 0 && (
        <div
          key={xpToastQueue[0].id}
          className="trophy-toast fixed top-6 left-1/2 z-50 flex items-center gap-3 rounded-2xl px-5 py-3 shadow-2xl"
          style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
        >
          <span className="text-2xl">⚡</span>
          <div>
            <p className="text-xs uppercase tracking-widest opacity-80">
              {xpToastQueue[0].leveledUp ? "Level up!" : "XP verdiend"}
            </p>
            <p className="font-display text-sm font-semibold">
              +{xpToastQueue[0].xp} XP{xpToastQueue[0].leveledUp ? ` · Level ${xpToastQueue[0].newLevel}` : ""}
            </p>
          </div>
        </div>
      )}

      {/* Sync error toast — surfaces failures (e.g. a failed toggle) that
          would otherwise only show up in the browser console. */}
      {syncError && (
        <div
          className="fixed bottom-6 left-1/2 z-50 flex items-center gap-3 rounded-2xl px-5 py-3 shadow-2xl cursor-pointer"
          style={{ backgroundColor: "#c84a4a", color: "#fff", transform: "translateX(-50%)" }}
          onClick={() => setSyncError(null)}
        >
          <span className="text-lg">⚠️</span>
          <p className="text-sm font-medium">{syncError}</p>
        </div>
      )}
    </div>
  );
}

// ─── Write View ───────────────────────────────────────────────────────────────

function WriteView({
  date, title, setTitle, content, setContent, mood, setMood,
  wordCount, saved, hasUnsavedChanges, onSave, prompt, textareaRef, stage, level, xpIntoLevel, xpForNext,
  dailyGoals, onAddDailyGoal, onToggleDailyGoal, onRemoveDailyGoal,
}: {
  date: string; title: string; setTitle: (v: string) => void;
  content: string; setContent: (v: string) => void;
  mood: Mood; setMood: (v: Mood) => void;
  wordCount: number; saved: boolean; hasUnsavedChanges: boolean; onSave: () => void;
  prompt: string; textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  stage: number; level: number; xpIntoLevel: number; xpForNext: number;
  dailyGoals: DailyGoal[];
  onAddDailyGoal: (text: string) => void;
  onToggleDailyGoal: (id: string) => void;
  onRemoveDailyGoal: (id: string) => void;
}) {
  const [newGoalText, setNewGoalText] = useState("");

  function submitNewGoal() {
    if (!newGoalText.trim()) return;
    onAddDailyGoal(newGoalText);
    setNewGoalText("");
  }

  return (
    <div className="h-full flex flex-col md:flex-row">
      {/* Left sidebar — shown after the writing area on mobile so typing is
          reachable without scrolling past it first. */}
      <aside
        className="order-2 md:order-1 w-full md:w-64 flex-shrink-0 border-t md:border-t-0 md:border-r flex flex-col gap-5 p-5 overflow-y-auto"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--card)" }}
      >
        <div>
          <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted-foreground)" }}>
            Today
          </p>
          <p className="font-display text-sm font-medium leading-snug" style={{ color: "var(--foreground)" }}>
            {formatDate(date)}
          </p>
        </div>

        {/* Growing character */}
        <div
          className="rounded-2xl p-4 flex flex-col items-center gap-3"
          style={{ backgroundColor: "var(--muted)", border: "1px solid var(--border)" }}
        >
          <div className="w-full" style={{ height: 110 }}>
            <GrowingCharacter level={stage} />
          </div>
          <div className="text-center">
            <p className="font-display text-xs font-semibold" style={{ color: "var(--primary)" }}>
              {STAGE_LABELS[stage]}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted-foreground)" }}>
              Level {level}
            </p>
          </div>
          {/* XP bar */}
          <div className="w-full">
            <div className="flex justify-between mb-1">
              <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>Level {level}</span>
              <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>Level {level + 1}</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--border)" }}>
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.min(100, (xpIntoLevel / xpForNext) * 100)}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <p className="text-xs mt-1 text-center" style={{ color: "var(--muted-foreground)" }}>
              {xpIntoLevel}/{xpForNext} XP
            </p>
          </div>
        </div>

        {/* Mood */}
        <div>
          <p className="text-xs uppercase tracking-widest mb-3" style={{ color: "var(--muted-foreground)" }}>
            How are you feeling?
          </p>
          <div className="grid grid-cols-3 gap-2">
            {MOODS.map((m) => (
              <button
                key={m.emoji}
                onClick={() => setMood(m.emoji)}
                title={m.label}
                className="flex flex-col items-center gap-0.5 p-2 rounded-xl text-xl transition-all"
                style={{
                  backgroundColor: mood === m.emoji ? "var(--secondary)" : "transparent",
                  border: `2px solid ${mood === m.emoji ? "var(--accent)" : "transparent"}`,
                }}
              >
                {m.emoji}
                <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "var(--muted-foreground)" }}>
            Prompt
          </p>
          <p className="font-display italic text-sm leading-relaxed" style={{ color: "var(--accent)" }}>
            "{prompt}"
          </p>
        </div>

        {/* Doel van vandaag — reset every day; only the earned XP persists. */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs uppercase tracking-widest" style={{ color: "var(--muted-foreground)" }}>
              Doel van vandaag
            </p>
            <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>
              {dailyGoals.length}/{MAX_DAILY_GOALS}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 mb-2">
            {dailyGoals.map((goal) => (
              <div
                key={goal.id}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5"
                style={{ backgroundColor: "var(--muted)" }}
              >
                <button
                  onClick={() => onToggleDailyGoal(goal.id)}
                  aria-label={goal.done ? "Markeer als niet voltooid" : "Markeer als voltooid"}
                  className="flex-shrink-0 w-4 h-4 rounded-full border flex items-center justify-center text-[10px] leading-none"
                  style={{
                    borderColor: goal.done ? "var(--accent)" : "var(--border)",
                    backgroundColor: goal.done ? "var(--accent)" : "transparent",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {goal.done ? "✓" : ""}
                </button>
                <span
                  className="flex-1 text-sm break-words"
                  style={{
                    color: goal.done ? "var(--muted-foreground)" : "var(--foreground)",
                    textDecoration: goal.done ? "line-through" : "none",
                  }}
                >
                  {goal.text}
                </span>
                <button
                  onClick={() => onRemoveDailyGoal(goal.id)}
                  aria-label="Verwijder doel"
                  className="flex-shrink-0 text-xs opacity-50"
                  style={{ color: "var(--muted-foreground)" }}
                >
                  ✕
                </button>
              </div>
            ))}
            {dailyGoals.length === 0 && (
              <p className="text-xs italic" style={{ color: "var(--muted-foreground)" }}>
                Nog geen doel gesteld voor vandaag.
              </p>
            )}
          </div>

          {dailyGoals.length < MAX_DAILY_GOALS && (
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newGoalText}
                onChange={(e) => setNewGoalText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submitNewGoal()}
                placeholder="Stel een doel…"
                className="flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-sm border"
                style={{
                  backgroundColor: "var(--background)",
                  borderColor: "var(--border)",
                  color: "var(--foreground)",
                  outline: "none",
                  fontFamily: "'Work Sans', sans-serif",
                }}
              />
              <button
                onClick={submitNewGoal}
                className="flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all"
                style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
              >
                +
              </button>
            </div>
          )}
        </div>

        <div className="mt-auto">
          <div className="rounded-xl p-3 text-center text-sm" style={{ backgroundColor: "var(--muted)" }}>
            <span style={{ color: "var(--muted-foreground)" }}>{wordCount} word{wordCount !== 1 ? "s" : ""}</span>
          </div>
        </div>
      </aside>

      {/* Writing area */}
      <div className="order-1 md:order-2 md:flex-1 flex flex-col md:overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 pb-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={formatDate(date)}
            className="w-full font-display text-2xl sm:text-3xl font-semibold bg-transparent border-none mb-6 placeholder:opacity-30"
            style={{ color: "var(--foreground)", outline: "none" }}
          />
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Start writing… there are no rules here."
            className="ruled-lines w-full h-full min-h-96 bg-transparent border-none resize-none text-base leading-5 placeholder:opacity-25"
            style={{ color: "var(--foreground)", fontFamily: "'Work Sans', sans-serif", outline: "none" }}
          />
        </div>
        <div
          className="flex items-center justify-between gap-3 px-4 sm:px-8 py-4 border-t"
          style={{ borderColor: "var(--border)" }}
        >
          <p className="text-xs transition-opacity" style={{ color: "var(--muted-foreground)" }}>
            {saved ? "✓ Saved" : hasUnsavedChanges ? "Saving…" : "Auto-saves as you type"}
          </p>
          <button
            onClick={onSave}
            className="flex-shrink-0 px-6 py-2 rounded-full text-sm font-semibold transition-all"
            style={{
              backgroundColor: saved ? "var(--secondary)" : "var(--primary)",
              color: saved ? "var(--secondary-foreground)" : "var(--primary-foreground)",
            }}
          >
            {saved ? "✓ Saved" : "Save entry"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Entries View ─────────────────────────────────────────────────────────────

function EntriesView({
  entries, selectedEntry, setSelectedEntry, items,
}: {
  entries: JournalEntry[];
  selectedEntry: JournalEntry | null;
  setSelectedEntry: (e: JournalEntry | null) => void;
  items: Item[];
}) {
  const active = selectedEntry ?? entries[0] ?? null;
  const { milestones, dailies } = active ? itemsAchievedOn(items, active.date) : { milestones: [], dailies: [] };

  return (
    <div className="h-full flex flex-col md:flex-row">
      <aside
        className="w-full md:w-72 flex-shrink-0 max-h-64 md:max-h-none border-b md:border-b-0 md:border-r overflow-y-auto"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--card)" }}
      >
        <div className="p-4 pb-2">
          <p className="text-xs uppercase tracking-widest" style={{ color: "var(--muted-foreground)" }}>
            {entries.length} {entries.length === 1 ? "entry" : "entries"}
          </p>
        </div>
        <div className="flex flex-col gap-1 p-2">
          {entries.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setSelectedEntry(entry)}
              className="entry-card text-left rounded-xl p-3 w-full"
              style={{
                backgroundColor: active?.id === entry.id ? "var(--secondary)" : "transparent",
                border: `1px solid ${active?.id === entry.id ? "var(--border)" : "transparent"}`,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs mb-0.5" style={{ color: "var(--muted-foreground)" }}>
                    {getDayOfWeek(entry.date)}, {formatDateShort(entry.date)}
                  </p>
                  <p className="font-display text-sm font-medium leading-snug truncate" style={{ color: "var(--foreground)" }}>
                    {entry.title}
                  </p>
                  <p className="text-xs mt-1 line-clamp-2 leading-relaxed" style={{ color: "var(--muted-foreground)" }}>
                    {entry.content}
                  </p>
                </div>
                <span className="text-lg flex-shrink-0">{entry.mood}</span>
              </div>
              <p className="text-xs mt-2" style={{ color: "var(--muted-foreground)" }}>{entry.wordCount} words</p>
            </button>
          ))}
        </div>
      </aside>

      <div className="flex-1 overflow-y-auto p-5 sm:p-10">
        {active ? (
          <>
            <div className="flex items-start justify-between gap-3 mb-8">
              <div>
                <p className="text-sm mb-1" style={{ color: "var(--muted-foreground)" }}>{formatDate(active.date)}</p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold" style={{ color: "var(--foreground)" }}>{active.title}</h1>
              </div>
              <span className="text-4xl flex-shrink-0">{active.mood}</span>
            </div>
            {(milestones.length > 0 || dailies.length > 0) && (
              <div className="flex flex-wrap gap-2 mb-8">
                {milestones.map((item) => (
                  <span
                    key={item.id}
                    className="text-xs font-semibold rounded-full px-3 py-1"
                    title={`${TYPE_META[item.type].label} behaald: ${item.text}`}
                    style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
                  >
                    {TYPE_META[item.type].icon} {item.text}
                  </span>
                ))}
                {dailies.length > 0 && (
                  <span
                    className="text-xs font-semibold rounded-full px-3 py-1"
                    title={dailies.map((i) => i.text).join(", ")}
                    style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
                  >
                    ✅ {dailies.length} dagelijks doel{dailies.length !== 1 ? "en" : ""} voltooid
                  </span>
                )}
              </div>
            )}
            <div
              className="text-base leading-8 whitespace-pre-wrap max-w-2xl"
              style={{ color: "var(--foreground)", fontFamily: "'Work Sans', sans-serif" }}
            >
              {active.content}
            </div>
            <p className="mt-8 text-xs" style={{ color: "var(--muted-foreground)" }}>{active.wordCount} words</p>
          </>
        ) : (
          <div className="h-full flex items-center justify-center">
            <p className="font-display italic text-lg" style={{ color: "var(--muted-foreground)" }}>No entries yet. Start writing today.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Stats View ───────────────────────────────────────────────────────────────

function StatsView({
  entries, streak, totalWords, moodCounts, topMood, stage, level, totalXp, xpIntoLevel, xpForNext, xpByCategory, categories, items,
}: {
  entries: JournalEntry[];
  streak: number;
  totalWords: number;
  moodCounts: { emoji: Mood; label: string; count: number }[];
  topMood: { emoji: Mood; label: string; count: number };
  stage: number;
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNext: number;
  xpByCategory: Record<string, number>;
  categories: Category[];
  items: Item[];
}) {
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    const ds = localDateStr(d);
    const { milestones, dailies } = itemsAchievedOn(items, ds);
    return { date: ds, entry: entries.find((e) => e.date === ds), day: d.toLocaleDateString("en-US", { weekday: "short" }), milestones, dailies };
  });

  const avgWords = entries.length ? Math.round(totalWords / entries.length) : 0;

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-6 sm:mb-8" style={{ color: "var(--foreground)" }}>Your Insights</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Character card */}
        <div
          className="paper-texture rounded-2xl p-6 flex flex-col items-center gap-3"
          style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}
        >
          <p className="text-xs uppercase tracking-widest self-start" style={{ color: "var(--muted-foreground)" }}>
            Your growth
          </p>
          <div style={{ width: 120, height: 140 }}>
            <GrowingCharacter level={stage} />
          </div>
          <div className="text-center">
            <p className="font-display text-base font-semibold" style={{ color: "var(--primary)" }}>
              {STAGE_LABELS[stage]}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>
              Level {level} · {streak} day streak
            </p>
          </div>
          <div className="w-full">
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--muted)" }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, (xpIntoLevel / xpForNext) * 100)}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
            <p className="text-xs mt-1 text-center" style={{ color: "var(--muted-foreground)" }}>
              {xpIntoLevel}/{xpForNext} XP naar level {level + 1}
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="lg:col-span-2 grid grid-cols-2 gap-4">
          {[
            { label: "Day streak", value: `${streak}`, sub: "days in a row" },
            { label: "Total entries", value: `${entries.length}`, sub: "journal entries" },
            { label: "Words written", value: totalWords.toLocaleString(), sub: "total words" },
            { label: "Avg. words", value: `${avgWords}`, sub: "per entry" },
          ].map((s) => (
            <div
              key={s.label}
              className="paper-texture rounded-2xl p-4 sm:p-5"
              style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}
            >
              <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted-foreground)" }}>{s.label}</p>
              <p className="font-display text-2xl sm:text-4xl font-semibold mb-0.5" style={{ color: "var(--primary)" }}>{s.value}</p>
              <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>{s.sub}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl p-4 sm:p-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
          <p className="text-xs uppercase tracking-widest mb-4" style={{ color: "var(--muted-foreground)" }}>Last 14 days</p>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {last14.map((day) => {
              const tooltipParts: string[] = [];
              if (day.entry) tooltipParts.push(day.entry.title);
              if (day.milestones.length > 0) {
                tooltipParts.push(day.milestones.map((m) => `${TYPE_META[m.type].icon} ${m.text}`).join(", "));
              }
              if (day.dailies.length > 0) {
                tooltipParts.push(`✅ ${day.dailies.map((d) => d.text).join(", ")}`);
              }
              return (
                <div key={day.date} className="flex flex-col items-center gap-1">
                  <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{day.day[0]}</span>
                  <div className="relative">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-base"
                      title={tooltipParts.length > 0 ? tooltipParts.join(" · ") : "No entry"}
                      style={{
                        backgroundColor: day.entry ? "var(--accent)" : "var(--muted)",
                        color: day.entry ? "var(--accent-foreground)" : "var(--muted-foreground)",
                      }}
                    >
                      {day.entry ? day.entry.mood : ""}
                    </div>
                    {day.milestones.length > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 text-xs leading-none">
                        {TYPE_META[day.milestones[0].type].icon}
                      </span>
                    )}
                    {day.dailies.length > 0 && (
                      <span
                        className="absolute -bottom-1 -right-1 w-2.5 h-2.5 rounded-full border"
                        style={{ backgroundColor: "var(--primary)", borderColor: "var(--card)" }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl p-4 sm:p-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
          <p className="text-xs uppercase tracking-widest mb-4" style={{ color: "var(--muted-foreground)" }}>Mood overview</p>
          {entries.length === 0 ? (
            <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>No entries yet.</p>
          ) : (
            <>
              <div className="flex flex-col gap-3 mb-4">
                {moodCounts.filter((m) => m.count > 0).sort((a, b) => b.count - a.count).map((m) => (
                  <div key={m.emoji} className="flex items-center gap-3">
                    <span className="text-xl w-7">{m.emoji}</span>
                    <div className="flex-1">
                      <div className="flex justify-between mb-1">
                        <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{m.label}</span>
                        <span className="text-xs font-medium" style={{ color: "var(--foreground)" }}>{m.count}×</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--muted)" }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(m.count / entries.length) * 100}%`, backgroundColor: "var(--accent)" }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-sm font-display italic" style={{ color: "var(--primary)" }}>
                You feel {topMood.label.toLowerCase()} most often {topMood.emoji}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="rounded-2xl p-4 sm:p-6 mt-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <p className="text-xs uppercase tracking-widest" style={{ color: "var(--muted-foreground)" }}>XP per categorie</p>
          <p className="text-xs font-medium" style={{ color: "var(--foreground)" }}>{totalXp.toLocaleString()} XP totaal</p>
        </div>
        {categories.length === 0 || totalXp === 0 ? (
          <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>
            Nog geen XP verdiend. Vink een doel of trofee af om te beginnen.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {categories
              .map((c) => ({ ...c, xp: xpByCategory[c.id] ?? 0 }))
              .filter((c) => c.xp > 0)
              .sort((a, b) => b.xp - a.xp)
              .map((c) => (
                <div key={c.id} className="flex items-center gap-3">
                  <span className="text-xl w-7">{c.icon || "⭐"}</span>
                  <div className="flex-1">
                    <div className="flex justify-between mb-1">
                      <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{c.name}</span>
                      <span className="text-xs font-medium" style={{ color: "var(--foreground)" }}>{c.xp} XP</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--muted)" }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(c.xp / totalXp) * 100}%`, backgroundColor: "var(--accent)" }}
                      />
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Admin View ───────────────────────────────────────────────────────────────

type ItemSortMode = "newest" | "oldest" | "az" | "za";

const ITEM_SORT_LABELS: Record<ItemSortMode, string> = {
  newest: "Nieuwste eerst",
  oldest: "Oudste eerst",
  az: "A-Z",
  za: "Z-A",
};

// Remembered across visits, like the collapsed-sections preference above —
// a per-device display preference, not something the server needs to know.
const ITEM_SORT_KEY = "journey.adminItemSortMode";

function loadItemSortMode(): ItemSortMode {
  const stored = localStorage.getItem(ITEM_SORT_KEY);
  return stored === "oldest" || stored === "az" || stored === "za" ? stored : "newest";
}

// `created` is a PocketBase autodate string — always the same fixed format,
// so plain string comparison sorts chronologically without parsing it as a
// Date (parsing a stored date value has bitten this app before — see
// pb_hooks/xp.pb.js — so string comparison is preferred wherever it works).
function sortItems(list: Item[], mode: ItemSortMode): Item[] {
  const sorted = [...list];
  switch (mode) {
    case "oldest":
      sorted.sort((a, b) => a.created.localeCompare(b.created));
      break;
    case "az":
      sorted.sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" }));
      break;
    case "za":
      sorted.sort((a, b) => b.text.localeCompare(a.text, undefined, { sensitivity: "base" }));
      break;
    case "newest":
    default:
      sorted.sort((a, b) => b.created.localeCompare(a.created));
      break;
  }
  return sorted;
}

function AdminView({
  categories, items, onAddCategory, onAddItem, onUpdateCategory, onDeleteCategory, onUpdateItem, onDeleteItem,
}: {
  categories: Category[];
  items: Item[];
  onAddCategory: (name: string, icon: string) => Promise<void>;
  onAddItem: (input: {
    category: string;
    text: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable?: boolean;
    linked_trophy?: string;
    step_order?: number;
    track_label?: string;
  }) => Promise<void>;
  onUpdateCategory: (id: string, patch: { name?: string; icon?: string }) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onUpdateItem: (id: string, patch: Partial<{
    text: string;
    category: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable: boolean;
    linked_trophy: string;
    step_order: number;
    track_label: string;
  }>) => Promise<void>;
  onDeleteItem: (id: string) => void;
}) {
  const [sortMode, setSortMode] = useState<ItemSortMode>(loadItemSortMode);

  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryIcon, setCategoryIcon] = useState("⭐");
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const [newText, setNewText] = useState("");
  const [newType, setNewType] = useState<ItemType>("dagelijks");
  const [newDifficulty, setNewDifficulty] = useState<Difficulty>("makkelijk");
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id ?? "");
  const [newRepeatable, setNewRepeatable] = useState(false);
  const [newLinkedTrophy, setNewLinkedTrophy] = useState("");
  const [newStepOrder, setNewStepOrder] = useState(1);
  const [newTrackLabel, setNewTrackLabel] = useState("");
  const [itemSaving, setItemSaving] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);

  function handleSortChange(mode: ItemSortMode) {
    setSortMode(mode);
    try {
      localStorage.setItem(ITEM_SORT_KEY, mode);
    } catch {
      // ignore — sort choice just won't persist this session
    }
  }

  async function handleAddCategory() {
    if (!categoryName.trim()) return;
    setCategoryError(null);
    try {
      await onAddCategory(categoryName.trim(), categoryIcon.trim() || "⭐");
      setCategoryName("");
      setCategoryIcon("⭐");
      setShowCategoryForm(false);
    } catch (err) {
      console.error("Failed to add category", err);
      setCategoryError(getErrorMessage(err));
    }
  }

  const activeCategoryId = newCategoryId || categories[0]?.id || "";
  // A trede (einddoel) can optionally be pinned to a spot on an existing
  // trofee's backbone — only trofeeën in the same category are offered,
  // since a backbone doesn't cross categories.
  const trophyOptions = items.filter((i) => i.type === "trofee" && i.category === activeCategoryId);

  async function handleAddItem() {
    if (!newText.trim() || !activeCategoryId) return;
    setItemSaving(true);
    setItemError(null);
    try {
      await onAddItem({
        category: activeCategoryId,
        text: newText.trim(),
        type: newType,
        difficulty: newDifficulty,
        repeatable: newType === "dagelijks" ? false : newRepeatable,
        linked_trophy: newType === "einddoel" ? newLinkedTrophy : undefined,
        step_order: newType === "einddoel" && newLinkedTrophy ? newStepOrder : undefined,
        track_label: newType === "trofee" ? newTrackLabel.trim() : undefined,
      });
      setNewText("");
      setNewRepeatable(false);
      setNewLinkedTrophy("");
      setNewStepOrder(1);
      setNewTrackLabel("");
    } catch (err) {
      console.error("Failed to add item", err);
      setItemError(getErrorMessage(err));
    } finally {
      setItemSaving(false);
    }
  }

  const itemTypes: ItemType[] = ["dagelijks", "einddoel", "trofee"];
  const difficulties: Difficulty[] = ["makkelijk", "gemiddeld", "moeilijk"];
  const fieldStyle = {
    backgroundColor: "var(--background)",
    borderColor: "var(--border)",
    color: "var(--foreground)",
    outline: "none",
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-2" style={{ color: "var(--foreground)" }}>Admin</h1>
      <p className="text-sm mb-8" style={{ color: "var(--muted-foreground)" }}>
        Beheer categorieën, doelen en trofeeën — inclusief backbones (welke tredes naar welke trofee leiden). Fix een typo, verkeerd icoon of categorie. Heeft geen invloed op al verdiende XP.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl p-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
          <p className="text-xs uppercase tracking-widest mb-4" style={{ color: "var(--muted-foreground)" }}>Categorieën</p>

          {showCategoryForm ? (
            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={categoryIcon}
                onChange={(e) => setCategoryIcon(e.target.value)}
                placeholder="🏷️"
                className="w-14 rounded-xl px-2 py-2 text-sm border text-center"
                style={fieldStyle}
              />
              <input
                type="text"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
                placeholder="Naam van de categorie…"
                className="flex-1 rounded-xl px-4 py-2 text-sm border"
                style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
              />
              <button
                onClick={handleAddCategory}
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap"
                style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
              >
                Toevoegen
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowCategoryForm(true)}
              className="mb-4 px-3 py-1.5 rounded-full text-xs font-medium transition-all border"
              style={{ borderColor: "var(--border)", color: "var(--muted-foreground)" }}
            >
              + Categorie
            </button>
          )}
          {categoryError && (
            <p className="text-xs mb-3" style={{ color: "#c84a4a" }}>{categoryError}</p>
          )}

          <div className="flex flex-col gap-3">
            {categories.map((c) => (
              <AdminCategoryRow key={c.id} category={c} onUpdate={onUpdateCategory} onDelete={onDeleteCategory} />
            ))}
            {categories.length === 0 && (
              <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>
                Nog geen categorieën.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl p-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <p className="text-xs uppercase tracking-widest" style={{ color: "var(--muted-foreground)" }}>Doelen &amp; trofeeën</p>
            <label className="flex items-center gap-1.5 text-xs" style={{ color: "var(--muted-foreground)" }}>
              Sorteren:
              <select
                value={sortMode}
                onChange={(e) => handleSortChange(e.target.value as ItemSortMode)}
                className="rounded-lg px-2 py-1 text-xs border"
                style={fieldStyle}
              >
                {(Object.keys(ITEM_SORT_LABELS) as ItemSortMode[]).map((mode) => (
                  <option key={mode} value={mode}>{ITEM_SORT_LABELS[mode]}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Add item */}
          <div className="rounded-xl p-3 mb-5" style={{ backgroundColor: "var(--muted)" }}>
            <div className="flex flex-wrap gap-2 mb-2">
              {itemTypes.map((t) => (
                <button
                  key={t}
                  onClick={() => setNewType(t)}
                  className="px-3 py-1 rounded-full text-xs font-medium transition-all"
                  style={{
                    backgroundColor: newType === t ? "var(--primary)" : "var(--card)",
                    color: newType === t ? "var(--primary-foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {TYPE_META[t].icon} {TYPE_META[t].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 mb-2">
              {difficulties.map((d) => (
                <button
                  key={d}
                  onClick={() => setNewDifficulty(d)}
                  className="px-3 py-1 rounded-full text-xs font-medium transition-all"
                  style={{
                    backgroundColor: newDifficulty === d ? "var(--primary)" : "var(--card)",
                    color: newDifficulty === d ? "var(--primary-foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {DIFFICULTY_META[d].icon} {DIFFICULTY_META[d].label}
                </button>
              ))}
            </div>

            {newType !== "dagelijks" && (
              <label className="flex items-center gap-2 mb-2 text-xs" style={{ color: "var(--muted-foreground)" }}>
                <input
                  type="checkbox"
                  checked={newRepeatable}
                  onChange={(e) => setNewRepeatable(e.target.checked)}
                />
                Herhaalbaar — kan je vaker afvinken, elke keer opnieuw XP
              </label>
            )}

            <div className="flex flex-wrap gap-2 mb-2">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setNewCategoryId(c.id)}
                  className="px-3 py-1 rounded-full text-xs font-medium transition-all"
                  style={{
                    backgroundColor: activeCategoryId === c.id ? "var(--primary)" : "var(--card)",
                    color: activeCategoryId === c.id ? "var(--primary-foreground)" : "var(--muted-foreground)",
                  }}
                >
                  {c.icon || "⭐"} {c.name}
                </button>
              ))}
            </div>

            {newType === "einddoel" && (
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <label className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                  Onderdeel van backbone:
                </label>
                <select
                  value={newLinkedTrophy}
                  onChange={(e) => setNewLinkedTrophy(e.target.value)}
                  className="rounded-lg px-2 py-1.5 text-xs border"
                  style={fieldStyle}
                >
                  <option value="">— los (geen vaste volgorde) —</option>
                  {trophyOptions.map((tr) => (
                    <option key={tr.id} value={tr.id}>{tr.text}</option>
                  ))}
                </select>
                {newLinkedTrophy && (
                  <>
                    <label className="text-xs" style={{ color: "var(--muted-foreground)" }}>Volgorde:</label>
                    <input
                      type="number"
                      min={1}
                      value={newStepOrder}
                      onChange={(e) => setNewStepOrder(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 rounded-lg px-2 py-1.5 text-xs border"
                      style={fieldStyle}
                    />
                  </>
                )}
              </div>
            )}

            {newType === "trofee" && (
              <div className="flex items-center gap-2 mb-2">
                <label className="text-xs whitespace-nowrap" style={{ color: "var(--muted-foreground)" }}>
                  Rijlabel (optioneel):
                </label>
                <input
                  type="text"
                  value={newTrackLabel}
                  onChange={(e) => setNewTrackLabel(e.target.value)}
                  placeholder="bv. Nederlands"
                  className="flex-1 min-w-[100px] rounded-lg px-2.5 py-1.5 text-xs border"
                  style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
                />
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddItem()}
                placeholder="Waar werk je aan…"
                className="flex-1 rounded-xl px-4 py-2.5 text-sm border"
                style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
              />
              <button
                onClick={handleAddItem}
                disabled={itemSaving || !activeCategoryId}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-all whitespace-nowrap"
                style={{
                  backgroundColor: "var(--primary)",
                  color: "var(--primary-foreground)",
                  opacity: itemSaving || !activeCategoryId ? 0.6 : 1,
                }}
              >
                +{previewXp(newType, newDifficulty)} XP
              </button>
            </div>
            {itemError && (
              <p className="text-xs mt-2" style={{ color: "#c84a4a" }}>{itemError}</p>
            )}
          </div>

          <div className="flex flex-col gap-5">
            {itemTypes.map((t) => {
              const groupItems = sortItems(items.filter((i) => i.type === t), sortMode);
              if (groupItems.length === 0) return null;
              return (
                <div key={t}>
                  <p
                    className="text-xs uppercase tracking-widest mb-3 flex items-center gap-2"
                    style={{ color: "var(--muted-foreground)" }}
                  >
                    <span>{TYPE_META[t].icon}</span> {TYPE_META[t].label}s
                    <span className="opacity-60">({groupItems.length})</span>
                  </p>
                  <div className="flex flex-col gap-3">
                    {groupItems.map((item) => (
                      <AdminItemRow key={item.id} item={item} items={items} categories={categories} onUpdate={onUpdateItem} onDelete={onDeleteItem} />
                    ))}
                  </div>
                </div>
              );
            })}
            {items.length === 0 && (
              <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>
                Nog niets toegevoegd.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminCategoryRow({
  category, onUpdate, onDelete,
}: {
  category: Category;
  onUpdate: (id: string, patch: { name?: string; icon?: string }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = name !== category.name || icon !== category.icon;
  const fieldStyle = {
    backgroundColor: "var(--background)",
    borderColor: "var(--border)",
    color: "var(--foreground)",
    outline: "none",
  };

  async function handleSave() {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdate(category.id, { name: name.trim(), icon: icon.trim() || "⭐" });
    } catch (err) {
      console.error("Failed to update category", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`"${category.name}" verwijderen?`)) return;
    try {
      await onDelete(category.id);
    } catch (err) {
      console.error("Failed to delete category", err);
      setError(getErrorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
          disabled={saving}
          className="w-12 rounded-lg px-2 py-1.5 text-sm border text-center"
          style={fieldStyle}
        />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
          disabled={saving}
          className="flex-1 rounded-lg px-3 py-1.5 text-sm border"
          style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
        />
        {dirty && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap"
            style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)", opacity: saving ? 0.6 : 1 }}
          >
            Opslaan
          </button>
        )}
        <button onClick={handleDelete} className="text-xs px-1" style={{ color: "var(--muted-foreground)" }}>
          ✕
        </button>
      </div>
      {error && <p className="text-xs" style={{ color: "#c84a4a" }}>{error}</p>}
    </div>
  );
}

function AdminItemRow({
  item, items, categories, onUpdate, onDelete,
}: {
  item: Item;
  items: Item[];
  categories: Category[];
  onUpdate: (id: string, patch: Partial<{
    text: string;
    category: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable: boolean;
    linked_trophy: string;
    step_order: number;
    track_label: string;
  }>) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const [text, setText] = useState(item.text);
  const [trackLabel, setTrackLabel] = useState(item.track_label);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fieldStyle = {
    backgroundColor: "var(--background)",
    borderColor: "var(--border)",
    color: "var(--foreground)",
    outline: "none",
  };

  // A trede can only link to a trofee in its own category.
  const trophyOptions = items.filter((i) => i.type === "trofee" && i.category === item.category && i.id !== item.id);

  async function saveText() {
    if (!text.trim() || text === item.text) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdate(item.id, { text: text.trim() });
    } catch (err) {
      console.error("Failed to update item", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveTrackLabel() {
    if (trackLabel === item.track_label) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdate(item.id, { track_label: trackLabel.trim() });
    } catch (err) {
      console.error("Failed to update item", err);
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleFieldChange(patch: Partial<{
    category: string;
    type: ItemType;
    difficulty: Difficulty;
    repeatable: boolean;
    linked_trophy: string;
    step_order: number;
  }>) {
    setError(null);
    try {
      await onUpdate(item.id, patch);
    } catch (err) {
      console.error("Failed to update item", err);
      setError(getErrorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-1 pb-3 border-b" style={{ borderColor: "var(--border)" }}>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={saveText}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          disabled={saving}
          className="flex-1 min-w-[140px] rounded-lg px-3 py-1.5 text-sm border"
          style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
        />
        <select
          value={item.category}
          onChange={(e) => handleFieldChange({ category: e.target.value })}
          className="rounded-lg px-2 py-1.5 text-xs border"
          style={fieldStyle}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
          ))}
        </select>
        <select
          value={item.type}
          onChange={(e) => handleFieldChange({ type: e.target.value as ItemType })}
          className="rounded-lg px-2 py-1.5 text-xs border"
          style={fieldStyle}
        >
          {(["dagelijks", "einddoel", "trofee"] as ItemType[]).map((t) => (
            <option key={t} value={t}>{TYPE_META[t].label}</option>
          ))}
        </select>
        <select
          value={item.difficulty}
          onChange={(e) => handleFieldChange({ difficulty: e.target.value as Difficulty })}
          className="rounded-lg px-2 py-1.5 text-xs border"
          style={fieldStyle}
        >
          {(["makkelijk", "gemiddeld", "moeilijk"] as Difficulty[]).map((d) => (
            <option key={d} value={d}>{DIFFICULTY_META[d].label}</option>
          ))}
        </select>
        {item.type !== "dagelijks" && (
          <label className="flex items-center gap-1 text-xs whitespace-nowrap" style={{ color: "var(--muted-foreground)" }}>
            <input
              type="checkbox"
              checked={item.repeatable}
              onChange={(e) => handleFieldChange({ repeatable: e.target.checked })}
            />
            Herhaalbaar
          </label>
        )}
        {item.repeatable && item.completion_count > 0 && (
          <span className="text-xs whitespace-nowrap" style={{ color: "var(--muted-foreground)" }}>
            ×{item.completion_count}
          </span>
        )}
        <span
          className="text-xs font-semibold rounded-full px-2 py-0.5 whitespace-nowrap"
          style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
        >
          {item.xp_value} XP
        </span>
        <button onClick={() => onDelete(item.id)} className="text-xs px-1" style={{ color: "var(--muted-foreground)" }}>
          ✕
        </button>
      </div>

      {item.type === "einddoel" && (
        <div className="flex flex-wrap items-center gap-2 mt-1">
          <label className="text-xs" style={{ color: "var(--muted-foreground)" }}>Backbone:</label>
          <select
            value={item.linked_trophy}
            onChange={(e) => handleFieldChange({ linked_trophy: e.target.value })}
            className="rounded-lg px-2 py-1 text-xs border"
            style={fieldStyle}
          >
            <option value="">— los —</option>
            {trophyOptions.map((tr) => (
              <option key={tr.id} value={tr.id}>{tr.text}</option>
            ))}
          </select>
          {item.linked_trophy && (
            <>
              <label className="text-xs" style={{ color: "var(--muted-foreground)" }}>Volgorde:</label>
              <input
                type="number"
                min={1}
                value={item.step_order || 1}
                onChange={(e) => handleFieldChange({ step_order: Math.max(1, Number(e.target.value) || 1) })}
                className="w-14 rounded-lg px-2 py-1 text-xs border"
                style={fieldStyle}
              />
            </>
          )}
        </div>
      )}

      {item.type === "trofee" && (
        <div className="flex items-center gap-2 mt-1">
          <label className="text-xs whitespace-nowrap" style={{ color: "var(--muted-foreground)" }}>Rijlabel:</label>
          <input
            type="text"
            value={trackLabel}
            onChange={(e) => setTrackLabel(e.target.value)}
            onBlur={saveTrackLabel}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            disabled={saving}
            placeholder="bv. Nederlands"
            className="flex-1 min-w-[100px] rounded-lg px-2.5 py-1 text-xs border"
            style={{ ...fieldStyle, fontFamily: "'Work Sans', sans-serif" }}
          />
        </div>
      )}

      {error && <p className="text-xs" style={{ color: "#c84a4a" }}>{error}</p>}
    </div>
  );
}

// ─── Doelen View ────────────────────────────────────────────────────────────

function DoelenView({
  categories, items, stage, level, xpIntoLevel, xpForNext, streak, xpByCategory,
  onToggleItem, onLogCompletion, onUndoCompletion,
}: {
  categories: Category[];
  items: Item[];
  stage: number;
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
  streak: number;
  xpByCategory: Record<string, number>;
  onToggleItem: (item: Item) => void;
  onLogCompletion: (item: Item) => void;
  onUndoCompletion: (item: Item) => void;
}) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const dailyItems = items.filter((i) => i.type === "dagelijks");
  const dailyDoneCount = dailyItems.filter(isDoneToday).length;
  // Done habits float to the top of "Vandaag", dimmed — what's left to do
  // today stays below, undimmed and easy to scan.
  const sortedDaily = [...dailyItems].sort((a, b) => Number(isDoneToday(b)) - Number(isDoneToday(a)));

  const einddoelItems = items.filter((i) => i.type === "einddoel");
  const einddoelDone = einddoelItems.filter((i) => i.completed).length;
  const einddoelXpEarned = einddoelItems.reduce((s, i) => s + i.total_xp_earned, 0);
  const einddoelXpMax = einddoelItems.reduce((s, i) => s + i.xp_value, 0);

  const trofeeItems = items.filter((i) => i.type === "trofee");
  const trofeeUnlocked = trofeeItems.filter((t) => isTrophyUnlocked(t, items)).length;
  const trofeeXpEarned = trofeeItems.reduce((s, i) => s + i.total_xp_earned, 0);
  const trofeeXpMax = trofeeItems.reduce((s, i) => s + i.xp_value, 0);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-8">
      <div className="max-w-[920px] mx-auto">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold mb-1" style={{ color: "var(--foreground)" }}>
          Doelen
        </h1>
        <p className="text-sm mb-6" style={{ color: "var(--muted-foreground)" }}>
          Je vaste tracks en je gewoontes van vandaag — in één overzicht.
        </p>

        {/* Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div
            className="rounded-2xl p-5 flex items-center gap-4"
            style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}
          >
            <div
              className="flex-shrink-0 rounded-xl overflow-hidden flex items-center justify-center"
              style={{ width: 64, height: 64, backgroundColor: "var(--muted)" }}
            >
              <div style={{ width: 56, height: 56 }}>
                <GrowingCharacter level={stage} />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-semibold" style={{ color: "var(--foreground)" }}>
                {STAGE_LABELS[stage]}
              </p>
              <p className="text-xs mb-2" style={{ color: "var(--muted-foreground)" }}>
                Level {level} · {streak}-dagen streak
              </p>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--muted)" }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(100, (xpIntoLevel / xpForNext) * 100)}%`, backgroundColor: "var(--accent)" }}
                />
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>
                {xpIntoLevel}/{xpForNext} XP naar level {level + 1}
              </p>
            </div>
          </div>

          <SummaryStatCard label="Blijvende doelen" done={einddoelDone} total={einddoelItems.length} xpEarned={einddoelXpEarned} xpMax={einddoelXpMax} />
          <SummaryStatCard label="Trofeeën" done={trofeeUnlocked} total={trofeeItems.length} xpEarned={trofeeXpEarned} xpMax={trofeeXpMax} />
        </div>

        {/* Vandaag */}
        <div className="rounded-2xl p-5 mb-6" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
          <div className="flex items-baseline justify-between mb-1">
            <p className="font-display text-lg font-semibold" style={{ color: "var(--foreground)" }}>Vandaag</p>
            <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
              {dailyDoneCount} / {dailyItems.length} gewoontes afgevinkt
            </p>
          </div>
          <div className="flex flex-col">
            {sortedDaily.map((item) => (
              <TodayRow key={item.id} item={item} category={categoryById.get(item.category)} onToggle={onToggleItem} />
            ))}
            {dailyItems.length === 0 && (
              <p className="font-display italic text-sm mt-2" style={{ color: "var(--muted-foreground)" }}>
                Nog geen dagelijkse gewoontes — voeg ze toe in Admin.
              </p>
            )}
          </div>
        </div>

        {/* Tracks */}
        <div>
          <div className="flex items-baseline justify-between mb-3">
            <p className="font-display text-lg font-semibold" style={{ color: "var(--foreground)" }}>Tracks</p>
            <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>Tik een categorie aan om uit te klappen</p>
          </div>
          <div className="flex flex-col gap-3">
            {categories.map((c) => (
              <CategoryTrackCard
                key={c.id}
                category={c}
                items={items.filter((i) => i.category === c.id && i.type !== "dagelijks")}
                xpEarned={xpByCategory[c.id] ?? 0}
                onToggleItem={onToggleItem}
                onLogCompletion={onLogCompletion}
                onUndoCompletion={onUndoCompletion}
              />
            ))}
            {categories.length === 0 && (
              <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>
                Nog geen categorieën — maak er een aan in Admin.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryStatCard({
  label, done, total, xpEarned, xpMax,
}: {
  label: string;
  done: number;
  total: number;
  xpEarned: number;
  xpMax: number;
}) {
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  return (
    <div className="rounded-2xl p-5" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
      <p className="font-display text-3xl font-semibold" style={{ color: "var(--primary)" }}>
        {done}
        <span className="text-base font-normal" style={{ color: "var(--muted-foreground)" }}> / {total}</span>
      </p>
      <p className="text-xs uppercase tracking-widest mt-1 mb-2" style={{ color: "var(--muted-foreground)" }}>{label}</p>
      <div className="h-1.5 rounded-full overflow-hidden mb-1" style={{ backgroundColor: "var(--muted)" }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }} />
      </div>
      <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
        {xpEarned.toLocaleString()} / {xpMax.toLocaleString()} XP
      </p>
    </div>
  );
}

function TodayRow({
  item, category, onToggle,
}: {
  item: Item;
  category: Category | undefined;
  onToggle: (item: Item) => void;
}) {
  const done = isDoneToday(item);
  const streak = effectiveStreak(item);
  return (
    <div className="flex items-center gap-3 py-2.5 border-b last:border-b-0" style={{ borderColor: "var(--border)" }}>
      <button
        onClick={() => onToggle(item)}
        className="flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all"
        style={{
          borderColor: done ? "var(--accent)" : "var(--border)",
          backgroundColor: done ? "var(--accent)" : "transparent",
        }}
      >
        {done && <span className="text-xs" style={{ color: "var(--accent-foreground)" }}>✓</span>}
      </button>
      <span className="flex-shrink-0 text-sm">{category?.icon || "⭐"}</span>
      <span
        className="flex-1 min-w-0 text-sm truncate"
        style={{
          color: done ? "var(--muted-foreground)" : "var(--foreground)",
          textDecoration: done ? "line-through" : "none",
          fontFamily: "'Work Sans', sans-serif",
        }}
      >
        {item.text}
      </span>
      <span
        className="flex-shrink-0 text-xs rounded-full px-2 py-0.5"
        style={{ backgroundColor: "var(--muted)", color: "var(--muted-foreground)" }}
      >
        🔥 {streak}
      </span>
      <span
        className="flex-shrink-0 text-xs font-semibold rounded-full px-2 py-0.5"
        style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
      >
        {item.xp_value} XP
      </span>
    </div>
  );
}

function CategoryTrackCard({
  category, items, xpEarned, onToggleItem, onLogCompletion, onUndoCompletion,
}: {
  category: Category;
  items: Item[];
  xpEarned: number;
  onToggleItem: (item: Item) => void;
  onLogCompletion: (item: Item) => void;
  onUndoCompletion: (item: Item) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const trofeeItems = items.filter((i) => i.type === "trofee");
  const einddoelItems = items.filter((i) => i.type === "einddoel");

  // Group tredes by the trofee they lead to, to form each backbone.
  const backboneMap = new Map<string, Item[]>();
  for (const it of einddoelItems) {
    if (!it.linked_trophy) continue;
    if (!backboneMap.has(it.linked_trophy)) backboneMap.set(it.linked_trophy, []);
    backboneMap.get(it.linked_trophy)!.push(it);
  }

  const backbones = trofeeItems
    .filter((tr) => backboneMap.has(tr.id))
    .map((tr) => ({
      trophy: tr,
      tredes: [...(backboneMap.get(tr.id) ?? [])].sort((a, b) => a.step_order - b.step_order),
    }));

  // Everything not part of a backbone (a loose einddoel, or a standalone
  // trofee not anchoring one) falls into the unordered "los" block.
  const backboneTrophyIds = new Set(backbones.map((b) => b.trophy.id));
  const looseItems = items.filter((i) => {
    if (i.type === "einddoel") return !i.linked_trophy;
    return !backboneTrophyIds.has(i.id);
  });

  const hasBackbones = backbones.length > 0;
  const totalNodes = hasBackbones ? backbones.reduce((s, b) => s + b.tredes.length + 1, 0) : items.length;
  const doneNodes = hasBackbones
    ? backbones.reduce((s, b) => s + b.tredes.filter((t) => t.completed).length + (isTrophyUnlocked(b.trophy, items) ? 1 : 0), 0)
    : items.filter((i) => i.completed).length;
  const pct = totalNodes > 0 ? Math.min(100, (doneNodes / totalNodes) * 100) : 0;
  const trofeeUnlocked = trofeeItems.filter((t) => isTrophyUnlocked(t, items)).length;
  const isEmpty = items.length === 0;

  return (
    <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }}>
      <button
        onClick={() => !isEmpty && setExpanded((v) => !v)}
        disabled={isEmpty}
        className="w-full flex items-center gap-3 p-4 text-left flex-wrap sm:flex-nowrap"
        style={{ cursor: isEmpty ? "default" : "pointer" }}
      >
        <span className="flex-shrink-0 text-xl">{category.icon || "⭐"}</span>
        <span className="flex-shrink-0 font-display text-sm font-semibold" style={{ color: "var(--foreground)" }}>
          {category.name}
        </span>
        <div className="flex-1 min-w-[60px] h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--muted)" }}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }} />
        </div>
        <div className="flex-shrink-0 text-right">
          <p className="text-xs font-medium" style={{ color: "var(--foreground)" }}>
            {doneNodes} / {totalNodes} {hasBackbones ? "tredes" : "doelen"}
          </p>
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
            {xpEarned.toLocaleString()} XP · {trofeeUnlocked}/{trofeeItems.length} 🏅
          </p>
        </div>
        {!isEmpty && (
          <span
            className="flex-shrink-0 text-xs transition-transform"
            style={{ color: "var(--muted-foreground)", transform: expanded ? "rotate(90deg)" : "none" }}
          >
            ▶
          </span>
        )}
      </button>

      {isEmpty && (
        <div className="px-4 pb-4">
          <p className="font-display italic text-sm" style={{ color: "var(--muted-foreground)" }}>
            Nog geen einddoel — voeg toe in Admin.
          </p>
        </div>
      )}

      {expanded && !isEmpty && (
        <div className="px-4 pb-5 pt-1 border-t" style={{ borderColor: "var(--border)" }}>
          {backbones.length > 0 && (
            <div className="flex flex-col gap-4 mt-4">
              {backbones.map((b) => (
                <BackboneRow
                  key={b.trophy.id}
                  label={b.trophy.track_label}
                  tredes={b.tredes}
                  trophy={b.trophy}
                  unlocked={isTrophyUnlocked(b.trophy, items)}
                  onToggle={onToggleItem}
                />
              ))}
            </div>
          )}

          {looseItems.length > 0 && (
            <div className="mt-4">
              {backbones.length > 0 && (
                <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "var(--muted-foreground)" }}>
                  Los — geen vaste volgorde
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                {looseItems.map((item) => (
                  <LooseItemRow
                    key={item.id}
                    item={item}
                    unlocked={item.type === "trofee" ? isTrophyUnlocked(item, items) : item.completed}
                    onToggle={onToggleItem}
                    onLogCompletion={onLogCompletion}
                    onUndoCompletion={onUndoCompletion}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BackboneRow({
  label, tredes, trophy, unlocked, onToggle,
}: {
  label: string;
  tredes: Item[];
  trophy: Item;
  unlocked: boolean;
  onToggle: (item: Item) => void;
}) {
  const nodes: { item: Item; done: boolean; isTrophy: boolean }[] = [
    ...tredes.map((t) => ({ item: t, done: t.completed, isTrophy: false })),
    { item: trophy, done: unlocked, isTrophy: true },
  ];

  const rowElements: ReactElement[] = [];
  nodes.forEach((node, i) => {
    rowElements.push(
      <div key={`node-${i}`} className="flex flex-col items-center gap-1 flex-shrink-0" style={{ width: 56 }}>
        {node.isTrophy ? (
          <div
            className="w-7 h-7 rounded-full border-2 flex items-center justify-center flex-shrink-0"
            style={{
              borderColor: node.done ? "#c9971f" : "var(--border)",
              backgroundColor: node.done ? "#f2c94c" : "var(--muted)",
            }}
            title="Trofee — ontgrendelt automatisch"
          >
            <span className="text-xs">🏅</span>
          </div>
        ) : (
          <button
            onClick={() => onToggle(node.item)}
            className="w-7 h-7 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all"
            style={{
              borderColor: node.done ? "var(--primary)" : "var(--border)",
              backgroundColor: node.done ? "var(--primary)" : "transparent",
            }}
          >
            {node.done && <span className="text-xs" style={{ color: "var(--primary-foreground)" }}>✓</span>}
          </button>
        )}
        <span
          className="text-[10px] text-center leading-tight"
          style={{ color: node.done ? "var(--foreground)" : "var(--muted-foreground)" }}
        >
          {node.item.text}
        </span>
      </div>,
    );
    if (i < nodes.length - 1) {
      rowElements.push(
        <div
          key={`line-${i}`}
          className="flex-1 h-0.5 mt-3.5"
          style={{ backgroundColor: node.done ? "var(--primary)" : "var(--border)", minWidth: 16 }}
        />,
      );
    }
  });

  return (
    <div className="flex items-start gap-3">
      {label && (
        <p className="flex-shrink-0 w-20 text-xs font-medium pt-3" style={{ color: "var(--foreground)" }}>
          {label}
        </p>
      )}
      <div className="flex items-start flex-1 min-w-0 overflow-x-auto">{rowElements}</div>
    </div>
  );
}

function LooseItemRow({
  item, unlocked, onToggle, onLogCompletion, onUndoCompletion,
}: {
  item: Item;
  unlocked: boolean;
  onToggle: (item: Item) => void;
  onLogCompletion: (item: Item) => void;
  onUndoCompletion: (item: Item) => void;
}) {
  const isTrophy = item.type === "trofee";
  const done = isTrophy ? unlocked : item.completed;
  return (
    <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2" style={{ backgroundColor: "var(--muted)" }}>
      {isTrophy ? (
        <span
          className="flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs"
          style={{
            borderColor: unlocked ? "#c9971f" : "var(--border)",
            backgroundColor: unlocked ? "#f2c94c" : "transparent",
          }}
          title="Trofee — ontgrendelt automatisch"
        >
          🏅
        </span>
      ) : item.repeatable ? (
        <button
          onClick={() => onLogCompletion(item)}
          title="Nog een keer afvinken"
          className="flex-shrink-0 rounded-full text-xs font-semibold px-2 py-0.5"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          +1
        </button>
      ) : (
        <button
          onClick={() => onToggle(item)}
          className="flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center text-xs"
          style={{
            borderColor: item.completed ? "var(--accent)" : "var(--border)",
            backgroundColor: item.completed ? "var(--accent)" : "transparent",
          }}
        >
          {item.completed && <span style={{ color: "var(--accent-foreground)" }}>✓</span>}
        </button>
      )}
      <span
        className="flex-1 min-w-0 text-sm truncate"
        style={{
          color: done && !item.repeatable ? "var(--muted-foreground)" : "var(--foreground)",
          textDecoration: done && !item.repeatable ? "line-through" : "none",
          fontFamily: "'Work Sans', sans-serif",
        }}
      >
        {item.text}
        {isTrophy && <span className="ml-1">🏅</span>}
      </span>
      {item.repeatable && item.completion_count > 0 && (
        <>
          <span
            className="flex-shrink-0 text-xs rounded-full px-2 py-0.5"
            style={{ backgroundColor: "var(--card)", color: "var(--muted-foreground)" }}
          >
            ×{item.completion_count}
          </span>
          <button
            onClick={() => onUndoCompletion(item)}
            title="Laatste keer ongedaan maken"
            className="flex-shrink-0 text-xs px-1"
            style={{ color: "var(--muted-foreground)" }}
          >
            ↩
          </button>
        </>
      )}
      <span
        className="flex-shrink-0 text-xs font-semibold rounded-full px-2 py-0.5"
        style={{ backgroundColor: "var(--secondary)", color: "var(--secondary-foreground)" }}
      >
        {item.xp_value} XP
      </span>
    </div>
  );
}

