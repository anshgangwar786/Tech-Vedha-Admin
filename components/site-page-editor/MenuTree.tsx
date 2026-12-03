"use client";

// Menu editors for Dashboard → Menus → Header Menu / Footer Menu (siteMenuParts.ts). Same mechanism as the JMT admin:
// Main Menu entries with Child Menus, each entry a Heading (label only), a picked page or a Custom link.
// The notes under an entry say what the website will do with it (Tech-Vedha-frontend/lib/site.ts buildSite).

import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowRight, ChevronDown, Link2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, inputCls } from "@/components/homepage-editor/fields";
import { SITE_PAGES } from "@/app/lib/content/site-pages";
import { useAddedServices } from "@/hooks/useAddedServices";
import { MAX_LIST_LENGTH, isPlainObject, isSafeHref, type PlainObject } from "@/lib/sitePages/mergeContent";

interface LinkValue {
  label: string;
  href: string;
}
interface NavValue extends LinkValue {
  autoServices: boolean;
  children: LinkValue[];
}
interface LineValue {
  title: string;
  detail: string;
  href: string;
}
interface ServiceValue {
  number: string;
  wing: string;
  title: string;
  href: string;
  offerings: LineValue[];
}
interface ColumnValue {
  title: string;
  links: LinkValue[];
}

export interface MenuEditorProps {
  /** The whole "site" document. */
  content: PlainObject;
  onChange: (update: (prev: PlainObject) => PlainObject) => void;
}

// ── Pages to pick from ───────────────────────────────────────────────────────

interface LinkOption {
  href: string;
  label: string;
}

const LINK_OPTIONS_ID = "site-link-options";

const BASE_OPTIONS: LinkOption[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/services", label: "All services" },
  { href: "/site-map", label: "Sitemap" },
  { href: SITE_PAGES["service-marketing"].path, label: "Digital Marketing" },
  { href: SITE_PAGES["service-apps"].path, label: "App Development" },
];
const SECTION_OPTIONS: LinkOption[] = SITE_PAGES.site.defaults.sitemapPage.homeSections.map((section) => ({
  href: section.href,
  label: `Homepage: ${section.title}`,
}));

/** Pages and homepage sections a menu entry can link to: the fixed ones and the live pages of added services. */
function useLinkOptions(): { options?: LinkOption[]; datalist: ReactNode } {
  const { services, loaded } = useAddedServices();
  const options = useMemo(
    () => [
      ...BASE_OPTIONS,
      ...services.filter((s) => s.page).map((s) => ({ href: `/services/${s.slug}`, label: s.title })),
      ...SECTION_OPTIONS,
    ],
    [services],
  );
  return {
    // Until the added services are known, a link to one must not be reported as a missing page.
    options: loaded ? options : undefined,
    datalist: (
      <datalist id={LINK_OPTIONS_ID}>
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
      </datalist>
    ),
  };
}

