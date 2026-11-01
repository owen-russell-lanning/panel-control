export interface ThemeSettings {
  highlightColor?: string
  useDesktopBackground?: boolean
}

export interface ApplicationSettings {
  displayId?: number
  isDebug?: boolean
  mainLayoutId?: string
  systemInfoPollSeconds?: number
  theme?: ThemeSettings
  gameMonitoringEnabledAppIds?: string[]
  gameFpsEnabledAppIds?: string[]
  gameLaunchOptionsBackups?: Record<string, string>
}
