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
  isDebug?: boolean
  mainLayoutId?: string
  gameLayoutId?: string
  loadingAppMode?: boolean
  systemInfoPollSeconds?: number
  theme?: ThemeSettings
  gameMonitoringEnabledAppIds?: string[]
  gameFpsEnabledAppIds?: string[]
  gameLaunchOptionsBackups?: Record<string, string>
  steamApiKey?: string
  rawgApiKey?: string
  spotifyClientId?: string
  spotifyClientSecret?: string
}
