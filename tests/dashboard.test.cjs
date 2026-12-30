const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const {test} = require("node:test");
const {chromium} = require("playwright");

const mime = {".css":"text/css", ".html":"text/html", ".js":"text/javascript", ".woff2":"font/woff2", ".svg":"image/svg+xml"};
const root = path.join(__dirname, "..");

async function demo(t) {
  const server = http.createServer(async (req, res) => {
    const match = /^\/(assets|examples)\/([a-z0-9.-]+)$/.exec(req.url);
    if (!match || !mime[path.extname(match[2])]) {
      res.writeHead(404).end();
      return;
    }
    try {
      const data = await fs.readFile(path.join(root, match[1], match[2]));
      res.writeHead(200, {
        "Content-Type":mime[path.extname(match[2])],
        "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'",
      }).end(data);
    } catch (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath: process.env.UI_TEST_CHROMIUM});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1120,height:860}});
  await page.goto(`http://127.0.0.1:${server.address().port}/examples/dashboard.html`);
  return page;
}

test("source images open in a keyboard navigable viewer", async t => {
  const page = await demo(t);
  for (const width of [1120, 375]) {
    await page.setViewportSize({width, height:720});
    const images = page.locator(".source-image-preview");
    assert.equal(await images.count(), 2);
    await images.first().click();
    const viewer = page.getByRole("dialog", {name:"Image viewer"});
    await viewer.locator("img").evaluate(img => img.decode());
    assert.ok(await viewer.evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press("ArrowLeft");
    assert.equal(await viewer.locator("img").getAttribute("alt"), "Second chart");
    await viewer.getByText("Next image").click();
    assert.equal(await viewer.locator("img").getAttribute("alt"), "First chart");
    await page.keyboard.press("Escape");
    await viewer.waitFor({state:"hidden"});
  }
});

test("the directory browser keeps its geometry and cursor through browsing and Find", async t => {
  const page = await demo(t);
  const trigger = page.getByRole("button", {name:"Navigate"});
  const directory = page.getByRole("dialog", {name:"Navigate"});
  const list = directory.getByRole("listbox");
  const selected = list.getByRole("option", {selected:true});
  const geometry = () => list.evaluate(el => {
    const dialog = el.closest("dialog").getBoundingClientRect();
    const center = el.getBoundingClientRect();
    return [dialog.top, dialog.width, dialog.height, center.top, center.height];
  });
  await trigger.click();
  await selected.getByText("Overview", {exact:true}).waitFor();
  assert.ok(await list.evaluate(el => document.activeElement===el));
  const initial = await geometry();
  await page.keyboard.press("j");
  await selected.getByText("Recent jobs", {exact:true}).waitFor();
  assert.equal(await directory.locator(".directory-preview .directory-pane-title").textContent(),"Recent jobs");
  await page.keyboard.press("h");
  await selected.getByText("Workspace", {exact:true}).waitFor();
  assert.deepEqual(await geometry(),initial);
  assert.equal(await directory.locator(".directory-preview .directory-side-rows").textContent(),"OverviewRecent jobs");
  await page.keyboard.press("l");
  await selected.getByText("Recent jobs", {exact:true}).waitFor();
  assert.equal(await directory.locator(".directory-parent [data-selected]").textContent(),"Workspace");
  await page.keyboard.press("f");
  const query = directory.getByRole("combobox", {name:"Find a destination"});
  await query.press("j");
  assert.equal(await query.inputValue(),"j");
  await query.fill("appearance");
  await selected.getByText("Appearance", {exact:true}).waitFor();
  await query.fill("over wrk");
  await selected.getByText("Overview", {exact:true}).waitFor();
  assert.deepEqual(await geometry(),initial);
  await page.keyboard.press("Escape");
  await selected.getByText("Recent jobs", {exact:true}).waitFor();
  await page.keyboard.press("f");
  await query.fill("wrk");
  const initialResult = await selected.textContent();
  await page.keyboard.press("Tab");
  assert.ok(await list.evaluate(el => document.activeElement===el));
  await page.keyboard.press("j");
  assert.notEqual(await selected.textContent(),initialResult);
  await page.keyboard.press("k");
  assert.equal(await selected.textContent(),initialResult);
  await page.keyboard.press("Shift+Tab");
  assert.ok(await query.evaluate(el => document.activeElement===el));
  await query.fill("jo wrks rec");
  await selected.getByText("Recent jobs", {exact:true}).waitFor();
  await page.keyboard.press("Enter");
  assert.equal(await directory.isVisible(),false);
  assert.ok(await page.locator("#recent").evaluate(el => document.activeElement===el));

  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button", {name:"All sections"}).click();
  await trigger.click();
  const phone = await geometry();
  assert.ok(await directory.evaluate(el => el.getBoundingClientRect().width < innerWidth && el.scrollWidth <= el.clientWidth));
  assert.equal(await directory.locator(".directory-preview").isVisible(),false);
  await page.keyboard.press("f");
  await query.fill("no match");
  await directory.getByText("No matching destinations.", {exact:true}).waitFor();
  assert.deepEqual(await geometry(),phone);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  assert.ok(await trigger.evaluate(el => document.activeElement===el));
});

test("card grids fill each row as optional cards change", async t => {
  const page = await demo(t);
  const grid = page.locator("#worker-cards");
  const geometry = () => grid.evaluate(el => {
    const row = el.getBoundingClientRect();
    return [...el.children].filter(card => !card.hidden).map(card => {
      const box = card.getBoundingClientRect();
      return {left:box.left-row.left, right:row.right-box.right, top:box.top-row.top, height:box.height};
    });
  });
  const fullWidth = card => assert.ok(Math.abs(card.left)<1 && Math.abs(card.right)<1);
  const paired = (left,right) => {
    assert.ok(Math.abs(left.left)<1 && Math.abs(right.right)<1 && right.left>0 && left.right>0);
    assert.ok(Math.abs(left.top-right.top)<1 && Math.abs(left.height-right.height)<1);
  };
  for(const layout of ["standard","console"]){
    await page.locator("#layout").selectOption(layout);
    const [first,second,last] = await geometry();
    paired(first,second);
    fullWidth(last);
    assert.ok(last.top>=first.top+first.height);
  }
  await grid.evaluate(el => el.children[1].hidden=true);
  paired(...await geometry());
  await grid.evaluate(el => el.children[0].hidden=true);
  fullWidth((await geometry())[0]);
  await grid.evaluate(el => el.children[2].hidden=true);
  assert.equal(await grid.isHidden(),true);
  await grid.evaluate(el => [...el.children].forEach(card => card.hidden=false));
  await page.setViewportSize({width:390,height:844});
  let bottom=0;
  for(const card of await geometry()){
    fullWidth(card);
    assert.ok(card.top>=bottom);
    bottom=card.top+card.height;
  }
});

test("shared theme choices, fonts, persistence, and mobile shell", async t => {
  const page = await demo(t);
  const appearance = page.getByRole("combobox", {name:"Appearance",exact:true});
  const reading = page.getByRole("combobox", {name:"Reading font",exact:true});
  const root = page.locator("html");
  const wordmark = page.locator(".brand-wordmark");
  await appearance.waitFor();
  const terminalThemes = ["solarized","tokyo-night","everforest","rose-pine-moon","solitude","hackerman","ethereal","bloomberg","terminal"];
  assert.equal(await appearance.locator(":scope > option").count(), 3 + terminalThemes.length);
  assert.equal(await appearance.locator('option[value="terminal"]').textContent(), "Terminal");
  assert.equal(await appearance.locator('option[value="solarized"]').textContent(), "Solarized");
  const fontSizes = () => page.evaluate(() => Object.fromEntries([
    "body", ".page-heading h1", ".page-heading .muted", ".panel-heading h3", ".nav-group", ".dashboard-nav a",
    "#inspect", "#job-keyword", "#job-filters select", ".metric-label", ".table-scroll th", "#example-prose",
  ].map(selector => [selector, getComputedStyle(document.querySelector(selector)).fontSize])));
  await appearance.selectOption("light");
  const lightSizes = await fontSizes();
  const wordmarkFont = el => getComputedStyle(el).fontFamily;
  assert.match(await wordmark.evaluate(wordmarkFont), /^"IBM Plex Mono"/);
  assert.ok(await page.evaluate(async () => {
    const faces = await document.fonts.load('700 19px "IBM Plex Mono"');
    return faces.some(face => face.status === "loaded");
  }));
  for (const theme of ["dark", ...terminalThemes]) {
    await appearance.selectOption(theme);
    assert.equal(await root.getAttribute("data-theme"), theme === "dark" ? theme : "terminal");
    assert.equal(await root.getAttribute("data-terminal-palette"), theme === "dark" ? null : theme);
    assert.deepEqual(await fontSizes(), lightSizes, `${theme} desktop font sizes`);
    assert.match(await wordmark.evaluate(wordmarkFont), /^"IBM Plex Mono"/);
  }
  await appearance.selectOption("hackerman");
  const pageTitle = page.locator(".page-heading h1");
  assert.equal(await pageTitle.evaluate(el => getComputedStyle(el).color), "rgb(156, 188, 215)");
  assert.equal(await pageTitle.evaluate(el => getComputedStyle(el).textTransform), "none");
  assert.equal(await page.locator(".nav-group").first().evaluate(el => getComputedStyle(el).textTransform), "uppercase");
  const statusHeader = page.locator(".table-scroll th").filter({hasText:"Status"});
  assert.equal(await statusHeader.evaluate(el => getComputedStyle(el).overflowWrap), "normal");
  await reading.selectOption("plex-mono");
  await page.reload();
  assert.equal(await appearance.inputValue(), "hackerman");
  assert.equal(await reading.inputValue(), "plex-mono");
  await page.getByText("Worker notes").click();
  const prose = page.locator("#example-prose");
  assert.match(await prose.evaluate(node => getComputedStyle(node).fontFamily), /^"IBM Plex Mono"/);
  assert.equal(await prose.evaluate(node => getComputedStyle(node).fontSize), lightSizes["#example-prose"]);
  assert.ok(await page.evaluate(async () => {
    const faces = await document.fonts.load('italic 700 14px "IBM Plex Mono"');
    return faces.some(face => face.status === "loaded");
  }));
  await reading.selectOption("bloomberg");
  assert.equal(await page.locator("[data-bloomberg-font-help]").isVisible(), true);
  assert.match(await prose.evaluate(node => getComputedStyle(node).fontFamily), /^"Bloomberg Prop Unicode N", "IBM Plex Sans"/);
  await page.setViewportSize({width:320,height:680});
  const picker = page.getByRole("button", {name:"All sections"});
  const nav = page.getByRole("navigation", {name:"Sections"});
  assert.equal(await nav.isVisible(), false);
  assert.equal(await appearance.isVisible(), false);
  assert.equal(await page.locator(".topbar").isVisible(), false);
  await picker.click();
  await page.locator("#mobile-controls #appearance").waitFor();
  assert.equal(await nav.isVisible(), true);
  await nav.getByText("Recent jobs").focus();
  await page.keyboard.press("Escape");
  assert.equal(await nav.isVisible(), false);
  assert.equal(await appearance.isVisible(), false);
  assert.equal(await picker.evaluate(node => node === document.activeElement), true);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await picker.click();
  await appearance.selectOption("light");
  const mobileSizes = await fontSizes();
  for (const theme of ["dark", ...terminalThemes]) {
    await appearance.selectOption(theme);
    assert.deepEqual(await fontSizes(), mobileSizes, `${theme} mobile font sizes`);
  }
  await appearance.selectOption("light");
  assert.equal(await reading.isVisible(), false);
  assert.equal(await root.getAttribute("data-terminal-palette"), null);
  assert.notEqual(await pageTitle.evaluate(el => getComputedStyle(el).color), "rgb(156, 188, 215)");
  await page.setViewportSize({width:1120,height:860});
  await page.locator(".topbar #appearance").waitFor();
});

test("Console layout and palette switch independently and survive reload", async t => {
  const page = await demo(t);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator("html").evaluate(el => el.classList.add("workbench"));
  const layout = page.getByRole("combobox", {name:"Layout", exact:true});
  const theme = page.getByRole("combobox", {name:"Appearance", exact:true});
  const style = (selector, key) => page.locator(selector).first().evaluate((el, k) => getComputedStyle(el)[k], key);
  assert.equal(await layout.inputValue(), "standard");
  await theme.selectOption({label:"Terminal"});
  assert.notEqual(await style(".card","borderTopLeftRadius"), "0px");
  const originalRow = await page.locator("#sections a").first().boundingBox();
  await layout.selectOption("console");
  assert.equal(await style(".card","borderTopLeftRadius"), "0px");
  assert.ok((await page.locator("#sections a").first().boundingBox()).height < originalRow.height);
  assert.equal(await style("body","backgroundColor"), "rgb(26, 27, 38)");
  assert.equal(await style(".desk-grid th","backgroundColor"), "rgb(146, 206, 89)");
  await page.locator(".desk-row[aria-current]").hover();
  assert.equal(await style(".desk-row[aria-current]","backgroundColor"), "rgb(91, 210, 250)");
  assert.equal(await style(".desk-row[aria-current] strong","color"), "rgb(26, 27, 38)");
  assert.match(await style(".meter-track","maskImage"), /repeating-linear-gradient/);
  await page.locator("#worker-progress .meter").evaluate(el => DardaUI.updateMeter(el,0,null));
  assert.equal(await style("#worker-progress .meter-fill","animationName"), "none");
  await page.locator("#recent").evaluate(panel => {
    const stats = document.createElement("section");
    stats.className = "panel-stat-section";
    stats.append(document.createElement("h4"));
    stats.firstChild.textContent = "Throughput";
    panel.append(stats);
  });
  for (const palette of await theme.locator("option").evaluateAll(opts => opts.map(o => o.value))) {
    await theme.selectOption(palette);
    assert.equal(await layout.inputValue(), "console");
    assert.equal(await style(".card","borderTopLeftRadius"), "0px");
    const header = await style(".desk-grid th","backgroundColor");
    assert.equal(await style(".desk-grid th:nth-child(2)","backgroundColor"), header);
    const section = await style("#recent .panel-heading","backgroundColor");
    assert.equal(await style("#groups-title","backgroundColor"), section);
    const bands = [await style(".page-heading","backgroundColor"), section,
      await style("#recent .panel-stat-section h4","backgroundColor"), header];
    assert.equal(new Set(bands).size, 4, palette);
    assert.ok(!bands.includes("rgba(0, 0, 0, 0)"), palette);
    const [textContrast, surfaceContrast] = await page.locator("#recent .panel-stat-section h4").evaluate(el => {
      const canvas = document.createElement("canvas").getContext("2d", {willReadFrequently:true});
      const luminance = color => {
        canvas.fillStyle = color;
        canvas.fillRect(0,0,1,1);
        const [r,g,b] = Array.from(canvas.getImageData(0,0,1,1).data).slice(0,3).map(value => {
          const channel = value/255;
          return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4;
        });
        return .2126*r+.7152*g+.0722*b;
      };
      const band = getComputedStyle(el);
      const fill = luminance(band.backgroundColor);
      return [band.color, getComputedStyle(document.body).backgroundColor].map(color => {
        const other = luminance(color);
        return (Math.max(other,fill)+.05)/(Math.min(other,fill)+.05);
      });
    });
    assert.ok(textContrast >= 4.5, `${palette} subsection text contrast ${textContrast}`);
    assert.ok(surfaceContrast >= 1.6, `${palette} subsection surface contrast ${surfaceContrast}`);
    assert.notEqual(await style(".desk-grid th","color"), header);
    assert.notEqual(await style(".desk-row[aria-current]","backgroundColor"), await style("body","backgroundColor"));
  }
  const checkBands = async () => {
    const panel = await page.locator("#recent").boundingBox();
    for (const selector of [".panel-heading", ".panel-stat-section h4"]) {
      const band = await page.locator("#recent "+selector).boundingBox();
      assert.equal(band.x,panel.x);
      assert.equal(band.width,panel.width);
    }
  };
  await checkBands();
  await page.setViewportSize({width:390,height:780});
  await checkBands();
  await page.setViewportSize({width:1120,height:860});
  await theme.selectOption("light");
  await page.reload();
  assert.equal(await layout.inputValue(), "console");
  assert.equal(await theme.inputValue(), "light");
  await page.setViewportSize({width:360,height:780});
  await page.getByRole("button", {name:"All sections"}).click();
  assert.ok((await page.locator("#sections a").first().boundingBox()).height >= 44);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await layout.selectOption("standard");
  assert.equal(await theme.inputValue(), "light");
  assert.notEqual(await style(".card","borderTopLeftRadius"), "0px");
});

test("reader rows open from their padding while checkboxes stay independent", async t => {
  const page = await demo(t);
  const row = page.locator(".desk-row");
  const action = row.locator(".desk-row-action");
  await action.evaluate(el => el.onclick = () => el.dataset.opened = "yes");
  for (const width of [1120, 390]) {
    await page.setViewportSize({width,height:860});
    await action.evaluate(el => delete el.dataset.opened);
    await row.getByRole("checkbox").click();
    assert.equal(await action.getAttribute("data-opened"), null);
    await row.click({position:{x:3,y:3}});
    assert.equal(await action.getAttribute("data-opened"), "yes");
  }
});

test("reader selection uses the same checkbox above and inside the list", async t => {
  const page = await demo(t);
  const master = page.getByRole("checkbox", {name:"Select loaded jobs"});
  const item = page.getByRole("checkbox", {name:"Select Daily export"});
  for (const layout of ["standard", "console"]) {
    await page.locator("#layout").selectOption(layout);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1120, 390]) {
      await page.setViewportSize({width,height:860});
      const top = await master.boundingBox(), row = await item.boundingBox();
      assert.ok(top.y + top.height < row.y && Math.abs(top.x - row.x) < 1);
      assert.equal(top.width, row.width);
      assert.equal(top.height, row.height);
    }
    await page.setViewportSize({width:1120,height:860});
  }
  await master.check();
  assert.equal(await item.isChecked(),true);
  await item.uncheck();
  assert.equal(await master.isChecked(),false);
});

