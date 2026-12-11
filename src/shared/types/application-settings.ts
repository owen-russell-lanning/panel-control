export interface ThemeSettings {
  highlightColor?: string
  useDesktopBackground?: boolean
  segmentBackgroundOpacity?: number
  segmentOutlineThickness?: number
  fontFamily?: string
}

export interface ApplicationSettings {
  startFullscreen?: boolean
  runOnStartup?: boolean
  displayId?: number
  displayBounds?: { x: number; y: number; width: number; height: number }
  isDebug?: boolean
  mainLayoutId?: string
  gameLayoutId?: string
  loadingAppMode?: boolean
  systemInfoPollSeconds?: number
  theme?: ThemeSettings
  gameMonitoringEnabledAppIds?: string[]
  excludedGameIds?: string[]
  gameFpsEnabledAppIds?: string[]
  gameLaunchOptionsBackups?: Record<string, string>
  steamApiKey?: string
  rawgApiKey?: string
  spotifyClientId?: string
  spotifyClientSecret?: string
}
