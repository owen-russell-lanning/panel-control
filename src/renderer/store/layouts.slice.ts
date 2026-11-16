import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { Layout } from "../../shared/types";

interface LayoutsState {
  layouts: Layout[];
  selectedLayoutId: string | null;
  editingLayoutId: string | null;
  isEditingLayout: boolean;
  isLoading: boolean;
}

const initialState: LayoutsState = {
  layouts: [],
  selectedLayoutId: null,
  editingLayoutId: null,
  isEditingLayout: false,
  isLoading: false,
};

export const loadLayouts = createAsyncThunk("layouts/load", async () => {
  if (!window.panel?.layout) {
    return [] as Layout[];
  }
  return await window.panel.layout.list();
});

export const createLayout = createAsyncThunk(
  "layouts/create",
  async (name: string) => {
    if (!window.panel?.layout) {
      return undefined;
    }
    return await window.panel.layout.save({ id: "", name, segments: [] });
  }
);

export const saveLayout = createAsyncThunk(
  "layouts/save",
  async (layout: Layout) => {
    if (!window.panel?.layout) {
      return layout;
    }
    return await window.panel.layout.save(layout);
  }
);

export const deleteLayout = createAsyncThunk(
  "layouts/delete",
  async (id: string) => {
    if (window.panel?.layout) {
      await window.panel.layout.delete(id);
    }
    return id;
  }
);

export const layoutsSlice = createSlice({
  name: "layouts",
  initialState,
  reducers: {
    openLayoutEditor: (state) => {
      state.isEditingLayout = true;
    },
    editLayout: (state, action: PayloadAction<string>) => {
      state.selectedLayoutId = action.payload;
      state.editingLayoutId = action.payload;
      state.isEditingLayout = true;
    },
    closeLayoutEditor: (state) => {
      state.isEditingLayout = false;
      state.editingLayoutId = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadLayouts.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(loadLayouts.fulfilled, (state, action) => {
        state.isLoading = false;
        state.layouts = action.payload;
      })
      .addCase(loadLayouts.rejected, (state) => {
        state.isLoading = false;
      })
      .addCase(createLayout.fulfilled, (state, action) => {
        if (action.payload) {
          state.editingLayoutId = action.payload.id;
          state.layouts.push(action.payload);
        }
      })
      .addCase(saveLayout.pending, (state, action) => {
        // apply optimistically so edits made before the previous write lands still compose
        const pendingLayout = action.meta.arg;
        const index = state.layouts.findIndex(
          (layout) => layout.id === pendingLayout.id
        );
        if (index >= 0) {
          state.layouts[index] = pendingLayout;
        } else {
          state.layouts.push(pendingLayout);
        }
      })
      .addCase(saveLayout.fulfilled, (state, action) => {
        const index = state.layouts.findIndex(
          (layout) => layout.id === action.payload.id
        );
        if (index >= 0) {
          state.layouts[index] = action.payload;
        } else {
          state.layouts.push(action.payload);
        }
      })
      .addCase(deleteLayout.fulfilled, (state, action) => {
        state.layouts = state.layouts.filter(
          (layout) => layout.id !== action.payload
        );
        if (state.editingLayoutId === action.payload) {
          state.editingLayoutId = null;
          state.isEditingLayout = false;
        }
        if (state.selectedLayoutId === action.payload) {
          state.selectedLayoutId = null;
        }
      });
  },
});

export const { openLayoutEditor, editLayout, closeLayoutEditor } =
  layoutsSlice.actions;
export const layoutsReducer = layoutsSlice.reducer;