test("Console measures text, navigation, and split panes in character cells", async t => {
  const page = await demo(t);
  await page.locator("html").evaluate(el => el.classList.add("workbench"));
  await page.getByLabel("Appearance", {exact:true}).selectOption("terminal");
  await page.getByRole("combobox", {name:"Layout",exact:true}).selectOption("console");
  for (const width of [1120, 390]) {
    await page.setViewportSize({width,height:850});
    if (width === 390) await page.getByRole("button", {name:"All sections"}).click();
    const grid = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = getComputedStyle(document.documentElement);
      const canvas = document.createElement("canvas").getContext("2d");
      canvas.font = root.fontSize + " " + root.fontFamily;
      const cell = canvas.measureText("0").width;
      const sizes = [".brand strong", ".page-heading h1", ".metric-value", ".state-pill", "#inspect",
        "#recent-jobs-title", ".desk-grid th", ".desk-row strong", ".desk-paper", "kbd"].map(selector => {
        const style = getComputedStyle(document.querySelector(selector));
        return [style.fontFamily,style.fontSize,style.lineHeight,parseFloat(style.letterSpacing) || 0];
      });
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const iconButton = box("#inspect-index-job");
      const icon = box("#inspect-index-job svg");
      const label = box("#inspect-index-job .icon-label-button-label");
      return {sizes, family:root.fontFamily, size:root.fontSize, line:parseFloat(root.lineHeight), cell,
        navHeight:box("#sections a").height, navStride:box("#sections a+a").y-box("#sections a").y,
        tabHeight:box("th button.table-sort").height, sidebar:box(".sidebar").width,
        listWidth:box(".desk-list").width, iconWidth:icon.width,
        labelInset:label.x-iconButton.x, iconCenterError:icon.x-iconButton.x+(icon.width-iconButton.width)/2,
        iconButtonHeight:iconButton.height, iconButtonWidth:iconButton.width};
    });
    assert.deepEqual(grid.sizes, grid.sizes.map(() => [grid.family,grid.size,grid.line+"px",0]));
    const hitHeight = grid.line * (width > 780 ? 1 : 2);
    assert.equal(grid.navHeight,hitHeight);
    assert.equal(grid.tabHeight,hitHeight);
    assert.equal(grid.navStride,width > 780 ? hitHeight : 0);
    assert.ok(Math.abs(grid.iconWidth-2*grid.cell)<.25);
    assert.equal(grid.iconButtonHeight,hitHeight);
    if (width > 780) {
      assert.ok(Math.abs(grid.labelInset-4*grid.cell)<.25);
      for (const span of [grid.sidebar,grid.listWidth]) {
        assert.ok(Math.abs(span - Math.round(span/grid.cell)*grid.cell) < .25, `off-grid width ${span}`);
      }
    } else {
      assert.equal(grid.iconButtonWidth,hitHeight);
      assert.ok(Math.abs(grid.iconCenterError)<.25);
    }
  }
});

