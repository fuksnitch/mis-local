$("usageGuideBtn").addEventListener("click",()=>$("usageGuide").showModal());
$("usageGuideClose").addEventListener("click",()=>$("usageGuide").close());
$("settingsBtn").addEventListener("click",()=>showSettings());
$("hdrBtn").addEventListener("click",()=>showSettings("header"));
$("personal-dialog").addEventListener("close",refreshProfile);
wireStaff();
$("dop").value=localISO(new Date());
updatePanels();
refreshProfile();
