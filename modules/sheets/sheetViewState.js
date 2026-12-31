import {getWorldSetting} from "../settings/worldSettings.js";

// Add data-view-scroll to new custom scroll regions so they are tracked without scanning every element's computed styles.
const SCROLL_CONTAINER_SELECTOR = "[data-view-scroll], .sheet-page, .pathway-item-sheet, .beyonder-power-editor, .inventory-item-editor";

function getSummaryText(details) {
    return String(details.querySelector(":scope > summary")?.textContent ?? "")
        .replace(/\s+/g, " ")
        .trim();
}

function segmentFor(element, cache) {
    const cached = cache?.segments.get(element);
    if (cached) return cached;

    const classes = [...element.classList].sort().join(".");
    const dataKey = element.dataset.viewStateKey;
    const page = element.dataset.page;
    const sequenceIndex = element.dataset.sequenceIndex;
    const upgradeIndex = element.dataset.upgradeIndex;
    const rollIndex = element.dataset.premadeRollIndex;
    const summary = element instanceof HTMLDetailsElement ? getSummaryText(element) : "";
    const identity = dataKey ? `key=${dataKey}`
        : element.id ? `id=${element.id}`
            : page ? `page=${page}`
                : sequenceIndex !== undefined ? `sequence=${sequenceIndex}`
                    : upgradeIndex !== undefined ? `upgrade=${upgradeIndex}`
                        : rollIndex !== undefined ? `roll=${rollIndex}`
                            : summary ? `summary=${summary}` : "";

    const segment = `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ""}${identity ? `[${identity}]` : ""}`;
    cache?.segments.set(element, segment);
    return segment;
}

function stateKeyFor(element, root, kind, cache = {segments:new WeakMap(), siblings:new WeakMap()}) {
    const parts = [];
    let current = element;
    while (current && current !== root) {
        let segment = segmentFor(current, cache);
        const parent = current.parentElement;
        if (parent) {
            let siblingGroups = cache.siblings.get(parent);
            if (!siblingGroups) {
                siblingGroups = new Map();
                for (const sibling of parent.children) {
                    const siblingSegment = segmentFor(sibling, cache);
                    if (!siblingGroups.has(siblingSegment)) siblingGroups.set(siblingSegment, []);
                    siblingGroups.get(siblingSegment).push(sibling);
                }
                cache.siblings.set(parent, siblingGroups);
            }
            const matchingSiblings = siblingGroups.get(segment);
            if (matchingSiblings?.length > 1) segment += `#${matchingSiblings.indexOf(current)}`;
        }
        parts.push(segment);
        current = parent;
    }
    return `${kind}:${parts.reverse().join("/")}`;
}

function getScrollContainers(root) {
    return [root, ...root.querySelectorAll(SCROLL_CONTAINER_SELECTOR)];
}

function getState(app) {
    app._sheetViewState ??= {
        scroll:{},
        details:{},
        scrollEntries:[],
        boundDetails:new WeakSet(),
        boundScrollContainers:new WeakSet()
    };
    return app._sheetViewState;
}

/** Save current scroll positions. Native <details> states are saved by their toggle listeners. */
export function captureSheetViewState(app) {
    if (!getWorldSetting("preserveSheetViewState")) return;
    const root = app?.element;
    if (!root) return;

    const state = getState(app);
    const scrollEntries = state.boundRoot === root && state.scrollEntries.length
        ? state.scrollEntries
        : getScrollContainers(root).map(container => ({
            container,
            key:stateKeyFor(container, root, "scroll")
        }));
    for (const {container, key} of scrollEntries) {
        if (container !== root && !root.contains(container)) continue;
        state.scroll[key] = container.scrollTop;
    }
}

/** Track scroll and fold changes as they happen, then restore state after render. */
export function preserveSheetViewState(app) {
    if (!getWorldSetting("preserveSheetViewState")) return;
    const root = app?.element;
    if (!root) return;

    const state = getState(app);
    if (state.boundRoot !== root) {
        state.boundRoot = root;
    }

    const keyCache = {segments:new WeakMap(), siblings:new WeakMap()};
    state.scrollEntries = getScrollContainers(root).map(container => ({
        container,
        key:stateKeyFor(container, root, "scroll", keyCache)
    }));
    for (const {container, key} of state.scrollEntries) {
        if (state.boundScrollContainers.has(container)) continue;
        state.boundScrollContainers.add(container);
        container.addEventListener("scroll", () => {
            state.scroll[key] = container.scrollTop;
        }, {passive:true});
    }

    const detailEntries = [...root.querySelectorAll("details")].map(details => ({
        details,
        key:stateKeyFor(details, root, "details", keyCache)
    }));
    for (const {details, key} of detailEntries) {
        if (state.boundDetails.has(details)) continue;
        state.boundDetails.add(details);
        details.addEventListener("toggle", () => {
            state.details[key] = details.open;
        });
    }

    // Folded fields are captured automatically. Add data-view-state-key to any new
    // repeated fields with the same summary so their state remains tied to that field.
    for (const {details, key} of detailEntries) {
        if (Object.hasOwn(state.details, key)) details.open = state.details[key];
    }

    requestAnimationFrame(() => {
        if (app.element !== root) return;
        for (const {container, key} of state.scrollEntries) {
            if (Object.hasOwn(state.scroll, key)) container.scrollTop = state.scroll[key];
        }
    });
}
