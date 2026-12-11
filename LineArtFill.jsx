// Line Art Fill.jsx  -  dockable ScriptUI panel for After Effects
// Builds an editable flat-color fill under a line-art layer (PNG sequence etc.),
// with optional separately-colored regions (e.g. Shirt, Shorts) and a hollow racket hole.
(function (thisObj) {

    // ---------- helpers ----------
    function activeComp() {
        var c = app.project.activeItem;
        return (c && c instanceof CompItem) ? c : null;
    }
    function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"'); }
    function hexToRGBA(h) {
        h = String(h).replace("#", "");
        if (h.length !== 6) { throw new Error("Color must be a 6-digit hex like FFA0E6"); }
        return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255, 1];
    }
    function num(t, d) { var v = parseFloat(t); return isNaN(v) ? d : v; }
    function addFx(layer, matchName, newName, vals) {
        var e = layer.property("ADBE Effect Parade").addProperty(matchName);
        e.name = newName;
        if (vals) { for (var k in vals) { e.property(matchName + "-" + k).setValue(vals[k]); } }
        return e; // valid only until the next effect is added
    }
    function fx(layer, name) { return layer.property("ADBE Effect Parade").property(name); }
    function setMatte(target, source, type) {
        if (typeof target.setTrackMatte === "function") { target.setTrackMatte(source, type); }
        else { source.moveBefore(target); target.trackMatteType = type; }
    }
    function findTagged(comp, tag) {
        var out = [];
        for (var i = 1; i <= comp.numLayers; i++) {
            var c = comp.layer(i).comment;
            if (c && c.indexOf(tag) === 0) { out.push(comp.layer(i)); }
        }
        return out;
    }
    function uniqueCompName(base) {
        var name = base, n = 2, taken;
        do {
            taken = false;
            for (var i = 1; i <= app.project.numItems; i++) {
                if (app.project.item(i).name === name) { taken = true; break; }
            }
            if (taken) { name = base + " (" + n + ")"; n++; }
        } while (taken);
        return name;
    }
    function offShape() {
        var s = new Shape();
        s.vertices = [[-5000, -5000], [-4990, -5000]];
        s.inTangents = [[0, 0], [0, 0]]; s.outTangents = [[0, 0], [0, 0]];
        s.closed = false;
        return s;
    }
    // drawing (source frame) shown by a layer at comp time t
    function shownFrame(layer, t) {
        var fd = (layer.source && layer.source.frameDuration) ? layer.source.frameDuration : (1 / 24);
        var st;
        if (layer.timeRemapEnabled) { st = layer.timeRemap.valueAtTime(t, false); }
        else { st = (t - layer.startTime) * 100 / layer.stretch; }
        return Math.floor(st / fd + 0.001);
    }
    function drawingSpan(layer, comp, t) {
        var f = comp.frameDuration, cur = shownFrame(layer, t), a = t, b = t;
        while (a - f >= 0 && shownFrame(layer, a - f) === cur) { a -= f; }
        while (b + f < comp.duration && shownFrame(layer, b + f) === cur) { b += f; }
        return [a, b + f];
    }
    function navLayer(comp) {
        if (comp.selectedLayers.length) { return comp.selectedLayers[0]; }
        var b = findTagged(comp, "LAF:body");
        return b.length ? b[0] : null;
    }

    // expression snippets
    var HOLD_POINT =
        "var p = thisProperty; var v = value;\n" +
        "if (p.numKeys > 0) { var k = p.nearestKey(time).index;\n" +
        "  if (p.key(k).time > time + 0.0001 && k > 1) k--; v = p.key(k).value; }\nv;";
    function opacityExpr(bucketName) {
        return 'var pt = effect("' + esc(bucketName) + '")("Fill Point");\n(pt[0] > -40000) ? value : 0;';
    }
    var DEBUG = [[0.2, 0.8, 0.3, 1], [1, 0.5, 0, 1], [0.2, 0.6, 1, 1], [0.9, 0.2, 0.9, 1], [1, 0.9, 0.1, 1]];

    // ---------- BUILD ----------
    function build(opts) {
        var comp = activeComp();
        if (!comp || comp.selectedLayers.length !== 1) { alert("Select exactly one line-art layer in the main comp."); return; }
        var L = comp.selectedLayers[0];
        if (!(L instanceof AVLayer) || !L.source) { alert("The selected layer must be a footage/sequence layer."); return; }

        app.beginUndoGroup("Line Art Fill: Build");
        try {
            var editName = uniqueCompName("Fill L" + L.index + " - EDIT HERE");
            var ec = app.project.items.addComp(editName, comp.width, comp.height, comp.pixelAspect, comp.duration, comp.frameRate);
            var H = 'var m = comp("' + esc(comp.name) + '");\nvar L = m.layer(m.layer("' + esc(editName) + '").index - 1);\n';

            function addCopy(name, tag) {
                var ly = ec.layers.add(L.source);
                ly.name = name; ly.comment = tag; ly.startTime = 0;
                try { ly.timeRemapEnabled = true; } catch (e) {}
                ly.inPoint = 0; ly.outPoint = ec.duration;
                var tr = ly.property("ADBE Transform Group");
                var A = "var ap = L.anchorPoint; var a = L.toComp([ap[0], ap[1]]); var b = L.toComp([ap[0] + 100, ap[1]]);\n";
                tr.property("ADBE Anchor Point").expression = H + "var ap = L.anchorPoint; [ap[0], ap[1]];";
                tr.property("ADBE Position").expression = H + "var ap = L.anchorPoint; var p = L.toComp([ap[0], ap[1]]); [p[0], p[1]];";
                tr.property("ADBE Scale").expression = H + A + "var c = L.toComp([ap[0], ap[1] + 100]); [length(a, b), length(a, c)];";
                tr.property("ADBE Rotate Z").expression = H + A + "radiansToDegrees(Math.atan2(b[1] - a[1], b[0] - a[0]));";
                if (ly.timeRemapEnabled) {
                    ly.property("ADBE Time Remapping").expression = H +
                        "var t; try { t = L.sourceTime(time); } catch (e) {\n" +
                        "  try { t = L.timeRemap.valueAtTime(time); } catch (e2) { t = time - L.startTime; } }\nt;";
                }
                return ly;
            }
            function addSealStroke(ly) {
                addFx(ly, "ADBE Stroke", "Seal Stroke", { "0010": 1, "0002": [0.2, 0.3, 0.9, 1], "0003": 8, "0004": 0.9, "0007": 1 });
            }

            // Body (bottom)
            var body = addCopy("Body Fill (auto)", "LAF:body");
            addSealStroke(body);
            addFx(body, "ADBE Minimax", "Close Gaps", { "0001": 2, "0002": opts.bodyGap, "0003": 6 });
            var pb = addFx(body, "ADBE Paint Bucket", "Fill", { "0002": [10, 10], "0004": 4, "0003": opts.tol, "0009": 1, "0011": 1, "0001": opts.color });
            pb.property("ADBE Paint Bucket-0001").expression = 'thisComp.layer("FILL CONTROLS").effect("Body color")("Color")';
            addFx(body, "ADBE Minimax", "Shrink Back", { "0001": 1, "0002": opts.bodyGap, "0003": 6 });
            addFx(body, "ADBE Simple Choker", "Edge Choke", { "0002": 0 });

            // Racket hole matte
            if (opts.racket) {
                var rk = addCopy("Racket Hole Matte", "LAF:racket");
                addFx(rk, "ADBE Minimax", "Close Gaps", { "0001": 2, "0002": opts.racketGap, "0003": 6 });
                var rb = addFx(rk, "ADBE Paint Bucket", "Racket Hole", { "0004": 4, "0003": 60, "0011": 1, "0001": [1, 1, 1, 1] });
                rb.property("ADBE Paint Bucket-0002").setValueAtTime(0, [-50000, -50000]);
                rb.property("ADBE Paint Bucket-0002").expression = HOLD_POINT;
                rb.property("ADBE Paint Bucket-0010").expression = opacityExpr("Racket Hole");
                addFx(rk, "ADBE Minimax", "Grow Back", { "0001": 2, "0002": opts.racketGap, "0003": 6 });
                setMatte(body, rk, TrackMatteType.ALPHA_INVERTED);
                rk.enabled = false;
            }

            // Regions.
            for (var i = 0; i < opts.regions.length; i++) {
                var rn = opts.regions[i], bucket = rn + " Area";
                var rg = addCopy(rn + " Fill", "LAF:region:" + rn);
                addSealStroke(rg);
                addFx(rg, "ADBE Minimax", "Close Gaps", { "0001": 2, "0002": opts.regGap, "0003": 6 });
                var gb = addFx(rg, "ADBE Paint Bucket", bucket, { "0004": 4, "0003": opts.tol, "0011": 1, "0001": opts.color });
                gb.property("ADBE Paint Bucket-0002").setValueAtTime(0, [-50000, -50000]);
                gb.property("ADBE Paint Bucket-0002").expression = HOLD_POINT;
                gb.property("ADBE Paint Bucket-0010").expression = opacityExpr(bucket);
                var dc = DEBUG[i % DEBUG.length];
                gb.property("ADBE Paint Bucket-0001").expression =
                    'var c = thisComp.layer("FILL CONTROLS");\n' +
                    'c.effect("Check colors")("Checkbox") == 1 ? [' + dc.join(",") + '] : c.effect("' + esc(rn) + ' color")("Color");';
                addFx(rg, "ADBE Minimax", "Grow Back", { "0001": 2, "0002": opts.regGrow, "0003": 6 });
                if (opts.clip) { setMatte(rg, body, TrackMatteType.ALPHA); }
            }

            // Cutout template
            var sh = ec.layers.addShape();
            sh.name = "Cutout template (duplicate me)"; sh.comment = "LAF:cutout";
            sh.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
            var gc = sh.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
            gc.addProperty("ADBE Vector Shape - Rect");
            gc = sh.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
            gc.property(1).property("ADBE Vector Rect Size").setValue([200, 200]);
            gc.addProperty("ADBE Vector Graphic - Fill");
            gc = sh.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
            gc.property(2).property("ADBE Vector Fill Color").setValue([1, 0, 0, 1]);
            sh.property("ADBE Transform Group").property("ADBE Position").setValue([ec.width / 2, ec.height / 2]);
            try { sh.blendingMode = BlendingMode.SILHOUETE_ALPHA; } catch (e1) { try { sh.blendingMode = BlendingMode.SILHOUETTE_ALPHA; } catch (e2) {} }
            sh.enabled = false;

            // Reference
            var ref = addCopy("REFERENCE line art (guide, not rendered)", "LAF:ref");
            ref.guideLayer = true;

            // Controls (top)
            var ctrl = ec.layers.addNull();
            ctrl.name = "FILL CONTROLS"; ctrl.comment = "LAF:controls"; ctrl.guideLayer = true;
            addFx(ctrl, "ADBE Color Control", "Body color", { "0001": opts.color });
            for (var j = 0; j < opts.regions.length; j++) {
                addFx(ctrl, "ADBE Color Control", opts.regions[j] + " color", { "0001": opts.color });
            }
            addFx(ctrl, "ADBE Checkbox Control", "Check colors", { "0001": 0 });
            ref.locked = true;

            // Place in main comp, directly under the line art, trimmed to it
            var pl = comp.layers.add(ec);
            pl.moveAfter(L);
            pl.startTime = 0;
            pl.inPoint = L.inPoint;
            pl.outPoint = L.outPoint;

            alert("Built \"" + editName + "\".\nOpen it to place points and draw seals.");
        } catch (err) {
            alert("Build failed: " + err.toString() + (err.line ? " (line " + err.line + ")" : ""));
        } finally {
            app.endUndoGroup();
        }
    }

    // ---------- NAVIGATION ----------
    function step(dir) {
        var comp = activeComp(); if (!comp) { return; }
        var ly = navLayer(comp); if (!ly) { alert("Select the line-art (or a fill) layer."); return; }
        var f = comp.frameDuration, t = comp.time, cur = shownFrame(ly, t);
        for (var i = 1; i < 5000; i++) {
            var tt = t + dir * i * f;
            if (tt < 0 || tt >= comp.duration) { return; }
            var d = shownFrame(ly, tt);
            if (d !== cur) {
                if (dir < 0) { while (tt - f >= 0 && shownFrame(ly, tt - f) === d) { tt -= f; } }
                comp.time = tt; return;
            }
        }
    }
    function setCheckColors(on) {
        var comp = activeComp(); if (!comp) { return; }
        var c = findTagged(comp, "LAF:controls");
        if (!c.length) { alert("Open a Fill ... EDIT HERE comp first."); return; }
        app.beginUndoGroup("Line Art Fill: Check colors");
        fx(c[0], "Check colors").property("ADBE Checkbox Control-0001").setValue(on ? 1 : 0);
        app.endUndoGroup();
    }

    // ---------- POINTS ----------
    function bucketOf(ly) {
        var p = ly.property("ADBE Effect Parade");
        for (var i = 1; i <= p.numProperties; i++) {
            var e = p.property(i);
            if (e.matchName === "ADBE Paint Bucket" && e.name !== "Fill") { return e; }
        }
        return null;
    }
    function areaOffHere() {
        var comp = activeComp(); if (!comp || !comp.selectedLayers.length) { alert("Select a region or racket layer."); return; }
        var b = bucketOf(comp.selectedLayers[0]); if (!b) { alert("Selected layer has no area/racket bucket."); return; }
        app.beginUndoGroup("Line Art Fill: Area off");
        b.property("ADBE Paint Bucket-0002").setValueAtTime(comp.time, [-50000, -50000]);
        app.endUndoGroup();
    }
    function addExtraArea() {
        var comp = activeComp(); if (!comp || !comp.selectedLayers.length) { alert("Select a region layer."); return; }
        var src = comp.selectedLayers[0];
        if (!src.comment || src.comment.indexOf("LAF:region:") !== 0) { alert("Select a region fill layer (e.g. Shorts Fill)."); return; }
        app.beginUndoGroup("Line Art Fill: Extra area");
        var dup = src.duplicate();
        dup.name = src.name + " (extra)";
        var p = bucketOf(dup).property("ADBE Paint Bucket-0002");
        while (p.numKeys > 0) { p.removeKey(1); }
        p.setValueAtTime(0, [-50000, -50000]);
        app.endUndoGroup();
    }

    // ---------- SEALS ----------
    function syncSeals() {
        var comp = activeComp(); if (!comp) { return; }
        var b = findTagged(comp, "LAF:body"); if (!b.length) { alert("Open a Fill ... EDIT HERE comp first."); return; }
        var body = b[0], masks = body.property("ADBE Mask Parade");
        var regions = findTagged(comp, "LAF:region:");
        app.beginUndoGroup("Line Art Fill: Sync seals");
        for (var i = 1; i <= masks.numProperties; i++) {
            var m = masks.property(i);
            m.maskMode = MaskMode.NONE;
            if (/^Mask \d+$/.test(m.name)) { m.name = "Seal " + i; }
        }
        for (var r = 0; r < regions.length; r++) {
            var rm = regions[r].property("ADBE Mask Parade");
            while (rm.numProperties > 0) { rm.property(1).remove(); }
            for (var k = 1; k <= masks.numProperties; k++) {
                var nm = masks.property(k).name;
                var nmk = regions[r].property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
                nmk.name = nm; nmk.maskMode = MaskMode.NONE;
                nmk.property("ADBE Mask Shape").expression =
                    'thisComp.layer("' + esc(body.name) + '").mask("' + esc(nm) + '").maskPath';
            }
        }
        app.endUndoGroup();
    }
    function limitSeal() {
        var comp = activeComp(); if (!comp) { return; }
        var sel = comp.selectedProperties, atom = null;
        for (var i = 0; i < sel.length; i++) {
            if (sel[i].matchName === "ADBE Mask Atom") { atom = sel[i]; break; }
            if (sel[i].matchName === "ADBE Mask Shape") { atom = sel[i].parentProperty; break; }
        }
        if (!atom) { alert("Select a seal mask on the Body Fill layer (click its name in the timeline)."); return; }
        var ly = atom.propertyGroup(atom.propertyDepth);
        var shp = atom.property("ADBE Mask Shape");
        app.beginUndoGroup("Line Art Fill: Limit seal");
        atom.maskMode = MaskMode.NONE;
        var cur = shp.valueAtTime(comp.time, true);
        var span = drawingSpan(ly, comp, comp.time);
        var hadKeys = shp.numKeys > 0;
        shp.setValueAtTime(span[0], cur);
        shp.setValueAtTime(span[1], offShape());
        if (!hadKeys && span[0] > 0.0001) { shp.setValueAtTime(0, offShape()); }
        for (var k = 1; k <= shp.numKeys; k++) {
            shp.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
        }
        app.endUndoGroup();
    }

    // ---------- UI ----------
    function buildUI(o) {
        var w = (o instanceof Panel) ? o : new Window("palette", "Line Art Fill", undefined, { resizeable: true });
        w.orientation = "column"; w.alignChildren = ["fill", "top"]; w.spacing = 6; w.margins = 8;

        var p1 = w.add("panel", undefined, "1  Build (select line-art layer in main comp)");
        p1.alignChildren = ["fill", "top"];
        var g = p1.add("group"); g.add("statictext", undefined, "Fill color #"); var colorEt = g.add("edittext", undefined, "FFA0E6"); colorEt.characters = 8;
        g = p1.add("group"); g.add("statictext", undefined, "Regions"); var regEt = g.add("edittext", undefined, "Shirt, Shorts"); regEt.characters = 18;
        var racketCb = p1.add("checkbox", undefined, "Racket hole (hollow)"); racketCb.value = true;
        var clipCb = p1.add("checkbox", undefined, "Clip regions to body outline"); clipCb.value = false;
        var adv = p1.add("group"); adv.orientation = "row";
        function numField(parent, label, val) { var gg = parent.add("group"); gg.add("statictext", undefined, label); var e = gg.add("edittext", undefined, String(val)); e.characters = 3; return e; }
        var colA = adv.add("group"); colA.orientation = "column"; colA.alignChildren = ["right", "center"];
        var colB = adv.add("group"); colB.orientation = "column"; colB.alignChildren = ["right", "center"];
        var bodyGapEt = numField(colA, "Body gap", 8), tolEt = numField(colA, "Tolerance", 15), rkGapEt = numField(colA, "Racket gap", 6);
        var regGapEt = numField(colB, "Region gap", 6), regGrowEt = numField(colB, "Region grow", 9);
        var buildBtn = p1.add("button", undefined, "Build fill");

        var p2 = w.add("panel", undefined, "2  Review");
        p2.alignChildren = ["fill", "top"];
        g = p2.add("group"); var prevBtn = g.add("button", undefined, "< Prev drawing"); var nextBtn = g.add("button", undefined, "Next drawing >");
        g = p2.add("group"); var chkOn = g.add("button", undefined, "Check colors ON"); var chkOff = g.add("button", undefined, "OFF");

        var p3 = w.add("panel", undefined, "3  Points (drag the bucket crosshair per drawing)");
        p3.alignChildren = ["fill", "top"];
        var offBtn = p3.add("button", undefined, "Selected area/racket OFF from here");
        var extraBtn = p3.add("button", undefined, "Add extra area to selected region");

        var p4 = w.add("panel", undefined, "4  Seals (Pen masks on Body Fill)");
        p4.alignChildren = ["fill", "top"];
        var limitBtn = p4.add("button", undefined, "Limit selected seal to this drawing");
        var syncBtn = p4.add("button", undefined, "Sync seals to region layers");

        buildBtn.onClick = function () {
            try {
                var regs = [], raw = regEt.text.split(",");
                for (var i = 0; i < raw.length; i++) { var s = raw[i].replace(/^\s+|\s+$/g, ""); if (s) { regs.push(s); } }
                build({
                    color: hexToRGBA(colorEt.text), regions: regs, racket: racketCb.value, clip: clipCb.value,
                    bodyGap: num(bodyGapEt.text, 8), tol: num(tolEt.text, 15), racketGap: num(rkGapEt.text, 6),
                    regGap: num(regGapEt.text, 6), regGrow: num(regGrowEt.text, 9)
                });
            } catch (e) { alert(e.toString()); }
        };
        prevBtn.onClick = function () { step(-1); };
        nextBtn.onClick = function () { step(1); };
        chkOn.onClick = function () { setCheckColors(true); };
        chkOff.onClick = function () { setCheckColors(false); };
        offBtn.onClick = areaOffHere;
        extraBtn.onClick = addExtraArea;
        limitBtn.onClick = limitSeal;
        syncBtn.onClick = syncSeals;

        w.onResizing = w.onResize = function () { this.layout.resize(); };
        w.layout.layout(true);
        return w;
    }

    var win = buildUI(thisObj);
    if (win instanceof Window) { win.center(); win.show(); }
})(this);