test("Solarized dark palette surfaces and accents", async t => {
  const page = await demo(t);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.getByRole("combobox", {name:"Appearance",exact:true}).selectOption("solarized");
  assert.equal(await page.locator("html").getAttribute("data-terminal-palette"), "solarized");
  for (const surface of ["body", ".sidebar", "#recent", "#job-keyword"]) {
    assert.equal(await page.locator(surface).evaluate(el => getComputedStyle(el).backgroundColor), "rgb(0, 33, 43)");
  }
  assert.equal(await page.locator(".page-heading h1").evaluate(el => getComputedStyle(el).color), "rgb(88, 184, 242)");
  assert.equal(await page.locator("#inspect").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(72, 186, 172)");
  assert.equal(await page.locator(".metric-card[data-tone=warn]").evaluate(el => getComputedStyle(el).borderTopColor),
    "rgb(224, 183, 68)");
});

test("compact shell gives the workspace more room and keeps quiet navigation usable", async t => {
  const page = await demo(t);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:1104,height:860});
  const sidebar = page.locator(".sidebar");
  const heading = page.locator(".workspace-content .page-heading");
  assert.ok(Math.abs((await sidebar.boundingBox()).width - 184) < 1);
  const inset = (await heading.boundingBox()).x - (await sidebar.boundingBox()).width;
  assert.ok(inset >= 18 && inset <= 19);
  const breadcrumb = page.locator(".topbar .breadcrumb");
  assert.ok(Math.abs((await breadcrumb.boundingBox()).x - (await heading.boundingBox()).x) < 1);
  const nav = page.getByRole("navigation", {name:"Sections"});
  const active = nav.getByRole("link", {name:"Overview"});
  const idle = nav.getByRole("link", {name:"Recent jobs"});
  for (const theme of ["light", "dark", "bloomberg"]) {
    await page.getByRole("combobox", {name:"Appearance",exact:true}).selectOption(theme);
    assert.equal(await page.locator("#recent-jobs-title").evaluate(el => getComputedStyle(el).textTransform), "none");
    const quietButton = page.locator("#inspect-index-job");
    assert.equal(await quietButton.evaluate(el => getComputedStyle(el).borderColor),
                 await page.locator("#recent").evaluate(el => getComputedStyle(el).borderColor));
    for (const link of [active, idle]) {
      assert.equal(await link.evaluate(el => getComputedStyle(el).borderTopColor), "rgba(0, 0, 0, 0)");
      assert.ok((await link.boundingBox()).height >= 40);
    }
    assert.notEqual(await active.evaluate(el => getComputedStyle(el).backgroundColor),
                    await idle.evaluate(el => getComputedStyle(el).backgroundColor));
  }
  await page.keyboard.press("Tab");
  await idle.focus();
  assert.ok(await idle.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle === "solid"));
  await page.setViewportSize({width:390,height:780});
  assert.equal((await sidebar.boundingBox()).width, 390);
  await page.getByRole("button", {name:"All sections"}).click();
  await idle.waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("Shift selection follows current row order, skips disabled rows and resets", async t => {
  const page = await demo(t);
  await page.evaluate(() => {
    const list = document.querySelector("#inbox .desk-list");
    const boxes = Array.from({length: 5}, () => {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "range-test";
      list.append(box);
      return box;
    });
    boxes[2].disabled = true;
    const selection = DardaUI.createRangeSelection(() => boxes, (range, checked) => {
      for (const box of range) box.checked = checked;
    });
    for (const box of boxes) selection.bind(box);
    document.querySelector("#select-jobs").addEventListener("change", selection.reset);
  });
  const boxes = page.locator(".range-test");
  const states = () => boxes.evaluateAll(items => items.map(box => box.checked));
  await boxes.last().click();
  await boxes.first().click({modifiers:["Shift"]});
  assert.deepEqual(await states(), [true, true, false, true, true]);
  await boxes.nth(1).click();
  await boxes.last().click({modifiers:["Shift"]});
  assert.deepEqual(await states(), [true, false, false, false, false]);
  await page.locator("#select-jobs").click();
  await boxes.last().click({modifiers:["Shift"]});
  assert.deepEqual(await states(), [true, false, false, false, true]);
});

