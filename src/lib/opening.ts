/** sessionStorage key: the opening animation has played in this tab. */
const PLAYED = "checkinn_opening";

/**
 * Runs in <head>, before anything paints: marks <html> with data-opening="on" if the opening animation should play
 * (first page of a visit, not the admin panel, motion allowed), otherwise "off". It plays in the installed app too: it
 * starts on the same dark green as the phone's launch screen, so the two run on as one opening. The CSS uses it to start
 * the page dark under the animation, and to hide the animation entirely on repeat visits.
 *
 * The installed iPhone app gets the cream version (data-opening-theme="light"): iOS colours the strip behind the clock
 * once, as the app opens, so a dark opening would leave either a cream strip over it or a green strip over the page.
 */
export const openingScript = `(function(){var d=document.documentElement;if(location.pathname.indexOf("/admin")===0){d.dataset.opening="off";return}if(navigator.standalone===true)d.dataset.openingTheme="light";try{if(sessionStorage.getItem("${PLAYED}")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.opening="off"}else{sessionStorage.setItem("${PLAYED}","1");d.dataset.opening="on"}}catch(e){d.dataset.opening="off"}})()`;
