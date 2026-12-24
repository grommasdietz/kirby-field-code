/**
 * CodeMirror and everything that needs it, built into `assets/index.js`. It is
 * most of the code of the plugin, so the Panel only loads it for a code field.
 */
export { default as createEditor } from "./panel/editor.js";
export { Parts } from "./panel/parts.js";
