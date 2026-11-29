"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Building2, FileSearch, Search, X } from "lucide-react";
import type { DashboardProject, SearchSelection } from "./types";

type GlobalSearchProps = {
  projects: DashboardProject[];
  onSelect: (selection: SearchSelection) => void;
};

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "ig"));
  return (
    <>
      {parts.map((part, index) => part.toLowerCase() === query.trim().toLowerCase()
        ? <mark key={`${part}-${index}`} className="rounded bg-blue-100 px-0.5 text-blue-900">{part}</mark>
        : <span key={`${part}-${index}`}>{part}</span>)}
    </>
  );
}

export function GlobalSearch({ projects, onSelect }: GlobalSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = "global-search-results";

  const customerNames = useMemo(
    () => Array.from(new Set(projects.map((project) => project.client))),
    [projects]
  );
  const projectMatches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized
      ? projects.filter((project) => `${project.name} ${project.client}`.toLocaleLowerCase().includes(normalized))
      : [];
  }, [projects, query]);
  const customerMatches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return normalized
      ? customerNames.filter((customerName) => customerName.toLocaleLowerCase().includes(normalized))
      : [];
  }, [customerNames, query]);
  const totalMatches = projectMatches.length + customerMatches.length;

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  function choose(selection: SearchSelection) {
    onSelect(selection);
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === "ArrowDown" && totalMatches > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (index + 1) % totalMatches);
    } else if (event.key === "ArrowUp" && totalMatches > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => index <= 0 ? totalMatches - 1 : index - 1);
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      if (activeIndex < projectMatches.length) {
        choose({ type: "project", project: projectMatches[activeIndex] });
      } else {
        choose({ type: "customer", customerName: customerMatches[activeIndex - projectMatches.length] });
      }
    }
  }

  const activeDescendant = activeIndex >= 0 ? `global-search-option-${activeIndex}` : undefined;
  let resultIndex = 0;

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1 sm:max-w-md">
      <label htmlFor="global-search" className="sr-only">Search available projects and customers</label>
      <div className={`flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5 transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 ${open ? "border-blue-300" : "border-slate-200"}`}>
        <Search size={17} className="shrink-0 text-slate-400" aria-hidden="true" />
        <input
          ref={inputRef}
          id="global-search"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search projects or customers"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? activeDescendant : undefined}
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(-1);
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div id={listId} role="listbox" aria-label="Search results" className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-40 max-h-[min(70vh,28rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          {!query.trim() ? (
            <p className="px-3 py-4 text-sm text-slate-500">Type to search the projects and customers available to your account.</p>
          ) : totalMatches === 0 ? (
            <div className="px-3 py-7 text-center">
              <FileSearch size={22} className="mx-auto text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No matching records</p>
              <p className="mt-1 text-xs text-slate-500">Try another project or customer name.</p>
            </div>
          ) : (
            <>
              {projectMatches.length > 0 && (
                <div role="group" aria-label="Projects">
                  <p aria-hidden="true" className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Projects</p>
                  {projectMatches.map((project) => {
                    const index = resultIndex++;
                    return (
                      <button
                        type="button"
                        key={project.id}
                        id={`global-search-option-${index}`}
                        role="option"
                        tabIndex={-1}
                        aria-selected={activeIndex === index}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => choose({ type: "project", project })}
                        className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${activeIndex === index ? "bg-blue-50" : "hover:bg-slate-50"}`}
                      >
                        <span className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700"><FileSearch size={16} aria-hidden="true" /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-800"><Highlight text={project.name} query={query} /></span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">Client: <Highlight text={project.client} query={query} /></span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {customerMatches.length > 0 && (
                <div role="group" aria-label="Customers">
                  <p aria-hidden="true" className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Customers</p>
                  {customerMatches.map((customerName) => {
                    const index = resultIndex++;
                    return (
                      <button
                        type="button"
                        key={customerName}
                        id={`global-search-option-${index}`}
                        role="option"
                        tabIndex={-1}
                        aria-selected={activeIndex === index}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => choose({ type: "customer", customerName })}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${activeIndex === index ? "bg-blue-50" : "hover:bg-slate-50"}`}
                      >
                        <span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Building2 size={16} aria-hidden="true" /></span>
                        <span className="truncate text-sm font-semibold text-slate-800"><Highlight text={customerName} query={query} /></span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="px-3 pb-2 pt-3 text-[11px] text-slate-400">Searching currently loaded projects and customers.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
