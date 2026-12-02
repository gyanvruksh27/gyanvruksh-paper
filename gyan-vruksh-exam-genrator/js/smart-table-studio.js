// js/smart-table-studio.js — Gyan Vruksh 4.0 Innovative Math Table Engine
// Features: Zero-Nested-Table CSS-Grid, Auto-Split for 9-12 Col Tables, Word Auto-Switch, Table Doctor & HD Canvas Snapshot Studio
// Non-Destructive: Works on top of your existing question-bank.js & pdf-generator.js without removing any feature.

(function () {
    'use strict';

    window.__GV_WORD_EXPORT_MODE = false;
    window.__GV_SMART_TABLE_SETTINGS = {
        autoSplitWide: true,
        splitThreshold: 9
    };

    try {
        const saved = JSON.parse(localStorage.getItem('gyanVruksh_tableStudioSettings') || '{}');
        if (typeof saved.autoSplitWide === 'boolean') window.__GV_SMART_TABLE_SETTINGS.autoSplitWide = saved.autoSplitWide;
        if (Number(saved.splitThreshold) >= 6) window.__GV_SMART_TABLE_SETTINGS.splitThreshold = Number(saved.splitThreshold);
    } catch (e) {}

    function saveTableSettings() {
        try {
            localStorage.setItem('gyanVruksh_tableStudioSettings', JSON.stringify(window.__GV_SMART_TABLE_SETTINGS));
        } catch (e) {}
    }

    // ==========================================
    // 1. MINIMAL NON-INTRUSIVE CSS
    // ==========================================
    function injectStudioStyles() {
        if (document.getElementById('gvSmartTable4CSS')) return;
        const style = document.createElement('style');
        style.id = 'gvSmartTable4CSS';
        style.textContent = `
            .gv-table-scroll.gv-smart-grid-wrap {
                display: block !important;
                width: 100% !important;
                max-width: 100% !important;
                overflow-x: auto !important;
                -webkit-overflow-scrolling: touch;
                margin: 8px 0 !important;
                page-break-inside: avoid;
                break-inside: avoid;
            }
            .gv-grid-tbl-cell .m-frac {
                font-size: 0.88em !important;
                padding: 1px 2px !important;
                margin: 1px !important;
                line-height: 1.15 !important;
            }
            #gvFloatingTableStudioBtn {
                position: fixed;
                bottom: 16px;
                left: 16px;
                z-index: 99990;
                background: linear-gradient(135deg, #0f766e, #0284c7);
                color: #ffffff;
                border: none;
                border-radius: 999px;
                padding: 9px 15px;
                font-size: 13px;
                font-weight: 700;
                font-family: inherit;
                cursor: pointer;
                box-shadow: 0 6px 18px rgba(2, 132, 199, 0.35);
                display: inline-flex;
                align-items: center;
                gap: 6px;
                transition: transform 0.15s;
            }
            #gvFloatingTableStudioBtn:hover {
                transform: translateY(-2px);
            }
            @media print {
                #gvFloatingTableStudioBtn,
                #gvSmartTableStudioModal {
                    display: none !important;
                }
                .gv-table-scroll.gv-smart-grid-wrap {
                    overflow: visible !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function idxToLetters(n) {
        let res = '';
        do {
            res = String.fromCharCode(97 + (n % 26)) + res;
            n = Math.floor(n / 26) - 1;
        } while (n >= 0);
        return res;
    }

    function escapeAttr(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    // ==========================================
    // 2. UNIVERSAL TABLE FORMAT NORMALIZER
    // Supports: HTML <table>, Escaped &lt;table&gt;, [TABLE]...[/TABLE], Markdown |...| and [[a|b;;c|d]]
    // ==========================================
    function normalizeAllTableSyntaxes(rawStr) {
        if (!rawStr) return '';
        let s = String(rawStr);

        // Unwrap existing wrappers to prevent double-wrapping
        s = s.replace(/<div[^>]*class=["'][^"']*gv-table-scroll[^"']*["'][^>]*>\s*(<table\b[\s\S]*?<\/table\s*>)\s*<\/div>/gi, '$1');

        // Unescape &lt;table&gt; (single or double escaped)
        s = s.replace(/&amp;lt;/gi, '&lt;').replace(/&amp;gt;/gi, '&gt;');
        s = s.replace(/&lt;(\/?(?:table|thead|tbody|tfoot|tr|th|td)\b[^&]*)&gt;/gi, '<$1>');

        // Shortcode [[વર્ગ|0-10|10-20;;આવૃત્તિ|5|8]]
        s = s.replace(/\[\[([\s\S]*?)\]\]/g, function (full, inner) {
            if (!inner.includes('|') || !inner.includes(';;')) return full;
            const rows = inner.split(';;').map(r => r.trim()).filter(Boolean);
            let html = '<table>';
            rows.forEach((r, ri) => {
                const cells = r.split('|').map(c => c.trim());
                html += '<tr>' + cells.map((c, ci) => (ci === 0 || (rows.length > 2 && ri === 0)) ? ('<th>' + c + '</th>') : ('<td>' + c + '</td>')).join('') + '</tr>';
            });
            return html + '</table>';
        });

        // [TABLE]...[/TABLE]
        s = s.replace(/\[TABLE\]([\s\S]*?)\[\/TABLE\]/gi, function (_, inner) {
            const rows = String(inner || '').trim().split(/\\n|\r?\n/).map(r => r.trim()).filter(Boolean);
            if (!rows.length) return '';
            let html = '<table>';
            rows.forEach((r, ri) => {
                const cells = r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
                html += '<tr>' + cells.map((c, ci) => (ri === 0 || ci === 0) ? ('<th>' + c + '</th>') : ('<td>' + c + '</td>')).join('') + '</tr>';
            });
            return html + '</table>';
        });

        // Markdown pipe tables
        s = s.replace(/(^|\n|\\n)(\|[^\n]+\|(?:(?:\n|\\n)\|[^\n]+\|)+)/g, function (full, prefix, block) {
            const lines = block.split(/\\n|\r?\n/).map(l => l.trim()).filter(Boolean);
            const dataLines = lines.filter(l => !/^\|[\s:|-]+\|$/.test(l));
            if (dataLines.length < 2) return full;
            let html = '<table>';
            dataLines.forEach((line, ri) => {
                const cells = line.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
                const tag = ri === 0 ? 'th' : 'td';
                html += '<tr>' + cells.map(c => '<' + tag + '>' + c + '</' + tag + '>').join('') + '</tr>';
            });
            return prefix + html + '</table>';
        });

        return s;
    }

    // Parse an HTML <table> into structured matrix { rows: [[{tag, html, colspan}]], maxCols, hasSpans }
    function parseTableToMatrix(rawTableHtml) {
        const cleaned = String(rawTableHtml || '')
            .replace(/\\n|\r?\n/g, ' ')
            .replace(/>(?:\s|<br\s*\/?>)+<(?=\/?(?:table|thead|tbody|tfoot|tr|th|td)\b)/gi, '><');

        const holder = document.createElement('div');
        holder.innerHTML = cleaned;
        const tbl = holder.querySelector('table');
        if (!tbl) return null;

        const trList = Array.from(tbl.querySelectorAll('tr'));
        if (!trList.length) return null;

        const matrix = [];
        let maxCols = 0;
        let hasSpans = false;

        trList.forEach(tr => {
            const rowCells = [];
            let colSum = 0;
            Array.from(tr.children).forEach(cell => {
                if (cell.tagName !== 'TH' && cell.tagName !== 'TD') return;
                const cs = Number(cell.getAttribute('colspan')) || 1;
                const rs = Number(cell.getAttribute('rowspan')) || 1;
                if (cs > 1 || rs > 1) hasSpans = true;
                colSum += cs;
                rowCells.push({
                    tag: cell.tagName,
                    html: cell.innerHTML,
                    colspan: cs,
                    rowspan: rs
                });
            });
            if (rowCells.length > 0) {
                if (colSum > maxCols) maxCols = colSum;
                matrix.push(rowCells);
            }
        });

        if (!matrix.length || maxCols === 0) return null;
        return { rows: matrix, maxCols: maxCols, hasSpans: hasSpans };
    }

    // ==========================================
    // 3. ZERO-NESTED-TABLE CSS GRID RENDERER (WITH AUTO-SPLIT)
    // ==========================================
    function renderMatrixAsWordTable(rows, maxCols, cellFormatter) {
        const fSize = maxCols >= 10 ? '8.5pt' : (maxCols >= 7 ? '9.5pt' : '10.5pt');
        let html = '<table border="1" cellspacing="0" cellpadding="4" style="width:100%; border-collapse:collapse; margin:6px 0; font-size:' + fSize + '; border:1px solid #000000;">';
        rows.forEach((row, rIdx) => {
            html += '<tr>';
            row.forEach((cell, cIdx) => {
                const formatted = cellFormatter ? cellFormatter(cell.html) : cell.html;
                const isTh = cell.tag === 'TH';
                const tag = isTh ? 'th' : 'td';
                const bg = isTh ? 'background:#f1f5f9; font-weight:bold;' : 'background:#ffffff;';
                const csAttr = cell.colspan > 1 ? (' colspan="' + cell.colspan + '"') : '';
                const align = (rows.length === 2 && isTh && cIdx === 0) ? 'left' : 'center';
                html += '<' + tag + csAttr + ' style="border:1px solid #000000; padding:3px 4px; text-align:' + align + '; vertical-align:middle; ' + bg + '">' + formatted + '</' + tag + '>';
            });
            html += '</tr>';
        });
        html += '</table>';
        return html;
    }

    function renderSingleCSSGrid(rows, maxCols, cellFormatter, isWideHoriz) {
        let fontSize = '13px';
        let pad = '5px 5px';
        if (maxCols >= 10) { fontSize = '10.5px'; pad = '3px 2px'; }
        else if (maxCols >= 7) { fontSize = '11.5px'; pad = '4px 3px'; }

        // First column slightly wider for horizontal statistics/probability labels (e.g., 'વર્ગ-અંતરાલ', 'આવૃત્તિ')
        let colTemplate = 'repeat(' + maxCols + ', minmax(0, 1fr))';
        if (isWideHoriz && maxCols >= 3) {
            colTemplate = 'minmax(92px, 1.55fr) repeat(' + (maxCols - 1) + ', minmax(0, 1fr))';
        }

        let gridHtml = '<div class="gv-smart-grid-box" style="display:grid; grid-template-columns:' + colTemplate + '; width:100%; border-top:1.5px solid #1e293b; border-left:1.5px solid #1e293b; background:#ffffff; box-sizing:border-box; margin:4px 0; font-size:' + fontSize + '; line-height:1.35; color:#0f172a;">';

        rows.forEach((row) => {
            row.forEach((cell, cIdx) => {
                const formatted = (cellFormatter ? cellFormatter(cell.html) : cell.html).replace(/\\n|\r?\n/g, '<br>');
                const isTh = cell.tag === 'TH';
                const bg = isTh ? 'background:#f1f5f9; font-weight:700;' : 'background:#ffffff; font-weight:400;';
                const justify = (isWideHoriz && isTh && cIdx === 0) ? 'flex-start' : 'center';
                const tAlign = (isWideHoriz && isTh && cIdx === 0) ? 'left' : 'center';
                const spanCSS = cell.colspan > 1 ? ('grid-column:span ' + cell.colspan + ';') : '';

                gridHtml += '<div class="gv-grid-tbl-cell" style="' + spanCSS + ' display:flex; align-items:center; justify-content:' + justify + '; text-align:' + tAlign + '; padding:' + pad + '; border-right:1px solid #334155; border-bottom:1px solid #334155; ' + bg + ' box-sizing:border-box; word-break:keep-all; overflow-wrap:break-word; min-width:0;">' +
                    '<span style="display:inline-block; max-width:100%;">' + formatted + '</span>' +
                    '</div>';
            });
        });

        gridHtml += '</div>';
        return gridHtml;
    }

    function renderSmartTableFromRaw(rawTableHtml, cellFormatter) {
        const parsed = parseTableToMatrix(rawTableHtml);
        if (!parsed) return rawTableHtml;

        const { rows, maxCols, hasSpans } = parsed;
        const isWideHoriz = (rows.length === 2 && maxCols >= 4 && !hasSpans);
        const shouldSplit = window.__GV_SMART_TABLE_SETTINGS.autoSplitWide &&
            isWideHoriz &&
            maxCols >= (window.__GV_SMART_TABLE_SETTINGS.splitThreshold || 9) &&
            rows[0].length === rows[1].length;

        // Microsoft Word export mode: use standard bordered <table> (Word does not render CSS Grid)
        if (window.__GV_WORD_EXPORT_MODE) {
            if (shouldSplit) {
                const dataCols = rows[0].length - 1;
                const mid = Math.ceil(dataCols / 2);
                const part1 = [
                    [rows[0][0]].concat(rows[0].slice(1, 1 + mid)),
                    [rows[1][0]].concat(rows[1].slice(1, 1 + mid))
                ];
                const part2 = [
                    [rows[0][0]].concat(rows[0].slice(1 + mid)),
                    [rows[1][0]].concat(rows[1].slice(1 + mid))
                ];
                return '<div class="gv-table-scroll">' +
                    renderMatrixAsWordTable(part1, part1[0].length, cellFormatter) +
                    renderMatrixAsWordTable(part2, part2[0].length, cellFormatter) +
                    '</div>';
            }
            return '<div class="gv-table-scroll">' + renderMatrixAsWordTable(rows, maxCols, cellFormatter) + '</div>';
        }

        // Screen, Preview & A4 Print/PDF mode: Zero-Nested-Table CSS Grid!
        let innerHtml = '';
        if (shouldSplit) {
            const dataCols = rows[0].length - 1;
            const mid = Math.ceil(dataCols / 2);
            const part1 = [
                [rows[0][0]].concat(rows[0].slice(1, 1 + mid)),
                [rows[1][0]].concat(rows[1].slice(1, 1 + mid))
            ];
            const part2 = [
                [rows[0][0]].concat(rows[0].slice(1 + mid)),
                [rows[1][0]].concat(rows[1].slice(1 + mid))
            ];
            innerHtml = renderSingleCSSGrid(part1, part1[0].length, cellFormatter, true) +
                '<div style="height:4px;"></div>' +
                renderSingleCSSGrid(part2, part2[0].length, cellFormatter, true);
        } else {
            innerHtml = renderSingleCSSGrid(rows, maxCols, cellFormatter, isWideHoriz);
        }

        // Single-line output with class "gv-table-scroll" so existing pdf-generator.js full-width colspan="2" works automatically!
        return '<div class="gv-table-scroll gv-smart-grid-wrap" data-gv-smart-table="1" style="display:block; width:100%; max-width:100%; overflow-x:auto; margin:8px 0; page-break-inside:avoid;">' + innerHtml + '</div>';
    }

    // ==========================================
    // 4. NON-DESTRUCTIVE HOOKS INTO EXISTING APP
    // ==========================================
    function patchAppFunctions() {
        // Hook 1: formatScienceAndMath (isolated DOM-safe table extraction + CSS Grid rendering)
        if (typeof window.formatScienceAndMath === 'function' && !window.formatScienceAndMath.__gvSmart4Patched) {
            const origFmt = window.formatScienceAndMath;
            const wrappedFmt = function (text) {
                if (!text) return '';
                let s = normalizeAllTableSyntaxes(String(text));

                if (!/<table\b/i.test(s)) {
                    return origFmt(s);
                }

                const extracted = [];
                s = s.replace(/<table\b[^>]*>[\s\S]*?<\/table\s*>/gi, function (match) {
                    const token = '\uE030stbl' + idxToLetters(extracted.length) + '\uE031';
                    extracted.push(match);
                    return token;
                });

                // Format non-table math text safely
                s = origFmt(s);

                // Render each table independently via CSS-Grid (or Word table) with cell-level math formatting
                extracted.forEach((rawTbl, idx) => {
                    const rendered = renderSmartTableFromRaw(rawTbl, origFmt);
                    const token = '\uE030stbl' + idxToLetters(idx) + '\uE031';
                    s = s.split(token).join(rendered);
                });

                return s;
            };
            wrappedFmt.__gvSmart4Patched = true;
            window.formatScienceAndMath = wrappedFmt;
        }

        // Hook 2: downloadWord (automatically switch to Word-native <table> during .doc export)
        if (typeof window.downloadWord === 'function' && !window.downloadWord.__gvSmart4Patched) {
            const origWord = window.downloadWord;
            const wrappedWord = function () {
                window.__GV_WORD_EXPORT_MODE = true;
                try {
                    return origWord.apply(this, arguments);
                } finally {
                    window.__GV_WORD_EXPORT_MODE = false;
                }
            };
            wrappedWord.__gvSmart4Patched = true;
            window.downloadWord = wrappedWord;
        }

        // Hook 3: Fix Flexbox overflow on Manual Picker cards so wide grids never clip
        fixFlexOverflowOnDOM();
    }

    function fixFlexOverflowOnDOM() {
        document.querySelectorAll('.gv-smart-grid-wrap').forEach(el => {
            let p = el.parentElement;
            for (let i = 0; i < 3 && p; i++) {
                const cs = window.getComputedStyle(p);
                if (cs && cs.flexGrow === '1' && cs.minWidth === 'auto') {
                    p.style.minWidth = '0';
                }
                p = p.parentElement;
            }
        });
    }

    // ==========================================
    // 5. HD CANVAS TABLE-TO-IMAGE RENDERER (300 DPI PNG)
    // ==========================================
    function renderGridToCanvasDataURL(gridData, firstRowHead, firstColHead) {
        const rows = gridData.length;
        const cols = gridData[0] ? gridData[0].length : 0;
        if (!rows || !cols) return '';

        const scale = 2.5; // High-DPI crisp print resolution
        const fontSize = cols >= 9 ? 13 : 15;
        const padX = 12;
        const rowH = 38;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const fontFamily = '"Noto Sans Gujarati", "Shruti", "Inter", sans-serif';

        // Measure optimal column widths
        const colWidths = new Array(cols).fill(68);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const isH = (firstRowHead && r === 0) || (firstColHead && c === 0);
                ctx.font = (isH ? '700 ' : '400 ') + fontSize + 'px ' + fontFamily;
                const w = ctx.measureText(String(gridData[r][c] || '')).width + padX * 2;
                if (w > colWidths[c]) colWidths[c] = Math.min(w, 220);
            }
        }

        const totalW = Math.ceil(colWidths.reduce((a, b) => a + b, 0)) + 4;
        const totalH = rows * rowH + 4;

        canvas.width = Math.round(totalW * scale);
        canvas.height = Math.round(totalH * scale);
        ctx.scale(scale, scale);

        // White background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, totalW, totalH);

        // Draw cells
        let y = 2;
        for (let r = 0; r < rows; r++) {
            let x = 2;
            for (let c = 0; c < cols; c++) {
                const w = colWidths[c];
                const isH = (firstRowHead && r === 0) || (firstColHead && c === 0);

                ctx.fillStyle = isH ? '#f1f5f9' : '#ffffff';
                ctx.fillRect(x, y, w, rowH);

                ctx.strokeStyle = '#1e293b';
                ctx.lineWidth = 1.2;
                ctx.strokeRect(x, y, w, rowH);

                ctx.fillStyle = '#0f172a';
                ctx.font = (isH ? '700 ' : '400 ') + fontSize + 'px ' + fontFamily;
                ctx.textAlign = (firstColHead && c === 0 && rows === 2) ? 'left' : 'center';
                ctx.textBaseline = 'middle';
                const textX = ctx.textAlign === 'left' ? (x + 10) : (x + w / 2);
                ctx.fillText(String(gridData[r][c] || ''), textX, y + rowH / 2, w - 12);

                x += w;
            }
            y += rowH;
        }

        return canvas.toDataURL('image/png');
    }

    // ==========================================
    // 6. FLOATING SMART TABLE STUDIO & TABLE DOCTOR MODAL
    // ==========================================
    function getBankQuestionsArray() {
        const keys = ['gyanVruksh_questions', 'gyanVruksh_questionBank', 'questions'];
        for (let i = 0; i < keys.length; i++) {
            try {
                const arr = JSON.parse(localStorage.getItem(keys[i]));
                if (Array.isArray(arr) && arr.length > 0) return { key: keys[i], list: arr };
            } catch (e) {}
        }
        return { key: 'gyanVruksh_questions', list: [] };
    }

    window.openSmartTableStudio = function () {
        const old = document.getElementById('gvSmartTableStudioModal');
        if (old) old.remove();

        const overlay = document.createElement('div');
        overlay.id = 'gvSmartTableStudioModal';
        overlay.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.72); z-index:999999; display:flex; align-items:flex-start; justify-content:center; padding:18px 12px; overflow-y:auto; font-family:"Noto Sans Gujarati",sans-serif;';

        const bankInfo = getBankQuestionsArray();
        const allQ = bankInfo.list;
        const tblQs = allQ.filter(q => /<table|&lt;table|\[TABLE\]|\[\[/i.test((q.text || '') + ' ' + (q.answer || '')));
        const ch13Qs = allQ.filter(q => String(q.chapter) === '13');
        const ch13TblQs = ch13Qs.filter(q => /<table|&lt;table|\[TABLE\]|\[\[/i.test((q.text || '') + ' ' + (q.answer || '')));
        const sampleQ = ch13TblQs[0] || tblQs[0] || null;

        let activeSubTab = 'doctor';
        let rowsC = 2, colsC = 6, rHead = false, cHead = true;
        let grid = [
            ['વર્ગ', '0-10', '10-20', '20-30', '30-40', '40-50'],
            ['આવૃત્તિ', '5', '8', '12', '10', '5']
        ];

        overlay.innerHTML = `
            <div style="background:#fff; width:100%; max-width:860px; border-radius:12px; padding:18px; box-shadow:0 20px 50px rgba(0,0,0,0.35); margin:auto;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1.5px solid #e2e8f0; padding-bottom:10px; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
                    <h3 style="margin:0; color:#0f766e; font-size:17px;">📊 Gyan Vruksh Smart Table 4.0 — Studio & Doctor</h3>
                    <button type="button" id="stCloseBtn" style="border:none; background:#fee2e2; color:#b91c1c; font-weight:bold; padding:5px 11px; border-radius:6px; cursor:pointer;">✖ બંધ કરો</button>
                </div>

                <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap;">
                    <button type="button" id="stTabDoc" style="padding:7px 14px; border-radius:8px; border:none; font-weight:700; cursor:pointer; background:#0f766e; color:#fff;">🩺 Table Doctor (નિદાન અને સેટિંગ)</button>
                    <button type="button" id="stTabBuilder" style="padding:7px 14px; border-radius:8px; border:none; font-weight:700; cursor:pointer; background:#e2e8f0; color:#1e293b;">📸 કોષ્ટક બિલ્ડર + HD ઈમેજ</button>
                </div>

                <div id="stTabBody"></div>
            </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector('#stCloseBtn').onclick = () => overlay.remove();

        const renderBody = () => {
            const body = overlay.querySelector('#stTabBody');
            overlay.querySelector('#stTabDoc').style.background = activeSubTab === 'doctor' ? '#0f766e' : '#e2e8f0';
            overlay.querySelector('#stTabDoc').style.color = activeSubTab === 'doctor' ? '#fff' : '#1e293b';
            overlay.querySelector('#stTabBuilder').style.background = activeSubTab === 'builder' ? '#0f766e' : '#e2e8f0';
            overlay.querySelector('#stTabBuilder').style.color = activeSubTab === 'builder' ? '#fff' : '#1e293b';

            if (activeSubTab === 'doctor') {
                const sampleHTML = sampleQ ? (window.formatScienceAndMath ? window.formatScienceAndMath(sampleQ.text || '') : sampleQ.text) : '';
                body.innerHTML = `
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px; margin-bottom:14px;">
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-left:4px solid #2563eb; border-radius:8px; padding:10px;">
                            <div style="font-size:22px; font-weight:800;">${allQ.length}</div>
                            <div style="font-size:12px; color:#64748b;">કુલ પ્રશ્નો (ફોનમાં)</div>
                        </div>
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-left:4px solid #0d9488; border-radius:8px; padding:10px;">
                            <div style="font-size:22px; font-weight:800; color:${tblQs.length > 0 ? '#15803d' : '#dc2626'};">${tblQs.length}</div>
                            <div style="font-size:12px; color:#64748b;">કોષ્ટકવાળા પ્રશ્નો મળ્યા</div>
                        </div>
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-left:4px solid #7c3aed; border-radius:8px; padding:10px;">
                            <div style="font-size:22px; font-weight:800;">${ch13TblQs.length} / ${ch13Qs.length}</div>
                            <div style="font-size:12px; color:#64748b;">પ્રકરણ 13 માં કોષ્ટકો</div>
                        </div>
                    </div>

                    <div style="background:#f0fdfa; border:1.5px solid #99f6e4; border-radius:8px; padding:12px; margin-bottom:14px; font-size:13.5px;">
                        <div style="font-weight:700; color:#115e59; margin-bottom:8px;">⚙️ સ્માર્ટ કોષ્ટક સેટિંગ્સ (પ્રશ્નપત્ર અને PDF માટે):</div>
                        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin-bottom:6px;">
                            <input type="checkbox" id="stChkSplit" ${window.__GV_SMART_TABLE_SETTINGS.autoSplitWide ? 'checked' : ''}>
                            <span><strong>Auto-Split ચાલુ રાખો:</strong> 9 કે તેથી વધુ કોલમવાળા મોટા આડા કોષ્ટકોને A4 પેજ માટે આપોઆપ 2 સ્વચ્છ ભાગમાં વહેંચો</span>
                        </label>
                    </div>

                    ${tblQs.length === 0 ? `
                        <div style="background:#fef2f2; border:1.5px solid #fca5a5; border-radius:8px; padding:12px; margin-bottom:12px; color:#991b1b; font-size:13.5px; line-height:1.7;">
                            <strong>⚠️ નિદાન પરિણામ:</strong> તમારા ફોન/બ્રાઉઝરના <code>localStorage</code> માં હાલમાં એક પણ કોષ્ટકવાળો પ્રશ્ન નથી!
                            તેથી જ કોષ્ટક દેખાતું નહોતું.<br>
                            <strong>ઉકેલ:</strong> નીચેના બટનથી <code>data/std10_maths.json</code> ફરીથી ફ્રેશ લોડ કરો.
                        </div>
                    ` : `
                        <div style="background:#f0fdf4; border:1.5px solid #86efac; border-radius:8px; padding:12px; margin-bottom:12px;">
                            <div style="font-weight:700; color:#166534; font-size:13.5px; margin-bottom:6px;">✅ નવા CSS-Grid એન્જિનનું લાઈવ પ્રિવ્યૂ (${escapeAttr(sampleQ.id)}):</div>
                            <div style="background:#fff; padding:10px; border-radius:6px; border:1px solid #cbd5e1; font-size:14px; line-height:1.8;">${sampleHTML}</div>
                        </div>
                    `}

                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" id="stForceReloadGH" style="padding:8px 14px; border:none; border-radius:7px; background:#2563eb; color:#fff; font-weight:700; cursor:pointer;">🔄 GitHub (data/catalog.json) પરથી ફ્રેશ સિંક કરો</button>
                        <button type="button" id="stRefreshUI" style="padding:8px 14px; border:none; border-radius:7px; background:#16a34a; color:#fff; font-weight:700; cursor:pointer;">✨ પેજ ફરી રેન્ડર કરો</button>
                    </div>`;

                body.querySelector('#stChkSplit').onchange = (e) => {
                    window.__GV_SMART_TABLE_SETTINGS.autoSplitWide = e.target.checked;
                    saveTableSettings();
                    if (typeof window.refreshData === 'function') window.refreshData();
                    renderBody();
                };
                body.querySelector('#stRefreshUI').onclick = () => {
                    patchAppFunctions();
                    if (typeof window.refreshData === 'function') window.refreshData();
                    if (typeof window.showToast === 'function') window.showToast('✅ તમામ કોષ્ટકો નવા CSS-Grid માં અપડેટ થઈ ગયા!');
                    renderBody();
                };
                body.querySelector('#stForceReloadGH').onclick = async () => {
                    try {
                        const catRes = await fetch('./data/catalog.json?v=' + Date.now(), { cache: 'no-store' });
                        if (!catRes.ok) throw new Error('data/catalog.json મળ્યું નથી');
                        const cat = await catRes.json();
                        let updatedTotal = 0;
                        for (const p of (Array.isArray(cat) ? cat : [])) {
                            if (!p || !p.file) continue;
                            const fUrl = p.file.startsWith('http') || p.file.startsWith('./') ? p.file : ('./' + p.file);
                            const r = await fetch(fUrl + '?v=' + Date.now(), { cache: 'no-store' });
                            if (!r.ok) continue;
                            const d = await r.json();
                            const arr = Array.isArray(d) ? d : (Array.isArray(d.questions) ? d.questions : []);
                            if (typeof window.mergeQuestionsArray === 'function') {
                                const res = window.mergeQuestionsArray(arr, false);
                                updatedTotal += (res.added + res.updated);
                            }
                        }
                        if (typeof window.refreshData === 'function') window.refreshData();
                        if (typeof window.showToast === 'function') window.showToast('☁️ ફ્રેશ સિંક સફળ! ' + updatedTotal + ' પ્રશ્નો અપડેટ થયા.');
                        window.openSmartTableStudio();
                    } catch (err) {
                        if (typeof window.showToast === 'function') window.showToast('❌ સિંક ભૂલ: ' + err.message, 'error');
                    }
                };
            } else {
                while (grid.length < rowsC) grid.push(new Array(colsC).fill(''));
                grid = grid.slice(0, rowsC).map(r => {
                    const copy = r.slice(0, colsC);
                    while (copy.length < colsC) copy.push('');
                    return copy;
                });

                let inputsHtml = '<table style="width:100%; border-collapse:collapse;">';
                for (let r = 0; r < rowsC; r++) {
                    inputsHtml += '<tr>';
                    for (let c = 0; c < colsC; c++) {
                        const isH = (rHead && r === 0) || (cHead && c === 0);
                        inputsHtml += '<td style="padding:3px;"><input type="text" class="st-cell-inp" data-r="' + r + '" data-c="' + c + '" value="' + escapeAttr(grid[r][c]) + '" style="width:100%; min-width:68px; padding:5px; border:1px solid ' + (isH ? '#0f766e' : '#cbd5e1') + '; background:' + (isH ? '#f0fdfa' : '#fff') + '; font-weight:' + (isH ? '700' : '400') + '; border-radius:4px; font-size:12.5px;"></td>';
                    }
                    inputsHtml += '</tr>';
                }
                inputsHtml += '</table>';

                body.innerHTML = `
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px; background:#f8fafc; padding:8px; border-radius:8px; border:1px solid #e2e8f0; font-size:13px;">
                        <label>હરોળ: <input type="number" id="stRows" min="2" max="12" value="${rowsC}" style="width:52px; padding:4px; border:1px solid #cbd5e1; border-radius:4px;"></label>
                        <label>સ્તંભ: <input type="number" id="stCols" min="2" max="12" value="${colsC}" style="width:52px; padding:4px; border:1px solid #cbd5e1; border-radius:4px;"></label>
                        <label><input type="checkbox" id="stRHead" ${rHead ? 'checked' : ''}> પહેલી હરોળ Bold</label>
                        <label><input type="checkbox" id="stCHead" ${cHead ? 'checked' : ''}> પહેલો સ્તંભ Bold</label>
                    </div>
                    <div style="overflow-x:auto; border:1px solid #cbd5e1; border-radius:6px; padding:6px; margin-bottom:10px;">${inputsHtml}</div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
                        <button type="button" id="stCopyCode" style="padding:8px 14px; border:none; border-radius:7px; background:#0f766e; color:#fff; font-weight:700; cursor:pointer;">📋 કોષ્ટક કોડ કોપી કરો</button>
                        <button type="button" id="stDownloadPNG" style="padding:8px 14px; border:none; border-radius:7px; background:#7c3aed; color:#fff; font-weight:700; cursor:pointer;">📸 HD ઈમેજ (PNG) બનાવો</button>
                    </div>
                    <div id="stPngPreview" style="text-align:center;"></div>`;

                body.querySelectorAll('.st-cell-inp').forEach(inp => {
                    inp.oninput = () => { grid[Number(inp.dataset.r)][Number(inp.dataset.c)] = inp.value; };
                });
                body.querySelector('#stRows').onchange = (e) => { rowsC = Math.max(2, Math.min(12, parseInt(e.target.value, 10) || 2)); renderBody(); };
                body.querySelector('#stCols').onchange = (e) => { colsC = Math.max(2, Math.min(12, parseInt(e.target.value, 10) || 2)); renderBody(); };
                body.querySelector('#stRHead').onchange = (e) => { rHead = e.target.checked; renderBody(); };
                body.querySelector('#stCHead').onchange = (e) => { cHead = e.target.checked; renderBody(); };

                body.querySelector('#stCopyCode').onclick = () => {
                    let html = '<table>';
                    for (let r = 0; r < rowsC; r++) {
                        html += '<tr>';
                        for (let c = 0; c < colsC; c++) {
                            const tag = ((rHead && r === 0) || (cHead && c === 0)) ? 'th' : 'td';
                            html += '<' + tag + '>' + String(grid[r][c] || '').trim() + '</' + tag + '>';
                        }
                        html += '</tr>';
                    }
                    html += '</table>';
                    navigator.clipboard.writeText(html).then(() => {
                        if (typeof window.showToast === 'function') window.showToast('📋 કોષ્ટકનો કોડ કોપી થઈ ગયો! હવે કોઈપણ પ્રશ્નમાં પેસ્ટ કરો.');
                    });
                };

                body.querySelector('#stDownloadPNG').onclick = () => {
                    const dataUrl = renderGridToCanvasDataURL(grid, rHead, cHead);
                    const prev = body.querySelector('#stPngPreview');
                    prev.innerHTML = '<div style="margin:8px 0; font-size:12.5px; font-weight:700; color:#5b21b6;">📸 HD કોષ્ટક ઈમેજ તૈયાર છે (આને પ્રશ્નમાં 🖼️ ઈમેજ તરીકે અપલોડ કરી શકો છો):</div>' +
                        '<img src="' + dataUrl + '" style="max-width:100%; border:1px solid #cbd5e1; border-radius:6px; margin-bottom:8px;"><br>' +
                        '<a href="' + dataUrl + '" download="math_table_hd.png" style="display:inline-block; padding:7px 14px; background:#16a34a; color:#fff; border-radius:6px; text-decoration:none; font-weight:700; font-size:13px;">⬇️ PNG ડાઉનલોડ કરો</a>';
                };
            }
        };

        overlay.querySelector('#stTabDoc').onclick = () => { activeSubTab = 'doctor'; renderBody(); };
        overlay.querySelector('#stTabBuilder').onclick = () => { activeSubTab = 'builder'; renderBody(); };
        renderBody();
    };

    function mountFloatingButton() {
        if (document.getElementById('gvFloatingTableStudioBtn') || !document.body) return;
        const btn = document.createElement('button');
        btn.id = 'gvFloatingTableStudioBtn';
        btn.type = 'button';
        btn.innerHTML = '📊 Table Studio';
        btn.title = 'કોષ્ટક નિદાન (Table Doctor) અને HD કોષ્ટક બિલ્ડર';
        btn.onclick = () => window.openSmartTableStudio();
        document.body.appendChild(btn);
    }

    // ==========================================
    // 7. BOOTSTRAP & LIVE DOM WATCHER
    // ==========================================
    function bootSmartTableStudio() {
        injectStudioStyles();
        patchAppFunctions();
        mountFloatingButton();

        // Trigger one clean re-render if question-bank.js already rendered before our patch
        if (typeof window.refreshData === 'function') {
            setTimeout(() => {
                patchAppFunctions();
                window.refreshData();
            }, 80);
        }

        let obsTimer = null;
        const obs = new MutationObserver(() => {
            patchAppFunctions();
            if (obsTimer) clearTimeout(obsTimer);
            obsTimer = setTimeout(fixFlexOverflowOnDOM, 100);
        });
        if (document.body) {
            obs.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootSmartTableStudio);
    } else {
        bootSmartTableStudio();
    }
})();
