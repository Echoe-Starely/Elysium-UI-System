import { bindStyles } from "../effects/styles.js";

const owners = new WeakMap();
let sequence = 0;

function configuration(input) {
  if (
    !input ||
    typeof input.label !== "string" ||
    !input.label.trim() ||
    typeof input.value !== "string" ||
    typeof input.editable !== "boolean" ||
    typeof input.disabled !== "boolean" ||
    !Array.isArray(input.options)
  )
    throw new TypeError(
      "Explicit select label, value, options, editable and disabled are required",
    );
  const { gap, inset, maxHeight, measureListbox } = input.geometry ?? {};
  if (
    ![gap, inset, maxHeight, input.typeaheadMilliseconds].every(
      Number.isFinite,
    ) ||
    gap < 0 ||
    inset < 0 ||
    maxHeight <= 0 ||
    input.typeaheadMilliseconds <= 0 ||
    (measureListbox !== undefined && typeof measureListbox !== "boolean")
  )
    throw new TypeError(
      "Explicit select geometry and typeaheadMilliseconds are required",
    );
  const values = new Set();
  if (input.omitSelected !== undefined && typeof input.omitSelected !== 'boolean') throw new TypeError('omitSelected must be a boolean');
  const options = input.options.map((option) => {
    if (
      !option ||
      typeof option.value !== "string" ||
      typeof option.label !== "string" ||
      typeof option.disabled !== "boolean" ||
      values.has(option.value)
    )
      throw new TypeError(
        "Select options require unique string values, labels and disabled flags",
      );
    values.add(option.value);
    return {
      value: option.value,
      label: option.label,
      disabled: option.disabled,
    };
  });
  return {
    label: input.label,
    value: input.value,
    editable: input.editable,
    disabled: input.disabled,
    options,
    omitSelected: input.omitSelected === true,
    geometry: { gap, inset, maxHeight, measureListbox },
    typeaheadMilliseconds: input.typeaheadMilliseconds,
  };
}