test("queue tools stay below the full search row when filters expand", async t => {
  const page = await demo(t);
  for (const width of [1120, 320]) {
    await page.setViewportSize({width,height:890});
    const row = page.locator(".queue-search");
    const trigger = row.getByRole("button", {name:"Filters"});
    const panel = page.locator("#job-filters");
    assert.equal(await trigger.getAttribute("aria-controls"), "job-filters");
    assert.equal(await row.locator(".queue-tools").getByRole("status").innerText(), "2 jobs");
    const layout = () => row.evaluate(el => Array.from(el.querySelectorAll("input,button"), control => {
      const {x, y, width, height} = control.getBoundingClientRect();
      return {x, y, width, height};
    }));
    await trigger.scrollIntoViewIfNeeded();
    const closed = await layout();
    await trigger.click();
    assert.equal(await panel.isVisible(), true);
    assert.deepEqual(await layout(), closed);
    const summary = await panel.locator(".queue-filter-summary").boundingBox();
    const apply = await panel.locator("button").boundingBox();
    assert.ok(summary.y >= apply.y + apply.height);
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    const [input, submit, filters] = closed;
    const bounds = await row.boundingBox();
    assert.equal(input.x, bounds.x);
    assert.equal(submit.x + submit.width, bounds.x + bounds.width);
    assert.equal(input.y, submit.y);
    assert.equal(input.height, submit.height);
    assert.ok(filters.y >= input.y + input.height);
    await trigger.click();
    await trigger.press("Tab");
    const jobs = page.getByRole("region", {name:"Recent jobs"});
    assert.ok(await jobs.evaluate(node => node === document.activeElement && getComputedStyle(node).outlineStyle === "solid"));
  }
});

