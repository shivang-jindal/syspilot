// Setting identifiers extracted from the official O&O ShutUp10++ engine assembly.
// Reference catalogue only — safe+mapped settings are implemented in the Privacy Center.
export const SHUTUP10_CATALOGUE: Record<string, string[]> = {
  'ActivityHistory': ['ActivityHistory_DisableActivityFeed','ActivityHistory_EnableActivityFeed'],
  'Cortana': ['Cortana_DisableModelUpdates','Cortana_DisableWebSearch','Cortana_EnableDynamicContentInWSB'],
  'Edge': ['Edge_AutofillCreditCardEnabled','Edge_DisableCortanaInEdge','Edge_DisableEdgeShoppingAssistant','Edge_DisableEncryptedMediaExtensions','Edge_DisableFlipAhead','Edge_DisableSearchSuggestions','Edge_DisableSmartScreenFilter','Edge_DisableTracking'],
  'Gaming': ['Gaming_DisableGameBar'],
  'Location': ['Location_DisableGeoLocationService','Location_DisableLocation','Location_DisableLocationScripting','Location_DisableSensors'],
  'LockScreen': ['LockScreen_DisableTipsAndTricksOnLockScreen','LockScreen_DisableToastsAboveLockScreen','LockScreen_DisableWindowsSpotlight'],
  'Miscellaneous': ['Miscellaneous_DisableNCSI','Miscellaneous_SilentInstalledAppsEnabled','Miscellaneous_SoftLandingEnabled'],
  'MobileDevices': ['MobileDevices_CrossDeviceEnabled','MobileDevices_DisableMobileDeviceConnections','MobileDevices_PhoneLinkEnabled'],
  'NewEdge': ['NewEdge_AIGenThemesEnabled','NewEdge_AlternateErrorPagesEnabled','NewEdge_BuiltInAIAPIsEnabled','NewEdge_ComposeInlineEnabled','NewEdge_DefaultBrowserSettingEnabled','NewEdge_DefaultBrowserSettingsCampaignEnabled','NewEdge_EdgeHistoryAISearchEnabled','NewEdge_EdgeSecureNetworkEnabled','NewEdge_EdgeShoppingAssistantEnabled','NewEdge_HubsSidebarEnabled','NewEdge_LocalBrowserDataShareEnabled','NewEdge_LocalProvidersEnabled','NewEdge_MetricsReportingEnabled','NewEdge_Microsoft365CopilotChatIconEnabled','NewEdge_MicrosoftEditorProofingEnabled','NewEdge_MicrosoftSearchInBingProviderEnabled','NewEdge_NewTabPageBingChatEnabled','NewEdge_NewTabPageContentEnabled','NewEdge_PasswordManagerEnabled','NewEdge_PaymentMethodQueryEnabled','NewEdge_PersonalizationReportingEnabled','NewEdge_ShowRecommendationsEnabled','NewEdge_SiteSafetyServicesEnabled','NewEdge_SpotlightExperiencesAndRecommendationsEnabled','NewEdge_StartupBoostEnabled','NewEdge_TabServicesEnabled','NewEdge_TextPredictionEnabled','NewEdge_TyposquattingCheckerEnabled','NewEdge_VisualSearchEnabled','NewEdge_WebToBrowserSignInEnabled'],
  'Office': ['Office_ControllerConnectedServicesEnabled','Office_DisableFirstRunMovie','Office_DisableNewOutlookMigration','Office_DownloadContentDisabled','Office_EnableFileObfuscation','Office_EnableLogging','Office_EnableUpload','Office_FeedbackEnabled','Office_QMEnable','Office_SurveyEnabled','Office_UserContentDisabled'],
  'Privacy': ['Privacy_AdvertisingInfo','Privacy_CEIPEnable','Privacy_DisableConsumerAccountStateContent','Privacy_DisableGraphRecentItems','Privacy_DisableInventory','Privacy_DisableSendingTypingInfo','Privacy_DisableWindowsConsumerFeatures','Privacy_EnableTextPrediction','Privacy_EnableWebContentEvaluation','Privacy_ScoobeSystemSettingEnabled','Privacy_ToastEnabled'],
  'REGKEY': ['REGKEY_CHROME_BEACON_HKLM','REGKEY_CHROME_UNINSTALL_HKLM','REGKEY_CHROME_UNINSTALL_HKLM_WOW64','REGKEY_FIREFOX_HKLM','REGKEY_FIREFOX_UNINSTALL_HKLM','REGKEY_FIREFOX_UNINSTALL_HKLM_WOW64'],
  'SE': ['SE_PRIVILEGE_ENABLED'],
  'Search': ['Search_AADCloudSearchEnabled','Search_BingSearchEnabled','Search_DeviceSearchHistoryEnabled','Search_MSACloudSearchEnabled'],
  'Security': ['Security_DisableBluetoothPairing','Security_DisableMiracast','Security_DisableMobileBroadband','Security_DisableNFC','Security_DisablePasswordReveal','Security_DisableTelemetry','Security_DisableUAR','Security_DisableWiFiDirect'],
  'Synchronization': ['Synchronization_Enabled'],
  'UserBehavior': ['UserBehavior_AllowTelemetry','UserBehavior_DisableOneSettingsDownloads'],
  'WindowsAI': ['WindowsAI_AllowRecallEnablement','WindowsAI_DisableAIDataAnalysis','WindowsAI_DisableClickToDo','WindowsAI_DisableSettingsAgent','WindowsAI_Notepad_DisableAIFeatures','WindowsAI_Paint_DisableCocreator','WindowsAI_Paint_DisableGenerativeFill','WindowsAI_Paint_DisableImageCreator'],
  'WindowsDefender': ['WindowsDefender_DisableAntiSpyware'],
  'WindowsExplorer': ['WindowsExplorer_DisableOneDrive','WindowsExplorer_SystemPaneSuggestionsEnabled'],
};
