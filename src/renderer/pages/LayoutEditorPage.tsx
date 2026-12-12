import React, { useState } from "react";
import { Check2, Image, Palette, Plus, Star, Trash, Trophy } from "react-bootstrap-icons";
import { PageHeader } from "../components/PageHeader";
import { AddSegmentDialog } from "../components/AddSegmentDialog";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { LayoutBackgroundDialog } from "../components/LayoutBackgroundDialog";
import { LayoutThemeDialog } from "../components/LayoutThemeDialog";
import { SegmentRendererDialog } from "../components/SegmentRendererDialog";
import { LayoutGrid } from "../components/LayoutGrid";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { closeLayoutEditor, deleteLayout, saveLayout, updateSettings } from "../store";
import {
  SEGMENT_CATALOG,
  Segment,
  useActiveSegmentTypes,
} from "../segments";
import {
  DiskInfo,
  GpuInfo,
  Layout,
  LayoutBackground,
  LayoutSegment,
  SegmentType,
} from "../../shared/types";
import { DiskSelectionDialog } from "../components/DiskSelectionDialog";
import { GpuSelectionDialog } from "../components/GpuSelectionDialog";
import { LayoutSelectionDialog } from "../components/LayoutSelectionDialog";

const createSegmentId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const GPU_SELECTION_SEGMENT_TYPES = new Set<SegmentType>([
  SegmentType.GpuUsage,
  SegmentType.GpuMemory,
]);

const getSegmentDefinition = (type: SegmentType): Segment | undefined =>
  SEGMENT_CATALOG.find((definition) => definition.id === type);

const getSegmentName = (type: SegmentType): string =>
  getSegmentDefinition(type)?.name ?? type;

