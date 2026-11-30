
"use client";
import { useEffect, useState } from "react";
import { Project, Entry, Category } from "../types";
import { loadCategories, saveCategories, exportCategories, importCategories } from "../lib/storage";
import { useRef } from "react";
import ProjectCard from "../components/ProjectCard";
import { format } from "date-fns";

const DEFAULT_CATEGORY_KEY = "kibi-default-category-id";
const DUAL_FAVORITES_KEY = "kibi-dual-favorite-ids";
const DUAL_DEFAULT_KEY = "kibi-dual-default";

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [projectInputs, setProjectInputs] = useState<{[key: string]: string}>({});
  const [expandByDefault, setExpandByDefault] = useState(true);
  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(new Set());
  const [hiddenProjects, setHiddenProjects] = useState<Set<string>>(new Set());
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [defaultCategoryId, setDefaultCategoryId] = useState<string | null>(null);
  const [dualView, setDualView] = useState(false);
  // When true, the page opens in dual view on load (saved)
  const [dualDefault, setDualDefault] = useState(false);
  // Projects picked this session for the left/right panes
  const [dualProjectIds, setDualProjectIds] = useState<[string | null, string | null]>([null, null]);
  // The two favorites (left, right) that fill the panes by default; saved
  const [dualFavoriteIds, setDualFavoriteIds] = useState<[string | null, string | null]>([null, null]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  function handleExport() {
    const data = exportCategories();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `project-journal-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (importCategories(text)) {
        setCategories(loadCategories());
        alert("Import successful!");
      } else {
        alert("Import failed: Invalid file.");
      }
    };
    reader.readAsText(file);
    // Reset input so same file can be selected again if needed
    e.target.value = "";
  }

  useEffect(() => {
    const cats = loadCategories();
    setCategories(cats);
    if (cats.length > 0 && !selectedCategoryId) {
      setSelectedCategoryId(cats[0].id);
    }
    // Load the category the user chose to open first on page load
    const savedDefault = localStorage.getItem(DEFAULT_CATEGORY_KEY);
    if (savedDefault && cats.some(c => c.id === savedDefault)) {
      setDefaultCategoryId(savedDefault);
      setActiveCategoryId(savedDefault);
    }
    try {
      const saved = JSON.parse(localStorage.getItem(DUAL_FAVORITES_KEY) ?? "null");
      if (
        Array.isArray(saved) &&
        saved.length === 2 &&
        saved.every(v => v === null || typeof v === "string")
      ) {
        setDualFavoriteIds([saved[0], saved[1]]);
      }
    } catch {
      // ignore corrupted value
    }
    if (localStorage.getItem(DUAL_DEFAULT_KEY) === "1") {
      setDualDefault(true);
      setDualView(true);
    }
  }, []);

  function toggleDualDefault() {
    const next = !dualDefault;
    setDualDefault(next);
    if (next) {
      localStorage.setItem(DUAL_DEFAULT_KEY, "1");
      setDualView(true);
    } else {
      localStorage.removeItem(DUAL_DEFAULT_KEY);
    }
  }

  function setDefaultCategory(categoryId: string | null) {
    setDefaultCategoryId(categoryId);
    if (categoryId) {
      localStorage.setItem(DEFAULT_CATEGORY_KEY, categoryId);
    } else {
      localStorage.removeItem(DEFAULT_CATEGORY_KEY);
    }
  }

  function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const newCategory: Category = {
      id: Date.now().toString(36),
      name: newCategoryName.trim(),
      projects: [],
    };
    const updated = [newCategory, ...categories];
    setCategories(updated);
    saveCategories(updated);
    setNewCategoryName("");
    if (!selectedCategoryId) setSelectedCategoryId(newCategory.id);
  }

  function addProjectToCategory(categoryId: string, projectName: string) {
    if (!projectName.trim()) return;
    const newProject: Project = {
      id: Date.now().toString(36),
      name: projectName.trim(),
      entries: [],
    };
    const updated = categories.map(cat =>
      cat.id === categoryId ? { ...cat, projects: [newProject, ...cat.projects] } : cat
    );
    setCategories(updated);
    saveCategories(updated);
  }

  function editProject(id: string, newName: string) {
    const updated = categories.map(cat => ({
      ...cat,
      projects: cat.projects.map(p => (p.id === id ? { ...p, name: newName } : p))
    }));
    setCategories(updated);
    saveCategories(updated);
  }

  function deleteProject(id: string) {
    const updated = categories.map(cat => ({
      ...cat,
      projects: cat.projects.filter(p => p.id !== id)
    }));
    setCategories(updated);
    saveCategories(updated);
  }

  function updateProject(updatedProject: Project) {
    const updated = categories.map(cat => ({
      ...cat,
      projects: cat.projects.map(p => (p.id === updatedProject.id ? updatedProject : p))
    }));
    setCategories(updated);
    saveCategories(updated);
  }

  function deleteCategory(categoryId: string) {
    const updated = categories.filter(cat => cat.id !== categoryId);
    setCategories(updated);
    saveCategories(updated);
    if (selectedCategoryId === categoryId) {
      setSelectedCategoryId(updated.length > 0 ? updated[0].id : null);
    }
  }

  const handleDataChange = () => {
    setCategories(loadCategories());
  };

  // Only one category is displayed at a time; falls back to the first visible one
  const visibleCategories = categories.filter(c => !hiddenCategories.has(c.id));
  const activeCategory = visibleCategories.find(c => c.id === activeCategoryId) ?? visibleCategories[0];

  function changeEntry(projectId: string, entry: Entry) {
    const updated = categories.map(c => ({
      ...c,
      projects: c.projects.map(proj => {
        if (proj.id !== projectId) return proj;
        const entries = proj.entries.filter(e => e.date !== entry.date);
        return { ...proj, entries: [...entries, entry] };
      })
    }));
    setCategories(updated);
    saveCategories(updated);
  }

  function deleteEntry(projectId: string, entryDate: string) {
    const updated = categories.map(c => ({
      ...c,
      projects: c.projects.map(proj =>
        proj.id === projectId
          ? { ...proj, entries: proj.entries.filter(e => e.date !== entryDate) }
          : proj
      )
    }));
    setCategories(updated);
    saveCategories(updated);
  }

  // Dual view: any two visible projects (from any category) side by side
  const allProjects = visibleCategories.flatMap(c =>
    c.projects.filter(p => !hiddenProjects.has(p.id))
  );
  // Per pane: choice made this session -> saved favorite -> first available
  const pickProject = (id: string | null) => allProjects.find(p => p.id === id);
  const dualLeft = pickProject(dualProjectIds[0]) ?? pickProject(dualFavoriteIds[0]) ?? allProjects[0];
  const dualRight =
    [dualProjectIds[1], dualFavoriteIds[1]].map(pickProject).find(p => p && p.id !== dualLeft?.id) ??
    allProjects.find(p => p.id !== dualLeft?.id);

  // Star in a pane: set or unset the saved favorite for that side
  function setDualFavorite(slot: 0 | 1, projectId: string | null) {
    const next: [string | null, string | null] = [dualFavoriteIds[0], dualFavoriteIds[1]];
    next[slot] = projectId;
    const other = slot === 0 ? 1 : 0;
    if (projectId && next[other] === projectId) next[other] = null;
    setDualFavoriteIds(next);
    localStorage.setItem(DUAL_FAVORITES_KEY, JSON.stringify(next));
    // Keep what is on screen as is
    setDualProjectIds([dualLeft?.id ?? null, dualRight?.id ?? null]);
  }

  function renderDualPane(current: Project | undefined, slot: 0 | 1) {
    if (!current) {
      return (
        <div className="text-gray-400 text-sm border border-dashed border-line rounded-2xl p-6 text-center">
          Add another project to compare.
        </div>
      );
    }
    const isFavorite = dualFavoriteIds[slot] === current.id;
    const side = slot === 0 ? "left" : "right";
    return (
      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-2">
          <select
            className="flex-1 min-w-0 border border-line rounded-lg px-3 py-2 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            value={current.id}
            onChange={e => {
              const next: [string | null, string | null] = [dualLeft?.id ?? null, dualRight?.id ?? null];
              next[slot] = e.target.value;
              setDualProjectIds(next);
            }}
          >
            {visibleCategories
              .filter(c => c.projects.some(p => !hiddenProjects.has(p.id)))
              .map(c => (
                <optgroup key={c.id} label={c.name}>
                  {c.projects.filter(p => !hiddenProjects.has(p.id)).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </optgroup>
              ))}
          </select>
          <button
            type="button"
            className={`p-1.5 rounded-full transition ${isFavorite ? "text-amber-400" : "text-gray-300 hover:text-amber-400"}`}
            onClick={() => setDualFavorite(slot, isFavorite ? null : current.id)}
            title={isFavorite ? `Favorite for the ${side} side (click to unset)` : `Make this the favorite for the ${side} side`}
          >
            <svg className="w-4 h-4" fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
            </svg>
          </button>
        </div>
        <ProjectCard
          key={current.id}
          project={current}
          onEdit={editProject}
          onDelete={deleteProject}
          onUpdateProject={updateProject}
          selected={true}
          onSelect={() => {}}
          onEntryChange={(entry: Entry) => changeEntry(current.id, entry)}
          onEntryDelete={(entryDate: string) => deleteEntry(current.id, entryDate)}
        />
      </div>
    );
  }

  return (
    <main className="py-10 px-4" spellCheck={false}>
      <div className={`mx-auto ${dualView ? "max-w-7xl" : "max-w-5xl"}`}>
        {/* Title + toolbar on one row */}
        <div className="flex items-center gap-2 mb-4">
          <h1 className="text-lg font-semibold tracking-tight mr-2">Project Journal</h1>
          {!expandByDefault && (
            <>
              <button
                className="border border-line bg-white text-gray-600 px-3 py-1.5 rounded-lg text-sm hover:bg-gray-50 transition"
                onClick={handleExport}
                type="button"
              >
                Export
              </button>
              <label className="border border-line bg-white text-gray-600 px-3 py-1.5 rounded-lg text-sm hover:bg-gray-50 transition cursor-pointer">
                Import
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleImport}
                />
              </label>
            </>
          )}
          <button
            className={`px-3 py-1.5 rounded-lg text-sm transition ml-auto ${expandByDefault ? "border border-line bg-white text-gray-600 hover:bg-gray-50" : "bg-accent text-white hover:opacity-90"}`}
            onClick={() => setExpandByDefault(!expandByDefault)}
            type="button"
          >
            Expand
          </button>
          <div className="flex items-stretch rounded-lg overflow-hidden text-sm border border-line">
            <button
              className={`px-3 py-1.5 transition ${dualView ? "bg-accent text-white hover:opacity-90" : "bg-white text-gray-600 hover:bg-gray-50"}`}
              onClick={() => setDualView(v => !v)}
              type="button"
              title="Show two projects side by side"
            >
              Dual view
            </button>
            <button
              className={`px-2 py-1.5 border-l transition ${dualDefault ? "bg-accent text-white border-white/40 hover:opacity-90" : "bg-white text-gray-600 border-line hover:bg-gray-50"}`}
              onClick={toggleDualDefault}
              type="button"
              title={dualDefault ? "Dual view opens on page load (click to turn off)" : "Make dual view the default on page load"}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </button>
          </div>
        </div>
        {/* Add Category Form (only when Expand All is off, or when there are no categories) */}
        {(!expandByDefault || categories.length === 0) && (
        <form onSubmit={addCategory} className="flex gap-2 mb-6">
          <input
            className="border border-line rounded-lg px-3 py-1.5 w-48 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            placeholder="New category name"
            value={newCategoryName}
            onChange={e => setNewCategoryName(e.target.value)}
            required
          />
          <button
            className="bg-accent text-white px-3 py-1.5 rounded-lg text-sm hover:opacity-90 transition"
            type="submit"
            title="Add category"
          >
            + Add
          </button>
        </form>
        )}

        <div className="space-y-6">
          {hiddenCategories.size > 0 && (
            <div className="bg-accent-soft border border-line rounded-xl p-3 mb-4">
              <div className="text-sm font-medium mb-2 text-ink">Hidden Categories ({hiddenCategories.size}):</div>
              <div className="flex flex-wrap gap-2">
                {categories.filter(cat => hiddenCategories.has(cat.id)).map(cat => (
                  <button
                    key={cat.id}
                    className="bg-white border border-line hover:bg-gray-50 text-gray-700 px-3 py-1 rounded-lg text-sm transition"
                    onClick={() => setHiddenCategories(prev => {
                      const newSet = new Set(prev);
                      newSet.delete(cat.id);
                      return newSet;
                    })}
                  >
                    {cat.name} (show)
                  </button>
                ))}
              </div>
            </div>
          )}
          {hiddenProjects.size > 0 && (
            <div className="bg-accent-soft border border-line rounded-xl p-3 mb-4">
              <div className="text-sm font-medium mb-2 text-ink">Hidden Projects ({hiddenProjects.size}):</div>
              <div className="flex flex-wrap gap-2">
                {categories.flatMap(cat => cat.projects.filter(p => hiddenProjects.has(p.id))).map(p => (
                  <button
                    key={p.id}
                    className="bg-white border border-line hover:bg-gray-50 text-gray-700 px-3 py-1 rounded-lg text-sm transition"
                    onClick={() => setHiddenProjects(prev => {
                      const newSet = new Set(prev);
                      newSet.delete(p.id);
                      return newSet;
                    })}
                  >
                    {p.name} (show)
                  </button>
                ))}
              </div>
            </div>
          )}
          {categories.length === 0 ? (
            <div className="text-gray-400 text-sm text-center py-10">No categories yet. Add one above to get started.</div>
          ) : dualView ? (
            <>
              {!expandByDefault && (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  const targetId = projectInputs["__dual_cat"] || activeCategory?.id;
                  if (!targetId) return;
                  addProjectToCategory(targetId, projectInputs["__dual"] || "");
                  setProjectInputs(prev => ({ ...prev, __dual: "" }));
                }}
                className="flex gap-2"
              >
                <select
                  className="border border-line rounded-lg px-2 py-1.5 bg-white text-sm text-gray-600 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  value={projectInputs["__dual_cat"] || activeCategory?.id || ""}
                  onChange={e => setProjectInputs(prev => ({ ...prev, __dual_cat: e.target.value }))}
                  title="Category for the new project"
                >
                  {visibleCategories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  className="border border-line rounded-lg px-3 py-1.5 w-48 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
                  placeholder="New project name"
                  value={projectInputs["__dual"] || ""}
                  onChange={e => setProjectInputs(prev => ({ ...prev, __dual: e.target.value }))}
                  required
                />
                <button
                  className="bg-accent text-white px-3 py-1.5 rounded-lg text-sm hover:opacity-90 transition"
                  type="submit"
                  title="Add project"
                >
                  + Add
                </button>
              </form>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {renderDualPane(dualLeft, 0)}
                {renderDualPane(dualRight, 1)}
              </div>
            </>
          ) : (
            categories.map(cat => (
              cat.id === activeCategory?.id && (
              <div key={cat.id} className="border border-line rounded-2xl p-5 bg-white shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="relative">
                    <button
                      type="button"
                      className="flex items-center gap-1 text-base font-semibold tracking-tight text-ink"
                      onClick={() => setCategoryMenuOpen(open => !open)}
                      title="Choose category"
                    >
                      {cat.name}
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {categoryMenuOpen && (
                      <div className="absolute left-0 mt-1 min-w-40 bg-white border border-line rounded-lg shadow-lg z-20 overflow-hidden">
                        {visibleCategories.map(c => (
                          <div
                            key={c.id}
                            className="flex items-center hover:bg-accent-soft transition"
                          >
                            <button
                              type="button"
                              className={`flex-1 text-left px-3 py-1.5 text-sm ${c.id === cat.id ? 'font-semibold text-ink' : 'text-gray-700'}`}
                              onClick={() => {
                                setActiveCategoryId(c.id);
                                setCategoryMenuOpen(false);
                              }}
                            >
                              {c.name}
                            </button>
                            <button
                              type="button"
                              className={`px-2 py-1.5 ${defaultCategoryId === c.id ? 'text-amber-400' : 'text-gray-300 hover:text-amber-400'}`}
                              onClick={() => setDefaultCategory(defaultCategoryId === c.id ? null : c.id)}
                              title={defaultCategoryId === c.id ? "Default on page load (click to unset)" : "Open this category on page load"}
                            >
                              <svg className="w-4 h-4" fill={defaultCategoryId === c.id ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                              </svg>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      className="text-gray-500 hover:text-gray-700 hover:bg-gray-100 p-1.5 rounded-full transition"
                      onClick={() => setHiddenCategories(prev => new Set([...prev, cat.id]))}
                      title="Hide Category"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-4.803m5.596-3.856a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </button>
                    <button
                      className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-full transition"
                      onClick={() => {
                        if (window.confirm(`Are you sure you want to delete "${cat.name}" and all its projects?`)) {
                          deleteCategory(cat.id);
                        }
                      }}
                      title="Delete Category"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
                {cat.id === activeCategory?.id && (
                  <>
                    {!expandByDefault && (
                    <form onSubmit={(e) => { e.preventDefault(); addProjectToCategory(cat.id, projectInputs[cat.id] || ''); setProjectInputs(prev => ({...prev, [cat.id]: ''})); }} className="flex gap-2 mb-4 ml-4">
                      <input
                        className="border border-line rounded-lg px-3 py-1.5 w-48 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
                        placeholder="New project name"
                        value={projectInputs[cat.id] || ''}
                        onChange={e => setProjectInputs(prev => ({...prev, [cat.id]: e.target.value}))}
                        required
                      />
                      <button
                        className="bg-accent text-white px-3 py-1.5 rounded-lg text-sm hover:opacity-90 transition"
                        type="submit"
                        title="Add project"
                      >
                        + Add
                      </button>
                    </form>
                    )}
                <div className="space-y-4">
                      {cat.projects.length === 0 ? (
                        <div className="text-gray-400 text-sm ml-4">No projects in this category.</div>
                      ) : (
                        cat.projects.filter(p => !hiddenProjects.has(p.id)).map(p => (
                          <div key={p.id} className="relative">
                            <button
                              className="absolute top-3 right-3 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full z-10 p-1.5 transition"
                              onClick={() => setHiddenProjects(prev => new Set([...prev, p.id]))}
                              title="Hide Project"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-4.803m5.596-3.856a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                            </button>
                            <ProjectCard
                            key={p.id}
                            project={p}
                            onEdit={editProject}
                            onDelete={deleteProject}
                            onUpdateProject={updateProject}
                            selected={expandByDefault || selectedProjectId === p.id}
                            onSelect={() => setSelectedProjectId(selectedProjectId === p.id ? null : p.id)}
                            onEntryChange={(entry: Entry) => {
                              const updated = categories.map(c => ({
                                ...c,
                                projects: c.projects.map(proj => {
                                  if (proj.id !== p.id) return proj;
                                  const entries = proj.entries.filter(e => e.date !== entry.date);
                                  return { ...proj, entries: [...entries, entry] };
                                })
                              }));
                              setCategories(updated);
                              saveCategories(updated);
                            }}
                            onEntryDelete={(entryDate: string) => {
                              const updated = categories.map(c => ({
                                ...c,
                                projects: c.projects.map(proj => {
                                  if (proj.id !== p.id) return proj;
                                  const entries = proj.entries.filter(e => e.date !== entryDate);
                                  return { ...proj, entries };
                                })
                              }));
                              setCategories(updated);
                              saveCategories(updated);
                            }}
                          />
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
              )
            ))
          )}
        </div>
      </div>
    </main>
  );
}
