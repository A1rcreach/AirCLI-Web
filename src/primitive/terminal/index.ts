export { createScreen, resizeScreen, spansOf, DEFAULT_STYLE, type CursorShape, type TermCell, type TermColor, type TermCursor, type TermLine, type TermModes, type TermScreen, type TermSpan, type TermStyle } from "./screen";
export { writeScreen } from "./write";
export { focusToInput, keyToInput, pasteToInput, type KeyLike } from "./keys";
export { mouseToInput, wheelToArrows, type MouseLike } from "./mouse";
export { base64ToBytes, bytesToBase64, utf8Chunks } from "./bytes";
