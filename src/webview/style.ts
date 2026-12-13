// The pages' styles, kept as text so each page is one bundled script. The level editor's own
// colours are fixed (the EDGE HUD's: background #08090d, yellow #fcee0a, cyan #19f3ff, line
// #262c3d); the Properties form follows the VS Code theme. Laid out as EDGEmap's style.ts.

export const LEVEL_CSS = `
html, body { margin: 0; height: 100%; overflow: hidden; background: #08090d; font-family: var(--vscode-font-family, "Segoe UI", sans-serif); font-size: 12px; color: #d7dbe6; user-select: none; }
#view { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; cursor: grab; }
#overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
#overlay > * { position: absolute; left: 0; top: 0; will-change: transform; }
#toolbar { position: absolute; left: 10px; top: 10px; right: 10px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; pointer-events: none; }
#toolbar .set { display: flex; gap: 2px; align-items: center; padding: 3px; background: rgba(8, 9, 13, 0.86); border: 1px solid #262c3d; pointer-events: auto; position: relative; }
#toolbar button { background: transparent; color: #d7dbe6; border: 1px solid transparent; padding: 4px 9px; font: inherit; cursor: pointer; white-space: nowrap; }
#toolbar button:hover { border-color: rgba(25, 243, 255, 0.7); color: #19f3ff; }
#toolbar button.on { background: rgba(25, 243, 255, 0.14); border-color: rgba(25, 243, 255, 0.7); color: #19f3ff; }
#toolbar button.primary { border-color: rgba(252, 238, 10, 0.6); color: #fcee0a; }
#toolbar button.primary:hover { background: rgba(252, 238, 10, 0.14); border-color: #fcee0a; color: #fcee0a; }
#toolbar kbd { font: inherit; opacity: 0.55; margin-left: 5px; }
#kinds { position: absolute; left: 0; top: 100%; margin-top: 4px; display: flex; flex-direction: column; min-width: 230px; padding: 3px; background: rgba(8, 9, 13, 0.96); border: 1px solid #262c3d; z-index: 5; }
#kinds button { text-align: left; }
#kinds button span { opacity: 0.6; margin-left: 8px; }
#error { position: absolute; left: 10px; right: 10px; bottom: 34px; padding: 6px 10px; background: rgba(60, 8, 12, 0.94); border: 1px solid #ff6b6b; color: #ffd1d1; }
#status { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 14px; align-items: center; padding: 4px 10px; background: rgba(8, 9, 13, 0.9); border-top: 1px solid #262c3d; font-family: var(--vscode-editor-font-family, Consolas, monospace); color: #8f98ad; white-space: nowrap; overflow: hidden; }
#status .count { color: #19f3ff; }
#status .count.warn { color: #fcee0a; }
#status .work { color: #fcee0a; }
#status .grow { flex: 1; }
#notes { position: absolute; right: 10px; bottom: 32px; text-align: right; pointer-events: none; }
#notes div { display: inline-block; clear: both; float: right; padding: 2px 6px; background: rgba(8, 9, 13, 0.85); color: #19f3ff; margin-top: 2px; }
#notes div.bad { color: #ff8a8a; }
#notes div.warn { color: #fcee0a; }
[hidden] { display: none !important; }

.label { transform-origin: 0 0; padding: 1px 6px; white-space: nowrap; background: rgba(8, 9, 13, 0.78); border: 1px solid #262c3d; color: #d7dbe6; pointer-events: auto; cursor: pointer; translate: -50% 0; }
.label small { opacity: 0.7; margin-left: 6px; font-size: inherit; }
.label.arrival { border-color: #fcee0a; color: #fcee0a; }
.label.exit { border-color: #ff6b6b; color: #ff9c9c; }
.label.waypoint { border-color: #19f3ff; color: #19f3ff; }
.label.link { border-color: #c792ea; color: #dbb6f5; }
.label.zip { border-color: #7dffb0; color: #7dffb0; }
.label.missing { border-color: #ff6b6b; color: #ffd1d1; }
.label.selected { background: rgba(8, 9, 13, 0.96); box-shadow: 0 0 0 1px currentColor; z-index: 2; }
`;

export const PROPS_CSS = `
body { margin: 0; padding: 8px 12px 16px; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); }
h2 { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; margin: 4px 0 10px; color: var(--vscode-descriptionForeground); }
h3 { font-size: 11px; font-weight: 600; text-transform: uppercase; margin: 14px 0 6px; color: var(--vscode-descriptionForeground); }
label { display: block; margin: 8px 0 3px; color: var(--vscode-descriptionForeground); font-size: 0.92em; }
input[type=text], input[type=number], textarea, select { width: 100%; box-sizing: border-box; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, transparent); padding: 4px 6px; font: inherit; }
input:focus, textarea:focus, select:focus { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
textarea { min-height: 60px; resize: vertical; }
.row { display: flex; gap: 6px; align-items: center; }
.row > * { flex: 1; min-width: 0; }
.row .axis { display: flex; align-items: center; gap: 4px; }
.row .axis span { color: var(--vscode-descriptionForeground); }
input[type=color] { width: 44px; height: 26px; padding: 0; border: 1px solid var(--vscode-input-border, transparent); background: none; flex: none; }
button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: none; padding: 4px 10px; font: inherit; cursor: pointer; flex: none; }
button:hover { background: var(--vscode-button-secondaryHoverBackground); }
button.danger { margin-top: 16px; color: var(--vscode-errorForeground); background: transparent; border: 1px solid var(--vscode-errorForeground); }
.checks label { display: flex; align-items: center; gap: 6px; margin: 8px 0 3px; color: var(--vscode-foreground); }
.hint { color: var(--vscode-descriptionForeground); margin: 6px 0; }
.fact { margin: 2px 0 6px; }
.bad { color: var(--vscode-errorForeground); }
.buttons { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
`;
