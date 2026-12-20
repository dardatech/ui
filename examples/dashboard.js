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
DardaUI.createMeter(document.querySelector("#worker-progress"), "Index refresh", 5, 8);
for (const button of document.querySelectorAll("#inspect, #inspect-index-job")) {
  button.addEventListener("click", () => DardaUI.openDialog(document.querySelector("#worker-details")));
}
