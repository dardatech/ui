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
