import { Segment, SegmentCategory } from "./segment";
import { AppUsageSegment } from "./app-usage.segment";
import { GoToLayoutSegment } from "./go-to-layout.segment";
import { MusicControlSegment } from "./music-control.segment";
import { CpuUsageSegment } from "./cpu-usage.segment";
import { CpuTemperatureSegment } from "./cpu-temperature.segment";
import { CpuCoreUsageSegment } from "./cpu-core-usage.segment";
import { DiskUsageSegment } from "./disk-usage.segment";
import { GpuMemorySegment } from "./gpu-memory.segment";
import { GpuTemperatureSegment } from "./gpu-temperature.segment";
import { GpuUsageSegment } from "./gpu-usage.segment";
import { MemoryUsageSegment } from "./memory-usage.segment";
import { GameSegment } from "./game.segment";
import { GameSummarySegment } from "./game-summary.segment";
import { GameFrameTimeSegment } from "./game-frame-time.segment";
import { MusicSegment } from "./music.segment";
import { NowPlayingControlsSegment } from "./now-playing-controls.segment";
import { DiscordMicToggleSegment } from "./discord-mic-toggle.segment";
import { DiscordCurrentCallSegment } from "./discord-current-call.segment";
import { MasterVolumeSegment } from "./master-volume.segment";
import { VolumeMixerSegment } from "./volume-mixer.segment";
import { SystemSegment } from "./system.segment";

export const SEGMENT_CATEGORIES: { id: SegmentCategory; label: string }[] = [
  { id: "actions", label: "Actions" },
  { id: "widgets", label: "Widgets" },
];

export const SEGMENT_CATALOG: Segment[] = [
  new GoToLayoutSegment(),
  new MusicControlSegment(),
  new CpuUsageSegment(),
  new CpuTemperatureSegment(),
  new GpuTemperatureSegment(),
  new GpuMemorySegment(),
  new GpuUsageSegment(),
  new CpuCoreUsageSegment(),
  new DiskUsageSegment(),
  new MemoryUsageSegment(),
  new AppUsageSegment(),
  new GameSegment(),
  new GameSummarySegment(),
  new GameFrameTimeSegment(),
  new MusicSegment(),
  new NowPlayingControlsSegment(),
  new DiscordMicToggleSegment(),
  new DiscordCurrentCallSegment(),
  new MasterVolumeSegment(),
  new VolumeMixerSegment(),
  new SystemSegment(),
];
