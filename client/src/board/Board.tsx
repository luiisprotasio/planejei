import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import {
  addNextPeriod,
  canRemovePeriod,
  changeIntendedCourse,
  emptyPeriod,
  isDone,
  movePeriod,
  removePeriod,
  semesterHours,
  semesterLimit,
  setCurrentPeriod,
  withPast,
} from "../../../shared/plan.ts";
import type { Catalog, Pathway, Plan, Profile, Version } from "../../../shared/types.ts";
import { nameOf, readableName } from "../home/facade.ts";
import { CORE, startedInCore, type Intended } from "../plan/core.ts";
import { IntendedCourse, IntendedCourseInvite, intendedName } from "../plan/IntendedCourse.tsx";
import { generalCoreName, issueText, outsideText, planIssues, type PlanIssue } from "../plan/issues.ts";
import { count, hoursText } from "../plan/labels.ts";
import { Notice, UnknownLimit } from "../plan/Notice.tsx";
import { DOUBLE_TAP } from "../plan/PlanPage.tsx";
import { PlanStatus } from "../plan/PlanStatus.tsx";
import { Warning } from "../plan/Warning.tsx";
import { reducedMotion } from "../subjects/motion.ts";
import type { Theme } from "../theme.ts";
import { AddSheet } from "./AddSheet.tsx";
import { Arrows } from "./Arrows.tsx";
import { prerequisiteLinks } from "./arrows.ts";
import { watchPlan } from "./boardMotion.ts";
import { columnCount, moveSubject, periodLabel } from "./columns.ts";
import { checkConsistency } from "../../../shared/consistency.ts";
import { startColumnDrag, startDrag } from "./drag.ts";
import { holdToDrag } from "./hold.ts";
import { ExportImportSheet } from "./ExportImportSheet.tsx";
import { MobileList, readMobileView, saveMobileView, type MobileView } from "./MobileList.tsx";
import { PlanMap } from "./map/PlanMap.tsx";
import { prerequisitePath } from "./path.ts";
import { SubjectSheet } from "./SubjectSheet.tsx";
import { type Note, Undo, useUndoNote } from "./Undo.tsx";
import { VerifyPlan } from "./VerifyPlan.tsx";
import "./board.css";

type Props = {
  catalog: Catalog;
  profiles: Profile[];
  theme: Theme;
  plan: Plan;
  /** Saves at once. */
  onPlanChange(plan: Plan): void;
};

export function Board(props: Props) {
  const { catalog, plan } = props;
  const course = catalog.courses.find(({ id }) => id === plan.course);
  const version = course?.versions.find(({ id }) => id === plan.version);
  const pathway = version?.pathways.find(({ id }) => id === plan.pathway);
  if (!course || !version || !pathway) {
    return (
      <Notice>O currículo deste plano não está mais no catálogo. Não apaguei nada: o plano continua guardado.</Notice>
    );
  }
  return <Columns {...props} courseName={course.name} version={version} pathway={pathway} />;
}

type ColumnsProps = Props & { courseName: string; version: Version; pathway: Pathway };
type Open = { code: string; column: number };

