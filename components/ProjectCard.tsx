"use client";
import { useState, useRef, useEffect } from "react";
import { Project } from '../types';
import { getLastUpdated } from '../lib/utils';
import { format, subDays } from "date-fns";

function formatHours(value: string): string {
  const cleaned = value.replace(/[^0-9]/g, '');
  const len = cleaned.length;
  let hours = 0;
  let minutes = 0;

  if (len === 1) {
    hours = parseInt(cleaned);
  } else if (len === 2) {
    hours = 0;
    minutes = parseInt(cleaned);
  } else if (len === 3) {
    hours = parseInt(cleaned[0]);
    minutes = parseInt(cleaned.slice(1));
  } else if (len === 4) {
    hours = parseInt(cleaned.slice(0, 2));
    minutes = parseInt(cleaned.slice(2));
  } else {
    return "0:00"; // Invalid length
  }

  if (isNaN(hours) || isNaN(minutes) || hours < 0 || minutes < 0 || minutes > 59) {
    return "0:00";
  }

  return `${hours}:${minutes.toString().padStart(2, '0')}`;
}

export default function ProjectCard({
  project,
  onEdit,
  onDelete,
  onUpdateProject,
  selected,
  onSelect,
  onEntryChange,
  onEntryDelete,
}: {
  project: Project;
  onEdit: (id: string, newName: string) => void;
  onDelete: (id: string) => void;
  onUpdateProject?: (updatedProject: Project) => void;
  selected?: boolean;
  onSelect?: () => void;
  onEntryChange?: (entry: { date: string; hoursSpent: string; notes: string }) => void;
  onEntryDelete?: (date: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(project.name);
  const [showDetails, setShowDetails] = useState(false);
  const [newEntryDate, setNewEntryDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [newEntryHours, setNewEntryHours] = useState("0:00");
  const [newEntryNotes, setNewEntryNotes] = useState("");
  const [currentMonthIndex, setCurrentMonthIndex] = useState(0);
  const [editingJson, setEditingJson] = useState(false);
  const [jsonText, setJsonText] = useState("");
  // Raw text of the "days" box while it is being edited
  const [recentDaysText, setRecentDaysText] = useState<string | null>(null);


  function handleSave() {
    if (editName.trim()) {
      onEdit(project.id, editName.trim());
      setEditing(false);
    }
  }


  function handleCancel() {
    setEditName(project.name);
    setEditing(false);
  }

  // For today's entry
  const today = format(new Date(), "yyyy-MM-dd");
  const todayEntry = project.entries.find(e => e.date === today) || { date: today, hoursSpent: "0:00", notes: "" };
  const entryInputRef = useRef<HTMLTextAreaElement>(null);

  // Handle click: first selects, second expands
  function handleCardClick() {
    if (!selected) {
      setShowDetails(false);
      onSelect?.();
    } else {
      setShowDetails((prev) => !prev);
    }
  }

  useEffect(() => {
    if (selected && entryInputRef.current) {
      entryInputRef.current.focus();
    }
    if (!selected) {
      setShowDetails(false);
    }
  }, [selected]);

  // Entries before today, sorted descending
  const previousEntries = project.entries
    .filter(e => e.date !== today)
    .sort((a, b) => b.date.localeCompare(a.date));

  // Entries from the last N days (excluding today), shown by default; N is per project
  const recentDays = project.recentDays ?? 7;
  const recentCutoff = format(subDays(new Date(), recentDays), "yyyy-MM-dd");
  const recentEntries = previousEntries.filter(e => e.date >= recentCutoff);
  const olderEntries = previousEntries.filter(e => e.date < recentCutoff);

  function renderEntry(entry: { date: string; hoursSpent: string; notes: string }) {
    return (
      <li key={entry.date} className="border border-line rounded-xl px-3 py-2 bg-background/60">
        <div className="text-xs uppercase tracking-wide text-gray-400 mb-1">{entry.date}</div>
        <div className="flex gap-2">
          <input
            type="text"
            className="border border-line rounded-lg px-2 py-1 w-20 text-sm text-center font-mono bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
            value={entry.hoursSpent}
            placeholder="e.g. 2:30"
            maxLength={4}
            onChange={e => {
              onEntryChange?.({ ...entry, hoursSpent: e.target.value });
            }}
            onBlur={e => {
              const formatted = formatHours(e.target.value);
              onEntryChange?.({ ...entry, hoursSpent: formatted });
            }}
            onClick={e => e.stopPropagation()}
          />
          <textarea
            className="border border-line rounded-lg px-2 py-1 flex-1 text-sm leading-relaxed resize-none bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
            style={{ height: 'auto', overflow: 'hidden' }}
            rows={1}
            value={entry.notes}
            placeholder="Notes"
            ref={el => {
              if (el) {
                el.style.height = 'auto';
                el.style.height = el.scrollHeight + 'px';
              }
            }}
            onChange={e => {
              const el = e.target;
              el.style.height = 'auto';
              el.style.height = el.scrollHeight + 'px';
              onEntryChange?.({ ...entry, notes: e.target.value });
            }}
            onClick={e => e.stopPropagation()}
          />
          <button
            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-full transition self-start"
            onClick={e => {
              e.stopPropagation();
              if (window.confirm('Are you sure you want to delete this entry?')) {
                onEntryDelete?.(entry.date);
              }
            }}
            title="Delete Entry"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </li>
    );
  }

  // Group older entries by month
  const groupedEntries = olderEntries.reduce((acc, entry) => {
    const [year, month] = entry.date.split('-').slice(0, 2);
    const monthKey = `${year}-${month}`;
    if (!acc[monthKey]) acc[monthKey] = [];
    acc[monthKey].push(entry);
    return acc;
  }, {} as Record<string, typeof olderEntries>);

  // Month keys sorted ascending (oldest first)
  const monthKeys = Object.keys(groupedEntries).sort();

  // Current month entries
  const currentMonthKey = monthKeys[currentMonthIndex];
  const currentMonthEntries = currentMonthKey ? groupedEntries[currentMonthKey] : [];

  useEffect(() => {
    setCurrentMonthIndex(monthKeys.length > 0 ? monthKeys.length - 1 : 0);
  }, [monthKeys.length]);

  return editingJson ? (
    <div className="p-5 border border-line rounded-2xl shadow-sm bg-white">
      <h3 className="font-semibold tracking-tight mb-2">Edit Project JSON</h3>
      <textarea
        className="w-full h-96 border border-line rounded-lg p-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
        value={jsonText}
        onChange={e => setJsonText(e.target.value)}
      />
      <div className="flex gap-2 mt-2">
        <button
          className="bg-accent text-white px-4 py-2 rounded-lg text-sm hover:opacity-90 transition"
          onClick={() => {
            try {
              const parsed = JSON.parse(jsonText);
              if (onUpdateProject) {
                onUpdateProject(parsed);
                setEditingJson(false);
              } else {
                alert("Update function not available");
              }
            } catch (e) {
              alert("Invalid JSON: " + (e instanceof Error ? e.message : String(e)));
            }
          }}
        >
          Save
        </button>
        <button
          className="border border-red-200 text-red-600 px-4 py-2 rounded-lg text-sm hover:bg-red-50 transition"
          onClick={() => {
            if (window.confirm('Are you sure you want to delete this project? This action cannot be undone.')) {
              onDelete(project.id);
              setEditingJson(false);
            }
          }}
        >
          Delete Project
        </button>
        <button
          className="border border-line bg-white text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 transition"
          onClick={() => setEditingJson(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  ) : (
    <div
      className={`p-5 border rounded-2xl bg-white shadow-sm hover:shadow transition ${selected ? "border-line border-l-4 border-l-accent" : "border-line"}`}
      onClick={handleCardClick}
      tabIndex={0}
      style={{ cursor: "pointer" }}
    >
  <div className="flex items-center justify-between mb-2">
  {editing ? (
          <input
            className="flex-1 border border-line rounded-lg px-2 py-1 mr-2 bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
            value={editName}
            onChange={e => setEditName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') handleSave();
              if (e.key === 'Escape') handleCancel();
            }}
            autoFocus
          />
        ) : (
              <span className="flex-1 font-semibold tracking-tight text-lg text-ink">
                {project.name}
              </span>
        )}
        <div className="flex gap-1">
          {editing ? (
            <>
              <button
                className="text-green-600 hover:text-green-700 hover:bg-green-50 p-1.5 rounded-full transition"
                onClick={handleSave}
                title="Save"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </button>
              <button
                className="text-gray-500 hover:text-gray-700 hover:bg-gray-100 p-1.5 rounded-full transition"
                onClick={handleCancel}
                title="Cancel"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </>
          ) : (
            <>
              <button
                className="text-gray-500 hover:text-ink hover:bg-gray-100 p-1.5 rounded-full transition"
                onClick={() => setEditing(true)}
                title="Edit"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>
              <button
                className="text-gray-500 hover:text-ink hover:bg-gray-100 p-1.5 rounded-full transition"
                onClick={() => {
                  setEditingJson(true);
                  setJsonText(JSON.stringify(project, null, 2));
                }}
                title="Edit JSON"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </button>
            </>
          )}
        </div>
      </div>
      <div className="text-xs text-gray-400">Last updated: {getLastUpdated(project)}</div>

      {/* Today's entry input */}
      {selected && (
        <div className="mt-4">
          <label className="block text-xs uppercase tracking-wide text-gray-400 mb-1">Today's Entry</label>
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              className="border border-line rounded-lg px-2 py-1 w-20 text-center font-mono bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
              value={todayEntry.hoursSpent}
              placeholder="e.g. 2:30"
              maxLength={4}
              onChange={e => {
                onEntryChange?.({ ...todayEntry, hoursSpent: e.target.value });
              }}
              onBlur={e => {
                const formatted = formatHours(e.target.value);
                onEntryChange?.({ ...todayEntry, hoursSpent: formatted });
              }}
              onClick={e => e.stopPropagation()}
            />
            <textarea
              ref={entryInputRef}
              className="border border-line rounded-lg px-2 py-1 flex-1 leading-relaxed resize-none bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
              style={{height: 'auto', overflow: 'hidden'}}
              rows={1}
              value={todayEntry.notes}
              placeholder="Notes for today..."
              onChange={e => {
                const el = e.target;
                el.style.height = 'auto';
                el.style.height = el.scrollHeight + 'px';
                onEntryChange?.({ ...todayEntry, notes: e.target.value });
              }}
              onInput={e => {
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = el.scrollHeight + 'px';
              }}
              onClick={e => e.stopPropagation()}
            />
          </div>
        </div>
      )}

      {/* Add New Entry Form */}
      {selected && (
        <div className="mt-4 rounded-xl bg-accent-soft/60 p-3">
          <label className="block text-xs uppercase tracking-wide text-gray-500 mb-1">Add New Entry</label>
          <div className="flex gap-2 mb-2">
            <input
              type="date"
              className="border border-line rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
              value={newEntryDate}
              onChange={e => setNewEntryDate(e.target.value)}
              onClick={e => e.stopPropagation()}
            />
            <input
              type="text"
              className="border border-line rounded-lg px-2 py-1 w-20 text-center font-mono bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
              value={newEntryHours}
              placeholder="0:00"
              maxLength={4}
              onChange={e => setNewEntryHours(e.target.value)}
              onBlur={e => setNewEntryHours(formatHours(e.target.value))}
              onClick={e => e.stopPropagation()}
            />
            <textarea
              className="border border-line rounded-lg px-2 py-1 flex-1 leading-relaxed resize-none bg-white focus:outline-none focus:ring-2 focus:ring-accent/40"
              style={{height: 'auto', overflow: 'hidden'}}
              rows={1}
              value={newEntryNotes}
              placeholder="Notes"
              onChange={e => {
                const el = e.target;
                el.style.height = 'auto';
                el.style.height = el.scrollHeight + 'px';
                setNewEntryNotes(e.target.value);
              }}
              onInput={e => {
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = el.scrollHeight + 'px';
              }}
              onClick={e => e.stopPropagation()}
            />
              <button
                className="bg-accent text-white px-4 py-2 rounded-lg text-sm hover:opacity-90 transition self-start"
                type="button"
                onClick={() => {
                  const formattedHours = formatHours(newEntryHours);
                  onEntryChange?.({ date: newEntryDate, hoursSpent: formattedHours, notes: newEntryNotes });
                  setNewEntryDate(format(new Date(), "yyyy-MM-dd"));
                  setNewEntryHours("0:00");
                  setNewEntryNotes("");
                }}
              >
                Add
              </button>
          </div>
        </div>
      )}

      {/* Last 7 days: always visible and editable when the card is selected */}
      {selected && (
        <div className="mt-6">
          <div className="flex items-center gap-1 text-xs uppercase tracking-wide text-gray-400 mb-2">
            <span>Last</span>
            <input
              type="number"
              min={1}
              max={365}
              className="w-12 border border-line rounded-md px-1 py-0.5 bg-white text-xs text-gray-600 normal-case focus:outline-none focus:ring-2 focus:ring-accent/40"
              value={recentDaysText ?? recentDays}
              onClick={e => e.stopPropagation()}
              onChange={e => {
                // Allow an empty field while typing; only valid numbers are saved
                setRecentDaysText(e.target.value);
                const n = Math.floor(Number(e.target.value));
                if (e.target.value === "" || !Number.isFinite(n) || n < 1 || n > 365) return;
                onUpdateProject?.({ ...project, recentDays: n });
              }}
              onBlur={() => setRecentDaysText(null)}
              title="Number of days shown in this section"
            />
            <span>{recentDays === 1 ? "Day" : "Days"}</span>
          </div>
          {recentEntries.length === 0 ? (
            <div className="text-gray-400 text-sm">No entries in the last {recentDays} {recentDays === 1 ? "day" : "days"}.</div>
          ) : (
            <ul className="space-y-2">
              {recentEntries.map(entry => renderEntry(entry))}
            </ul>
          )}
        </div>
      )}

      {/* Older entries (by month, paginated) on second click */}
      {selected && showDetails && (
        <div className="mt-6">
          <div className="text-xs uppercase tracking-wide text-gray-400 mb-2">Older Entries</div>
          {olderEntries.length === 0 ? (
            <div className="text-gray-400 text-sm">No older entries.</div>
          ) : (
            <>
              {/* Month navigation */}
              {monthKeys.length > 1 && (
                <div className="flex justify-between items-center mb-4">
                  <button
                    className="px-3 py-1 text-sm border border-line bg-white text-gray-600 rounded-lg hover:bg-gray-50 transition disabled:opacity-40"
                    onClick={e => {
                      e.stopPropagation();
                      setCurrentMonthIndex(Math.max(0, currentMonthIndex - 1));
                    }}
                    disabled={currentMonthIndex === 0}
                  >
                    Prev
                  </button>
                  <span className="text-sm font-medium text-ink">
                    {currentMonthKey ? (() => {
                      const [year, month] = currentMonthKey.split('-');
                      const displayDate = new Date(parseInt(year), parseInt(month) - 1, 1);
                      return format(displayDate, "MMMM yyyy");
                    })() : ""}
                  </span>
                  <button
                    className="px-3 py-1 text-sm border border-line bg-white text-gray-600 rounded-lg hover:bg-gray-50 transition disabled:opacity-40"
                    onClick={e => {
                      e.stopPropagation();
                      setCurrentMonthIndex(Math.min(monthKeys.length - 1, currentMonthIndex + 1));
                    }}
                    disabled={currentMonthIndex === monthKeys.length - 1}
                  >
                    Next
                  </button>
                </div>
              )}
              {/* Entries for current month */}
              {currentMonthEntries.length === 0 ? (
                <div className="text-gray-400 text-sm">No entries for this month.</div>
              ) : (
                <ul className="space-y-2">
                  {currentMonthEntries.map(entry => renderEntry(entry))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
