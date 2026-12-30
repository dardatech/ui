/* Shared browser behavior for dashboard.css. Load as a deferred classic script. */
(() => {
  const themes = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];
  const terminalPalettes = [
    ["solarized", "Solarized"], ["tokyo-night", "Tokyo Night"], ["everforest", "Everforest"],
    ["rose-pine-moon", "Rosé Pine Moon"], ["solitude", "Solitude"], ["hackerman", "Hackerman"],
    ["ethereal", "Ethereal"], ["bloomberg", "Bloomberg"], ["terminal", "Terminal"],
  ];
  const readingFonts = [
    ["theme", "Theme default"], ["jetbrains-mono", "JetBrainsMono"], ["plex-sans", "IBM Plex Sans"],
    ["plex-mono", "IBM Plex Mono"], ["bloomberg", "Bloomberg Prop Unicode N (local)"],
  ];

  function append(parent, tag, text = "") {
    const node = parent.ownerDocument.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }

  function addOptions(parent, choices) {
    for (const [value, label] of choices) {
      const option = append(parent, "option", label);
      option.value = value;
    }
  }

  function mountAppearance({themeSelect, layoutSelect, readingSelect, readingPanel, storagePrefix, defaultTheme = "system"}) {
    const document = themeSelect.ownerDocument;
    const root = document.documentElement;
    const themeKey = `${storagePrefix}-appearance`;
    const readingKey = `${storagePrefix}-terminal-reading-font`;

    function stored(key) {
      try { return document.defaultView.localStorage.getItem(key); } catch { return null; }
    }

    function store(key, value) {
      try { document.defaultView.localStorage.setItem(key, value); } catch {}
    }

    function applyTheme() {
      const value = themeSelect.value;
      const palette = terminalPalettes.some(([id]) => id === value);
      root.dataset.theme = palette ? "terminal" : value;
      if (palette) root.dataset.terminalPalette = value;
      else delete root.dataset.terminalPalette;
      if (readingPanel) readingPanel.hidden = !palette;
      store(themeKey, value);
    }

    themeSelect.replaceChildren();
    addOptions(themeSelect, [...themes, ...terminalPalettes]);
    themeSelect.value = stored(themeKey) || defaultTheme;
    if (themeSelect.selectedIndex === -1) themeSelect.value = defaultTheme;
    if (themeSelect.selectedIndex === -1) themeSelect.value = "system";
    themeSelect.addEventListener("change", applyTheme);

    if (layoutSelect) {
      const key = `${storagePrefix}-layout`;
      layoutSelect.replaceChildren();
      addOptions(layoutSelect, [["standard", "Standard"], ["console", "Console"]]);
      layoutSelect.value = stored(key) === "console" ? "console" : "standard";
      const applyLayout = () => { root.dataset.dashboardLayout = layoutSelect.value; };
      applyLayout();
      layoutSelect.addEventListener("change", () => {
        applyLayout();
        store(key, layoutSelect.value);
      });
    }

    if (readingSelect) {
      readingSelect.replaceChildren();
      addOptions(readingSelect, readingFonts);
      readingSelect.value = stored(readingKey) || "theme";
      if (readingSelect.selectedIndex === -1) readingSelect.value = "theme";
      readingSelect.addEventListener("change", () => {
        root.dataset.terminalReadingFont = readingSelect.value;
        store(readingKey, readingSelect.value);
      });
    }
    root.dataset.terminalReadingFont = readingSelect?.value || "theme";
    applyTheme();
  }

  function bindSectionPicker(picker, {controls, mobileHost} = {}) {
    if (controls && mobileHost) {
      const placeholder = controls.ownerDocument.createComment("desktop workspace controls");
      controls.before(placeholder);
      const compact = picker.ownerDocument.defaultView.matchMedia("(max-width:780px)");
      function placeControls() {
        if (compact.matches) mobileHost.append(controls);
        else placeholder.after(controls);
      }
      compact.addEventListener("change", placeControls);
      placeControls();
    }
    const expanded = () => picker.getAttribute("aria-expanded") === "true";
    picker.addEventListener("click", () => picker.setAttribute("aria-expanded", String(!expanded())));
    picker.closest(".sidebar").addEventListener("keydown", event => {
      if (event.key === "Escape" && expanded()) {
        event.preventDefault();
        picker.setAttribute("aria-expanded", "false");
        picker.focus();
      }
    });
  }

  // Only move the tab strip. scrollIntoView would also move the document.
  function bindTabVisibility(tabs) {
    function revealSelected() {
      if (tabs.scrollWidth <= tabs.clientWidth) return;
      const selected = tabs.querySelector('[aria-selected=true],[aria-pressed=true],[aria-current=page],[aria-current=location]');
      if (!selected) return;
      const strip = tabs.getBoundingClientRect(), tab = selected.getBoundingClientRect();
      if (tab.left < strip.left || tab.right > strip.right)
        tabs.scrollLeft += (tab.left + tab.right - strip.left - strip.right) / 2;
    }
    const initial = tabs.querySelector('a[aria-current=location]');
    if (initial) {
      const sections = Array.from(tabs.querySelectorAll('a[href^="#"]'));
      function selectLocation() {
        const current = sections.find(link => link.hash === location.hash) || initial;
        for (const link of sections) {
          if (link === current) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
        revealSelected();
      }
      window.addEventListener("hashchange", selectLocation);
      selectLocation();
    }
    new ResizeObserver(revealSelected).observe(tabs);
    return revealSelected;
  }

  function bindDisclosure(button, panel) {
    function setExpanded(expanded) {
      if (!expanded && panel.contains(panel.ownerDocument.activeElement)) button.focus({preventScroll:true});
      button.setAttribute("aria-expanded", String(expanded));
      panel.hidden = !expanded;
    }
    button.addEventListener("click", () => setExpanded(panel.hidden));
    return setExpanded;
  }

  // Bind multiple presentations of a row to the same source checkbox.
  function createRangeSelection(getBoxes, apply) {
    let anchor = null;
    function reset() { anchor = null; }
    function bind(box, source = box) {
      let extend = false;
      box.addEventListener("click", event => { extend = event.shiftKey; });
      box.addEventListener("change", event => {
        const boxes = Array.from(getBoxes()).filter(item => !item.disabled);
        const end = boxes.indexOf(source);
        const start = extend ? boxes.indexOf(anchor) : -1;
        extend = false;
        if (end < 0) return;
        if (start < 0) anchor = source;
        const range = start < 0 ? [source] : boxes.slice(Math.min(start, end), Math.max(start, end) + 1);
        apply(range, box.checked, event);
      });
    }
    return {bind, reset};
  }

  function mountQueueSearch(panel, {prefix, label, scope = "", placeholder = "", maxLength, actions}) {
    const row = panel.ownerDocument.createElement("div");
    row.className = "queue-search";
    const query = append(row, "div");
    query.className = "queue-query";
    const name = scope ? scope + " search" : "Search";
    const facets = Object.assign(append(query, "div"), {
      id: prefix + "-facets", className: "search-facets", hidden: true,
    });
    facets.setAttribute("role", "group");
    facets.setAttribute("aria-label", name + " filters");
    const field = append(query, "div");
    field.className = "search-suggestions-field";
    append(field, "label", label).htmlFor = prefix + "-keyword";
    const input = Object.assign(append(field, "input"), {
      id: prefix + "-keyword", type: "search", autocomplete: "off", placeholder,
    });
    if (maxLength != null) input.maxLength = maxLength;
    const suggestions = Object.assign(append(field, "ul"), {
      id: prefix + "-suggestions", className: "search-suggestions", hidden: true,
    });
    suggestions.setAttribute("aria-label", name + " suggestions");
    Object.assign(append(row, "button", "Search"), {type: "submit", className: "primary"});

    const tools = append(row, "div");
    tools.className = "queue-tools";
    const toggle = Object.assign(append(tools, "button", "Filters"), {
      id: prefix + "-filter-toggle", type: "button", className: "disclosure-trigger queue-filter-toggle",
    });
    toggle.setAttribute("aria-controls", panel.id);
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    const clear = Object.assign(append(tools, "button", "Clear filters"), {
      id: prefix + "-clear-filters", type: "button", className: "quiet", hidden: true,
    });
    const summary = append(tools, "div");
    summary.className = "queue-summary";
    const count = Object.assign(append(summary, "span"), {
      id: prefix + "-match-count", className: "muted search-result-count",
    });
    count.setAttribute("role", "status");
    if (actions) tools.append(actions);
    panel.before(row);
    return {input, suggestions, facets, clear, count, toggle, setExpanded: bindDisclosure(toggle, panel)};
  }

  function bindSearchSuggestions(input, list, {suggest, choose, tabComplete = false}) {
    let matches = [], active = -1;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    list.setAttribute("role", "listbox");

    function close() {
      matches = [];
      active = -1;
      list.hidden = true;
      list.replaceChildren();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
    }

    function refresh() {
      close();
      if (input.ownerDocument.activeElement !== input || !input.value.trim()) return;
      matches = suggest(input.value.trim());
      matches.forEach(({label, detail}, index) => {
        const row = append(list, "li");
        row.id = `${list.id}-${index}`;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", "false");
        append(row, "span", label);
        if (detail) append(row, "span", detail).className = "search-suggestion-detail";
        row.addEventListener("mousedown", event => event.preventDefault());
        row.addEventListener("click", () => select(index));
      });
      list.hidden = !matches.length;
      input.setAttribute("aria-expanded", String(!list.hidden));
    }

    function select(index) {
      const match = matches[index];
      close();
      choose(match);
      input.focus({preventScroll:true});
    }

    input.addEventListener("focus", refresh);
    input.addEventListener("input", refresh);
    input.addEventListener("blur", close);
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      const tab = tabComplete && event.key === "Tab" && !event.ctrlKey && !event.metaKey &&
        !event.altKey && !list.hidden && matches.length;
      if (tab || event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (list.hidden) refresh();
        if (!matches.length) return;
        event.preventDefault();
        if (tab && matches.length === 1) {
          select(0);
          return;
        }
        const offset = (tab ? !event.shiftKey : event.key === "ArrowDown") ? 1 : -1;
        active = active < 0 && offset < 0 ? matches.length - 1 : (active + offset + matches.length) % matches.length;
        for (const [index, option] of [...list.children].entries()) {
          option.setAttribute("aria-selected", String(index === active));
        }
        const option = list.children[active];
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({block:"nearest", inline:"nearest"});
      } else if (event.key === "Enter" && active >= 0) {
        event.preventDefault();
        select(active);
      } else if (event.key === "Escape" && !list.hidden) {
        event.preventDefault();
        close();
      }
    });
    close();
    return {refresh, close};
  }

  function control(parent, label, action) {
    const button = append(parent, "button", label);
    button.type = "button";
    button.className = "quiet";
    button.onclick = action;
    return button;
  }

  function bindSourceImages(gallery) {
    const previews = Array.from(gallery.querySelectorAll(":scope > img"));
    for (const preview of previews) {
      const slot = append(gallery, "div");
      slot.className = "source-image";
      const open = control(slot, "", () =>
        showSourceImage(previews.filter(img => gallery.contains(img)), preview));
      open.className = "source-image-preview";
      open.setAttribute("aria-label", "Open " + preview.alt);
      open.setAttribute("aria-haspopup", "dialog");
      open.append(preview);
      preview.onerror = () => { slot.textContent = "Image preview unavailable."; };
      if (preview.complete && !preview.naturalWidth) preview.onerror();
    }
  }

  function showSourceImage(previews,selected){
    const dialog=append(selected.ownerDocument.body,"dialog","");dialog.className="image-viewer";
    dialog.setAttribute("aria-label","Image viewer");
    let index=previews.indexOf(selected);
    const frame=append(dialog,"div","");frame.className="image-viewer-frame";
    const image=append(frame,"img",""),feedback=append(frame,"p","Image preview unavailable.");
    feedback.hidden=true;feedback.setAttribute("role","status");
    image.onerror=()=>{image.hidden=true;feedback.hidden=false;};
    const navigation=append(dialog,"div","");navigation.className="image-viewer-navigation";
    navigation.hidden=previews.length<2;
    control(navigation, "Previous image", () => move(-1));
    const position=append(navigation,"span","");position.setAttribute("role","status");
    control(navigation, "Next image", () => move(1));
    function move(offset){
      index=(index+offset+previews.length)%previews.length;
      const preview=previews[index];
      image.alt=preview.alt;image.src=preview.src;
      image.hidden=false;feedback.hidden=true;
      position.textContent=(index+1)+" / "+previews.length;
    }
    if(previews.length>1)dialog.onkeydown=event=>{
      if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
      event.preventDefault();move(event.key==="ArrowLeft"?-1:1);
    };
    move(0);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    openDialog(dialog);
  }

  function closeDialogs(scope = document) {
    for (const dialog of scope.querySelectorAll("dialog[open]")) dialog.close();
  }

  function openDialog(dialog) {
    dialog.classList.add("dashboard-dialog");
    const Event = dialog.ownerDocument.defaultView.Event;
    function dismiss() {
      // Preserve the same cancel contract for Escape, the close button, and the backdrop.
      if (dialog.dispatchEvent(new Event("cancel", {cancelable: true}))) dialog.close();
    }
    let close = dialog.querySelector(":scope > button.dialog-close");
    if (!close) {
      close = append(dialog, "button", "×");
      close.type = "button";
      close.className = "dialog-close";
      close.setAttribute("aria-label", "Close");
      dialog.prepend(close);
    }
    function isBackdrop(event) {
      if (event.target !== dialog) return false;
      const rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX >= rect.right ||
        event.clientY < rect.top || event.clientY >= rect.bottom;
    }
    let startedOutside = false;
    dialog.onpointerdown = event => { startedOutside = event.button === 0 && isBackdrop(event); };
    dialog.onclick = event => {
      if (!event.defaultPrevented && dialog.open &&
          (close.contains(event.target) || (startedOutside && isBackdrop(event)))) dismiss();
    };
    dialog.showModal();
  }

  function directoryWords(value) {
    return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) || [];
  }

  function directoryWordScore(term, word) {
    if (word === term) return 0;
    if (word.startsWith(term)) return 1;
    if (word.includes(term)) return 4;
    let offset = 0;
    for (const letter of term) {
      offset = word.indexOf(letter, offset) + 1;
      if (!offset) return Infinity;
    }
    return 8 + offset - term.length;
  }

  function directoryMatch(terms, {words}) {
    return terms.reduce((total, term) => total + words.reduce((best, part, index) => {
      const distance = words.length - index - 1;
      return part.reduce((score, word) => Math.min(score, directoryWordScore(term, word) + distance), best);
    }, Infinity), 0);
  }

  // The service supplies a tree of destinations. All three panes and Find
  // share the same lazy listings for the lifetime of an open dialog.
  function bindDirectoryBrowser(dialog, {searchAll = false} = {}) {
    const path = dialog.querySelector(".directory-path");
    const list = dialog.querySelector("[role=listbox]");
    const title = dialog.querySelector(".directory-current .directory-pane-title");
    const parentPane = dialog.querySelector(".directory-parent");
    const previewPane = dialog.querySelector(".directory-preview");
    const input = dialog.querySelector(".directory-query");
    const find = dialog.querySelector(".directory-find");
    const browseKeys = dialog.querySelector(".directory-browse-keys");
    const findKeys = dialog.querySelector(".directory-find-keys");
    const status = dialog.querySelector("[role=status]");
    const openHere = dialog.querySelector(".directory-open");
    const retry = dialog.querySelector(".directory-retry");
    let stack = [], directories, previewTimer, search, preferred, options = [];
    const current = () => stack.at(-1);

    function frame(entry, selected = 0) {
      if (!directories.has(entry)) directories.set(entry, {
        entry, selected, scroll: 0, items: Array.isArray(entry.children) ? entry.children : null,
      });
      return directories.get(entry);
    }

    function load(entry) {
      const state = frame(entry);
      if (!state.promise && typeof entry.children === "function") {
        state.promise = Promise.resolve().then(entry.children).then(items => {
          state.items = items;
        }).catch(() => { state.failed = true; });
      }
      return state.promise;
    }

    function revealRow(container, row) {
      if (!row) return;
      const top = row.offsetTop, bottom = top + row.offsetHeight;
      if (top < container.scrollTop) container.scrollTop = top;
      else if (bottom > container.scrollTop + container.clientHeight) container.scrollTop = bottom - container.clientHeight;
    }

    function sidePane(pane, label, entries, active = -1, hint = "") {
      pane.querySelector(".directory-pane-title").textContent = label;
      const rows = pane.querySelector(".directory-side-rows");
      rows.replaceChildren();
      if (hint) append(rows, "p", hint).className = "muted";
      for (const [i, entry] of entries.entries()) {
        const row = append(rows, "div", entry.label);
        row.className = "directory-side-row";
        row.title = entry.label;
        if (i === active) row.setAttribute("data-selected", "");
      }
      rows.scrollTop = 0;
      revealRow(rows, rows.querySelector("[data-selected]"));
    }

    function preview(entry) {
      clearTimeout(previewTimer);
      const state = entry && frame(entry);
      const hint = state?.failed ? "Could not load this directory." : entry?.children ?
        (state.items ? (state.items.length ? "" : "Empty directory.") : "Loading…") : entry?.detail || "";
      sidePane(previewPane, entry?.label || "Preview", state?.items || [], -1, hint);
      if (entry?.children && !state.items && !state.failed && previewPane.getClientRects().length) {
        previewTimer = setTimeout(async () => {
          await load(entry);
          if (dialog.open && options[(search || current()).selected]?.entry === entry) preview(entry);
        }, 120);
      }
    }

    function highlight(index) {
      const view = search || current();
      list.children[view.selected]?.setAttribute("aria-selected", "false");
      view.selected = Math.max(0, Math.min(index, options.length - 1));
      const row = list.children[view.selected];
      const active = search ? [input, list] : [list];
      if (row) {
        row.setAttribute("aria-selected", "true");
        for (const control of active) control.setAttribute("aria-activedescendant", row.id);
        revealRow(list, row);
      } else for (const control of active) control.removeAttribute("aria-activedescendant");
      const selected = options[view.selected];
      if (search) sidePane(parentPane, "Path", selected?.ancestors || [], (selected?.ancestors.length || 0) - 1);
      preview(selected?.entry);
    }

    function renderList(items, {label, message = "", loading = false, scroll = 0} = {}) {
      options = items;
      title.textContent = label;
      list.setAttribute("aria-label", label);
      list.setAttribute("aria-busy", String(loading));
      status.textContent = message;
      list.replaceChildren();
      for (const [index, {entry, ancestors}] of options.entries()) {
        const row = append(list, "div", "");
        row.id = list.id + "-" + index;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", "false");
        const labels = append(row, "div", "");
        const label = append(labels, "span", entry.label);
        label.title = entry.label;
        const detail = ancestors ? ancestors.map(node => node.label).join(" / ") : entry.detail;
        if (detail) {
          const note = append(labels, "small", detail);
          note.className = "muted";
          note.title = detail;
        }
        if (entry.children && !search) append(row, "span", "›").setAttribute("aria-label", "Directory");
        row.onmousedown = event => event.preventDefault();
        row.onclick = () => {
          highlight(index);
          activate(entry, !search);
        };
      }
      list.scrollTop = scroll;
      highlight((search || current()).selected);
    }

    function renderBrowse() {
      const level = current();
      const parent = stack.at(-2);
      path.replaceChildren();
      stack.forEach(({entry}, depth) => {
        if (depth) append(path, "span", "/").setAttribute("aria-hidden", "true");
        if (depth === stack.length - 1) {
          append(path, "strong", entry.label).setAttribute("aria-current", "location");
        } else {
          const crumb = append(path, "button", entry.label);
          crumb.type = "button";
          crumb.onclick = () => goBack(depth);
        }
      });
      path.scrollLeft = path.scrollWidth;
      sidePane(parentPane, parent?.entry.label || "Parent", parent?.items || [], parent?.selected);
      openHere.hidden = !level.entry.open;
      openHere.textContent = "Open " + level.entry.label;
      retry.hidden = !level.failed;
      const loading = !level.items && !level.failed;
      const message = loading ? "Loading…" : level.failed ? "Could not load this directory." :
        !level.items.length ? "Empty directory." : "";
      renderList((level.items || []).map(entry => ({entry})), {label: level.entry.label, loading, message, scroll: level.scroll});
    }

    function show() {
      const level = current();
      renderBrowse();
      list.focus({preventScroll: true});
      if (!level.items && !level.failed) load(level.entry)?.then(() => {
        if (dialog.open && !search && level === current()) {
          const focusedCrumb = path.contains(document.activeElement);
          renderBrowse();
          if (focusedCrumb) list.focus({preventScroll: true});
        }
      });
    }

    function goBack(depth = stack.length - 2) {
      if (depth < 0) return;
      current().scroll = list.scrollTop;
      stack.length = depth + 1;
      show();
    }

    function activate(entry, browse) {
      if (!entry) return;
      if (entry.children && (browse || !entry.open) && !search) {
        current().scroll = list.scrollTop;
        stack.push(frame(entry));
        show();
      } else if (entry.open) {
        dialog.close();
        entry.open();
      }
    }

    function renderFind() {
      const terms = directoryWords(input.value);
      const previous = search.moved ? options[search.selected]?.entry : null;
      const previousRow = list.children[search.selected];
      const rowHeight = previousRow?.offsetHeight || 0;
      const previousIndex = search.selected;
      const branches = new Map();
      if (searchAll) for (const entry of stack[0].items) {
        const words = directoryWords([entry.label, ...(entry.keywords || [])].join(" "));
        // A named branch can outrank the current branch. Fuzzy matches
        // still find branch names, but only a word or prefix makes it explicit.
        const match = terms.reduce((best, term) => Math.max(best,
          ...words.map(word => word === term ? 2 : term.length > 1 && word.startsWith(term) ? 1 : 0)), 0);
        branches.set(entry, match);
      }
      const matches = terms.length ? search.entries.map(hit => {
        const branch = hit.ancestors[1] || hit.entry;
        return {...hit, score: directoryMatch(terms, hit), branchMatch: branches.get(branch) || 0,
          preferred: branch === preferred};
      })
        .filter(hit => Number.isFinite(hit.score))
        .sort((a, b) => b.branchMatch - a.branchMatch || b.preferred - a.preferred || a.score - b.score ||
          (b.entry.searchPriority || 0) - (a.entry.searchPriority || 0) || a.entry.label.localeCompare(b.entry.label)) : [];
      search.selected = Math.max(0, previous ? matches.findIndex(hit => hit.entry === previous) : 0);
      const message = !terms.length ? "" : search.loading ? "Searching…" : search.failed ?
        "Some directories could not be searched." : !matches.length ? "No matching destinations." : "";
      renderList(matches, {label: "Destinations", message, loading: search.loading && !!terms.length,
        scroll: previous ? list.scrollTop + (search.selected - previousIndex) * rowHeight : 0});
    }

    async function indexFind(run) {
      const pending = [];
      function collect(entry, ancestors, words) {
        const nextWords = [...words, directoryWords([entry.label, ...(entry.keywords || [])].join(" "))];
        if (entry.open) run.entries.push({entry, ancestors, words: nextWords});
        if (!entry.children) return;
        const nextAncestors = [...ancestors, entry];
        const state = frame(entry);
        if (state.items) state.items.forEach(child => collect(child, nextAncestors, nextWords));
        else pending.push({entry, ancestors: nextAncestors, words: nextWords});
      }
      const root = stack[searchAll ? 0 : Math.min(stack.length - 1, 1)].entry;
      collect(root, [], []);
      while (pending.length && search === run && dialog.open) {
        const {entry, ancestors, words} = pending.shift();
        renderFind();
        await load(entry);
        if (search !== run || !dialog.open) return;
        const state = frame(entry);
        if (state.failed) run.failed = true;
        else state.items.forEach(child => collect(child, ancestors, words));
      }
      run.loading = false;
      if (search === run && dialog.open) renderFind();
    }

    function setFind(active, initial = false) {
      input.hidden = !active;
      path.hidden = active;
      browseKeys.hidden = active;
      findKeys.hidden = !active;
      list.setAttribute("aria-describedby", active ? findKeys.id : browseKeys.id);
      find.querySelector("span").textContent = active ? "Browse" : "Find";
      find.querySelector("kbd").textContent = active ? "Esc" : "f";
      if (active) {
        if (!initial) current().scroll = list.scrollTop;
        search = {entries: [], selected: 0, moved: false};
        input.value = "";
        retry.hidden = openHere.hidden = true;
        input.focus({preventScroll: true});
        renderFind();
      } else {
        search = null;
        input.removeAttribute("aria-activedescendant");
        show();
      }
    }

    function move(event) {
      const view = search || current();
      const steps = {j: 1, k: -1, ArrowDown: 1, ArrowUp: -1};
      const step = steps[event.key];
      if ((event.target === input && ["j", "k", "Home", "End"].includes(event.key)) ||
          (!step && !["Home", "End"].includes(event.key))) return false;
      if (search) search.moved = true;
      highlight(step ? view.selected + step : event.key === "Home" ? 0 : options.length - 1);
      return true;
    }

    dialog.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Escape" && search) {
        event.preventDefault();
        setFind(false);
        return;
      }
      if (event.target !== list && event.target !== input) return;
      if (move(event)) {
        event.preventDefault();
        return;
      }
      const entry = options[(search || current()).selected]?.entry;
      switch (event.key) {
        case "f": if (search) return; setFind(true); break;
        case "h": case "ArrowLeft": if (search) return; goBack(); break;
        case "l": case "ArrowRight": if (search) return; if (!event.repeat) activate(entry, true); break;
        case "Enter": if (!event.repeat) activate(entry, false); break;
        default: return;
      }
      event.preventDefault();
    });
    input.oninput = () => {
      search.moved = false;
      if (!search.started && directoryWords(input.value).length) {
        search.started = search.loading = true;
        void indexFind(search);
      } else renderFind();
    };
    find.onclick = () => setFind(!search);
    openHere.onclick = () => activate(current().entry, false);
    retry.onclick = () => {
      current().failed = false;
      current().promise = null;
      show();
    };
    dialog.addEventListener("close", () => { if (!dialog.open) clearTimeout(previewTimer); });

    return function open(root, {branch = -1, selected = 0, rootSelected = Math.max(0, branch),
      preferredBranch = branch, startFinding = false} = {}) {
      if (dialog.open) return;
      clearTimeout(previewTimer);
      directories = new WeakMap();
      preferred = searchAll ? root.children[preferredBranch] : undefined;
      stack = [frame(root, rootSelected)];
      if (branch >= 0) stack.push(frame(root.children[branch], selected));
      openDialog(dialog);
      setFind(startFinding, true);
    };
  }

  function updateMeter(row, value, max, display) {
    const known = Number.isFinite(max);
    const count = Number.isFinite(value) ? value : 0;
    const label = row.querySelector(".meter-heading strong");
    const text = display ?? (known ? `${count.toLocaleString()} / ${max.toLocaleString()}` : "");
    if (label.textContent !== text) label.textContent = text;
    const track = row.querySelector(".meter-track");
    const bar = row.querySelector("progress");
    track.toggleAttribute("data-indeterminate", !known);
    if (known) {
      bar.max = Math.max(1, max);
      bar.value = Math.min(bar.max, Math.max(0, count));
      track.style.setProperty("--fraction", String(bar.position));
    } else {
      bar.removeAttribute("value");
      bar.removeAttribute("max");
    }
  }

  function createMeter(parent, label, value, max, display) {
    const row = append(parent, "div");
    row.className = "meter";
    const heading = append(row, "div");
    heading.className = "meter-heading";
    append(heading, "span", label);
    append(heading, "strong");
    const track = append(row, "div");
    track.className = "meter-track";
    append(track, "progress").setAttribute("aria-label", label);
    const fill = append(track, "span");
    fill.className = "meter-fill";
    fill.setAttribute("aria-hidden", "true");
    updateMeter(row, value, max, display);
    return row;
  }

  const labels = new Intl.Collator(undefined, {numeric:true, sensitivity:"base"});
  function cellValue(row, name, index) {
    const cell = row.cells[index];
    if (!cell) return null;
    if (cell.dataset.sortValue !== undefined) return cell.dataset.sortValue;
    const time = cell.querySelector("time[datetime]");
    return time ? Date.parse(time.dateTime) : cell.textContent.trim();
  }

  // Re-sort the original snapshot each time, including on ties and on reset.
  // A renderer can sort the full data set before applying a display limit.
  function bindTableSort(table, {
    order = [], multiple = false, onChange, value = cellValue,
    rows = [...table.tBodies[0].rows], render,
  } = {}) {
    table.classList.add("sortable-table");
    const show = render ?? (sorted => table.tBodies[0].replaceChildren(...sorted));
    const columns = new Map();
    for (const th of table.tHead.rows[0].cells) {
      const name = th.textContent.trim();
      if (!name || th.childElementCount) continue;
      th.scope = "col";
      th.textContent = "";
      const button = append(th, "button", name);
      button.type = "button";
      button.className = "table-sort";
      const indicator = append(button, "span");
      indicator.setAttribute("aria-hidden", "true");
      columns.set(name, {th, button, indicator});
      button.addEventListener("click", event => {
        const add = multiple && event.shiftKey;
        const i = order.findIndex(([key]) => key === name);
        const dir = order[i]?.[1];
        const next = add ? order.filter(([key]) => key !== name) : [];
        if (dir !== 1) next.splice(add && i >= 0 ? i : next.length, 0, [name, dir === -1 ? 1 : -1]);
        apply(next);
      });
    }
    function apply(next, initial = false) {
      order = next;
      for (const [name, {th, button, indicator}] of columns) {
        const i = order.findIndex(([key]) => key === name);
        const dir = order[i]?.[1];
        if (i === 0) th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
        else th.removeAttribute("aria-sort");
        indicator.textContent = dir ? (dir === 1 ? "↑" : "↓") + (order.length > 1 ? i + 1 : "") : "";
        button.title = (dir === 1 ? "Restore default order" : "Sort by " + name + (dir ? " ascending" : " descending")) +
          (multiple ? ". Shift-click to combine columns." : "");
      }
      if (order.length) {
        const keyed = rows.map(row => ({row, values:order.map(([name]) => {
          const key = value(row, name, columns.get(name)?.th.cellIndex);
          return key === "" || key === "—" || Number.isNaN(key) ? null : key;
        })}));
        keyed.sort((a, b) => {
          for (const [i, [, direction]] of order.entries()) {
            const x = a.values[i], y = b.values[i];
            if (x == null && y == null) continue;
            if (x == null || y == null) return x == null ? 1 : -1;
            const diff = typeof x === "number" && typeof y === "number" ? x - y : labels.compare(x, y);
            if (diff) return direction * diff;
          }
          return 0;
        });
        show(keyed.map(entry => entry.row));
      } else if (render || !initial) show(rows);
      if (!initial) onChange?.(order);
    }
    apply(order, true);
    return () => apply([]);
  }

  // Input order determines sibling order. Keep each subtree together even
  // when a sort puts the children before their parent.
  function renderTableTree(body, rows, {path, matches, render}) {
    const children = new Map();
    const visible = new Set();
    const parentPath = key => key.substring(0, key.lastIndexOf("/"));
    for (const row of rows) {
      const key = path(row);
      const parent = parentPath(key);
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(row);
      if (!matches || matches.has(row)) {
        let current = key;
        while (current && !visible.has(current)) {
          visible.add(current);
          current = parentPath(current);
        }
      }
    }
    const fragment = body.ownerDocument.createDocumentFragment();
    const columns = body.closest("table").tHead.rows[0].cells.length;
    function addGuide(entry, kind) {
      const line = append(entry, "span");
      line.className = "tree-guide " + kind;
      line.setAttribute("aria-hidden", "true");
    }
    function branch(parent, guides) {
      const siblings = children.get(parent)?.filter(row => visible.has(path(row))) || [];
      siblings.forEach((item, index) => {
        const key = path(item);
        const leaf = key.slice(key.lastIndexOf("/") + 1);
        const last = index === siblings.length - 1;
        const row = append(fragment, "tr");
        const cell = append(row, "td");
        cell.className = "tree-cell";
        const entry = append(cell, "div");
        entry.className = "tree-entry";
        for (const guide of guides) addGuide(entry, guide);
        if (parent) addGuide(entry, last ? "ends" : "forks");
        const label = append(entry, "div");
        label.className = "tree-label";
        label.title = key;
        if (!matches || matches.has(item)) render(row, label, item, leaf);
        else {
          cell.colSpan = columns;
          label.classList.add("tree-context");
          label.textContent = leaf;
        }
        if (children.get(key)?.some(row => visible.has(path(row)))) {
          label.dataset.branch = "";
          branch(key, parent ? [...guides, last ? "blank" : "continues"] : []);
        }
      });
    }
    branch("", []);
    body.replaceChildren(fragment);
  }

  // Keep a single focusable control at the end of the reader toolbar.
  function setReaderFullscreen(button, full) {
    const label = full ? "Exit fullscreen" : "Enter fullscreen";
    if (button.getAttribute("aria-label") === label && button.querySelector("svg")) return;
    button.setAttribute("aria-label", label);
    button.title = label + (full ? " (Esc)" : " (Enter)");
    const svg = button.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("reader-fullscreen-icon");
    const path = svg.ownerDocument.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", full ?
      "M3 9h6V3 M15 3v6h6 M21 15h-6v6 M9 21v-6H3" :
      "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6");
    svg.append(path);
    button.replaceChildren(svg);
  }

  // Only a fresh gesture at an edge can turn the page. Leave scrolling native.
  function bindReaderSwipe(panel, current, move) {
    const win = panel.ownerDocument.defaultView;
    const atTop = () => panel.scrollTop <= 1;
    const atBottom = () => panel.scrollHeight - panel.clientHeight - panel.scrollTop <= 1;
    let start;
    panel.addEventListener("touchstart", event => {
      start = null;
      const item = current();
      if (!item || event.touches.length !== 1 || (!atTop() && !atBottom()) ||
          event.target.closest("button,input,textarea,select,summary,video,audio,[contenteditable],[role=slider]")) return;
      for (let node = event.target; node && node !== panel; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(win.getComputedStyle(node).overflowY)) return;
      }
      const {clientX, clientY, identifier} = event.touches[0];
      start = {item, clientX, clientY, identifier, top:atTop(), bottom:atBottom()};
    }, {passive:true});
    panel.addEventListener("touchcancel", () => { start = null; }, {passive:true});
    panel.addEventListener("touchend", async event => {
      const from = start;
      start = null;
      if (!from || event.touches.length || current() !== from.item || !win.getSelection().isCollapsed) return;
      const touch = event.changedTouches[0];
      if (touch.identifier !== from.identifier) return;
      const dy = from.clientY - touch.clientY;
      if (Math.abs(dy) < 64 || Math.abs(dy) < 1.5 * Math.abs(from.clientX - touch.clientX)) return;
      if (dy > 0 ? !from.bottom || !atBottom() : !from.top || !atTop()) return;
      const step = Math.sign(dy);
      await move(step);
      const next = current();
      if (next && next !== from.item && !win.matchMedia("(prefers-reduced-motion: reduce)").matches)
        next.animate([{translate:"0 " + step * 24 + "px"}, {translate:"0 0"}], {duration:220, easing:"ease-out"});
    }, {passive:true});
  }

  // Pointer and keyboard resizing share the same bounds and storage format.
  function bindSplitPane(container, handle, storageKey) {
    const win = container.ownerDocument.defaultView;
    let width = 41;
    function resize(value) {
      width = Math.min(60, Math.max(27, Math.round(value)));
      container.style.setProperty("--list-width", width + "%");
      handle.setAttribute("aria-valuenow", String(width));
      handle.setAttribute("aria-valuetext", width + "%");
    }
    function save() {
      try { win.localStorage.setItem(storageKey, String(width)); } catch {}
    }
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-valuemin", "27");
    handle.setAttribute("aria-valuemax", "60");
    try { width = Number(win.localStorage.getItem(storageKey)) || width; } catch {}
    resize(width);
    handle.addEventListener("keydown", event => {
      const value = {ArrowLeft:width-2, ArrowRight:width+2, Home:27, End:60}[event.key];
      if (typeof value !== "number") return;
      event.preventDefault();
      resize(value);
      save();
    });
    handle.addEventListener("pointerdown", event => {
      if (event.button === 0) handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const box = container.getBoundingClientRect();
      if (box.width) resize(100 * (event.clientX - box.left) / box.width);
    });
    handle.addEventListener("lostpointercapture", save);
    handle.addEventListener("dblclick", () => { resize(41); save(); });
  }

  function fitTextarea(textarea) {
    textarea.classList.add("fit-textarea");
    if (!textarea.placeholder) textarea.placeholder = " ";
  }

  function mountChoiceChips(fieldset, {label, addLabel, options, selected = [], key = value => value, maxLength}) {
    fieldset.classList.add("choice-chips");
    append(fieldset, "legend", label);
    const entry = append(fieldset, "div", "");
    entry.className = "choice-chips-entry";
    const input = append(entry, "input", "");
    input.type = "text";
    input.setAttribute("aria-label", addLabel);
    input.placeholder = addLabel;
    if (maxLength !== undefined) input.maxLength = maxLength;
    const add = append(entry, "button", "Add");
    add.type = "button";
    add.setAttribute("aria-label", addLabel + " to selection");
    const chips = append(fieldset, "div", "");
    chips.className = "choice-chips-options";
    const choices = new Map();
    const selectedLabels = new Map(selected.map(value => [key(value), value]));
    const active = new Set(selectedLabels.keys());
    function choose(value) {
      const id = key(value);
      if (choices.has(id)) return choices.get(id);
      const chip = append(chips, "button", value);
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(active.has(id)));
      chip.onclick = () => {
        if (active.has(id)) active.delete(id);
        else active.add(id);
        chip.setAttribute("aria-pressed", String(active.has(id)));
      };
      choices.set(id, chip);
      return chip;
    }
    for (const value of options) choose(selectedLabels.get(key(value)) ?? value);
    for (const value of selected) choose(value);
    function addPending() {
      const value = input.value.trim();
      if (!value) return;
      active.add(key(value));
      choose(value).setAttribute("aria-pressed", "true");
      input.value = "";
    }
    add.onclick = () => { addPending(); input.focus(); };
    input.onkeydown = event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      addPending();
    };
    return {addPending, values: () => [...choices].filter(([id]) => active.has(id)).map(([, chip]) => chip.textContent)};
  }

  function shortcutFromEvent(event) {
    const {key} = event;
    if (event.isComposing || !key || ["Alt", "AltGraph", "Control", "Meta", "Shift", "CapsLock", "NumLock",
      "ScrollLock", "Fn", "Tab", "Dead", "Process", "Unidentified"].includes(key)) return null;
    const letter = key.toLowerCase() !== key.toUpperCase();
    // Use the typed symbol for shortcuts such as ?, which already imply Shift.
    const shift = event.shiftKey && (key.length > 1 || key === " " || letter);
    const name = key === " " ? "Space" : key === "+" ? "Plus" : letter && key.length === 1 ? key.toLowerCase() : key;
    return [event.ctrlKey && "Control", event.altKey && "Alt", event.metaKey && "Meta", shift && "Shift", name]
      .filter(Boolean).join("+");
  }

  function captureViewScroll(root, {selector, key, inset = 0}) {
    const y = window.scrollY;
    const anchors = y ? [...root.querySelectorAll(selector)].map(element => {
      const rect = element.getBoundingClientRect();
      return {key:key(element), offset:rect.top - inset, bottom:rect.bottom, height:rect.height};
    }).filter(anchor => anchor.key && anchor.height && anchor.bottom > inset && anchor.offset + inset < window.innerHeight)
      .sort((a, b) => {
        const above = a.offset <= 0, otherAbove = b.offset <= 0;
        if (above !== otherAbove) return above ? -1 : 1;
        return above ? b.offset - a.offset : a.offset - b.offset;
      }).slice(0, 4).map(({key, offset}) => ({key, offset})) : [];
    return {y, anchors};
  }

  function restoreViewScroll(root, position, inset = 0) {
    let top = position?.y ?? 0;
    for (const anchor of position?.anchors ?? []) {
      const rect = root.querySelector(anchor.key)?.getBoundingClientRect();
      if (!rect?.height || rect.height <= -anchor.offset) continue;
      top = window.scrollY + rect.top - inset - anchor.offset;
      break;
    }
    window.scrollTo({top, behavior:"instant"});
  }

  function choiceSlider(parent,label,choices,value,display,exactLabel=null){
    // A legacy or CLI-entered value may be between powers of two. Keep it as
    // a selectable notch so unrelated edits never silently change a budget.
    const numbers=[...new Set([...choices.filter(v=>v!==null),...(value==null?[]:[value])])].sort((a,b)=>a-b);
    const values=choices.includes(null)?[null,...numbers]:numbers;
    const wrap=append(parent,"label","");wrap.className="choice-slider";
    const head=append(wrap,"span","");head.className="choice-slider-heading";
    append(head,"span",label);
    const output=append(head,"output","");
    const input=append(wrap,"input","");input.type="range";input.min="0";input.max=String(values.length-1);input.step="1";
    input.setAttribute("aria-label",label);input.value=String(Math.max(0,values.indexOf(value)));
    const read=()=>values[Number(input.value)];
    const refresh=()=>{const v=read();output.textContent=display(v);
      const detail=exactLabel?exactLabel(v):display(v);
      if(exactLabel)output.title=detail;
      input.setAttribute("aria-valuetext",detail);};
    input.addEventListener("input",refresh);refresh();
    return {input,read};
  }
  function powersOfTwo(min,max){
    const values=[min,max];
    for(let n=2**Math.ceil(Math.log2(min));n<=max;n*=2)values.push(n);
    return values;
  }

  function createModelPickers({load,scope=()=>true,shortDate=value=>new Date(value).toLocaleString()}){
    const field=id=>document.getElementById(id);
    let codexCatalog=null,codexCatalogRequest=null,codexCatalogCheckedAt=0;
    let codexCatalogFailed=false;
    const modelPickers=Object.create(null);
    const lifetime=new AbortController();
    const reasoningEfforts=["none","minimal","low","medium","high","xhigh"];
    function reasoningLabel(effort){
      return effort==="xhigh"?"Extra high":effort.charAt(0).toUpperCase()+effort.slice(1);
    }
    function isCodexModel(model){
      return /^codex(?::[A-Za-z0-9_.:/-]{1,120})?$/.test(model);
    }
    function updateReasoningPicker(prefix,requested){
      const model=field(prefix+"-model").value.trim(),select=field(prefix+"-reasoning");
      const codex=isCodexModel(model);
      field(prefix+"-reasoning-field").hidden=!codex;
      select.disabled=!codex;
      if(!codex){select.value="";select.setCustomValidity("");return;}
      const current=requested===undefined?select.value:requested;
      const slug=model==="codex"?codexCatalog?.configured_model:model.slice(6);
      const match=codexCatalog?.models?.find(m=>m.id===slug);
      const advertised=match?.reasoning_efforts||[];
      const available=advertised.length?reasoningEfforts.filter(e=>advertised.includes(e)):reasoningEfforts;
      const inherited=codexCatalog?.configured_reasoning_effort||match?.default_reasoning_effort;
      select.replaceChildren(new Option(inherited?"Default ("+reasoningLabel(inherited)+")":"Default",""));
      for(const effort of available)select.append(new Option(reasoningLabel(effort),effort));
      // Retain an explicit saved choice even if a refreshed catalog no longer
      // advertises it. Require a new choice instead of silently downgrading.
      if(current&&!available.includes(current)){
        const unsupported=new Option(reasoningLabel(current)+" (not advertised)",current);
        select.append(unsupported);
      }
      select.value=current||"";
      select.setCustomValidity(current&&!available.includes(current)?"Choose a supported reasoning effort or Default.":"");
      field(prefix+"-reasoning-hint").textContent=advertised.length?
        "Levels advertised for this model.":"Available levels are not verified by the local catalog.";
    }
    function setModelSelection(prefix,value){
      const selection=/^(codex(?::[A-Za-z0-9_.:/-]{1,120})?)@(none|minimal|low|medium|high|xhigh)$/.exec(value);
      field(prefix+"-model").value=selection?selection[1]:value;
      updateReasoningPicker(prefix,selection?selection[2]:"");
    }
    function modelSelection(prefix){
      const model=field(prefix+"-model").value.trim();
      const select=field(prefix+"-reasoning");
      if(isCodexModel(model)&&select.value){
        if(!select.reportValidity())throw Error("Choose a supported reasoning effort.");
        return model+"@"+select.value;
      }
      return model;
    }
    function modelChoices(){
      const catalog=codexCatalog,models=catalog?.models||[];
      const choices=[{value:"codex",display:catalog?.configured_model?"CLI default: "+catalog.configured_model:"Codex CLI default"}];
      if(catalog?.configured_model&&!models.some(m=>m.id===catalog.configured_model))
        choices.push({value:"codex:"+catalog.configured_model,display:"Configured model"});
      for(const m of models)choices.push({value:m.value,display:m.display_name,
        detail:m.default_reasoning_effort?"Default reasoning: "+m.default_reasoning_effort:""});
      return choices;
    }
    function closeModelPicker(p){
      p.open=false;p.active=-1;p.list.hidden=true;
      p.input.setAttribute("aria-expanded","false");
      p.browse.setAttribute("aria-expanded","false");
      p.input.removeAttribute("aria-activedescendant");
    }
    function markModelChoice(p,index){
      p.active=index;
      const options=[...p.list.querySelectorAll('[role="option"]')];
      for(const [i,option] of options.entries())option.setAttribute("aria-selected",String(i===index));
      if(index>=0&&options[index]){
        p.input.setAttribute("aria-activedescendant",options[index].id);
        options[index].scrollIntoView({block:"nearest"});
      }else p.input.removeAttribute("aria-activedescendant");
    }
    function chooseModel(p,value){
      const previous=p.input.value.trim();
      const effort=previous===value?field(p.prefix+"-reasoning").value:"";
      p.input.value=value;p.input.dispatchEvent(new Event("change",{bubbles:true}));
      updateReasoningPicker(p.prefix,effort);
      closeModelPicker(p);updateModelCatalogHints();
    }
    function renderModelPicker(p){
      if(!p.open)return;
      const raw=p.input.value.trim().toLowerCase();
      const q=p.all?"":raw.startsWith("codex:")?raw.slice(6):raw==="codex"?"":raw;
      p.matches=modelChoices().filter(m=>{
        if(raw.startsWith("codex:")&&m.value==="codex"&&!p.all)return false;
        return !q||m.value.toLowerCase().includes(q)||m.display.toLowerCase().includes(q);
      });
      p.list.replaceChildren();p.active=-1;p.input.removeAttribute("aria-activedescendant");
      if(!p.matches.length){
        const note=append(p.list,"p",codexCatalogRequest?"Loading model suggestions…":
          codexCatalogFailed?"Catalog request failed. Use Refresh model suggestions.":
          codexCatalog?.models?.length?"No matching model IDs. You can enter one manually.":
          "No explicit model IDs available. See catalog status below.");
        note.className="model-option-empty";
      }else{
        p.matches.forEach((m,i)=>{
          const option=append(p.list,"div","");
          option.id=p.prefix+"-model-option-"+i;option.className="model-option";option.setAttribute("role","option");
          option.setAttribute("aria-selected","false");
          append(option,"strong",m.value);
          const hint=append(option,"span",m.display+(m.detail?" · "+m.detail:""));hint.className="muted";
          option.addEventListener("pointerdown",event=>event.preventDefault());
          option.addEventListener("click",()=>chooseModel(p,m.value));
        });
      }
      p.list.hidden=false;p.input.setAttribute("aria-expanded","true");p.browse.setAttribute("aria-expanded","true");
    }
    function openModelPicker(p,all=false){
      p.open=true;p.all=all;renderModelPicker(p);void loadCodexCatalog();
    }
    function renderModelCatalog(){
      updateModelCatalogHints();
      for(const prefix of activeModelPrefixes())renderModelPicker(modelPickers[prefix]);
    }
    function updateModelCatalogHints(){
      const catalog=codexCatalog;
      const labels={cache:"Local Codex catalog (may be stale).",
        bundled:"Installed CLI catalog; account access may differ.",
        configured:"No local picker catalog for this configuration.",
        unavailable:"Codex catalog unavailable."};
      const issues={codex_configuration_unavailable:"Check Codex on the server's PATH and its supported configuration.",
        custom_provider:"Custom provider configured; enter its exact model ID.",
        cache_missing:"No local model cache.",cache_unreadable:"Local model cache unreadable.",
        cache_empty:"Local cache contains no picker-visible text models.",
        bundled_timeout:"Bundled catalog query timed out.",
        bundled_command_failed:"Installed CLI rejected the bundled catalog command.",
        bundled_unreadable:"Bundled catalog could not be read.",
        bundled_empty:"Bundled catalog contains no picker-visible text models."};
      for(const prefix of activeModelPrefixes()){
        const input=field(prefix+"-model"),chosen=input.value.trim();
        const match=catalog?.models?.find(m=>m.value===chosen||(chosen==="codex"&&m.id===catalog?.configured_model));
        updateReasoningPicker(prefix);
        let info=codexCatalogFailed?"Could not read model catalog. Retry or enter an exact model ID.":
          labels[catalog?.source]||"Type codex: or browse model IDs.";
        if(catalog&&!codexCatalogFailed){
          if(catalog.models?.length)info+=" "+catalog.models.length+" model IDs.";
          if(catalog.source==="cache"&&catalog.fetched_at)info+=" Saved "+shortDate(catalog.fetched_at)+".";
          if(!catalog.models?.length){
            if(issues[catalog.cache_issue])info+=" "+issues[catalog.cache_issue];
            if(issues[catalog.catalog_issue])info+=" "+issues[catalog.catalog_issue];
          }
          if(chosen==="codex"&&catalog.configured_model)info+=" Configured default: "+catalog.configured_model+".";
          if(chosen==="codex"||chosen.startsWith("codex:")){
            const effort=field(prefix+"-reasoning").value;
            if(effort)info+=" Selected reasoning: "+effort+".";
            else if(catalog.configured_reasoning_effort)info+=" Configured reasoning: "+catalog.configured_reasoning_effort+".";
            else if(match?.default_reasoning_effort)info+=" Model default reasoning: "+match.default_reasoning_effort+".";
          }
        }
        field(prefix+"-model-catalog-status").textContent=info;
      }
    }
    async function loadCodexCatalog(force=false){
      if(codexCatalogRequest)return codexCatalogRequest;
      if(!force&&codexCatalogCheckedAt&&Date.now()-codexCatalogCheckedAt<300000)return;
      const installation=scope();
      if(!installation)return;
      for(const prefix of activeModelPrefixes()){
        field(prefix+"-model-refresh").disabled=true;
        field(prefix+"-model-catalog-status").textContent="Reading Codex model catalog…";
      }
      codexCatalogRequest=(async()=>{
        try{
          const value=await load();
          if(scope()!==installation)return;
          codexCatalog=value;codexCatalogFailed=false;codexCatalogCheckedAt=Date.now();
        }catch{
          if(scope()===installation)codexCatalogFailed=true;
        }finally{
          for(const prefix of activeModelPrefixes())field(prefix+"-model-refresh").disabled=false;
          codexCatalogRequest=null;
          if(scope()===installation)renderModelCatalog();
        }
      })();
      return codexCatalogRequest;
    }
    function activeModelPrefixes(){
      return Object.keys(modelPickers).filter(prefix=>modelPickers[prefix].container.isConnected);
    }
    function initModelPicker(prefix){
      remove(prefix);
      const events=new AbortController();
      const p=modelPickers[prefix]={events,prefix,input:field(prefix+"-model"),browse:field(prefix+"-model-browse"),
        list:field(prefix+"-model-options"),container:field(prefix+"-model-picker"),open:false,all:false,active:-1,matches:[]};
      p.input.addEventListener("focus",()=>{
        const raw=p.input.value.trim().toLowerCase();
        if(!raw||"codex".startsWith(raw)||raw.startsWith("codex:"))openModelPicker(p);
        else void loadCodexCatalog();
      },{signal:events.signal});
      p.input.addEventListener("input",()=>{
        updateReasoningPicker(prefix,"");
        const raw=p.input.value.trim().toLowerCase();
        if(!raw||"codex".startsWith(raw)||raw.startsWith("codex:"))openModelPicker(p);
        else closeModelPicker(p);
        updateModelCatalogHints();
      },{signal:events.signal});
      p.input.addEventListener("keydown",event=>{
        if(event.key==="Escape"&&p.open){event.preventDefault();closeModelPicker(p);}
        else if(event.key==="ArrowDown"||event.key==="ArrowUp"){
          event.preventDefault();if(!p.open)openModelPicker(p,true);
          if(p.matches.length)markModelChoice(p,p.active<0?(event.key==="ArrowDown"?0:p.matches.length-1):
            (p.active+(event.key==="ArrowDown"?1:-1)+p.matches.length)%p.matches.length);
        }else if(event.key==="Enter"&&p.open){
          // Do not accidentally submit an indexing run while choosing a model.
          event.preventDefault();
          if(p.active>=0)chooseModel(p,p.matches[p.active].value);
          else if(p.matches.length===1)chooseModel(p,p.matches[0].value);
          else closeModelPicker(p);
        }else if(event.key==="Tab")closeModelPicker(p);
      },{signal:events.signal});
      p.browse.onclick=(()=>{
        if(p.open)closeModelPicker(p);
        else {p.input.focus();openModelPicker(p,true);}
      });
      p.container.addEventListener("focusout",event=>{
        if(!p.container.contains(event.relatedTarget))closeModelPicker(p);
      },{signal:events.signal});
      field(prefix+"-model-refresh").onclick=(()=>loadCodexCatalog(true));
      field(prefix+"-reasoning").onchange=()=>updateModelCatalogHints();
      updateReasoningPicker(prefix,"");
    }

    document.addEventListener("pointerdown",event=>{
      for(const prefix of activeModelPrefixes()){
        const p=modelPickers[prefix];if(p.open&&!p.container.contains(event.target))closeModelPicker(p);
      }
    },{signal:lifetime.signal});
    function remove(prefix){
      const picker=modelPickers[prefix];
      if(!picker)return;
      closeModelPicker(picker);
      picker.events.abort();
      picker.browse.onclick=null;
      picker.container.querySelector("input")?.removeAttribute("aria-activedescendant");
      const refresh=field(prefix+"-model-refresh"),effort=field(prefix+"-reasoning");
      if(refresh)refresh.onclick=null;
      if(effort)effort.onchange=null;
      delete modelPickers[prefix];
    }
    function destroy(){
      lifetime.abort();
      Object.keys(modelPickers).forEach(remove);
    }
    return {initModelPicker,modelPickers,setModelSelection,modelSelection,closeModelPicker,
      renderModelCatalog,updateModelCatalogHints,loadCodexCatalog,reasoningLabel,remove,destroy};
  }

  window.DardaUI = Object.freeze({bindSourceImages, createModelPickers, choiceSlider, powersOfTwo, bindTableSort, renderTableTree, bindSplitPane, bindReaderSwipe, setReaderFullscreen, mountAppearance, bindSectionPicker, bindTabVisibility, bindDisclosure, createRangeSelection, mountQueueSearch, bindSearchSuggestions, bindDirectoryBrowser, openDialog, closeDialogs, createMeter, updateMeter, fitTextarea, mountChoiceChips, shortcutFromEvent, captureViewScroll, restoreViewScroll});
})();