test("queue facets wrap without pushing search or actions out of view", async t => {
  const page = await demo(t);
  const row = page.locator(".queue-search");
  await row.evaluate(el => {
    const facets = el.querySelector(".queue-query > #job-facets");
    facets.hidden = false;
    facets.innerHTML = "<span><button>type:job</button><button>×</button></span>";
    el.querySelector(".queue-tools").insertAdjacentHTML("beforeend",
      '<div class="queue-actions"><button>Retry failed jobs</button><button>Run again</button></div>');
  });
  const facets = row.locator(".search-facets");
  const input = row.locator("input");
  assert.ok((await facets.boundingBox()).x < (await input.boundingBox()).x);
  await facets.evaluate(el => {
    el.innerHTML = el.innerHTML.repeat(12);
    el.firstChild.firstChild.textContent = "name:" + "x".repeat(100);
  });
  for (const width of [1120, 390, 320]) {
    await page.setViewportSize({width,height:800});
    const chips = await facets.boundingBox();
    assert.ok((await input.boundingBox()).y >= chips.y + chips.height);
    assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth &&
      Array.from(el.querySelectorAll(".queue-actions,.search-facets")).every(group => group.scrollWidth <= group.clientWidth)));
  }
});

test("search suggestions support typing, keyboard navigation and pointer selection", async t => {
  const page = await demo(t);
  const input = page.getByRole("combobox", {name:"Keyword", exact:true});
  const options = page.getByRole("listbox", {name:"Search suggestions"});
  await input.fill("i");
  await input.press("ArrowDown");
  const first = options.getByRole("option").first();
  assert.equal(await input.getAttribute("aria-activedescendant"), await first.getAttribute("id"));
  await input.press("Enter");
  assert.equal(await input.inputValue(), "Daily export");
  assert.equal(await options.isHidden(), true);
  await input.fill("run");
  await options.getByRole("option", {name:/Running/}).click();
  assert.equal(await input.inputValue(), "Running");
  await input.fill("index");
  await input.press("Escape");
  assert.equal(await options.isHidden(), true);
  assert.equal(await input.inputValue(), "index");
  await input.press("Tab");
  assert.equal(await input.evaluate(node => node === document.activeElement), false);
  await input.fill("i");
  await input.press("Shift+Tab");
  const last = options.getByRole("option").last();
  assert.equal(await input.getAttribute("aria-activedescendant"), await last.getAttribute("id"));
  await input.press("Tab");
  assert.equal(await input.getAttribute("aria-activedescendant"), await first.getAttribute("id"));
  await input.press("Enter");
  assert.equal(await input.inputValue(), "Daily export");
  await input.fill("running");
  await input.press("Tab");
  assert.equal(await input.inputValue(), "Running");
});

test("table icon buttons stay square and centered with accessible names on mobile", async t => {
  const page = await demo(t);
  const button = page.getByRole("button", {name:"Index refresh", exact:true});
  const label = button.getByText("Index refresh", {exact:true});
  await page.setViewportSize({width:481,height:860});
  assert.equal(await label.isVisible(), true);
  await page.setViewportSize({width:480,height:860});
  assert.equal(await label.isVisible(), false);
  const {width, height, offsetX, offsetY} = await button.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const icon = node.querySelector("svg").getBoundingClientRect();
    return {
      width: bounds.width,
      height: bounds.height,
      offsetX: icon.x + icon.width / 2 - bounds.x - bounds.width / 2,
      offsetY: icon.y + icon.height / 2 - bounds.y - bounds.height / 2,
    };
  });
  assert.equal(width, 44);
  assert.equal(height, 44);
  assert.ok(Math.abs(offsetX) < 0.25 && Math.abs(offsetY) < 0.25);
  await button.click();
  assert.equal(await page.getByRole("dialog", {name:"Worker details"}).isVisible(), true);
});

test("native dialog cancellation and progress semantics", async t => {
  const page = await demo(t);
  const open = page.getByRole("button", {name:"Inspect worker"});
  const dialog = page.getByRole("dialog");
  await open.click();
  await dialog.evaluate(node => node.addEventListener("cancel", event => event.preventDefault(), {once:true}));
  const close = dialog.getByRole("button", {name:"Close"});
  for (const width of [1120, 375]) {
    await page.setViewportSize({width,height:860});
    const [details, button] = await Promise.all([dialog.locator(".detail-list").boundingBox(), close.boundingBox()]);
    assert.equal(details.x + details.width, button.x + button.width);
    assert.ok(details.y >= button.y + button.height);
  }
  await page.setViewportSize({width:1120,height:860});
  await close.click();
  assert.equal(await dialog.isVisible(), true);
  await close.click();
  assert.equal(await dialog.isVisible(), false);
  assert.equal(await open.evaluate(node => node === document.activeElement), true);
  const bar = page.getByRole("progressbar", {name:"Index refresh"});
  assert.equal(await bar.getAttribute("value"), "5");
  await bar.evaluate(node => DardaUI.updateMeter(node.closest(".meter"), 0, null));
  assert.equal(await bar.getAttribute("value"), null);
  assert.equal(await bar.evaluate(node => node.position), -1);
});

