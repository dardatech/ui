DardaUI.mountAppearance({
  themeSelect: document.querySelector("#appearance"),
  readingSelect: document.querySelector("#reading-font"),
  readingPanel: document.querySelector("#appearance-options"),
  storagePrefix: "service-console-demo",
});
DardaUI.bindSectionPicker(document.querySelector(".section-picker"));
DardaUI.createMeter(document.querySelector("#worker-progress"), "Index refresh", 5, 8);
document.querySelector("#inspect").addEventListener("click", () => {
  DardaUI.openDialog(document.querySelector("#worker-details"));
});