/** True for a path on this website ("/x") that is not one of its pages — a 404. */
function isMissingPage(href: string, options: LinkOption[]): boolean {
  const value = href.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  const path = value.split(/[?#]/)[0].replace(/(.)\/+$/, "$1") || "/";
  return !options.some((o) => o.href === path);
}

const moveIn = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

let idSeq = 0;
const newId = () => `r${++idSeq}`;

/**
 * Stable React keys for a list edited here, so per-row state (open child menu,
 * entry mode, rename) moves with the row. Every add/move/remove goes through it.
 */
function useRowIds<T>(items: T[], onChange: (items: T[]) => void) {
  const [ids, setIds] = useState<string[]>(() => items.map(newId));
  const keys = items.map((_, i) => ids[i] ?? `row-${i}`);
  return {
    keys,
    add: (item: T) => {
      setIds([...keys, newId()]);
      onChange([...items, item]);
    },
    move: (from: number, to: number) => {
      setIds(moveIn(keys, from, to));
      onChange(moveIn(items, from, to));
    },
    remove: (index: number) => {
      setIds(keys.filter((_, i) => i !== index));
      onChange(items.filter((_, i) => i !== index));
    },
  };
}

// ── Small pieces ─────────────────────────────────────────────────────────────

function MoveButtons({ index, count, onMove, name }: { index: number; count: number; onMove: (to: number) => void; name: string }) {
  const cls = "h-8 w-8 p-0 text-muted-foreground hover:text-foreground";
  return (
    <div className="flex items-center">
      <Button type="button" variant="ghost" size="sm" className={cls} disabled={index === 0} onClick={() => onMove(index - 1)} title="Move up" aria-label={`Move ${name} up`}>
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button type="button" variant="ghost" size="sm" className={cls} disabled={index === count - 1} onClick={() => onMove(index + 1)} title="Move down" aria-label={`Move ${name} down`}>
        <ArrowDown className="h-4 w-4" />
      </Button>
    </div>
  );
}

function DeleteButton({ onClick, name }: { onClick: () => void; name: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      title="Delete"
      aria-label={`Delete ${name}`}
      className="h-9 w-9 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  );
}

/** Dropdown of the website's pages; `trigger` is the button that opens it. */
function PagePicker({ options, current, onPick, trigger }: { options?: LinkOption[]; current: string; onPick: (o: LinkOption) => void; trigger: ReactNode }) {
  if (!options) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
        {options.map((o) => (
          <DropdownMenuItem key={o.href} onSelect={() => onPick(o)} className={o.href === current ? "bg-accent" : undefined}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{o.label}</span>
              <span className="block truncate font-mono text-xs text-muted-foreground">{o.href}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const textLinkCls = "h-7 px-2 text-xs text-brand-link";

function Note({ warn, children }: { warn?: boolean; children: ReactNode }) {
  return (
    <p className={`flex items-start gap-1.5 text-xs ${warn ? "text-warning" : "text-muted-foreground"}`}>
      {warn ? <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" /> : <ArrowRight className="mt-px h-3 w-3 shrink-0" />}
      <span>{children}</span>
    </p>
  );
}

/** Which list an entry is in — the website treats each a little differently. */
type Place = "nav" | "navChild" | "service" | "line" | "footerLink";

/** What the website will do with this entry, as notes under it; null when there is nothing to say. */
function entryNotes(value: LinkValue, place: Place, hasDropdown: boolean, options?: LinkOption[]): ReactNode {
  const href = value.href.trim();
  if (href && !isSafeHref(href)) {
    return (
      <Note warn>
        The website can&apos;t use this link: start it with / (a page here), # (a homepage section), https://, mailto: or tel:.
        Saving is blocked until it is fixed.
      </Note>
    );
  }
  const notes: ReactNode[] = [];
  const linked = href !== "" && href !== "#";
  if (!value.label.trim()) notes.push(<Note key="label" warn>No label — the website does not show this entry.</Note>);
  if (linked && options && isMissingPage(href, options)) {
    notes.push(<Note key="404" warn>The website has no page here — visitors would get “page not found”.</Note>);
  }
  if (place === "nav" && !hasDropdown && !linked) {
    notes.push(<Note key="empty" warn>Hidden: give it a link or add child links.</Note>);
  }
  if (place === "nav" && hasDropdown && linked) {
    notes.push(<Note key="dd">On desktop this item opens its dropdown; its own link works in the phone menu only.</Note>);
  }
  if ((place === "navChild" || place === "footerLink") && !linked && value.label.trim()) {
    notes.push(<Note key="nolink" warn>No link — the website does not show this entry.</Note>);
  }
  if (place === "line" && !linked && value.label.trim()) {
    notes.push(<Note key="text">No link — shown as plain text on desktop, and not in the phone menu.</Note>);
  }
  if (place === "service" && !linked && value.label.trim()) {
    notes.push(<Note key="home">No link — opens the homepage.</Note>);
  }
  return notes.length ? <div className="space-y-0.5">{notes}</div> : null;
}

type Mode = "heading" | "page" | "custom";

/**
 * One menu entry. Starts as a picked page when its link is one of the website's
 * pages, a heading when it may be one (main navbar items) and has no link,
 * otherwise as a custom link; the buttons switch between them. Once the editor
 * types in a custom link it stays one.
 */
function MenuEntry({
  value,
  onChange,
  options,
  place,
  hasDropdown = false,
}: {
  value: LinkValue;
  onChange: (value: LinkValue) => void;
  options?: LinkOption[];
  place: Place;
  hasDropdown?: boolean;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [renaming, setRenaming] = useState(false);
  const allowHeading = place === "nav";
  const small = place !== "nav";
  const href = value.href.trim();
  const page = options?.find((o) => o.href === href);
  const derived: Mode = page ? "page" : allowHeading && (href === "" || href === "#") ? "heading" : "custom";
  const current = mode === "page" && !page ? "custom" : (mode ?? derived);
  const inputSize = small ? "h-9" : "h-10";
  const notes = entryNotes(value, place, hasDropdown, options);

  // Keep a label the editor typed; take the page's name if blank or still the old page's name.
  const pick = (o: LinkOption) => {
    const keep = value.label.trim() !== "" && value.label !== page?.label;
    onChange({ label: keep ? value.label : o.label, href: o.href });
    setMode("page");
  };

  if (current === "page") {
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-background px-3 py-2">
          <div className="min-w-0 flex-1 max-sm:basis-full">
            {renaming ? (
              <input
                autoFocus
                className={`${inputCls} h-8`}
                value={value.label}
                placeholder={page?.label}
                onChange={(e) => onChange({ ...value, label: e.target.value })}
                onBlur={() => setRenaming(false)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && setRenaming(false)}
              />
            ) : (
              <p className={`truncate font-medium text-foreground ${small ? "text-xs" : "text-sm"}`}>
                {value.label || <span className="text-muted-foreground">No label</span>}
              </p>
            )}
            <p className="flex items-center gap-1.5 truncate font-mono text-xs text-muted-foreground">
              <Link2 className="h-3 w-3 shrink-0" />
              {value.href}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 max-sm:ml-auto" title="Rename this entry in the menu" aria-label="Rename this entry in the menu" onClick={() => setRenaming((r) => !r)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <PagePicker
            options={options}
            current={href}
            onPick={pick}
            trigger={
              <Button type="button" variant="outline" size="sm" className="h-9 text-xs">
                Change <ChevronDown className="ml-1 h-3.5 w-3.5" />
              </Button>
            }
          />
        </div>
        {notes}
        <Button type="button" variant="ghost" size="sm" className={textLinkCls} onClick={() => setMode("custom")}>
          <Link2 className="mr-1 h-3 w-3" /> Use a custom link instead
        </Button>
      </div>
    );
  }

  const pickTrigger = (text: string) => (
    <Button type="button" variant="ghost" size="sm" className={textLinkCls}>
      <Search className="mr-1 h-3 w-3" /> {text}
    </Button>
  );

  if (current === "heading") {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label className="text-sm font-medium text-foreground">Heading — opens its children, goes nowhere on click</label>
          <div className="flex flex-wrap">
            <PagePicker options={options} current={href} onPick={pick} trigger={pickTrigger("Attach a page instead")} />
            <Button type="button" variant="ghost" size="sm" className={textLinkCls} onClick={() => setMode("custom")}>
              <Link2 className="mr-1 h-3 w-3" /> Use a custom link
            </Button>
          </div>
        </div>
        <input className={`${inputCls} ${inputSize}`} value={value.label} placeholder="e.g. Services" onChange={(e) => onChange({ ...value, label: e.target.value })} />
        {notes ?? <p className="text-xs text-muted-foreground">Add child items below — this is what the visitor opens to see them.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <label className={`font-medium text-foreground ${small ? "text-xs" : "text-sm"}`}>Custom link</label>
        <div className="flex flex-wrap">
          <PagePicker options={options} current={href} onPick={pick} trigger={pickTrigger("Pick a page instead")} />
          {allowHeading && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={textLinkCls}
              onClick={() => {
                onChange({ ...value, href: "" });
                setMode("heading");
              }}
            >
              Make it a heading
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input className={`${inputCls} ${inputSize}`} value={value.label} placeholder="Label shown in the menu" onChange={(e) => onChange({ ...value, label: e.target.value })} />
        <input
          className={`${inputCls} ${inputSize} font-mono`}
          value={value.href}
          placeholder="https://… or /a-path"
          list={options ? LINK_OPTIONS_ID : undefined}
          onChange={(e) => {
            setMode("custom"); // keep this a custom link even when the text matches a page
            onChange({ ...value, href: e.target.value });
          }}
        />
      </div>
      {notes ?? <p className="text-xs text-muted-foreground">Nothing checks a custom link — a wrong path gives visitors a 404.</p>}
    </div>
  );
}

/** Indented child list with its own header and "Add" button. */
function ChildList<T>({
  title = "Child Menu",
  addLabel = "Add Child",
  items,
  onChange,
  blank,
  nameOf,
  extra,
  render,
}: {
  title?: string;
  addLabel?: string;
  items: T[];
  onChange: (items: T[]) => void;
  blank: () => T;
  nameOf: (item: T) => string;
  extra?: ReactNode;
  render: (item: T, update: (item: T) => void) => ReactNode;
}) {
  const rows = useRowIds(items, onChange);
  return (
    <div className="ml-1 space-y-4 border-l-2 border-primary/30 pl-3 sm:ml-4 sm:pl-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-foreground-light">
          {title} <span className="text-xs font-normal text-muted-foreground">{items.length}</span>
        </h3>
        <Button type="button" size="sm" className="h-8 text-xs" disabled={items.length >= MAX_LIST_LENGTH} onClick={() => rows.add(blank())}>
          <Plus className="mr-1 h-3 w-3" /> {addLabel}
        </Button>
      </div>
      {extra}
      {items.map((item, i) => {
        const name = nameOf(item) || `entry ${i + 1}`;
        return (
          <div key={rows.keys[i]} className="space-y-2 rounded-lg border bg-card p-3 sm:p-4">
            {render(item, (next) => onChange(items.map((c, j) => (j === i ? next : c))))}
            <div className="flex items-center justify-end gap-1">
              <MoveButtons index={i} count={items.length} onMove={(to) => rows.move(i, to)} name={name} />
              <DeleteButton
                name={name}
                onClick={() => {
                  if (window.confirm(`Delete "${name}"?`)) rows.remove(i);
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const mainCardCls = "space-y-5 rounded-lg border bg-muted/40 p-3 sm:p-5";
const blankLink = (): LinkValue => ({ label: "", href: "" });

function AutoServices({ checked, onChange, note }: { checked: boolean; onChange: (checked: boolean) => void; note: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        List published service pages in this dropdown
        <span className="block text-xs text-muted-foreground">{note}</span>
      </span>
    </label>
  );
}

const sectionOf = (content: PlainObject, key: string): PlainObject => (isPlainObject(content[key]) ? content[key] : {});

/** Sets fields of one top-level section, always on top of the newest content. */
const patchSection = (onChange: MenuEditorProps["onChange"], key: string, patch: PlainObject) =>
  onChange((prev) => ({ ...prev, [key]: { ...sectionOf(prev, key), ...patch } }));

// ── Header ───────────────────────────────────────────────────────────────────

/** Header menu: the "Services" drop-down first (as on the website), then the other main menu items. */
export function HeaderMenuEditor({ content, onChange }: MenuEditorProps) {
  const { options, datalist } = useLinkOptions();
  const header = sectionOf(content, "header");
  const patch = (fields: PlainObject) => patchSection(onChange, "header", fields);
  const nav = (header.links ?? []) as NavValue[];
  const setNav = (links: NavValue[]) => patch({ links });
  const rows = useRowIds(nav, setNav);
  /** Child menus opened with "Add Child Menu" before they have any links, by row key. */
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-3">
      {datalist}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Items without a label are hidden. “Services” always comes first.</p>
        <Button
          type="button"
          size="sm"
          disabled={nav.length >= MAX_LIST_LENGTH}
          onClick={() => rows.add({ ...blankLink(), autoServices: false, children: [] })}
        >
          <Plus className="mr-1 h-4 w-4" /> Add Main Menu
        </Button>
      </div>

      <div className={mainCardCls}>
        <div className="space-y-2">
          <label htmlFor="services-menu-label" className="text-sm font-medium text-foreground">
            Heading — opens the services dropdown, goes nowhere on click
          </label>
          <input
            id="services-menu-label"
            className={`${inputCls} h-10`}
            value={String(header.servicesLabel ?? "")}
            placeholder="e.g. Services"
            onChange={(e) => patch({ servicesLabel: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">If the dropdown has no services, this item is hidden.</p>
        </div>
        <ChildList<ServiceValue>
          items={(header.menuServices ?? []) as ServiceValue[]}
          onChange={(menuServices) => patch({ menuServices })}
          blank={() => ({ number: "", wing: "", title: "", href: "", offerings: [] })}
          nameOf={(service) => service.title}
          extra={
            <AutoServices
              checked={header.autoServices === true}
              onChange={(autoServices) => patch({ autoServices })}
              note="Every published service page without an entry below is added after them automatically."
            />
          }
          render={(service, update) => (
            <div className="space-y-3">
              <MenuEntry
                value={{ label: service.title, href: service.href }}
                onChange={(link) => update({ ...service, title: link.label, href: link.href })}
                options={options}
                place="service"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Number">
                  <input className={inputCls} value={service.number} placeholder="e.g. 01" onChange={(e) => update({ ...service, number: e.target.value })} />
                </Field>
                <Field label="Small label above the name">
                  <input className={inputCls} value={service.wing} placeholder="e.g. Foot traffic" onChange={(e) => update({ ...service, wing: e.target.value })} />
                </Field>
              </div>
              <ChildList<LineValue>
                title="Lines under this service"
                addLabel="Add Line"
                items={service.offerings}
                onChange={(offerings) => update({ ...service, offerings })}
                blank={() => ({ title: "", detail: "", href: "" })}
                nameOf={(line) => line.title}
                render={(line, updateLine) => (
                  <>
                    <MenuEntry
                      value={{ label: line.title, href: line.href }}
                      onChange={(link) => updateLine({ ...line, title: link.label, href: link.href })}
                      options={options}
                      place="line"
                    />
                    <input
                      className={inputCls}
                      value={line.detail}
                      aria-label="Small text under the line"
                      placeholder="Small text under the line (optional)"
                      onChange={(e) => updateLine({ ...line, detail: e.target.value })}
                    />
                  </>
                )}
              />
            </div>
          )}
        />
      </div>

      {nav.map((item, i) => {
        const key = rows.keys[i];
        const name = item.label || `menu item ${i + 1}`;
        const hasChildren = item.children.length > 0 || item.autoServices || Boolean(opened[key]);
        // What the website shows as a dropdown: child links with a label and a link, or the service pages.
        const hasDropdown = item.autoServices || item.children.some((c) => c.label.trim() && c.href.trim() && c.href.trim() !== "#");
        const update = (fields: Partial<NavValue>) => setNav(nav.map((it, j) => (j === i ? { ...it, ...fields } : it)));
        return (
          <div key={key} className={mainCardCls}>
            <MenuEntry value={item} onChange={({ label, href }) => update({ label, href })} options={options} place="nav" hasDropdown={hasDropdown} />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <MoveButtons index={i} count={nav.length} onMove={(to) => rows.move(i, to)} name={name} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                onClick={() => {
                  if (!hasChildren) return setOpened((o) => ({ ...o, [key]: true }));
                  if (item.children.length && !window.confirm(`Remove the ${item.children.length} child link(s) of "${name}"?`)) return;
                  update({ children: [], autoServices: false });
                  setOpened((o) => ({ ...o, [key]: false }));
                }}
              >
                {hasChildren ? "Remove Child Menu" : "Add Child Menu"}
              </Button>
              <DeleteButton
                name={name}
                onClick={() => {
                  if (item.children.length && !window.confirm(`Delete "${name}" and its ${item.children.length} child link(s)?`)) return;
                  rows.remove(i);
                }}
              />
            </div>
            {hasChildren && (
              <ChildList<LinkValue>
                items={item.children}
                onChange={(children) => update({ children })}
                blank={blankLink}
                nameOf={(child) => child.label}
                extra={
                  <AutoServices
                    checked={item.autoServices}
                    onChange={(autoServices) => update({ autoServices })}
                    note="Every published service page shows here automatically, before the links below; a link with the same label is skipped."
                  />
                }
                render={(child, updateChild) => <MenuEntry value={child} onChange={updateChild} options={options} place="navChild" />}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Footer ───────────────────────────────────────────────────────────────────

/** Footer link columns: a heading each, with its links. */
export function FooterColumnsEditor({ content, onChange }: MenuEditorProps) {
  const { options, datalist } = useLinkOptions();
  const columns = (sectionOf(content, "footer").columns ?? []) as ColumnValue[];
  const setColumns = (next: ColumnValue[]) => patchSection(onChange, "footer", { columns: next });
  const rows = useRowIds(columns, setColumns);

  return (
    <div className="space-y-3">
      {datalist}
      <div className="flex justify-end">
        <Button type="button" size="sm" disabled={columns.length >= MAX_LIST_LENGTH} onClick={() => rows.add({ title: "", links: [] })}>
          <Plus className="mr-1 h-4 w-4" /> Add Main Menu
        </Button>
      </div>
      {columns.map((column, i) => {
        const name = column.title || `column ${i + 1}`;
        const update = (fields: Partial<ColumnValue>) => setColumns(columns.map((c, j) => (j === i ? { ...c, ...fields } : c)));
        return (
          <div key={rows.keys[i]} className={mainCardCls}>
            <div className="space-y-2">
              <label htmlFor={`footer-col-${rows.keys[i]}`} className="text-sm font-medium text-foreground">
                Heading — the column title, goes nowhere on click
              </label>
              <input
                id={`footer-col-${rows.keys[i]}`}
                className={`${inputCls} h-10`}
                value={column.title}
                placeholder="e.g. Company"
                onChange={(e) => update({ title: e.target.value })}
              />
              {!column.title.trim() && <Note warn>No title — the website does not show this column.</Note>}
              {column.links.length === 0 && <Note warn>No links — the website does not show this column.</Note>}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <MoveButtons index={i} count={columns.length} onMove={(to) => rows.move(i, to)} name={name} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9"
                disabled={column.links.length === 0}
                onClick={() => {
                  if (window.confirm(`Remove all ${column.links.length} link(s) of "${name}"?`)) update({ links: [] });
                }}
              >
                Remove Child Menu
              </Button>
              <DeleteButton
                name={name}
                onClick={() => {
                  if (column.links.length && !window.confirm(`Delete "${name}" and its ${column.links.length} link(s)?`)) return;
                  rows.remove(i);
                }}
              />
            </div>
            <ChildList<LinkValue>
              items={column.links}
              onChange={(links) => update({ links })}
              blank={blankLink}
              nameOf={(link) => link.label}
              render={(link, updateLink) => <MenuEntry value={link} onChange={updateLink} options={options} place="footerLink" />}
            />
          </div>
        );
      })}
      {columns.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No columns. Click &quot;Add Main Menu&quot;.</p>}
    </div>
  );
}
