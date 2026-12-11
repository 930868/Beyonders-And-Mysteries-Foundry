const SCROLL_CONTAINER_SELECTOR = "[data-view-scroll], .sheet-page, .pathway-item-sheet, .beyonder-power-editor";
const CAPTURE_EVENTS = ["input", "change", "click", "submit", "contextmenu", "drop"];

function getSummaryText(details) {
    return String(details.querySelector(":scope > summary")?.textContent ?? "")
        .replace(/\s+/g, " ")
        .trim();
}

function segmentFor(element) {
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

    return `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ""}${identity ? `[${identity}]` : ""}`;
}

function stateKeyFor(element, root, kind) {
    const parts = [];
    let current = element;
    while (current && current !== root) {
        let segment = segmentFor(current);
        const parent = current.parentElement;
        if (parent) {
            const matchingSiblings = [...parent.children].filter(sibling =>
                segmentFor(sibling) === segment
            );
            if (matchingSiblings.length > 1) segment += `#${matchingSiblings.indexOf(current)}`;
        }
        parts.push(segment);
        current = parent;
    }
    return `${kind}:${parts.reverse().join("/")}`;
}

function getScrollContainers(root) {
    return [root, ...root.querySelectorAll("*")].filter(element => {
        if (element.matches(SCROLL_CONTAINER_SELECTOR)) return true;
        const overflowY = getComputedStyle(element).overflowY;
        return overflowY === "auto" || overflowY === "scroll";
    });
}

function getState(app) {
    app._sheetViewState ??= {
        scroll:{},
        details:{},
        scrollContainers:[],
        boundDetails:new WeakSet(),
        boundScrollContainers:new WeakSet()
    };
    return app._sheetViewState;
}

/** Save all current sheet scroll positions and native <details> open states. */
export function captureSheetViewState(app) {
    const root = app?.element;
    if (!root) return;

    const state = getState(app);
    const scrollContainers = state.boundRoot === root && state.scrollContainers.length
        ? state.scrollContainers
        : getScrollContainers(root);
    for (const container of scrollContainers) {
        state.scroll[stateKeyFor(container, root, "scroll")] = container.scrollTop;
    }
    for (const details of root.querySelectorAll("details")) {
        state.details[stateKeyFor(details, root, "details")] = details.open;
    }
}

/** Bind automatic capture for edits, clicks, folds, and scrolls, then restore state after render. */
export function preserveSheetViewState(app) {
    const root = app?.element;
    if (!root) return;

    const state = getState(app);
    if (state.boundRoot !== root) {
        if (state.boundRoot && state.captureHandler) {
            for (const eventName of CAPTURE_EVENTS) {
                state.boundRoot.removeEventListener(eventName, state.captureHandler, true);
            }
        }
        state.boundRoot = root;
        state.captureHandler = () => captureSheetViewState(app);
        for (const eventName of CAPTURE_EVENTS) {
            root.addEventListener(eventName, state.captureHandler, true);
        }
    }

    state.scrollContainers = getScrollContainers(root);
    for (const container of state.scrollContainers) {
        if (state.boundScrollContainers.has(container)) continue;
        state.boundScrollContainers.add(container);
        container.addEventListener("scroll", () => {
            state.scroll[stateKeyFor(container, root, "scroll")] = container.scrollTop;
        }, {passive:true});
    }

    for (const details of root.querySelectorAll("details")) {
        if (state.boundDetails.has(details)) continue;
        state.boundDetails.add(details);
        details.addEventListener("toggle", () => {
            state.details[stateKeyFor(details, root, "details")] = details.open;
            requestAnimationFrame(() => captureSheetViewState(app));
        });
    }

    // Folded fields are captured automatically. Add data-view-state-key to any new
    // repeated fields with the same summary so their state remains tied to that field.
    for (const details of root.querySelectorAll("details")) {
        const key = stateKeyFor(details, root, "details");
        if (Object.hasOwn(state.details, key)) details.open = state.details[key];
    }

    requestAnimationFrame(() => {
        if (app.element !== root) return;
        for (const container of state.scrollContainers) {
            const key = stateKeyFor(container, root, "scroll");
            if (Object.hasOwn(state.scroll, key)) container.scrollTop = state.scroll[key];
        }
    });
}
