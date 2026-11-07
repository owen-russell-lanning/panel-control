export interface ThemeSettings {
  highlightColor?: string
  useDesktopBackground?: boolean
  segmentBackgroundOpacity?: number
}

export interface ApplicationSettings {
  startFullscreen?: boolean
  displayId?: number
  isDebug?: boolean
  mainLayoutId?: string
  gameLayoutId?: string
  systemInfoPollSeconds?: number
  theme?: ThemeSettings
  gameMonitoringEnabledAppIds?: string[]
  gameFpsEnabledAppIds?: string[]
  gameLaunchOptionsBackups?: Record<string, string>
}
