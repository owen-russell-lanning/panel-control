import React, { useEffect, useState } from "react";
import { XLg } from "react-bootstrap-icons";
import { HexColorPicker } from "react-colorful";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { closeColorPicker, updateSettings } from "../store";
import { DEFAULT_HIGHLIGHT_COLOR } from "../../shared/utils/color.util";

export function ColorPickerPanel(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const savedColor = useAppSelector(
    (state) => state.settings.settings.theme?.highlightColor
  );
  const [color, setColor] = useState(savedColor ?? DEFAULT_HIGHLIGHT_COLOR);

  useEffect(() => {
    setColor(savedColor ?? DEFAULT_HIGHLIGHT_COLOR);
  }, [savedColor]);

  const handleSave = (): void => {
    dispatch(updateSettings({ theme: { highlightColor: color } }));
  };

  return (
    <div className="color-picker-panel" role="dialog" aria-label="Highlight color">
      <div className="color-picker-header">
        <span className="color-picker-title">Highlight color</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close color picker"
          onClick={() => dispatch(closeColorPicker())}
        >
          <XLg size={14} />
        </button>
      </div>
      <div className="color-picker-middle">
        <HexColorPicker color={color} onChange={setColor} />
        <div className="color-picker-value">
          <span
            className="color-swatch"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span>{color}</span>
        </div>
      </div>
      <button type="button" className="color-picker-save" onClick={handleSave}>
        Save
      </button>
    </div>
  );
}
