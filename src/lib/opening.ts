/** sessionStorage key: the opening animation has played in this tab. */
const PLAYED = "checkinn_opening";

/**
 * Runs in <head>, before anything paints: marks <html> with data-opening="on" if the opening animation should play
 * (first page of a visit, not the admin panel, motion allowed), otherwise "off". It plays in the installed app too: it
 * starts on the same dark green as the phone's launch screen, so the two run on as one opening. The CSS uses it to start
 * the page dark under the animation, and to hide the animation entirely on repeat visits.
 *
 * The installed iPhone app is marked data-ios-app: iOS colours the strip behind the clock once, as the app opens, from
 * the page background, and keeps it. So there the page background is dark green (the opening's colour) and the top bar
 * is dark green too, so the strip reads as part of the bar after the opening (see globals.css).
 */
export const openingScript = `(function(){var d=document.documentElement;if(location.pathname.indexOf("/admin")===0){d.dataset.opening="off";return}if(navigator.standalone===true)d.dataset.iosApp="";try{if(sessionStorage.getItem("${PLAYED}")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.opening="off"}else{sessionStorage.setItem("${PLAYED}","1");d.dataset.opening="on"}}catch(e){d.dataset.opening="off"}})()`;
