DardaUI.bindSourceImages(document.querySelector(".source-images"));
DardaUI.mountAppearance({
  themeSelect: document.querySelector("#appearance"),
  layoutSelect: document.querySelector("#layout"),
  readingSelect: document.querySelector("#reading-font"),
  readingPanel: document.querySelector("#appearance-options"),
  storagePrefix: "service-console-demo",
});
DardaUI.bindSectionPicker(document.querySelector(".section-picker"), {
  controls: document.querySelector(".workspace-controls"),
  mobileHost: document.querySelector("#mobile-controls"),
});
DardaUI.bindTabVisibility(document.querySelector(".dashboard-tabs"));
const jobSearch = DardaUI.mountQueueSearch(document.querySelector("#job-filters"), {prefix: "job", label: "Keyword"});
jobSearch.input.name = "keyword";
jobSearch.count.textContent = "2 jobs";
const browseSections = DardaUI.bindDirectoryBrowser(document.querySelector("#section-directory"), {searchAll: true});
const destination = (label, target) => ({
  label,
  open() {
    const section = document.getElementById(target);
    section.tabIndex = -1;
    section.focus();
  },
});
document.querySelector("#browse-sections").onclick = () => browseSections({
  label: "Sections",
  children: [{
    ...destination("Workspace", "workspace"),
    children: [destination("Overview", "workspace"), destination("Recent jobs", "recent")],
  }, destination("Appearance", "appearance-options")],
}, {branch: 0});
DardaUI.bindSearchSuggestions(jobSearch.input, jobSearch.suggestions, {
  tabComplete: true,
  suggest: term => [
    {label:"Daily export", detail:"Job"},
    {label:"Index refresh", detail:"Job"},
    {label:"Running", detail:"Status"},
  ].filter(choice => choice.label.toLowerCase().includes(term.toLowerCase())),
  choose: choice => { jobSearch.input.value = choice.label; },
});
DardaUI.createMeter(document.querySelector("#worker-progress"), "Index refresh", 5, 8);
for (const button of document.querySelectorAll("#inspect, #inspect-index-job")) {
  button.addEventListener("click", () => DardaUI.openDialog(document.querySelector("#worker-details")));
}

const jobReader = document.querySelector("#job-body");
const jobPages = ["All records exported.", "Export verified."];
let jobIndex = 0;
DardaUI.bindReaderSwipe(jobReader,
  () => matchMedia("(max-width:780px)").matches ? jobReader.querySelector(".desk-paper") : null,
  step => {
    if (!jobPages[jobIndex + step]) return;
    jobIndex += step;
    const paper = jobReader.querySelector(".desk-paper");
    const next = paper.cloneNode(false);
    next.textContent = jobPages[jobIndex];
    paper.replaceWith(next);
    jobReader.querySelector(".desk-bar span").textContent = (jobIndex + 1) + " / 2";
    jobReader.scrollTop = 0;
  });
DardaUI.bindSplitPane(document.querySelector("#inbox"), document.querySelector(".desk-grip"), "example-width");

DardaUI.bindTableSort(document.querySelector(".table-scroll table"));

const groups = document.querySelector("#job-groups");
const groupFilter = document.querySelector("#group-filter");
const jobGroups = [
  {path:"daily", count:4}, {path:"daily/export", count:1},
  {path:"daily/index", count:3}, {path:"daily/index/refresh", count:2},
];
let sortedGroups = jobGroups;
function showGroups() {
  const matches = new Set(jobGroups.filter(group => group.path.includes(groupFilter.value.toLowerCase())));
  DardaUI.renderTableTree(groups.tBodies[0], sortedGroups, {
    path: group => group.path, matches,
    render(row, label, group, leaf) {
      label.textContent = leaf;
      row.insertCell().textContent = group.count;
    },
  });
}
groupFilter.addEventListener("input", showGroups);
DardaUI.bindTableSort(groups, {
  rows: jobGroups, value: (group, name) => name === "Jobs" ? group.count : group.path,
  render(rows) { sortedGroups = rows; showGroups(); },
});

const readerToggle = document.querySelector("#reader-fullscreen");
const inbox = document.querySelector("#inbox");
const selectJobs = document.querySelector("#select-jobs");
const jobBoxes = [...document.querySelectorAll("#inbox .desk-row .reader-checkbox")];
function selectRange(boxes, checked) {
  for (const box of boxes) box.checked = checked;
  selectJobs.checked = jobBoxes.every(box => box.checked);
  selectJobs.indeterminate = !selectJobs.checked && jobBoxes.some(box => box.checked);
}
const jobSelection = DardaUI.createRangeSelection(() => jobBoxes, selectRange);
for (const box of jobBoxes) jobSelection.bind(box);
selectJobs.onchange = () => {
  jobSelection.reset();
  selectRange(jobBoxes, selectJobs.checked);
};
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

const picker = DardaUI.createModelPickers({
  load: async () => ({source:"cache", models:[
    {id:"sample", value:"codex:sample", display_name:"Sample", reasoning_efforts:["low","high"]},
  ]}),
});
picker.initModelPicker("demo");
picker.setModelSelection("demo","codex:sample@medium");
picker.loadCodexCatalog();
const limit = DardaUI.choiceSlider(document.querySelector("#models"), "Daily limit",
  DardaUI.powersOfTwo(1,100), 17, String);
DardaUI.mountChoiceChips(document.querySelector("#worker-labels"), {
  label: "Labels", addLabel: "New label", options: ["Export", "Indexing"], selected: ["Indexing"],
  key: value => value.toLowerCase(), maxLength: 80,
});
document.querySelector("#inspect-activity").onclick=()=>DardaUI.openDialog(document.querySelector("#worker-activity"));
