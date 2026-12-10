// Edit this file only. Nothing here is secret (the API is protected by its own login).
window.PSHUB = {
  API_URL: "https://script.google.com/macros/s/AKfycbwCPSchIIYFNnsx6jLoQY6XFymDQPgh6z_T3IHxCIOHihUfrKavtBSrhbvqx5O86K2h/exec",
  // Sidebar tabs to hide from the team while you finish them. Names: dashboard, academies (shown as "Platforms"), clients, requests, actions, reports, users, settings.
  // A Super Admin still sees them with a dashed outline. Example: HIDE_TABS: ["reports", "actions"]
  HIDE_TABS: ["clients", "actions"],
  // Links shown on the Training Requests page. Leave ATTENDANCE_URL empty to show "coming soon".
  SURVEY_URL: "https://forms.cloud.microsoft/r/K6zsTZMCJt",
  ATTENDANCE_URL: "https://forms.cloud.microsoft/r/3127LjagXZ",
  // Excel files with the form responses (view only for the team). Paste the SharePoint share links here; the "View responses" buttons appear on the Training Requests page.
  SURVEY_SHEET_URL: "https://classerasa-my.sharepoint.com/:x:/g/personal/m_serag_classera_com/cQpf8j5bLA80TaEyNFgjC5oFEgUDwEr4nwVZ1qF_cy4vdxab_g",
  ATTENDANCE_SHEET_URL: "https://classerasa-my.sharepoint.com/:x:/g/personal/m_serag_classera_com/cQqUK8RV80GHQpx3DxlV8tuVEgUDwFcJCmLofoM0dMec03rONw",
  // SharePoint folder with all the training material (Classera PS Training Kit). Shown on the Training Requests page.
  TRAINING_KIT_URL: "https://classerasa.sharepoint.com/:f:/s/PartnerSuccess/IgCMkTiZV83nSZnn_L23KbquAfmgY0rSGB8EFA_W61oGhyQ?e=egiAky",
  // PS Hub Assistant (Spark). The /exec URL of the assistant Apps Script project. Keep it set: the on/off switch lives in Hub > Assistant > Settings (Super Admin).
  ASSISTANT_URL: "https://script.google.com/macros/s/AKfycbzAAO4ngFqJ59ti-Pk90Af0FYSfutVrA9re6FMr4J5etAUFH7Od-E1qWiV3edlxFeet/exec",
  // WhatsApp number shown on escalations. Digits only with the country code (optional).
  ASSISTANT_WA: "",
  RECAPTCHA_SITE_KEY: "6LcdfSEuAAAAAEOTJmiZBRGIp_hVn2LIrVhK9ig3" // paste the reCAPTCHA v2 site key here to show the CAPTCHA on login
};
