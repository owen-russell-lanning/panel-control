export interface ThemeSettings {
  highlightColor?: string
}

export interface ApplicationSettings {
  displayId?: number
  isDebug?: boolean
  mainLayoutId?: string
  systemInfoPollSeconds?: number
  theme?: ThemeSettings
}