test("choice chips toggle and accept new values without submitting a form", async t => {
  const page = await demo(t);
  await page.getByRole("button", {name:"Inspect worker"}).click();
  for (const width of [1120, 375]) {
    await page.setViewportSize({width, height:860});
    const group = page.getByRole("group", {name:"Labels", exact:true});
    const input = group.getByRole("textbox", {name:"New label"});
    const existing = group.getByRole("button", {name:"Indexing", exact:true});
    assert.equal(await existing.getAttribute("aria-pressed"), "true");
    await existing.click();
    assert.equal(await existing.getAttribute("aria-pressed"), "false");
    await input.fill("indexing");
    await input.press("Enter");
    assert.equal(await existing.getAttribute("aria-pressed"), "true");
    await input.fill("Review " + width);
    await group.getByRole("button", {name:"New label to selection"}).click();
    assert.equal(await group.getByRole("button", {name:"Review " + width}).getAttribute("aria-pressed"), "true");
    assert.equal(await input.inputValue(), "");
    assert.equal(await group.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  }
});

test("short dialog headings leave the entire body width available", async t => {
  const page = await demo(t);
  await page.getByRole("button", {name:"Inspect worker"}).click();
  const dialog = page.getByRole("dialog");
  await dialog.evaluate(node => {
    document.documentElement.classList.add("workbench");
    const body = document.createElement("div");
    for (const label of ["Commands", "Search"]) {
      const row = document.createElement("div");
      row.className = "toolbar";
      row.textContent = label;
      body.append(row);
    }
    node.querySelector(".detail-list").replaceWith(body);
  });
  for (const wrapped of [false, true]) {
    if (wrapped) await dialog.evaluate(node => {
      const header = document.createElement("div");
      header.className = "panel-heading";
      const title = node.querySelector("h3");
      title.before(header);
      header.append(title);
    });
    for (const width of [1120, 375]) {
      await page.setViewportSize({width,height:860});
      const [first, second] = await dialog.locator(".toolbar").evaluateAll(rows =>
        rows.map(row => row.getBoundingClientRect().toJSON()));
      const close = await dialog.getByRole("button", {name:"Close"}).boundingBox();
      assert.equal(first.right, close.x + close.width);
      assert.equal(first.width, second.width);
      assert.ok(first.top >= close.y + close.height);
    }
  }
});

test("a consumer-supplied dialog close button honors the cancel contract", async t => {
  const page = await demo(t);
  const dialog = page.getByRole("dialog", {name:"Worker details"});
  await page.locator("#worker-details").evaluate(node => {
    const close = node.ownerDocument.createElement("button");
    close.type = "button";
    close.className = "dialog-close";
    close.setAttribute("aria-label", "Close review");
    close.textContent = "×";
    node.prepend(close);
    node.addEventListener("cancel", event => event.preventDefault(), {once:true});
  });
  await page.getByRole("button", {name:"Inspect worker"}).click();
  await dialog.getByRole("button", {name:"Close review"}).click();
  assert.equal(await dialog.isVisible(), true);
  await dialog.getByRole("button", {name:"Close review"}).click();
  assert.equal(await dialog.isVisible(), false);
});

test("action links keep native keyboard navigation", async t => {
  const page = await demo(t);
  const link = page.getByRole("link", {name:"Appearance options"});
  assert.ok(await link.evaluate(node => parseFloat(getComputedStyle(node).borderTopWidth) > 0));
  await link.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(url => url.hash === "#appearance-options");
});

test("workbench default and keyboard-resizable split", async t => {
  const page = await demo(t);
  await page.evaluate(() => {
    document.documentElement.classList.add("workbench");
    DardaUI.mountAppearance({themeSelect:document.createElement("select"),storagePrefix:"desk",defaultTheme:"hackerman"});
  });
  assert.equal(await page.locator("html").getAttribute("data-terminal-palette"), "hackerman");
  const title = page.getByRole("heading", {name:"Overview", level:1});
  assert.match(await title.evaluate(el => getComputedStyle(el).fontFamily), /IBM Plex Sans/);
  assert.equal(await page.locator("#appearance-options .panel-heading h2")
    .evaluate(el => getComputedStyle(el).fontSize),
    await page.getByRole("heading", {name:"Recent jobs", level:3}).evaluate(el => getComputedStyle(el).fontSize));
  await page.setViewportSize({width:390,height:750});
  await page.getByRole("button", {name:"All sections"}).click();
  assert.ok(await page.getByRole("link", {name:"Recent jobs"}).evaluate(el => el.offsetHeight >= 44));
  await page.setViewportSize({width:1120,height:860});
  const grip = page.getByRole("separator",{name:"List width"});
  await grip.press("ArrowRight");
  assert.equal(await grip.getAttribute("aria-valuenow"),"43");
  await page.reload();
  assert.equal(await grip.getAttribute("aria-valuenow"),"43");
  await page.setViewportSize({width:390,height:750});
  assert.equal(await grip.isVisible(),false);
  assert.ok(await page.locator(".desk-paper").isVisible());
});

test("reader fullscreen toggle stays at the right edge on desktop and phone", async t => {
  const page = await demo(t);
  const toggle = page.locator("#reader-fullscreen");
  for (const width of [1120, 375]) {
    await page.setViewportSize({width,height:800});
    const right = () => toggle.evaluate(el => el.getBoundingClientRect().right);
    const initial = await right();
    const path = toggle.locator("path");
    const normal = await path.getAttribute("d");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-label"), "Exit fullscreen");
    assert.notEqual(await path.getAttribute("d"), normal);
    assert.equal(await right(), initial);
    assert.ok(await page.locator("#inbox .desk-list").isHidden());
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-label"), "Enter fullscreen");
    assert.equal(await path.getAttribute("d"), normal);
    assert.ok(await page.locator("#inbox .desk-list").isVisible());
  }
});

test("undo count stays compact without moving the reader", async t => {
  const page = await demo(t);
  for(const width of [1120, 360]){
    await page.setViewportSize({width,height:800});
    const count = page.getByRole("button",{name:"Undo history"});
    const paper = page.locator(".desk-paper");
    const before = await paper.boundingBox();
    await count.evaluate(node=>{node.disabled=false;node.textContent="12";});
    assert.deepEqual(await paper.boundingBox(), before);
    assert.equal(await page.locator(".undo-label").isVisible(), width>780);
    if(width<=780)assert.ok((await count.boundingBox()).height>=44);
    await count.evaluate(node=>{node.disabled=true;node.textContent="0";});
  }
});

test("reader task progress stays inside the header without moving the document", async t => {
  const page = await demo(t);
  const progress = page.getByRole("progressbar", {name:"Export in progress"});
  const strip = page.locator(".meter-strip");
  const header = page.locator(".reader-task-header");
  const paper = page.locator(".desk-paper");
  for (const width of [1120, 360]) {
    await page.setViewportSize({width,height:800});
    await strip.evaluate(el => {el.hidden=true;});
    const before = await paper.boundingBox();
    await strip.evaluate(el => {el.hidden=false;DardaUI.updateMeter(el,0,null);});
    await progress.waitFor();
    assert.equal(await progress.getAttribute("value"),null);
    assert.deepEqual(await paper.boundingBox(),before);
    const box = await strip.boundingBox(),bar = await header.boundingBox();
    assert.ok(box.height<=4 && Math.abs(box.y+box.height-(bar.y+bar.height))<=1);
    await strip.evaluate(el => DardaUI.updateMeter(el,2,4));
    assert.equal(await progress.getAttribute("value"),"2");
    assert.equal(await progress.getAttribute("max"),"4");
  }
});

test("column sort is keyboard accessible, stable, and reversible on desktop and phone", async t => {
  const page = await demo(t);
  const header = page.getByRole("columnheader", {name:"Job", exact:true});
  const first = page.locator("tbody tr").first();
  assert.equal(await page.locator(".desk-row strong").evaluate(node => getComputedStyle(node).fontWeight), "400");
  for (const width of [1120, 390]) {
    await page.setViewportSize({width,height:820});
    const offsets = await page.locator(".desk-grid table").evaluate(table => {
      const textLeft = node => {
        const range = document.createRange();
        range.selectNodeContents(node.firstChild);
        return range.getBoundingClientRect().left;
      };
      return [...table.tHead.rows[0].cells].map((cell,index) =>
        textLeft(table.tBodies[0].rows[0].cells[index])-textLeft(cell.querySelector("button")));
    });
    assert.ok(offsets.every(offset => Math.abs(offset) <= 1),JSON.stringify(offsets));
    await header.getByRole("button").press("Enter");
    assert.equal(await header.getAttribute("aria-sort"), "descending");
    assert.match(await first.textContent(), /Index refresh/);
    await header.getByRole("button").click();
    assert.equal(await header.getAttribute("aria-sort"), "ascending");
    assert.match(await first.textContent(), /Daily export/);
    await header.getByRole("button").click();
    assert.equal(await header.getAttribute("aria-sort"), null);
    assert.match(await first.textContent(), /Daily export/);
  }
});

test("section tabs reveal the selection after a resize without scrolling the page", async t => {
  const page = await demo(t);
  await page.evaluate(() => {
    const bar = document.createElement("div");
    bar.className = "section-navigation";
    bar.innerHTML = '<div class="dashboard-tabs" role="tablist"></div><span class="muted">Updated</span><button>Refresh</button>';
    const tabs = bar.firstChild;
    for (const name of ["Dashboard", "Recent jobs", "Job groups", "Job history", "Settings"]) {
      const tab = document.createElement("button");
      tab.role = "tab";
      tab.textContent = name;
      tab.ariaSelected = String(name === "Settings");
      tabs.append(tab);
    }
    document.getElementById("workspace").prepend(bar);
    window.revealTab = DardaUI.bindTabVisibility(tabs);
  });
  await page.setViewportSize({width:320,height:680});
  const bar = page.locator(".section-navigation");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await bar.locator(".muted").isVisible(), false);
  await bar.locator(".muted").evaluate(el => { el.dataset.stale = "true"; });
  assert.equal(await bar.locator(".muted").isVisible(), true);
  const offsets = await bar.locator(".dashboard-tabs").evaluate(tabs => {
    const right = tabs.getBoundingClientRect().right - tabs.lastChild.getBoundingClientRect().right;
    tabs.lastChild.ariaSelected = "false";
    tabs.firstChild.ariaSelected = "true";
    window.revealTab();
    return [right, tabs.scrollLeft, window.scrollY];
  });
  assert.ok(offsets[0] >= -1 && offsets[1] === 0 && offsets[2] === 0, JSON.stringify(offsets));
});

