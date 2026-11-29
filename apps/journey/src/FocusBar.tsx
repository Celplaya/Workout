import { useState } from "react";
import type { Item } from "./data";

// Bovenaan de app: waar je het allemaal voor doet (je grote doel) en wat je
// vandaag concreet doet om daar dichterbij te komen. De dagvraag blijft
// open staan tot je hem beantwoordt; wegklikken kan niet.

export interface DailyFocus {
  date: string; // lokale datum, JJJJ-MM-DD
  text: string;
  goalId?: string; // optioneel gekoppeld einddoel
}

export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function FocusBar({
  northStar,
  setNorthStar,
  focus,
  setFocus,
  items,
}: {
  northStar: string;
  setNorthStar: (v: string) => void;
  focus: DailyFocus | null;
  setFocus: (f: DailyFocus) => void;
  items: Item[];
}) {
  const today = localToday();
  const answered = focus && focus.date === today && focus.text.trim();
  const openGoals = items.filter((i) => i.type === "einddoel" && !i.completed);

  const [editingStar, setEditingStar] = useState(!northStar);
  const [starDraft, setStarDraft] = useState(northStar);
  const [editingFocus, setEditingFocus] = useState(false);
  const [focusDraft, setFocusDraft] = useState(answered ? focus!.text : "");
  const [goalDraft, setGoalDraft] = useState(answered ? focus!.goalId ?? "" : "");

  const linkedGoal = answered && focus!.goalId ? items.find((i) => i.id === focus!.goalId) : undefined;
  const askFocus = !answered || editingFocus;

  function saveStar() {
    const v = starDraft.trim();
    if (!v) return;
    setNorthStar(v);
    setEditingStar(false);
  }

  function saveFocus() {
    const v = focusDraft.trim();
    if (!v) return;
    setFocus({ date: today, text: v, goalId: goalDraft || undefined });
    setEditingFocus(false);
  }

  const inputStyle = {
    backgroundColor: "var(--background)",
    border: "1px solid var(--border)",
    color: "var(--foreground)",
  } as const;

  return (
    <div
      className="px-3 sm:px-6 py-2 border-b text-sm flex flex-col gap-1.5"
      style={{
        borderColor: "var(--border)",
        backgroundColor: askFocus ? "var(--secondary)" : "var(--card)",
      }}
    >
      {/* Groot doel */}
      {editingStar ? (
        <div className="flex gap-2 items-center">
          <span className="shrink-0">🎯</span>
          <input
            value={starDraft}
            onChange={(e) => setStarDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveStar()}
            placeholder="Waar doe je het voor? Bijv. huis, M3, weg bij AH"
            className="flex-1 min-w-0 rounded-lg px-2 py-1 text-sm"
            style={inputStyle}
          />
          <button
            onClick={saveStar}
            className="shrink-0 rounded-lg px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
          >
            Opslaan
          </button>
        </div>
      ) : (
        <button
          onClick={() => {
            setStarDraft(northStar);
            setEditingStar(true);
          }}
          className="text-left font-semibold truncate"
          style={{ color: "var(--foreground)" }}
          title="Tik om je grote doel aan te passen"
        >
          🎯 {northStar}
        </button>
      )}

      {/* Dagvraag */}
      {askFocus ? (
        <div className="flex flex-col gap-1.5">
          <span className="font-semibold" style={{ color: "var(--foreground)" }}>
            Wat doe je vandaag voor je doel?
          </span>
          <div className="flex gap-2 items-center flex-wrap">
            <input
              value={focusDraft}
              onChange={(e) => setFocusDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveFocus()}
              placeholder="Eén concreet ding, bijv. 3 klanten benaderen"
              className="flex-1 min-w-[12rem] rounded-lg px-2 py-1 text-sm"
              style={inputStyle}
            />
            {openGoals.length > 0 && (
              <select
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="rounded-lg px-2 py-1 text-xs max-w-[11rem]"
                style={inputStyle}
              >
                <option value="">Koppel aan einddoel…</option>
                {openGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.text}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={saveFocus}
              disabled={!focusDraft.trim()}
              className="shrink-0 rounded-lg px-3 py-1 text-xs font-semibold disabled:opacity-40"
              style={{ backgroundColor: "var(--primary)", color: "var(--primary-foreground)" }}
            >
              Vastleggen
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setEditingFocus(true)}
          className="text-left truncate"
          style={{ color: "var(--muted-foreground)" }}
          title="Tik om aan te passen"
        >
          Vandaag: <span style={{ color: "var(--foreground)" }}>{focus!.text}</span>
          {linkedGoal ? ` → ${linkedGoal.text}` : ""}
        </button>
      )}
    </div>
  );
}