export function LayoutEditorPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const editingLayout = useAppSelector((state) =>
    state.layouts.layouts.find(
      (layout) => layout.id === state.layouts.editingLayoutId
    )
  );
  const mainLayoutId = useAppSelector(
    (state) => state.settings.settings.mainLayoutId
  );
  const gameLayoutId = useAppSelector(
    (state) => state.settings.settings.gameLayoutId
  );
  const [name, setName] = useState(editingLayout?.name ?? "New layout");

  useActiveSegmentTypes(
    editingLayout?.segments,
    editingLayout?.background === "current-game"
  );
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isBackgroundDialogOpen, setIsBackgroundDialogOpen] = useState(false);
  const [isThemeDialogOpen, setIsThemeDialogOpen] = useState(false);
  const [segmentToRemove, setSegmentToRemove] =
    useState<LayoutSegment | null>(null);
  const [segmentToConfigure, setSegmentToConfigure] =
    useState<LayoutSegment | null>(null);
  const [diskSegmentToAdd, setDiskSegmentToAdd] = useState<Segment | null>(null);
  const [gpuSegmentToAdd, setGpuSegmentToAdd] = useState<Segment | null>(null);
  const [layoutSegmentToAdd, setLayoutSegmentToAdd] =
    useState<Segment | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const isMainLayout = editingLayout?.id === mainLayoutId;
  const isGameLayout = editingLayout?.id === gameLayoutId;
  const segmentToConfigureDefinition = segmentToConfigure
    ? getSegmentDefinition(segmentToConfigure.type)
    : undefined;
  const handleSelectBackground = (
    background: LayoutBackground | undefined
  ) => {
    if (!editingLayout) {
      return;
    }
    dispatch(saveLayout({ ...editingLayout, background }));
    setIsBackgroundDialogOpen(false);
  };

  const handleChangeDynamicHighlightColor = (enabled: boolean) => {
    if (!editingLayout) {
      return;
    }
    dispatch(
      saveLayout({
        ...editingLayout,
        theme: {
          ...editingLayout.theme,
          dynamicHighlightColor: enabled,
        },
      })
    );
  };

  const handleBack = () => {
    if (editingLayout) {
      dispatch(
        saveLayout({
          ...editingLayout,
          name: name.trim() || "New layout",
        })
      );
    }
    dispatch(closeLayoutEditor());
  };

  const saveNewSegment = (
    definition: Segment,
    diskId?: string,
    gpuId?: string,
    layoutId?: string
  ) => {
    if (!editingLayout) {
      return;
    }
    const segment: LayoutSegment = {
      id: createSegmentId(),
      type: definition.id,
      cellWidth: definition.cellWidth,
      cellHeight: definition.cellHeight,
      ...(diskId ? { diskId } : {}),
      ...(gpuId ? { gpuId } : {}),
      ...(layoutId ? { layoutId } : {}),
    };
    dispatch(
      saveLayout({
        ...editingLayout,
        segments: [...editingLayout.segments, segment],
      })
    );
    setIsAddDialogOpen(false);
  };

  const handleAddSegment = (definition: Segment) => {
    if (definition.id === SegmentType.DiskUsage) {
      setIsAddDialogOpen(false);
      setDiskSegmentToAdd(definition);
      return;
    }
    if (GPU_SELECTION_SEGMENT_TYPES.has(definition.id)) {
      setIsAddDialogOpen(false);
      setGpuSegmentToAdd(definition);
      return;
    }
    if (definition.id === SegmentType.GoToLayout) {
      setIsAddDialogOpen(false);
      setLayoutSegmentToAdd(definition);
      return;
    }
    saveNewSegment(definition);
  };

  const handleSelectDisk = (disk: DiskInfo) => {
    if (diskSegmentToAdd) {
      saveNewSegment(diskSegmentToAdd, disk.id);
    }
    setDiskSegmentToAdd(null);
  };

  const handleSelectGpu = (gpu: GpuInfo) => {
    if (gpuSegmentToAdd) {
      saveNewSegment(gpuSegmentToAdd, undefined, gpu.id);
    }
    setGpuSegmentToAdd(null);
  };

  const handleSelectLayout = (layout: Layout) => {
    if (layoutSegmentToAdd) {
      saveNewSegment(layoutSegmentToAdd, undefined, undefined, layout.id);
    }
    setLayoutSegmentToAdd(null);
  };

  const handleDeleteLayout = async () => {
    if (!editingLayout) {
      return;
    }
    const deletedLayoutId = editingLayout.id;
    setIsDeleteConfirmOpen(false);
    await dispatch(deleteLayout(deletedLayoutId));
    if (deletedLayoutId === mainLayoutId) {
      dispatch(updateSettings({ mainLayoutId: undefined }));
    }
    dispatch(closeLayoutEditor());
  };

  const handleRemoveSegment = () => {
    if (!editingLayout || !segmentToRemove) {
      return;
    }
    dispatch(
      saveLayout({
        ...editingLayout,
        segments: editingLayout.segments.filter(
          (segment) => segment.id !== segmentToRemove.id
        ),
      })
    );
    setSegmentToRemove(null);
  };

  const handleMoveSegment = (
    segmentId: string,
    gridColumn: number,
    gridRow: number
  ) => {
    if (!editingLayout) {
      return;
    }
    dispatch(
      saveLayout({
        ...editingLayout,
        segments: editingLayout.segments.map((segment) =>
          segment.id === segmentId
            ? { ...segment, gridColumn, gridRow }
            : segment
        ),
      })
    );
  };

  const handleResizeSegment = (
    segmentId: string,
    cellWidth: number,
    cellHeight: number
  ) => {
    if (!editingLayout) {
      return;
    }
    dispatch(
      saveLayout({
        ...editingLayout,
        segments: editingLayout.segments.map((segment) =>
          segment.id === segmentId
            ? { ...segment, cellWidth, cellHeight }
            : segment
        ),
      })
    );
  };

  const handleChangeRenderer = (rendererId: string) => {
    if (!editingLayout || !segmentToConfigure) {
      return;
    }
    dispatch(
      saveLayout({
        ...editingLayout,
        segments: editingLayout.segments.map((candidate) =>
          candidate.id === segmentToConfigure.id
            ? { ...candidate, rendererId }
            : candidate
        ),
      })
    );
    setSegmentToConfigure(null);
  };

  return (
    <div className="container-fluid p-4 page-fill">
      <PageHeader
        onBack={handleBack}
        title={
          <input
            type="text"
            className="page-title-input"
            aria-label="Layout name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === "Escape") {
                event.currentTarget.blur();
              }
            }}
          />
        }
      />
      <div className="d-flex align-items-center gap-2 mb-3">
        <button
          type="button"
          className="page-action-btn"
          onClick={() => setIsAddDialogOpen(true)}
        >
          <Plus size={16} />
          Add segment
        </button>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className={`page-action-btn ${isMainLayout ? "active" : ""}`}
            aria-pressed={isMainLayout}
            disabled={!editingLayout || isMainLayout}
            onClick={() =>
              editingLayout &&
              dispatch(updateSettings({ mainLayoutId: editingLayout.id }))
            }
          >
            {isMainLayout ? <Check2 size={16} /> : <Star size={16} />}
            {isMainLayout ? "Main layout" : "Set as main"}
          </button>
          <button
            type="button"
            className={`page-action-btn ${isGameLayout ? "active" : ""}`}
            disabled={!editingLayout}
            onClick={() =>
              editingLayout &&
              dispatch(
                updateSettings({
                  gameLayoutId: isGameLayout ? undefined : editingLayout.id,
                })
              )
            }
            aria-pressed={isGameLayout}
          >
            {isGameLayout ? <Check2 size={16} /> : <Trophy size={16} />}
            {isGameLayout ? "Game layout" : "Set as game"}
          </button>
        </div>
        <button
          type="button"
          className="page-action-btn"
          disabled={!editingLayout}
          onClick={() => setIsBackgroundDialogOpen(true)}
        >
          <Image size={16} />
          Change background
        </button>
        <button
          type="button"
          className="page-action-btn"
          disabled={!editingLayout}
          onClick={() => setIsThemeDialogOpen(true)}
        >
          <Palette size={16} />
          Layout theme
        </button>
        <button
          type="button"
          className="page-action-btn"
          disabled={!editingLayout}
          onClick={() => setIsDeleteConfirmOpen(true)}
        >
          <Trash size={16} />
          Delete layout
        </button>
      </div>
      <LayoutGrid
        segments={editingLayout?.segments ?? []}
        onRemoveSegment={setSegmentToRemove}
        onMoveSegment={handleMoveSegment}
        onResizeSegment={handleResizeSegment}
        onSelectRenderer={setSegmentToConfigure}
      />
      {isAddDialogOpen && (
        <AddSegmentDialog
          onAdd={handleAddSegment}
          onClose={() => setIsAddDialogOpen(false)}
        />
      )}
      {isBackgroundDialogOpen && editingLayout && (
        <LayoutBackgroundDialog
          background={editingLayout.background}
          onSelect={handleSelectBackground}
          onClose={() => setIsBackgroundDialogOpen(false)}
        />
      )}
      {isThemeDialogOpen && editingLayout && (
        <LayoutThemeDialog
          dynamicHighlightColor={
            editingLayout.theme?.dynamicHighlightColor ?? false
          }
          onChangeDynamicHighlightColor={handleChangeDynamicHighlightColor}
          onClose={() => setIsThemeDialogOpen(false)}
        />
      )}
      {diskSegmentToAdd && (
        <DiskSelectionDialog
          onSelect={handleSelectDisk}
          onClose={() => setDiskSegmentToAdd(null)}
        />
      )}
      {gpuSegmentToAdd && (
        <GpuSelectionDialog
          onSelect={handleSelectGpu}
          onClose={() => setGpuSegmentToAdd(null)}
        />
      )}
      {layoutSegmentToAdd && (
        <LayoutSelectionDialog
          excludeLayoutId={editingLayout?.id}
          onSelect={handleSelectLayout}
          onClose={() => setLayoutSegmentToAdd(null)}
        />
      )}
      {isDeleteConfirmOpen && editingLayout && (
        <ConfirmDialog
          title="Delete layout?"
          message={`Are you sure you want to delete "${name.trim() || editingLayout.name}"? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDeleteLayout}
          onClose={() => setIsDeleteConfirmOpen(false)}
        />
      )}
      {segmentToRemove && (
        <ConfirmDialog
          title="Remove segment?"
          message={`Are you sure you want to remove ${getSegmentName(
            segmentToRemove.type
          )} from this layout?`}
          onConfirm={handleRemoveSegment}
          onClose={() => setSegmentToRemove(null)}
        />
      )}
      {segmentToConfigure && segmentToConfigureDefinition && (
        <SegmentRendererDialog
          definition={segmentToConfigureDefinition}
          segment={segmentToConfigure}
          onSelect={handleChangeRenderer}
          onClose={() => setSegmentToConfigure(null)}
        />
      )}
    </div>
  );
}