const MOBILE = "(max-width: 600px)";
const isMobileScreen = () => (typeof matchMedia === "function" ? matchMedia(MOBILE).matches : false);
function subscribeMobile(onChange: () => void) {
  if (typeof matchMedia !== "function") return () => {};
  const query = matchMedia(MOBILE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function Columns({ catalog, profiles, theme, plan: stored, onPlanChange, courseName, version, pathway }: ColumnsProps) {
  // Plans of the version on the air have no past columns. Nothing is written until a change.
  const plan = withPast(catalog, stored);
  const past = plan.past!;
  const columns = [...past, ...plan.semesters];
  const current = past.length;
  const mobile = useSyncExternalStore(subscribeMobile, isMobileScreen);

  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const intended = useRef<HTMLSelectElement>(null);
  const period = useRef<HTMLSelectElement>(null);
  const dragged = useRef(false);
  /** When the last change happened: blocks the second tap of an accidental double tap. */
  const guarded = useRef(-Infinity);
  /** The column that got the subject in the last change. The handlers that ask may hold the plan of before it. */
  const landed = useRef<number | undefined>(undefined);

  const [card, setCard] = useState<Open | null>(null);
  const [adding, setAdding] = useState<{ column: number | null } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  /** Under the mouse, or focused by the keyboard. On a touch screen the path is of the selected one. */
  const [pointed, setPointed] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moveMenu, setMoveMenu] = useState<number | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>(() => readMobileView());
  const [openPeriods, setOpenPeriods] = useState<Set<number>>(
    () => new Set([current, ...(current + 1 < columns.length ? [current + 1] : [])]),
  );
  /** Which periods were open before a change that renumbered them, for Desfazer. */
  const openBefore = useRef(new WeakMap<Plan, Set<number>>());
  const fabMenu = usePresence(menuOpen);
  const shownMoveMenu = usePresenceValue(moveMenu);
  const { stack, say, leave, undone, hush } = useUndoNote();

  function chooseMobileView(next: MobileView) {
    setMobileView(next);
    setSelected(null);
    saveMobileView(next);
  }

  function togglePeriod(column: number) {
    setOpenPeriods((prev) => {
      const next = new Set(prev);
      if (next.has(column)) next.delete(column);
      else next.add(column);
      return next;
    });
  }

  function ensurePeriodOpen(column: number) {
    setOpenPeriods((prev) => (prev.has(column) ? prev : new Set([...prev, column])));
  }

  function reorderOpen(reorder: (order: number[]) => void) {
    const order = columns.map((_, column) => column);
    reorder(order);
    openBefore.current.set(stored, openPeriods);
    setOpenPeriods((prev) => new Set(order.flatMap((before, now) => (prev.has(before) ? [now] : []))));
  }

  const issues = planIssues(catalog, pathway, plan);
  const target = pointed ?? selected;
  const path = target === null ? null : prerequisitePath(pathway, columns, target, current, new Set(plan.completed));
  const onPath = new Set(path?.edges.flatMap(({ from, to }) => [from, to]));
  const inPath = new Set(path?.edges.map(({ from, to }) => `${from}>${to}`));
  const ghosts = useFading(path?.ghosts ?? [], ({ code, column }) => `${code}/${column}`);
  const ghostEdges = useFading(path?.edges.filter(({ ghost }) => ghost) ?? [], ({ from, to }) => `${from}>${to}`);
  const links = prerequisiteLinks(pathway, columns).map((link) => ({
    ...link,
    on: inPath.has(`${link.from}>${link.to}`),
    // Dashed exactly when the plan says that it is missing, wherever the two cards are.
    late: issues.some(
      (issue) => issue.code === link.to && issue.kind === "missing_prerequisite" && issue.missing.includes(link.from),
    ),
  }));

  const ghostLinks = ghostEdges.map(({ item: { from, to }, leaving }) => ({
    from,
    to,
    late: false,
    on: !leaving,
    ghost: true,
    leaving,
  }));

  const limit = semesterLimit(catalog, plan);
  const overLimit = version.maxSemesters !== null && columns.length > version.maxSemesters;
  const inCore = startedInCore(plan);
  // Who started in the core stays there: the intended course is in its own field.
  const title = inCore ? (catalog.courses.find(({ id }) => id === CORE)?.name ?? courseName) : courseName;
  const planned = plan.semesters.reduce(
    (total, codes, semester) => total + codes.filter((code) => !isDone(plan, code, current + semester)).length,
    0,
  );
  const inSemesters = new Set(plan.semesters.flat());
  const toPlan = Object.entries(pathway.subjects).filter(
    ([code, { period }]) => period !== null && !plan.completed.includes(code) && !inSemesters.has(code),
  ).length;

  const columnElement = (column: number) => board.current?.querySelector<HTMLElement>(`[data-column="${column}"]`);
  const cardIn = (column: number, code: string) =>
    [...(columnElement(column)?.querySelectorAll<HTMLElement>("[data-subject]") ?? [])].find(
      (element) => element.dataset.subject === code,
    );
  const addButton = (column: number) => columnElement(column)?.querySelector<HTMLElement>(".kol-add");
  const handleOf = (column: number) => columnElement(column)?.querySelector<HTMLElement>(".kol-handle");
  const undoButton = () => root.current?.querySelector<HTMLElement>(".undo-actions:not([inert]) .undo-action");

  /** `sideways`: only the board scrolls, and the page stays where it is. */
  function reveal(element: HTMLElement | null | undefined, sideways = false) {
    if (!element) return;
    const behavior: ScrollBehavior = reducedMotion() ? "auto" : "smooth";
    // Without layout (e.g. jsdom), fall back to scrollIntoView.
    if (element.offsetWidth === 0 && element.offsetHeight === 0) {
      element.scrollIntoView?.({ behavior, block: "nearest", inline: "nearest" });
      return;
    }
    const el = layoutPosition(element);
    const box = scroller.current;
    if (box && box.contains(element)) {
      const origin = layoutPosition(box);
      const left = el.left - origin.left;
      const right = left + element.offsetWidth;
      const margin = 16;
      let target = box.scrollLeft;
      if (right + margin > box.scrollLeft + box.clientWidth) {
        target = Math.max(0, right + margin - box.clientWidth);
      } else if (left - margin < box.scrollLeft) {
        target = Math.max(0, left - margin);
      }
      if (target !== box.scrollLeft) {
        if (typeof box.scrollTo === "function") box.scrollTo({ left: target, behavior });
        else box.scrollLeft = target;
      }
    }
    if (sideways) return;
    const top = el.top;
    const bottom = top + element.offsetHeight;
    const topMargin = 24;
    const bottomMargin = Math.max(Math.min(Math.round(window.innerHeight * 0.35), 144), coveredByNotices());
    let targetY = window.scrollY;
    if (top - topMargin < window.scrollY) {
      targetY = Math.max(0, top - topMargin);
    } else if (bottom + bottomMargin > window.scrollY + window.innerHeight) {
      targetY = Math.max(0, bottom + bottomMargin - window.innerHeight);
    }
    if (targetY !== window.scrollY) window.scrollTo?.({ top: targetY, behavior });
  }

  /** How much of the bottom of a phone the notices take. On a wide screen they are in a corner. */
  function coveredByNotices() {
    const toast = root.current?.querySelector<HTMLElement>(".board-toast");
    if (!toast || toast.offsetWidth <= window.innerWidth / 2) return 0;
    // By the cards: the rows are still growing right after a change.
    const cards = [...toast.querySelectorAll<HTMLElement>(".toast-slot:not(.leaving):not([data-crowded]) .undo")];
    if (cards.length === 0) return 0;
    const below = window.innerHeight - toast.getBoundingClientRect().bottom;
    return cards.reduce((total, card) => total + card.offsetHeight + 8, below);
  }

  /** A window gives the focus back as it leaves, and on a phone that can be under the notices. */
  function uncoverFocus() {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && board.current?.contains(focused) && coveredByNotices()) reveal(focused);
  }

  function focusOn(element: HTMLElement | null | undefined) {
    element?.focus({ preventScroll: true });
    reveal(element);
  }

  function ignoreDoubleTap(event: ReactMouseEvent) {
    // The keyboard has no detail; Desfazer and Fechar are never blocked.
    if (event.detail === 0 || performance.now() - guarded.current > DOUBLE_TAP) return;
    if ((event.target as Element).closest(".undo, .sheet-close")) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function ignoreDoubleTapMouseDown(event: ReactMouseEvent) {
    // Keep focus on the moved handle when an accidental second tap lands on a card behind the closed menu.
    if (performance.now() - guarded.current > DOUBLE_TAP) return;
    if ((event.target as Element).closest(".undo, .sheet-close")) return;
    event.preventDefault();
  }

  // Before the first paint: the current period must be in sight, whole.
  useLayoutEffect(() => {
    const box = scroller.current;
    const column = columnElement(current);
    if (!box || !column) return;
    const at = column.getBoundingClientRect();
    const left = at.left - box.getBoundingClientRect().left + box.scrollLeft;
    box.scrollLeft = Math.max(0, Math.min(left - 16, left + at.width + 16 - box.clientWidth));
    // When the board opens or returns from mobile to desktop columns.
  }, [mobile]);

  // The card that was pointed at left with the other view, and says nothing as it goes.
  useLayoutEffect(() => setPointed(null), [mobile]);

  // Below the cards of its period, or over the last ones when there is no room in sight.
  useLayoutEffect(() => {
    if (!board.current || !scroller.current) return;
    const height = board.current.style.minHeight;
    if (ghosts.length === 0) {
      if (!height) return;
      board.current!.style.minHeight = "";
      // At the end of the page, shrinking would scroll it and take the card from under the mouse.
      const page = document.documentElement;
      if (page.scrollHeight < window.scrollY + window.innerHeight) board.current!.style.minHeight = height;
      return;
    }
    const box = scroller.current!;
    const floating = [...board.current!.querySelectorAll<HTMLElement>("[data-column]")].flatMap((column) => {
      const cards = [...column.querySelectorAll<HTMLElement>(".kard-ghost:not(.leaving)")];
      const height = cards.reduce((total, card) => total + card.offsetHeight + 10, 0);
      return cards.length > 0 ? [{ column, cards, height }] : [];
    });
    const needed = Math.max(0, ...floating.map(({ column, height }) => column.offsetHeight + 10 + height));
    if (needed > board.current!.offsetHeight) board.current!.style.minHeight = `${needed}px`;
    const visible = box.getBoundingClientRect();
    const bottom = Math.min(visible.top + box.clientTop + box.clientHeight, window.innerHeight) - 12;
    for (const { column, cards, height } of floating) {
      const below = column.offsetHeight + 10;
      const inSight = Math.max(0, bottom - column.getBoundingClientRect().top - height);
      // Never over the subject that needs them.
      let top = column.querySelector(`[data-subject="${CSS.escape(target ?? "")}"]`) ? below : Math.min(below, inSight);
      for (const card of cards) {
        card.style.top = `${top}px`;
        top += card.offsetHeight + 10;
      }
    }
  });

  useLayoutEffect(() => {
    if (moveMenu === null) return;
    const col = columnElement(moveMenu);
    const menuEl = col?.querySelector<HTMLElement>(".kol-move-menu");
    const headEl = col?.querySelector<HTMLElement>(".kol-head");
    const handleEl = col?.querySelector<HTMLElement>(".kol-handle");
    const box = scroller.current;
    if (!menuEl || !headEl || !handleEl || !box) return;
    const menuWidth = menuEl.offsetWidth;
    if (menuWidth === 0) return;

    const scrollerRect = box.getBoundingClientRect();
    const headRect = headEl.getBoundingClientRect();
    const handleRect = handleEl.getBoundingClientRect();
    const margin = 8;
    const visibleLeft = Math.max(margin, scrollerRect.left + margin);
    const visibleRight = Math.min(window.innerWidth - margin, scrollerRect.right - margin);
    const maxLeft = Math.max(visibleLeft, visibleRight - menuWidth);
    const clampedLeft = Math.min(Math.max(headRect.left, visibleLeft), maxLeft);
    const offset = Math.round(clampedLeft - headRect.left);
    const handleCenter = handleRect.left + handleRect.width / 2;
    const originX = Math.max(0, Math.min(menuWidth, Math.round(handleCenter - clampedLeft)));

    menuEl.style.left = `${offset}px`;
    menuEl.style.setProperty("--pop-origin", `${originX}px top`);

    // The board cuts what goes past its height, so it makes room for the whole menu while it is open.
    const room = headRect.top - scrollerRect.top + menuEl.offsetTop + menuEl.offsetHeight + MENU_SHADOW;
    box.style.minHeight = `${Math.ceil(room)}px`;
    menuEl.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [moveMenu]);

  // The room goes only after the exit animation, or the leaving menu would be cut.
  useLayoutEffect(() => {
    if (shownMoveMenu.value === null && scroller.current) scroller.current.style.minHeight = "";
  }, [shownMoveMenu.value]);

  useEffect(() => {
    if (!menuOpen && moveMenu === null) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (menuOpen && !menu.current?.contains(target) && !fab.current?.contains(target)) setMenuOpen(false);
      if (moveMenu !== null && !(target as Element).closest?.(".kol-move")) setMoveMenu(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen, moveMenu]);

  /** Saves, redraws and announces before it returns: whoever calls may move the focus right after. */
  function change(next: Plan, message: string, focus?: Note["focus"]) {
    const nextPathway = catalog.courses
      .find(({ id }) => id === next.course)
      ?.versions.find(({ id }) => id === next.version)
      ?.pathways.find(({ id }) => id === next.pathway);
    const warnings = newWarnings(issues, planIssues(catalog, nextPathway, next));
    // Another course may change warnings everywhere. They only fade, and nothing slides.
    const settle = root.current && watchPlan(root.current, next.course === plan.course);
    const suffix = warnings === 0 ? "" : ` ${count(warnings, "aviso novo", "avisos novos")} no plano.`;
    landed.current = undefined;
    if (typeof focus === "object" && focus.code !== undefined) {
      const times = (codes: string[] = []) => codes.filter((code) => code === focus.code).length;
      const after = withPast(catalog, next);
      const index = [...after.past!, ...after.semesters].findIndex((codes, i) => times(codes) > times(columns[i]));
      if (index >= 0) landed.current = index;
    }
    guarded.current = performance.now();
    flushSync(() => {
      onPlanChange(next);
      if (landed.current !== undefined) ensurePeriodOpen(landed.current);
      say(message + suffix, stored, focus);
    });
    settle?.();
  }

  function expireNote(expiredNote: Note, reason: "timeout" | "close" = "timeout") {
    const hadFocus = Boolean(document.activeElement?.closest(`[data-note="${expiredNote.id}"]`));
    flushSync(() => leave(expiredNote.id));
    if (!hadFocus) return;
    const inSheet = root.current?.querySelector<HTMLElement>("dialog[open]");
    if (inSheet?.isConnected) return inSheet.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true });
    const { focus } = expiredNote;
    const target =
      focus === "course"
        ? intended.current
        : focus === "period"
          ? period.current
          : !focus
            ? fab.current
            : focus.handle
              ? (handleOf(focus.column) ?? addButton(focus.column) ?? fab.current)
              : ((focus.code === undefined ? undefined : cardIn(focus.column, focus.code)) ??
              addButton(focus.column) ??
              addButton(Math.max(0, focus.column - 1)) ??
              fab.current);
    // Auto-expire must never jump the scroll position; closing via × may scroll to the target, except to the
    // field of the current period.
    if (reason === "timeout" || focus === "period") target?.focus({ preventScroll: true });
    else focusOn(target);
  }

  function undo({ id, before, focus }: Note, byKeyboard: boolean) {
    guarded.current = -Infinity;
    const settle = root.current && watchPlan(root.current, before!.course === plan.course);
    const inSheet = root.current?.querySelector<HTMLElement>("dialog[open]");
    const restored = withPast(catalog, before!);
    flushSync(() => {
      onPlanChange(before!);
      undone(id);
      const wereOpen = openBefore.current.get(before!);
      if (wereOpen) setOpenPeriods(wereOpen);
      if (typeof focus === "object" && focus.code !== undefined) ensurePeriodOpen(focus.column);
      // The window may be about something that the undone change brought.
      if (card && !restored.past!.concat(restored.semesters)[card.column]?.includes(card.code)) setCard(null);
      if (adding?.column != null && adding.column >= columnCount(restored)) setAdding(null);
    });
    settle?.();
    // From the keyboard, the next Enter undoes the change before this one.
    const next = byKeyboard ? undoButton() : null;
    if (next) return next.focus({ preventScroll: true });
    if (inSheet?.isConnected) return inSheet.querySelector<HTMLElement>("input, button")?.focus();
    if (focus === "course") return intended.current?.focus();
    if (focus === "period") return period.current?.focus({ preventScroll: true });
    if (!focus) return fab.current?.focus();
    if (focus.handle) return focusOn(handleOf(focus.column) ?? addButton(focus.column) ?? fab.current);
    const item = focus.code === undefined ? undefined : cardIn(focus.column, focus.code);
    focusOn(item ?? addButton(focus.column) ?? fab.current);
  }

  function changeCourse(id: Intended) {
    const next = changeIntendedCourse(catalog, { ...plan, entry: CORE }, id);
    const name = id === CORE ? "nenhum ainda" : intendedName(catalog, id);
    const max = catalog.courses.find((each) => each.id === next.course)?.versions.find((each) => each.id === next.version)
      ?.maxSemesters;
    const over = max != null && columnCount(next) > max ? " O plano passa do máximo de semestres do curso." : "";
    change(next, `Curso pretendido: ${name}.${over}`, "course");
  }

  function addPeriod() {
    closeMenu();
    if (limit !== null && plan.semesters.length >= limit) {
      say(`O máximo de ${courseName} é de ${version.maxSemesters} períodos. Não dá para acrescentar outro.`);
      return;
    }
    const nextIndex = columns.length;
    ensurePeriodOpen(nextIndex);
    change(addNextPeriod(catalog, plan), `${periodLabel(nextIndex)} adicionado.`);
    focusOn(addButton(nextIndex));
  }

  function changeCurrentPeriod(period: number) {
    const next = setCurrentPeriod(catalog, plan, period);
    if (next === plan) return;
    ensurePeriodOpen(period - 1);
    change(next, currentPeriodMessage(plan, next), "period");
    reveal(columnElement(period - 1), true);
  }

  function moveCol(from: number, to: number) {
    if (from === to) return;
    setMoveMenu(null);
    const next = movePeriod(catalog, plan, from, to);
    if (next === plan) return;
    // Open or closed goes along with the period.
    reorderOpen((order) => order.splice(to, 0, ...order.splice(from, 1)));
    change(next, movePeriodMessage(plan, next, from, to), { column: from, handle: true });
    focusOn(handleOf(to) ?? addButton(to));
  }

  function pressHandle(event: ReactPointerEvent<HTMLElement>, column: number) {
    const start = event.nativeEvent;
    holdToDrag(start, event.currentTarget, () => {
      const columnEl = columnElement(column);
      if (!columnEl || !board.current || !scroller.current) return;
      startColumnDrag(start, columnEl, board.current, scroller.current, column, {
        dragged: () => {
          dragged.current = true;
          setMoveMenu(null);
          setTimeout(() => (dragged.current = false));
        },
        drop: (to) => {
          if (to !== column) moveCol(column, to);
        },
      });
    });
  }

  function empty(column: number) {
    setMoveMenu(null);
    setSelected(null);
    change(emptyPeriod(catalog, plan, column), `As matérias do ${periodLabel(column)} saíram do plano.`, {
      column,
      handle: true,
    });
    undoButton()?.focus();
  }

  function remove(column: number) {
    const renumbered = column < columns.length - 1 ? " Os outros foram renumerados." : "";
    setMoveMenu(null);
    setSelected(null);
    const next = removePeriod(catalog, plan, column);
    reorderOpen((order) => order.splice(column, 1));
    const shifted = column < current ? ` Agora você está no ${periodLabel(next.currentPeriod - 1)}.` : "";
    change(next, `Tirei o ${periodLabel(column)}.${renumbered}${shifted}`, { column });
    undoButton()?.focus();
  }

  function drop(code: string, from: number, to: number) {
    change(moveSubject(catalog, plan, code, from, to), `${nameOf(catalog, code)} foi para o ${periodLabel(to)}.`, {
      column: from,
      code,
    });
    focusOn(cardIn(to, code));
  }

  /** The card that opened the window may have moved or left the plan. */
  function closeCard() {
    if (!card) return;
    const { code, column } = card;
    // The window gives the focus back as it leaves, so it has to be gone first.
    flushSync(() => setCard(null));
    if (cardIn(column, code)) return uncoverFocus();
    focusOn(landed.current === undefined ? undoButton() : cardIn(landed.current, code));
  }

  function closeAdd() {
    flushSync(() => setAdding(null));
    uncoverFocus();
  }

  function press(event: ReactPointerEvent<HTMLElement>, code: string, column: number) {
    startDrag(event.nativeEvent, event.currentTarget, scroller.current!, {
      dragged: () => {
        dragged.current = true;
        setPointed(null);
        setTimeout(() => (dragged.current = false));
      },
      drop: (to) => {
        if (to !== column) drop(code, column, to);
      },
    });
  }

  // A tap on anything that is not a control takes the path away, also above the board: the title, the totals.
  useEffect(() => {
    if (selected === null) return;
    // Not the document: iOS Safari does not take a tap on plain text that far.
    const page = root.current!.closest("main") ?? document.body;
    const clear = (event: Event) => {
      if (!(event.target as Element).closest("button, a, input, select, label, summary, dialog, .toasts, .map-panel")) setSelected(null);
    };
    page.addEventListener("click", clear);
    return () => page.removeEventListener("click", clear);
  }, [selected]);

  function point(code: string | null) {
    // What a drag passes over is not being pointed at.
    if (!board.current?.querySelector("[data-dragging], .kol-dragging")) setPointed(code);
  }

  function open(code: string, column: number) {
    if (dragged.current) return;
    hush();
    setSelected(code);
    setCard({ code, column });
  }

  function openAdd(column: number | null) {
    hush();
    setAdding({ column });
  }

  function showColumn(column: number) {
    flushSync(() => {
      setVerifying(false);
      if (mobile) {
        if (mobileView !== "list") chooseMobileView("list");
        setOpenPeriods((prev) => (prev.has(column) ? prev : new Set([...prev, column])));
      }
    });
    focusOn(columnElement(column));
  }

  function importPlan(next: Plan) {
    const importedCourse = catalog.courses.find(({ id }) => id === next.course)?.name ?? next.course;
    flushSync(() => setExporting(false));
    change(next, `Plano de ${importedCourse} importado.`);
    undoButton()?.focus();
  }

  function closeMenu() {
    setMenuOpen(false);
    fab.current?.focus();
  }

  function warningOf(code: string, column: number) {
    const issue = issues.find((each) => each.semester === column - current && each.code === code);
    if (issue) return issueText(catalog, plan, issue);
    if (!Object.hasOwn(catalog.subjects, code)) return "Matéria fora do catálogo atual.";
    if (Object.hasOwn(pathway.subjects, code) || generalCoreName(catalog, pathway, code)) return null;
    return outsideText(catalog, plan);
  }

  function metaOf(code: string) {
    const hours = Object.hasOwn(catalog.subjects, code) ? catalog.subjects[code]!.hours : null;
    const group = generalCoreName(catalog, pathway, code);
    return `${code} · ${hours === null ? "carga não publicada" : `${hours} h`}${group ? ` · ${group}` : ""}`;
  }

  const sheetOpen = card !== null || adding !== null || verifying || exporting;
  const toast = <Undo stack={stack} onUndo={undo} onExpire={expireNote} />;

  return (
    <div ref={root} className="board-view" onClickCapture={ignoreDoubleTap} onMouseDownCapture={ignoreDoubleTapMouseDown}>
      <h2 className="board-course">{title}</h2>
      {inCore && (
        <div className="plan-intended">
          <IntendedCourse
            ref={intended}
            id="plan-intended"
            hint="Você pode trocar quando quiser. Nada sai do plano."
            catalog={catalog}
            value={plan.course}
            onChange={changeCourse}
          />
        </div>
      )}
      <div className="board-summary-row">
        <dl className="board-summary">
          <div className="board-period">
            <dt>
              <label htmlFor="board-current-period">Período atual</label>
            </dt>
            <dd>
              <select
                ref={period}
                id="board-current-period"
                value={plan.currentPeriod}
                // On a closed list the arrows choose at once, and here choosing changes the current period.
                onKeyDown={(event) => {
                  const select = event.currentTarget;
                  if (!event.key.startsWith("Arrow") || event.altKey || !select.showPicker) return;
                  event.preventDefault();
                  select.showPicker();
                }}
                onChange={(event) => changeCurrentPeriod(Number(event.target.value))}
              >
                {columns.map((_, index) => (
                  <option key={index} value={index + 1}>
                    {periodLabel(index)}
                  </option>
                ))}
              </select>
            </dd>
          </div>
          <div>
            <dt>Currículo</dt>
            <dd>
              {version.id}, {readableName(pathway.name)}
            </dd>
          </div>
          <div>
            <dt>Cursadas</dt>
            <dd data-number>{plan.completed.length}</dd>
          </div>
          <div>
            <dt>No plano</dt>
            <dd data-number>{planned}</dd>
          </div>
          <div>
            <dt>Obrigatórias por planejar</dt>
            <dd data-number>{toPlan}</dd>
          </div>
        </dl>
        <div className="board-summary-actions">
          <button
            type="button"
            className="secondary board-verify"
            onClick={() => {
              hush();
              setVerifying(true);
            }}
          >
            Verificar plano
          </button>
          <button
            type="button"
            className="secondary board-export"
            onClick={() => {
              hush();
              setExporting(true);
            }}
          >
            Exportar e importar
          </button>
        </div>
      </div>
      {overLimit && (
        <Notice>
          O plano vai até o {periodLabel(columns.length - 1)}, e o máximo de {courseName} é {version.maxSemesters}. Não
          apaguei nada, mas não dá para acrescentar outro semestre.
        </Notice>
      )}
      {version.maxSemesters === null && <UnknownLimit />}
      <PlanStatus catalog={catalog} pathway={pathway} plan={plan} theme={theme} />

      {mobile ? (
        <>
          <div className="mobile-view-switch" data-view={mobileView} role="group" aria-label="Visão do plano">
            <button
              type="button"
              aria-pressed={mobileView === "list"}
              className={mobileView === "list" ? "on" : undefined}
              onClick={() => chooseMobileView("list")}
            >
              Lista
            </button>
            <button
              type="button"
              aria-pressed={mobileView === "map"}
              className={mobileView === "map" ? "on" : undefined}
              onClick={() => chooseMobileView("map")}
            >
              Mapa
            </button>
          </div>
          {mobileView === "list" ? (
            <MobileList
              catalog={catalog}
              plan={plan}
              columns={columns}
              current={current}
              listRef={board}
              openPeriods={openPeriods}
              moveMenu={moveMenu}
              shownMoveMenu={shownMoveMenu}
              dragged={dragged}
              warningOf={warningOf}
              metaOf={metaOf}
              onTogglePeriod={togglePeriod}
              onEnsureOpen={ensurePeriodOpen}
              onSetMoveMenu={setMoveMenu}
              onOpenCard={(code, column) => {
                if (dragged.current) return;
                setCard({ code, column });
              }}
              onOpenAdd={openAdd}
              onDropCard={drop}
              onMovePeriod={moveCol}
              onEmptyPeriod={empty}
              onRemovePeriod={remove}
              onFocusIntended={() => intended.current?.focus()}
            />
          ) : (
            <PlanMap
              catalog={catalog}
              plan={plan}
              pathway={pathway}
              columns={columns}
              current={current}
              mapRef={board}
              links={[...links, ...ghostLinks]}
              missing={(path?.ghosts ?? []).filter(({ hint }) => !hint).map(({ code }) => code)}
              selected={selected}
              warningOf={warningOf}
              onSelect={(code) => {
                hush();
                setSelected(code);
              }}
              onOpen={open}
            />
          )}
        </>
      ) : (
        <div ref={scroller} className="board-scroll">
          <div ref={board} className="board">
          <Arrows board={board} links={[...links, ...ghostLinks]} />
          {columns.map((codes, column) => {
            const name = periodLabel(column);
            const movable = columns.length > 1;
            const emptiable = codes.length > 0;
            const removable = canRemovePeriod(catalog, plan, column);
            const hasMenu = movable || emptiable || removable;
            const menuHere = shownMoveMenu.value === column;
            const menuLeaving = menuHere && shownMoveMenu.leaving;
            return (
              <section key={column} className="kol" data-column={column} aria-label={name} tabIndex={-1}>
                <div className="kol-head">
                  {hasMenu && (
                    <div
                      className="kol-move"
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && moveMenu === column) {
                          setMoveMenu(null);
                          handleOf(column)?.focus();
                        }
                      }}
                      onBlur={(event) => {
                        if (moveMenu === column && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          setMoveMenu(null);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="kol-handle"
                        aria-label={movable ? `Mover o ${name}` : `Opções do ${name}`}
                        aria-expanded={moveMenu === column}
                        onPointerDown={(event) => {
                          if (movable) pressHandle(event, column);
                        }}
                        onClick={() => {
                          if (dragged.current) return;
                          setMoveMenu(moveMenu === column ? null : column);
                        }}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                          <circle cx="9" cy="6" r="1.5" />
                          <circle cx="15" cy="6" r="1.5" />
                          <circle cx="9" cy="12" r="1.5" />
                          <circle cx="15" cy="12" r="1.5" />
                          <circle cx="9" cy="18" r="1.5" />
                          <circle cx="15" cy="18" r="1.5" />
                        </svg>
                      </button>
                      {menuHere && (
                        <div
                          className={`kol-move-menu${menuLeaving ? " pop-out" : ""}`}
                          inert={menuLeaving}
                          aria-hidden={menuLeaving || undefined}
                        >
                          {movable && (
                            <>
                              <button
                                type="button"
                                className="secondary pop"
                                disabled={column === 0}
                                tabIndex={menuLeaving ? -1 : undefined}
                                onClick={() => moveCol(column, column - 1)}
                              >
                                Mover para antes
                              </button>
                              <button
                                type="button"
                                className="secondary pop"
                                style={{ ["--pop-delay" as string]: "35ms" }}
                                disabled={column === columns.length - 1}
                                tabIndex={menuLeaving ? -1 : undefined}
                                onClick={() => moveCol(column, column + 1)}
                              >
                                Mover para depois
                              </button>
                            </>
                          )}
                          {movable && (emptiable || removable) && <hr className="kol-move-sep" />}
                          {emptiable && (
                            <button
                              type="button"
                              className="secondary pop"
                              style={{ ["--pop-delay" as string]: movable ? "70ms" : "0ms" }}
                              tabIndex={menuLeaving ? -1 : undefined}
                              onClick={() => empty(column)}
                            >
                              Esvaziar período
                            </button>
                          )}
                          {removable && (
                            <button
                              type="button"
                              className="secondary kol-delete pop"
                              style={{ ["--pop-delay" as string]: `${((movable ? 2 : 0) + (emptiable ? 1 : 0)) * 35}ms` }}
                              tabIndex={menuLeaving ? -1 : undefined}
                              onClick={() => remove(column)}
                            >
                              Excluir período
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="kol-title">
                    {column === current && <span className="kol-now">agora</span>}
                    <h3>{name}</h3>
                    <p data-number>{hoursText(semesterHours(catalog, codes))}</p>
                  </div>
                  {removable && (
                    <button type="button" className="kol-remove" aria-label={`Tirar o ${name}`} onClick={() => remove(column)}>
                      <svg aria-hidden="true" viewBox="0 0 24 24">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  )}
                </div>
                <ul>
                  {codes.map((code, position) => {
                    const done = isDone(plan, code, column);
                    const warning = warningOf(code, column);
                    return (
                      <li key={`${code}/${codes.slice(0, position).filter((other) => other === code).length}`}>
                        <button
                          type="button"
                          className={`kard${done ? " done" : ""}${onPath.has(code) ? " path" : ""}${selected === code ? " sel" : ""}`}
                          data-subject={code}
                          onPointerEnter={(event) => event.pointerType === "mouse" && event.buttons === 0 && point(code)}
                          onPointerLeave={() => point(null)}
                          onFocus={(event) => event.currentTarget.matches(":focus-visible") && point(code)}
                          onBlur={() => point(null)}
                          onPointerDown={(event) => press(event, code, column)}
                          onClick={() => open(code, column)}
                        >
                          <span className="kard-name">{nameOf(catalog, code)}</span>
                          {warning && <Warning>{warning}</Warning>}
                          <span className="kard-meta">{metaOf(code)}</span>
                          {done ? (
                            <span className="kard-state">
                              <svg aria-hidden="true" viewBox="0 0 24 24">
                                <path d="M4 12.5l5.5 5.5L20 7" />
                              </svg>
                              Cursada
                            </span>
                          ) : (
                            column < current && <span className="kard-state">Não cursada</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  className="kol-add"
                  aria-label={`Adicionar matéria ao ${name}`}
                  onClick={() => openAdd(column)}
                >
                  Adicionar
                </button>
                {/* The card that needs it already says in words what is missing. */}
                {ghosts
                  .filter(({ item }) => item.column === column)
                  .map(({ item: { code, hint }, leaving }) => (
                    <div key={code} className={`kard-ghost${leaving ? " leaving" : ""}`} data-ghost={code} aria-hidden="true">
                      <span className="kard-name">{nameOf(catalog, code)}</span>
                      <span className="kard-meta">{code}</span>
                      <span className="kard-state">{hint ? "Pedida em outro currículo" : "Falta no plano"}</span>
                    </div>
                  ))}
              </section>
            );
          })}
          {plan.course === CORE && <IntendedCourseInvite onChoose={() => intended.current?.focus()} />}
        </div>
      </div>
      )}

      <div
        className="board-fab"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menuOpen) closeMenu();
        }}
      >
        <button
          ref={fab}
          type="button"
          className="fab"
          aria-label="Adicionar"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 4v16M4 12h16" />
          </svg>
        </button>
        {fabMenu.mounted && (
          <div
            ref={menu}
            className={`fab-menu${fabMenu.leaving ? " pop-out" : ""}`}
            inert={fabMenu.leaving}
            aria-hidden={fabMenu.leaving || undefined}
          >
            <button
              type="button"
              className="secondary pop"
              style={{ ["--pop-delay" as string]: "35ms" }}
              tabIndex={fabMenu.leaving ? -1 : undefined}
              onClick={() => {
                closeMenu();
                openAdd(null);
              }}
            >
              Matéria
            </button>
            <button
              type="button"
              className="secondary pop"
              tabIndex={fabMenu.leaving ? -1 : undefined}
              onClick={addPeriod}
            >
              Período
            </button>
          </div>
        )}
      </div>

      {/* Always here, so that what it says is read. An open window makes it inert, so the window has its own. */}
      <div className="board-toast">
        <Undo stack={stack} quiet={sheetOpen} onUndo={undo} onExpire={expireNote} />
      </div>

      {card && (
        <SubjectSheet
          catalog={catalog}
          pathway={pathway}
          plan={plan}
          code={card.code}
          column={card.column}
          onChange={(next, message) => change(next, message, { column: card.column, code: card.code })}
          onClose={closeCard}
          notice={toast}
        />
      )}
      {adding && (
        <AddSheet
          catalog={catalog}
          pathway={pathway}
          plan={plan}
          profiles={profiles}
          column={adding.column}
          onChange={change}
          onClose={closeAdd}
          notice={toast}
        />
      )}
      {verifying && (
        <VerifyPlan
          catalog={catalog}
          pathway={pathway}
          plan={plan}
          findings={checkConsistency(catalog, plan)}
          onShowColumn={showColumn}
          onClose={() => setVerifying(false)}
          notice={toast}
        />
      )}
      {exporting && (
        <ExportImportSheet
          catalog={catalog}
          plan={plan}
          onImport={importPlan}
          onClose={() => setExporting(false)}
          notice={toast}
        />
      )}
    </div>
  );
}

const MENU_EXIT_MS = 120;
/** The same as the transitions of .kard-ghost and of the arrows. */
const FADE_MS = 220;

/** What left the list stays in it for the time of its fade. What comes back in the meantime only turns around. */
function useFading<T>(items: T[], keyOf: (item: T) => string) {
  const signature = items.map(keyOf).join();
  const [state, setState] = useState({ signature, items, gone: [] as T[] });
  let { gone } = state;
  if (state.signature !== signature) {
    const here = new Set(items.map(keyOf));
    const left = [...state.items, ...gone].filter((item) => !here.has(keyOf(item)));
    gone = [...new Map(left.map((item) => [keyOf(item), item])).values()];
    setState({ signature, items, gone });
  }
  useEffect(() => {
    if (gone.length === 0) return;
    const timer = setTimeout(() => setState((now) => ({ ...now, gone: [] })), FADE_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  return [...items.map((item) => ({ item, leaving: false })), ...gone.map((item) => ({ item, leaving: true }))];
}

/** In pixels, under the menu. */
const MENU_SHADOW = 14;

/** Keeps a closing menu mounted for its 120 ms exit animation, cancelling cleanly on rapid reopen. */
function usePresence(open: boolean) {
  const [leaving, setLeaving] = useState(false);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    if (open) {
      wasOpen.current = true;
      setLeaving(false);
      return;
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      setLeaving(true);
      const timer = setTimeout(() => setLeaving(false), MENU_EXIT_MS);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const exiting = !open && (leaving || wasOpen.current);
  return { mounted: open || exiting, leaving: exiting };
}

function usePresenceValue<T>(value: T | null) {
  const [exitingValue, setExitingValue] = useState<T | null>(null);
  const last = useRef<T | null>(null);

  useLayoutEffect(() => {
    if (value !== null) {
      last.current = value;
      setExitingValue(null);
      return;
    }
    if (last.current !== null) {
      const prev = last.current;
      last.current = null;
      setExitingValue(prev);
      const timer = setTimeout(() => setExitingValue(null), MENU_EXIT_MS);
      return () => clearTimeout(timer);
    }
  }, [value]);

  if (value !== null) return { value, leaving: false };
  const leaving = exitingValue ?? last.current;
  return { value: leaving, leaving: leaving !== null };
}

function completedChangeMessage(before: Plan, after: Plan) {
  const marked = after.completed.filter((code) => !before.completed.includes(code)).length;
  const unmarked = before.completed.filter((code) => !after.completed.includes(code)).length;
  const parts: string[] = [];
  if (marked > 0) parts.push(count(marked, "matéria marcada como cursada", "matérias marcadas como cursadas"));
  if (unmarked > 0) {
    parts.push(count(unmarked, "matéria deixou de contar como cursada", "matérias deixaram de contar como cursadas"));
  }
  return parts.length > 0 ? ` ${parts.join("; ")}.` : "";
}

function currentPeriodMessage(before: Plan, after: Plan) {
  return `Período atual: ${periodLabel(after.currentPeriod - 1)}.${completedChangeMessage(before, after)}`;
}

function movePeriodMessage(before: Plan, after: Plan, from: number, to: number) {
  const wasPast = from < (before.past?.length ?? 0);
  const isPastAfter = to < (after.past?.length ?? 0);
  const side = !wasPast && isPastAfter ? ", já cursado" : wasPast && !isPastAfter ? ", para cursar" : "";
  return `O ${from + 1}º período virou o ${to + 1}º${side}.${completedChangeMessage(before, after)}`;
}

/** Layout position, ignoring scrolling and transforms of an active slide animation. */
function layoutPosition(element: HTMLElement) {
  let left = 0;
  let top = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft + (node === element ? 0 : node.clientLeft);
    top += node.offsetTop + (node === element ? 0 : node.clientTop);
  }
  return { left, top };
}

/** How many warnings the change brought, on the changed subject or on the others. */
function newWarnings(before: PlanIssue[], after: PlanIssue[]) {
  // Without the semester: a subject that moves takes its old warning along.
  const key = ({ code, kind, missing }: PlanIssue) => JSON.stringify([code, kind, missing]);
  const known = new Set(before.map(key));
  return after.filter((issue) => !known.has(key(issue))).length;
}
