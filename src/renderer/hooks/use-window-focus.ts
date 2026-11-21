import { useEffect } from "react";

function isTextInputElement(element: unknown): element is HTMLElement {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  if (element.isContentEditable) {
    return true;
  }
  const tagName = element.tagName.toLowerCase();
  if (tagName === "textarea") {
    return true;
  }
  if (tagName === "input") {
    const input = element as HTMLInputElement;
    const type = (input.type || "text").toLowerCase();
    const nonTextTypes = new Set([
      "button",
      "checkbox",
      "color",
      "file",
      "hidden",
      "image",
      "radio",
      "range",
      "reset",
      "submit",
    ]);
    return !nonTextTypes.has(type);
  }
  return false;
}

export function useWindowFocus(): void {
  useEffect(() => {
    let blurTimeout: ReturnType<typeof setTimeout> | undefined;
    let windowBlurTimeout: ReturnType<typeof setTimeout> | undefined;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      const textInput = target?.closest(
        "input, textarea, [contenteditable='true']"
      );

      if (isTextInputElement(textInput)) {
        clearTimeout(blurTimeout);
        clearTimeout(windowBlurTimeout);
        void window.panel?.window.setInputFocus(true);
        if (document.activeElement !== textInput) {
          (textInput as HTMLElement).focus();
        }
      } else if (isTextInputElement(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (isTextInputElement(event.target)) {
        clearTimeout(blurTimeout);
        clearTimeout(windowBlurTimeout);
        void window.panel?.window.setInputFocus(true);
      }
    };

    const handleFocusOut = () => {
      clearTimeout(blurTimeout);
      blurTimeout = setTimeout(() => {
        if (!isTextInputElement(document.activeElement)) {
          void window.panel?.window.setInputFocus(false);
        }
      }, 50);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTextInputElement(document.activeElement)) {
        (document.activeElement as HTMLElement).blur();
      }
    };

    const handleWindowBlur = () => {
      clearTimeout(blurTimeout);
      clearTimeout(windowBlurTimeout);
      windowBlurTimeout = setTimeout(() => {
        void window.panel?.window.setInputFocus(false);
        if (isTextInputElement(document.activeElement)) {
          (document.activeElement as HTMLElement).blur();
        }
      }, 50);
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", handleFocusOut, true);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      clearTimeout(blurTimeout);
      clearTimeout(windowBlurTimeout);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", handleFocusOut, true);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, []);
}