test("sortable tree tables retain branches when sorted and filtered", async t => {
  const page = await demo(t);
  const table = page.locator("#job-groups");
  const labels = table.locator(".tree-label");
  for (const width of [1120,390]) {
    await page.setViewportSize({width,height:820});
    assert.deepEqual(await labels.allTextContents(), ["daily","export","index","refresh"]);
    const branches = table.locator(".tree-label[data-branch]");
    assert.deepEqual(await branches.allTextContents(), ["daily","index"]);
    assert.ok(await branches.evaluateAll(nodes =>
      nodes.every(node => parseFloat(getComputedStyle(node,"::after").height) >= 8)));
    const offsets = await table.evaluate(grid => {
      const left = el => {
        const range = document.createRange();
        range.selectNodeContents(el.firstChild);
        return range.getBoundingClientRect().left;
      };
      const root = grid.tBodies[0].rows[0];
      return [...grid.tHead.rows[0].cells].map((th,i) =>
        left(root.cells[i].querySelector(".tree-label") || root.cells[i])-left(th.querySelector("button")));
    });
    assert.ok(offsets.every(offset => Math.abs(offset) <= 1), JSON.stringify(offsets));
    await table.getByRole("button",{name:"Jobs",exact:true}).click();
    assert.deepEqual(await labels.allTextContents(), ["daily","index","refresh","export"]);
    assert.equal(await table.locator("tbody tr").nth(2).locator(".continues").count(),1);
    await page.locator("#group-filter").fill("refresh");
    assert.deepEqual(await labels.allTextContents(), ["daily","index","refresh"]);
    assert.equal(await table.locator(".tree-context").count(),2);
    assert.equal(await table.locator(".tree-guide.ends").count(),2);
    assert.deepEqual(await branches.allTextContents(), ["daily","index"]);
    await page.locator("#group-filter").fill("export");
    assert.deepEqual(await branches.allTextContents(), ["daily"]);
    await page.locator("#group-filter").fill("");
    await table.getByRole("button",{name:"Jobs",exact:true}).click();
    await table.getByRole("button",{name:"Jobs",exact:true}).click();
  }
});

test("settings textareas fit prefilled and edited content and restore empty rows", async t => {
  const page = await demo(t);
  await page.getByRole("button", {name:"Inspect worker"}).click();
  await page.evaluate(() => document.fonts.ready);
  const field = page.getByRole("textbox", {name:"Run notes"});
  const dimensions = () => field.evaluate(el => ({height:el.clientHeight, content:el.scrollHeight,
    sizing:getComputedStyle(el).fieldSizing}));
  assert.equal((await dimensions()).sizing, "content");
  const text = (await field.inputValue()).repeat(3);
  await field.fill(text);
  const desktop = await dimensions();
  assert.ok(desktop.content <= desktop.height + 1);
  await page.setViewportSize({width:390,height:800});
  const phone = await dimensions();
  assert.ok(phone.height > desktop.height && phone.content <= phone.height + 1);
  await field.fill("");
  const empty = await dimensions();
  assert.equal(empty.sizing, "fixed");
  await field.evaluate(el => el.classList.remove("fit-textarea"));
  assert.equal((await dimensions()).height, empty.height);
  await field.evaluate(el => {DardaUI.fitTextarea(el);el.value = "First line\nSecond line";});
  assert.equal((await dimensions()).sizing, "content");
});

test("view scroll follows a stable row across redraws and sticky header changes", async t => {
  const page = await demo(t);
  const result = await page.evaluate(() => {
    const root = document.body.appendChild(document.createElement("section"));
    const above = root.appendChild(document.createElement("div"));
    const row = root.appendChild(document.createElement("div"));
    above.style.height = "400px";
    row.id = "current-row";
    row.style.height = "2000px";
    window.scrollTo({top:window.scrollY + row.getBoundingClientRect().top + 50, behavior:"instant"});
    const position = DardaUI.captureViewScroll(root, {selector:"[id]", key:el=>"#"+el.id, inset:24});
    const replacement = row.cloneNode();
    row.replaceWith(replacement);
    above.style.height = "650px";
    DardaUI.restoreViewScroll(root, position, 48);
    const offset = replacement.getBoundingClientRect().top - 48;
    replacement.removeAttribute("id");
    DardaUI.restoreViewScroll(root, position, 48);
    return {offset, expected:position.anchors[0].offset, fallback:window.scrollY, saved:position.y};
  });
  assert.equal(result.offset, result.expected);
  assert.equal(result.fallback, result.saved);
});

test("shortcut capture preserves modifiers and Tab navigation", async t => {
  const page = await demo(t);
  const field = page.getByRole("textbox", {name:"Next item"});
  await field.press("Shift+ArrowUp");
  assert.equal(await field.inputValue(),"Shift+Up");
  await field.press("Control+Shift+g");
  assert.equal(await field.inputValue(),"Control+Shift+g");
  await field.press("Space");
  assert.equal(await field.inputValue(),"Space");
  await field.press("Tab");
  const clear = page.getByRole("button", {name:"Clear Next item"});
  assert.ok(await clear.evaluate(el => el === document.activeElement));
  await clear.click();
  assert.equal(await field.inputValue(),"");
});

