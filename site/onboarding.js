/* Setup URLs identify units. Codes remain in browser memory, never in URLs. */
(function(root) {
  function deviceId(value) {
    const id=String(value).toUpperCase().replace(/[\s-]/g,"");
    if(!/^[0-9A-HJKMNP-TV-Z]{10}$/.test(id)) throw new Error("Enter the ten-character device ID from its label.");
    return id;
  }
  function setupCode(value) {
    const code=String(value).toUpperCase().replace(/[\s-]/g,"");
    if(!/^[0-9A-HJKMNP-TV-Z]{12}$/.test(code)) throw new Error("Check the setup code printed on your device.");
    return code.match(/.{4}/g).join("-");
  }
  const api={deviceId,setupCode};root.HueOnboarding=api;
  if(typeof module!=="undefined")module.exports=api;
})(globalThis);