/** No appearance is supplied. Position is measured from the explicit control and caller geometry. */
export function bindSelect(elements, input) {
  const { root, control, trigger, popup, listbox, toggle } = elements ?? {};
  let config = configuration(input);
  if (
    ![root, control, trigger, popup, listbox].every(
      (element) => element?.ownerDocument === root?.ownerDocument,
    ) ||
    ![control, trigger, popup, listbox].every((element) =>
      root.contains(element),
    ) ||
    !popup.contains(listbox) ||
    typeof popup.showPopover !== "function" ||
    (toggle && !root.contains(toggle))
  )
    throw new TypeError(
      "Explicit owned select elements with Popover support are required",
    );
  if (owners.has(root)) throw new Error("Select root already has a binding");
  const document = root.ownerDocument,
    view = document.defaultView;
  const abort = new AbortController(),
    originals = new Map();
  const styles = bindStyles(popup, {});
  const id = `eu-select-${++sequence}`;
  let expanded = false,
    disposed = false,
    transition = 0,
    active = -1,
    query = "",
    typed = "",
    typedAt = 0;
  let items = [];
  const attr = (element, name, value) => {
    let names = originals.get(element);
    if (!names) originals.set(element, (names = new Map()));
    if (!names.has(name)) names.set(name, element.getAttribute(name));
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, String(value));
  };
  const emit = (name, detail) =>
    root.dispatchEvent(new view.CustomEvent(name, { bubbles: true, detail }));
  const listen = (element, name, callback, capture = false) =>
    element.addEventListener(name, callback, { signal: abort.signal, capture });
  const available = () => items.filter((item) => !item.option.disabled);
  function activate(index) {
    active = index;
    for (const [i, item] of items.entries())
      item.node.dataset.active = String(i === index);
    attr(trigger, "aria-activedescendant", items[index]?.node.id ?? null);
    const item = items[index]?.node;
    if (item) {
      const scrollable = /^(auto|scroll)$/.test(view.getComputedStyle?.(listbox).overflowY ?? "");
      const scroller = scrollable ? listbox : popup;
      const itemRect = item.getBoundingClientRect(),
        bounds = scroller.getBoundingClientRect();
      if (itemRect.top < bounds.top)
        scroller.scrollTop -= bounds.top - itemRect.top;
      else if (itemRect.bottom > bounds.bottom)
        scroller.scrollTop += itemRect.bottom - bounds.bottom;
    }
  }
  function render() {
    const previous = items[active]?.option.value;
    listbox.replaceChildren();
    items = config.options
      .filter(
        (option) =>
          (!config.omitSelected || config.editable || option.value !== config.value) &&
          (!config.editable || option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase())),
      )
      .map((option) => {
        const node = document.createElement("div");
        node.id = `${id}-${config.options.indexOf(option)}`;
        node.textContent = option.label;
        node.setAttribute("role", "option");
        node.setAttribute(
          "aria-selected",
          String(option.value === config.value),
        );
        node.setAttribute("aria-disabled", String(option.disabled));
        listbox.append(node);
        return { node, option };
      });
    activate(
      items.findIndex(
        (item) => !item.option.disabled && item.option.value === previous,
      ),
    );
    if (!items.length && expanded) close(false);
  }
  function position() {
    if (!expanded) return;
    if (!root.isConnected) {
      close(false);
      return;
    }
    const rect = control.getBoundingClientRect();
    const viewport = view.visualViewport;
    const width = viewport?.width ?? view.innerWidth;
    const height = viewport?.height ?? view.innerHeight;
    const offsetX = viewport?.offsetLeft ?? 0,
      offsetY = viewport?.offsetTop ?? 0;
    const { gap, inset, maxHeight, measureListbox } = config.geometry;
    if (rect.bottom <= offsetY || rect.top >= offsetY + height) {
      close(false);
      return;
    }
    const popupWidth = Math.min(rect.width, Math.max(0, width - 2 * inset));
    const left = Math.max(
      offsetX + inset,
      Math.min(rect.left, offsetX + width - inset - popupWidth),
    );
    styles.update({
      left: `${left}px`,
      width: `${popupWidth}px`,
      "max-height": `${maxHeight}px`,
    });
    const below = Math.max(0, offsetY + height - inset - rect.bottom - gap);
    const above = Math.max(0, rect.top - offsetY - inset - gap);
    const contentHeight = (measureListbox ? listbox : popup).scrollHeight;
    const desired = Math.min(maxHeight, contentHeight);
    const top = below < desired && above > below;
    const limit = Math.min(maxHeight, top ? above : below);
    const popupHeight = Math.min(measureListbox ? contentHeight : popup.scrollHeight, limit);
    styles.update({
      left: `${left}px`,
      top: top ? "auto" : `${rect.bottom + gap}px`,
      bottom: top ? `${view.innerHeight - rect.top + gap}px` : "auto",
      width: `${popupWidth}px`,
      "max-height": `${limit}px`,
    });
    attr(root, "data-eu-placement", top ? "top" : "bottom");
    attr(popup, "data-eu-placement", top ? "top" : "bottom");
    emit("eu-select-layout", { height: popupHeight, placement: top ? "top" : "bottom" });
  }
  function open() {
    if (disposed || config.disabled || expanded) return;
    // Non-editable options are already rendered by sync. Preserve their DOM
    // during a quick reversal so caller animations can resume from the paint.
    if (config.editable || config.omitSelected && items.some(item => item.option.value === config.value)) render();
    if (!available().length) return;
    transition++;
    attr(root, "data-eu-closing", null);
    attr(popup, "inert", null);
    attr(popup, "aria-hidden", null);
    expanded = true;
    attr(popup, "hidden", null);
    attr(root, "data-eu-open", "");
    attr(trigger, "aria-expanded", true);
    if (toggle) attr(toggle, "aria-expanded", true);
    try {
      popup.showPopover();
    } catch (error) {
      close(false);
      throw error;
    }
    position();
    if (!expanded) return;
    const selected = items.findIndex(
      (item) => !item.option.disabled && item.option.value === config.value,
    );
    activate(selected);
    emit("eu-select-toggle", { expanded: true });
  }
  function close(restoreFocus = true) {
    if (!expanded) return;
    expanded = false;
    const revision = ++transition;
    attr(root, "data-eu-open", null);
    attr(root, "data-eu-closing", "");
    attr(popup, "inert", "");
    attr(popup, "aria-hidden", "true");
    attr(trigger, "aria-expanded", false);
    if (toggle) attr(toggle, "aria-expanded", false);
    activate(-1);
    query = "";
    if (restoreFocus && trigger.isConnected)
      trigger.focus({ preventScroll: true });
    const waits = [];
    let accepting = true;
    emit("eu-select-toggle", {
      expanded: false,
      waitUntil(promise) {
        if (!accepting)
          throw new Error("Register select exit work synchronously");
        waits.push(Promise.resolve(promise));
      },
    });
    accepting = false;
    if (waits.length)
      Promise.allSettled(waits).then(() => finishClose(revision));
    else finishClose(revision);
  }
  function finishClose(revision) {
    if (revision !== transition || expanded) return;
    const wasVisible = popup.getAttribute("hidden") === null;
    popup.hidePopover();
    attr(popup, "hidden", "");
    attr(root, "data-eu-closing", null);
    if (wasVisible) emit("eu-select-closed", {});
  }
  function choose(index) {
    const option = items[index]?.option;
    if (!expanded || !option || option.disabled || config.disabled) return;
    const previousValue = config.value;
    config.value = option.value;
    for (const item of items)
      item.node.setAttribute("aria-selected", String(item.option.value === config.value));
    close();
    if (option.value !== previousValue)
      emit("eu-select-change", {
        value: option.value,
        previousValue,
        source: "user",
      });
  }
  function sync() {
    attr(trigger, "role", "combobox");
    attr(trigger, "aria-label", config.label);
    attr(trigger, "aria-haspopup", "listbox");
    attr(trigger, "aria-controls", listbox.id || id);
    attr(trigger, "aria-expanded", expanded);
    attr(trigger, "aria-disabled", config.disabled);
    attr(trigger, "aria-autocomplete", config.editable ? "list" : "none");
    if (toggle) {
      attr(toggle, "aria-controls", listbox.id || id);
      attr(toggle, "aria-expanded", expanded);
    }
    attr(listbox, "id", listbox.id || id);
    attr(listbox, "role", "listbox");
    attr(listbox, "aria-label", config.label);
    if (config.disabled) close(false);
    render();
    position();
  }
  attr(popup, "popover", "manual");
  attr(popup, "hidden", "");
  listen(trigger, "click", () => {
    if (config.editable) {
      query = "";
      open();
    } else expanded ? close(false) : open();
  });
  if (toggle)
    listen(toggle, "click", () => {
      if (config.disabled) return;
      trigger.focus({ preventScroll: true });
      query = "";
      expanded ? close(false) : open();
    });
  listen(trigger, "input", (event) => {
    if (!config.editable || event.isComposing || config.disabled) return;
    const value = trigger.value;
    query = value;
    render();
    query = value;
    open();
    position();
  });
  listen(root, "keydown", (event) => {
    if (event.isComposing || event.keyCode === 229 || config.disabled) return;
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      close(false);
      return;
    }
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      const wasOpen = expanded;
      open();
      const enabled = available(),
        current = enabled.findIndex((item) => item === items[active]);
      const index =
        !wasOpen && current >= 0
          ? current
          : (current + (event.key === "ArrowDown" ? 1 : -1) + enabled.length) %
            enabled.length;
      activate(items.indexOf(enabled[index]));
      return;
    }
    if (
      (event.key === "Home" || event.key === "End") &&
      expanded &&
      !config.editable
    ) {
      event.preventDefault();
      activate(
        items.indexOf(
          event.key === "Home" ? available()[0] : available().at(-1),
        ),
      );
      return;
    }
    if (event.key === "Enter" || (event.key === " " && !config.editable)) {
      if (!expanded) {
        if (!config.editable) {
          event.preventDefault();
          open();
        }
      } else {
        event.preventDefault();
        choose(active);
      }
      return;
    }
    if (
      !config.editable &&
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      const now = Date.now();
      typed =
        now - typedAt > config.typeaheadMilliseconds
          ? event.key
          : typed + event.key;
      typedAt = now;
      open();
      activate(
        items.findIndex(
          (item) =>
            !item.option.disabled &&
            item.option.label
              .toLocaleLowerCase()
              .startsWith(typed.toLocaleLowerCase()),
        ),
      );
    }
  });
  listen(listbox, "pointerdown", (event) => {
    if (event.target.closest('[role="option"]')) event.preventDefault();
  });
  listen(listbox, "pointermove", (event) => {
    const i = items.findIndex(
      (item) => item.node === event.target.closest('[role="option"]'),
    );
    if (i >= 0 && !items[i].option.disabled) activate(i);
  });
  listen(listbox, "click", (event) =>
    choose(
      items.findIndex(
        (item) => item.node === event.target.closest('[role="option"]'),
      ),
    ),
  );
  listen(
    document,
    "pointerdown",
    (event) => {
      if (expanded && !event.composedPath().includes(root)) close(false);
    },
    true,
  );
  listen(root, "focusout", (event) => {
    if (event.relatedTarget && !root.contains(event.relatedTarget))
      close(false);
  });
  listen(
    document,
    "scroll",
    (event) => {
      if (!popup.contains(event.target)) position();
    },
    true,
  );
  listen(view, "resize", position);
  if (view.visualViewport) {
    listen(view.visualViewport, "resize", position);
    listen(view.visualViewport, "scroll", position);
  }
  const observer = new view.ResizeObserver(position);
  observer.observe(control);
  sync();
  const handle = {
    get expanded() {
      return expanded;
    },
    open,
    close,
    update(input) {
      if (disposed) throw new Error("Select binding is disposed");
      config = configuration(input);
      sync();
    },
    dispose() {
      if (disposed) return;
      close(false);
      finishClose(++transition);
      disposed = true;
      abort.abort();
      observer.disconnect();
      styles.dispose();
      listbox.replaceChildren();
      for (const [element, names] of originals)
        for (const [name, value] of names)
          if (value === null) element.removeAttribute(name);
          else element.setAttribute(name, value);
      owners.delete(root);
    },
  };
  owners.set(root, handle);
  return handle;
}
