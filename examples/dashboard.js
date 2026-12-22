DardaUI.mountAppearance({
  themeSelect: document.querySelector("#appearance"),
  readingSelect: document.querySelector("#reading-font"),
  readingPanel: document.querySelector("#appearance-options"),
  storagePrefix: "service-console-demo",
});
DardaUI.bindSectionPicker(document.querySelector(".section-picker"), {
  controls: document.querySelector(".workspace-controls"),
  mobileHost: document.querySelector("#mobile-controls"),
});
DardaUI.bindDisclosure(document.querySelector("#job-filter-toggle"), document.querySelector("#job-filters"));
const jobKeyword = document.querySelector("#job-keyword");
DardaUI.bindSearchSuggestions(jobKeyword, document.querySelector("#job-suggestions"), {
  suggest: term => [
    {label:"Daily export", detail:"Job"},
    {label:"Index refresh", detail:"Job"},
    {label:"Running", detail:"Status"},
  ].filter(choice => choice.label.toLowerCase().includes(term.toLowerCase())),
  choose: choice => { jobKeyword.value = choice.label; },
});
DardaUI.createMeter(document.querySelector("#worker-progress"), "Index refresh", 5, 8);
for (const button of document.querySelectorAll("#inspect, #inspect-index-job")) {
  button.addEventListener("click", () => DardaUI.openDialog(document.querySelector("#worker-details")));
}

DardaUI.bindSplitPane(document.querySelector("#inbox"), document.querySelector(".desk-grip"), "example-width");

DardaUI.bindTableSort(document.querySelector(".table-scroll table"));

const readerToggle = document.querySelector("#reader-fullscreen");
const inbox = document.querySelector("#inbox");
const readerProgress = DardaUI.createMeter(inbox.querySelector(".reader-task-header"), "Export in progress", 0, null);
readerProgress.classList.add("meter-strip");
function focusReader(full) {
  inbox.querySelector(".desk-list").hidden = inbox.querySelector(".desk-grip").hidden = full;
  inbox.querySelector(".desk-reader").style.gridColumn = full ? "1 / -1" : "";
  DardaUI.setReaderFullscreen(readerToggle, full);
}
readerToggle.onclick = () => focusReader(!inbox.querySelector(".desk-list").hidden);
inbox.addEventListener("keydown", event => {
  if (event.key === "Escape") focusReader(false);
  if (event.key === "Enter" && event.target.closest(".desk-row")) {
    focusReader(true);
    readerToggle.focus();
  }
});
focusReader(false);

const nextShortcut = document.querySelector("#next-shortcut");
nextShortcut.addEventListener("keydown", event => {
  const key = DardaUI.shortcutFromEvent(event);
  if (key) {
    event.preventDefault();
    nextShortcut.value = key.replace("Arrow", "");
  }
});
document.querySelector("#clear-next-shortcut").onclick = () => { nextShortcut.value = ""; };