test("a visual shortcut leaves the action label and its text unchanged", async t => {
  const page = await demo(t);
  const undo = page.getByRole("button", {name:"Undo latest action", exact:true});
  await undo.evaluate(button => button.removeAttribute("aria-label"));
  const action = page.getByRole("button", {name:"Undo", exact:true});
  const hint = action.locator("kbd");
  assert.equal((await action.textContent()).trim(),"↶Undo");
  assert.equal(await action.getAttribute("aria-keyshortcuts"),"u");
  assert.equal(await hint.evaluate(el => getComputedStyle(el, "::after").content),'"u"');
  await action.evaluate(button => button.parentElement.classList.add("shortcut-actions"));
  assert.equal(await hint.isVisible(),true);
  await page.setViewportSize({width:390,height:850});
  const mobileAction = page.locator(".desk-undo button").first();
  assert.equal(await mobileAction.locator("kbd").isVisible(),false);
  assert.equal(await mobileAction.getAttribute("aria-keyshortcuts"),"u");
});

test("picker preserves saved effort, manual input and exact limit on mobile", async t => {
  const page = await demo(t);
  for (const width of [1120, 390]) {
    await page.setViewportSize({width,height:800});
    await page.reload();
    const input = page.locator("#demo-model");
    await page.waitForSelector("#demo-reasoning option[value=medium]", {state:"attached"});
    assert.equal(await page.locator("#demo-reasoning").evaluate(s=>s.validity.valid),false);
    await page.selectOption("#demo-reasoning","high");
    await page.click("#demo-model-refresh");
    assert.equal(await page.evaluate(()=>picker.modelSelection("demo")), "codex:sample@high");
    await input.fill("codex:samp");
    await input.press("ArrowDown");
    await input.press("Enter");
    assert.equal(await input.inputValue(),"codex:sample");
    await input.fill("other:exact");
    assert.equal(await page.evaluate(()=>picker.modelSelection("demo")), "other:exact");
    assert.equal(await page.evaluate(()=>limit.read()),17);
    await page.evaluate(()=>picker.destroy());
    await input.press("ArrowDown");
    assert.equal(await input.getAttribute("aria-expanded"),"false");
  }
});
test("inspection sheet keeps its header and stacks operations on phones",async t=>{
  const page=await demo(t);
  await page.evaluate(()=>DardaUI.openDialog(document.querySelector("#worker-activity")));
  const sheet=page.locator("#worker-activity");
  for(const width of [1100,360]){
    await page.setViewportSize({width,height:600});
    const [first,second]=await sheet.locator(".sheet-pair>section").evaluateAll(nodes=>nodes.map(n=>n.offsetTop));
    assert.equal(first===second,width===1100);
    assert.ok(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  assert.ok(await sheet.evaluate(el=>{
    const head=el.querySelector("header"),top=head.getBoundingClientRect().top;
    el.lastElementChild.style.height="1200px";
    el.scrollTop=300;
    return el.scrollTop===300&&head.getBoundingClientRect().top===top;
  }));
});

test("mobile reader swipes navigate only from the matching scroll edge", async t => {
  const page = await demo(t);
  const panel = page.locator("#job-body");
  const paper = panel.locator(".desk-paper");
  const swipe = (dy, dx = 0) => panel.evaluate((el, [dy,dx]) => {
    const fire = (type, x, y) => {
      const touch = new Touch({identifier:1, target:el, clientX:x, clientY:y});
      el.dispatchEvent(new TouchEvent(type, {touches:type==="touchstart"?[touch]:[], changedTouches:[touch]}));
    };
    fire("touchstart", 100, 200);
    fire("touchend", 100 + dx, 200 + dy);
  }, [dy,dx]);
  await swipe(-100);
  assert.equal(await paper.textContent(), "All records exported.");
  await page.setViewportSize({width:390,height:800});
  await panel.evaluate(el => el.style.maxHeight = "400px");
  await paper.evaluate(el => el.style.minHeight = "1600px");
  await swipe(-100);
  assert.equal(await paper.textContent(), "All records exported.");
  await panel.evaluate(el => el.scrollTop = el.scrollHeight);
  await swipe(-30);
  await swipe(-90, 120);
  assert.equal(await paper.textContent(), "All records exported.");
  await swipe(-100);
  assert.equal(await paper.textContent(), "Export verified.");
  await swipe(100);
  assert.equal(await paper.textContent(), "All records exported.");
});

test("linked dashboard tabs use the same controls as workbench buttons", async t => {
  const page = await demo(t);
  await page.evaluate(() => {
    document.documentElement.classList.add("workbench");
    document.querySelector("main").innerHTML = ["desk-tabs","dashboard-tabs"].map(kind =>
      `<div><nav class="${kind}"><button aria-pressed="true">Active</button><button aria-pressed="false">Idle</button></nav>
        <nav class="${kind}"><a class="action-link" href="?a" aria-current="page">Active</a><a class="action-link" href="?b">Idle</a></nav></div>`
    ).join("") + '<div class="rendered-markdown"><blockquote>Quoted post</blockquote></div>';
  });
  for (const width of [1120,390]) {
    await page.setViewportSize({width,height:780});
    for (const layout of ["default","console"]) {
      const pairs = await page.evaluate(async mode => {
        document.documentElement.dataset.dashboardLayout = mode;
        await document.fonts.ready;
        const style = el => {
          const css = getComputedStyle(el);
          return ["fontFamily","fontSize","fontWeight","padding","backgroundColor","color","border","borderRadius","minHeight","boxShadow","lineHeight"].map(p => css[p]);
        };
        return Array.from(document.querySelectorAll("main nav"), row => Array.from(row.children,style));
      },layout);
      assert.deepEqual(pairs[1],pairs[0]);
      assert.deepEqual(pairs[3],pairs[2]);
      assert.ok(await page.locator("blockquote").evaluate(el => {
        const css=getComputedStyle(el);
        return css.borderInlineStartWidth===css.borderInlineEndWidth && css.boxShadow==="none";
      }));
    }
  }
});

test("link navigation reveals the current page within a narrow row", async t => {
  const page=await demo(t);
  await page.setViewportSize({width:390,height:800});
  const visible=await page.evaluate(() => {
    document.documentElement.classList.add("workbench");
    const row=document.createElement("nav");
    row.className="desk-tabs";
    row.innerHTML=Array.from({length:12},(_,i)=>
      `<a class="action-link" href="?view=${i}">Document view ${i}</a>`).join("");
    document.querySelector("main").prepend(row);
    const last=row.lastElementChild;
    last.setAttribute("aria-current","page");
    DardaUI.bindTabVisibility(row)();
    const item=last.getBoundingClientRect(), box=row.getBoundingClientRect();
    return row.scrollLeft > 0 && row.scrollWidth>row.clientWidth && item.right<=box.right+1 && item.left>=box.left-1;
  });
  assert.ok(visible);
});

test("section links track browser history without changing page tabs", async t => {
  const page = await demo(t);
  const nav = page.getByRole("navigation", {name:"Overview shortcuts"});
  const current = nav.locator("[aria-current=location]");
  assert.equal(await current.innerText(), "Summary");
  await nav.getByText("Jobs").click();
  await nav.locator("[href='#recent'][aria-current=location]").waitFor();
  await page.goBack();
  await nav.locator("[href='#workspace'][aria-current=location]").waitFor();
  assert.equal(await current.count(), 1);
});
